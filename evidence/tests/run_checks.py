#!/usr/bin/env python3
"""Run public structure checks and synthetic negative controls using stdlib only.

Use --write-results to write evidence/tests/results.json and validation.log.
No private input or case mapping is read. Synthetic CLI output is inspected in
memory; rejected values and temporary fixture names are not copied into reports.
"""

from __future__ import annotations

import argparse
import copy
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import platform
import stat
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
VALIDATOR_PATH = Path(__file__).resolve().parents[1] / "validate.py"
specification = importlib.util.spec_from_file_location("public_evidence_validator", VALIDATOR_PATH)
validator = importlib.util.module_from_spec(specification)
specification.loader.exec_module(validator)


def _json_write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=True, indent=2) + "\n", encoding="utf-8")


def _fixture(root):
    """A hand-specified contract fixture, independent of render_claim/export code."""
    evidence = root / "evidence"
    (evidence / "corpus").mkdir(parents=True)
    (evidence / "tests").mkdir()
    excerpt = "Synthetic public excerpt."
    body = b"Synthetic response body with a different hash scope."
    body_hash = hashlib.sha256(body).hexdigest()
    source = {
        "source_id": "SYNTHETIC-SOURCE", "title": "Synthetic source control",
        "url": "https://techdocs.zebra.com/datawedge/6-5/guide/api/setconfig/",
        "retrieved_url": "https://techdocs.zebra.com/datawedge/6-5/guide/api/setconfig/",
        "document_version": "6.5", "version_url_kind": "NUMERIC",
        "observed_at": "2026-10-18T00:00:00Z", "publication_date": None,
        "publication_date_status": "NOT_IDENTIFIED", "access_status": "READ",
        "response": {"http_status": 200, "content_type": "text/html", "bytes": len(body),
                     "content_sha256": body_hash, "hash_scope": "HTTP_RESPONSE_BODY_BYTES",
                     "null_reason": None},
        "excerpts": [{"anchor": "#mainbundle", "text": excerpt,
                      "content_sha256": hashlib.sha256(excerpt.encode()).hexdigest()}],
        "applicability": "Synthetic schema control only.",
        "qualifications": ["This fixture is not a product claim."],
    }
    documented = {
        "claim_id": "SYNTHETIC-DOCUMENTED", "statement": "A synthetic documented statement.",
        "basis": "DOCUMENTED", "documented_versions": ["6.5"],
        "applicability": "Synthetic schema control only.",
        "qualifications": ["Keep this scope qualification."],
        "source_refs": [{"source_id": "SYNTHETIC-SOURCE", "anchor": "#mainbundle"}],
        "premise_claim_ids": [], "reasoning": None, "review_status": "PENDING",
    }
    inferred = {
        "claim_id": "SYNTHETIC-INFERRED", "statement": "A synthetic inferred statement.",
        "basis": "INFERRED", "documented_versions": ["6.5"],
        "applicability": "Synthetic schema control only.",
        "qualifications": ["Keep the inference qualification."],
        "source_refs": [{"source_id": "SYNTHETIC-SOURCE", "anchor": "#mainbundle"}],
        "premise_claim_ids": ["SYNTHETIC-DOCUMENTED"],
        "reasoning": "A synthetic premise supports only this synthetic inference.",
        "review_status": "PENDING",
    }
    texts = [
        "A synthetic documented statement.\nEvidence basis: DOCUMENTED\n"
        "Documented versions: 6.5\nApplicability: Synthetic schema control only.\n"
        "Qualification: Keep this scope qualification.",
        "A synthetic inferred statement.\nEvidence basis: INFERRED\n"
        "Documented versions: 6.5\nApplicability: Synthetic schema control only.\n"
        "Qualification: Keep the inference qualification.\n"
        "Premise claims: SYNTHETIC-DOCUMENTED\n"
        "Reasoning: A synthetic premise supports only this synthetic inference.",
    ]
    rows = []
    for claim, text in zip((documented, inferred), texts):
        row = copy.deepcopy(claim)
        row.update({"chunk_id": "CORPUS-" + claim["claim_id"], "text": text,
                    "citations": [{"source_id": "SYNTHETIC-SOURCE",
                                   "url": "https://techdocs.zebra.com/datawedge/6-5/guide/api/setconfig/#mainbundle",
                                   "document_version": "6.5", "observed_at": "2026-10-18T00:00:00Z",
                                   "content_sha256": body_hash}]})
        rows.append(row)
    _json_write(evidence / "sources.json", {"schema_version": "1.0", "sources": [source]})
    _json_write(evidence / "claims.json", {"schema_version": "1.0", "claims": [documented, inferred]})
    _write_corpus(root, rows)
    for path in validator.PUBLIC_FILES:
        target = root / path
        if not target.exists():
            if target.suffix == ".json":
                _json_write(target, {"scope": "SYNTHETIC_CONTROL_ONLY"})
            else:
                target.write_text("Synthetic public schema control only.\n", encoding="utf-8")


def _read_json(root, path):
    return json.loads((root / "evidence" / path).read_text(encoding="utf-8"))


def _mutate_json(root, path, mutation):
    document = _read_json(root, path)
    mutation(document)
    _json_write(root / "evidence" / path, document)


def _write_corpus(root, rows):
    (root / "evidence/corpus/official-context.jsonl").write_text(
        "".join(json.dumps(row, ensure_ascii=True) + "\n" for row in rows), encoding="utf-8")


def _mutate_corpus(root, mutation):
    rows = [json.loads(line) for line in (root / "evidence/corpus/official-context.jsonl").read_text().splitlines()]
    mutation(rows)
    _write_corpus(root, rows)


def _raw_replace(root, path, old, new):
    target = root / "evidence" / path
    text = target.read_text(encoding="utf-8")
    if old not in text:
        raise RuntimeError("SYNTHETIC_CONTROL_SETUP_FAILED")
    target.write_text(text.replace(old, new, 1), encoding="utf-8")


def _check(test_id, root, mutation=None, required_code=None):
    try:
        if mutation:
            mutation(root)
        result = validator.validate(root, require_release_files=True)
        codes = sorted({item["code"] for item in result["errors"]})
        success = (result["status"] == "FAIL" and required_code in codes) if required_code else result["status"] == "PASS"
        return {"test_id": test_id, "status": "PASS" if success else "FAIL",
                "execution_mode": "IN_PROCESS", "expected_diagnostic": required_code,
                "observed_validator_status": result["status"], "observed_diagnostic_codes": codes,
                "process_exit_code": None}
    except Exception:
        return {"test_id": test_id, "status": "FAIL", "execution_mode": "IN_PROCESS",
                "expected_diagnostic": required_code, "observed_validator_status": None,
                "observed_diagnostic_codes": ["CONTROL_EXECUTION_FAILED"], "process_exit_code": None}


def _cycle(root):
    def mutate(document):
        claim = document["claims"][0]
        claim.update(basis="INFERRED", premise_claim_ids=["SYNTHETIC-INFERRED"],
                     reasoning="Synthetic cycle control.")
    _mutate_json(root, "claims.json", mutate)


def _symlink(root):
    target = root / "synthetic-outside-public-tree.json"
    target.write_text('{"private_fixture_sentinel":"DO_NOT_READ_SYNTHETIC_TARGET"}\n', encoding="utf-8")
    link = root / "evidence/sources.json"
    link.unlink()
    link.symlink_to(target)


def _redaction_check(root):
    sentinel = "SYNTHETIC_REJECTION_SENTINEL_79b3480f"
    _mutate_json(root, "claims.json", lambda document: document["claims"][0].update({sentinel: sentinel}))
    (root / "evidence" / (sentinel + ".txt")).write_text(sentinel, encoding="utf-8")
    environment = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    completed = subprocess.run([sys.executable, str(VALIDATOR_PATH), "--root", str(root)],
                               capture_output=True, text=True, env=environment, timeout=30, check=False)
    output = completed.stdout + completed.stderr
    try:
        report = json.loads(completed.stdout)
        codes = sorted({item["code"] for item in report["errors"]})
        success = (completed.returncode == 1 and sentinel not in output
                   and "UNKNOWN_FIELD" in codes and "UNEXPECTED_PUBLIC_FILE" in codes
                   and report["status"] == "FAIL" and not completed.stderr)
    except (ValueError, KeyError, TypeError):
        codes = ["CONTROL_OUTPUT_INVALID"]
        success = False
    return {"test_id": "REJECTION_LOG_REDACTION", "status": "PASS" if success else "FAIL",
            "execution_mode": "SUBPROCESS", "process_exit_code": completed.returncode,
            "command_template": ["<python>", "evidence/validate.py", "--root", "<synthetic-root>"],
            "command_normalization": "Only executable and temporary root locations are normalized.",
            "observed_diagnostic_codes": codes, "sentinel_absent_from_stdout_and_stderr": sentinel not in output,
            "captured_output_policy": "Inspected in memory; rejected payload and captured text are not emitted."}


def _safe_write(path, text, root):
    for directory in (root / "evidence", root / "evidence/tests"):
        if directory.is_symlink() or not directory.is_dir():
            raise OSError("OUTPUT_DIRECTORY_UNSAFE")
    try:
        if not stat.S_ISREG(path.lstat().st_mode):
            raise OSError("OUTPUT_FILE_UNSAFE")
    except FileNotFoundError:
        pass
    flags = (os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, "O_NOFOLLOW", 0)
             | getattr(os, "O_NONBLOCK", 0))
    descriptor = os.open(path, flags, 0o644)
    with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
        if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
            raise OSError("OUTPUT_FILE_UNSAFE")
        handle.write(text)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=".", help="Project root containing evidence/")
    parser.add_argument("--write-results", action="store_true", help="Write the two known public test output files")
    parser.add_argument("--require-release-files", action="store_true", help="Require all release records on the actual artifact check")
    arguments = parser.parse_args(argv)
    root = Path(arguments.root).resolve()
    started = dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    actual = validator.validate(root, require_release_files=arguments.require_release_files)
    tests = [{"test_id": "ACTUAL_PUBLIC_STRUCTURE", "status": actual["status"],
              "execution_mode": "IN_PROCESS", "process_exit_code": None,
              "observed_diagnostic_codes": sorted({item["code"] for item in actual["errors"]})}]
    controls = [
        ("SYNTHETIC_VALID_CONTROL", None, None),
        ("REJECT_UNRESOLVED_SOURCE", lambda r: _mutate_json(r, "claims.json", lambda d: d["claims"][0]["source_refs"][0].update(source_id="SYNTHETIC-ABSENT")), "SOURCE_REFERENCE_UNRESOLVED"),
        ("REJECT_PRIVATE_ANSWER_FIELD", lambda r: _mutate_json(r, "claims.json", lambda d: d["claims"][0].update(reference_answer="SYNTHETIC_SECRET_VALUE")), "UNKNOWN_FIELD"),
        ("REJECT_STRIPPED_QUALIFIER_FIELD", lambda r: _mutate_corpus(r, lambda rows: rows[0].update(qualifications=[])), "CORPUS_CLAIM_FIELDS_MISMATCH"),
        ("REJECT_STRIPPED_QUALIFIER_TEXT", lambda r: _mutate_corpus(r, lambda rows: rows[0].update(text=rows[0]["text"].replace("\nQualification: Keep this scope qualification.", ""))), "CORPUS_TEXT_MISMATCH"),
        ("REJECT_STRIPPED_INFERENCE_MARKER", lambda r: _mutate_corpus(r, lambda rows: rows[1].update(text=rows[1]["text"].replace("\nEvidence basis: INFERRED", ""))), "CORPUS_TEXT_MISMATCH"),
        ("REJECT_VERSION_URL_MISMATCH", lambda r: _mutate_json(r, "sources.json", lambda d: d["sources"][0].update(document_version="6.6")), "VERSION_URL_MISMATCH"),
        ("REJECT_DUPLICATE_JSON_KEY", lambda r: _raw_replace(r, "claims.json", '"schema_version": "1.0"', '"schema_version": "1.0", "schema_version": "1.0"'), "JSON_DUPLICATE_KEY"),
        ("REJECT_NONFINITE_NAN", lambda r: _raw_replace(r, "sources.json", '"http_status": 200', '"http_status": NaN'), "JSON_NONFINITE_NUMBER"),
        ("REJECT_NONFINITE_OVERFLOW", lambda r: _raw_replace(r, "sources.json", '"http_status": 200', '"http_status": 1e999'), "JSON_NONFINITE_NUMBER"),
        ("REJECT_CITATION_HASH_SCOPE_MISMATCH", lambda r: _mutate_corpus(r, lambda rows: rows[0]["citations"][0].update(content_sha256=hashlib.sha256(b"Synthetic public excerpt.").hexdigest())), "CORPUS_CITATIONS_MISMATCH"),
        ("REJECT_PREMISE_CYCLE", _cycle, "PREMISE_CYCLE"),
        ("REJECT_UNEXPECTED_PUBLIC_FILE", lambda r: (r / "evidence/unexpected-synthetic.txt").write_text("Synthetic only.", encoding="utf-8"), "UNEXPECTED_PUBLIC_FILE"),
        ("REJECT_EXCERPT_HASH_MISMATCH", lambda r: _mutate_json(r, "sources.json", lambda d: d["sources"][0]["excerpts"][0].update(content_sha256="0" * 64)), "EXCERPT_HASH_MISMATCH"),
        ("REJECT_INVALID_UTC_TIMESTAMP", lambda r: _mutate_json(r, "sources.json", lambda d: d["sources"][0].update(observed_at="2026-02-30T00:00:00Z")), "INVALID_UTC_TIMESTAMP"),
        ("REJECT_NESTED_UNKNOWN_FIELD", lambda r: _mutate_json(r, "sources.json", lambda d: d["sources"][0]["response"].update(reference_answer="SYNTHETIC_SECRET_VALUE")), "UNKNOWN_FIELD"),
        ("REJECT_SYMLINK_SOURCE_FILE", _symlink, "SYMLINK_FILE_FORBIDDEN"),
    ]
    for test_id, mutation, required_code in controls:
        with tempfile.TemporaryDirectory(prefix="public-evidence-control-") as directory:
            fixture_root = Path(directory)
            _fixture(fixture_root)
            tests.append(_check(test_id, fixture_root, mutation, required_code))
    with tempfile.TemporaryDirectory(prefix="public-evidence-redaction-") as directory:
        fixture_root = Path(directory)
        _fixture(fixture_root)
        try:
            tests.append(_redaction_check(fixture_root))
        except Exception:
            tests.append({"test_id": "REJECTION_LOG_REDACTION", "status": "FAIL",
                          "execution_mode": "SUBPROCESS", "process_exit_code": None,
                          "observed_diagnostic_codes": ["CONTROL_EXECUTION_FAILED"]})
    success = all(test["status"] == "PASS" for test in tests)
    exit_code = 0 if success else 1
    report = {
        "schema_version": "1.0", "scope": "PUBLIC_ARTIFACT_STRUCTURE_AND_SYNTHETIC_CONTROLS_ONLY",
        "status": "PASS" if success else "FAIL", "started_at": started,
        "finished_at": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
        "environment": {"python_implementation": platform.python_implementation(),
                        "python_version": platform.python_version(), "platform": sys.platform,
                        "dependencies": "Python standard library only"},
        "command": [sys.executable] + sys.argv,
        "exit_code": exit_code, "tests": tests,
        "counts": {"total": len(tests), "passed": sum(test["status"] == "PASS" for test in tests),
                   "failed": sum(test["status"] != "PASS" for test in tests)},
        "public_validation": actual,
        "corpus_sha256": actual["corpus_sha256"],
        "limitations": ["Synthetic controls test validator rejection behavior, not product behavior.",
                        "Source meaning, HTML inspection, private mappings and publication readback are separate checks.",
                        "No model, device, expert, customer, CI or main-branch integration result is implied."],
    }
    log = "\n".join(["SCOPE=PUBLIC_ARTIFACT_STRUCTURE_AND_SYNTHETIC_CONTROLS_ONLY"] +
                    [f"CHECK {test['test_id']} {test['status']}" for test in tests] +
                    [f"STATUS={report['status']}", f"EXIT_CODE={exit_code}"]) + "\n"
    if arguments.write_results:
        try:
            _safe_write(root / "evidence/tests/results.json", json.dumps(report, ensure_ascii=True, indent=2) + "\n", root)
            _safe_write(root / "evidence/tests/validation.log", log, root)
        except OSError:
            print("RESULT_WRITE_FAILED")
            return 1
    print(log, end="")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
