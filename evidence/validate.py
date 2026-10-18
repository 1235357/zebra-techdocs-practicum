#!/usr/bin/env python3
"""Validate the bounded public evidence format; this does not verify source truth.

Diagnostics contain fixed codes and fixed schema locations with numeric indices.
Rejected keys, values, URLs, and unexpected filesystem names are never reported.
"""

from __future__ import annotations

import argparse
import copy
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path
import re
import stat
import sys
from urllib.parse import unquote, urlsplit

sys.dont_write_bytecode = True

PUBLIC_FILES = (
    "evidence/sources.json",
    "evidence/claims.json",
    "evidence/references.md",
    "evidence/uncertainty.md",
    "evidence/schema.md",
    "evidence/corpus/official-context.jsonl",
    "evidence/validate.py",
    "evidence/tests/run_checks.py",
    "evidence/tests/results.json",
    "evidence/tests/validation.log",
    "evidence/tests/source-review.json",
)
DEFERRED_FILES = frozenset(
    ("evidence/tests/results.json", "evidence/tests/validation.log",
     "evidence/tests/source-review.json")
)
SOURCE_FIELDS = frozenset(
    ("source_id", "title", "url", "retrieved_url", "document_version",
     "version_url_kind", "observed_at", "publication_date",
     "publication_date_status", "access_status", "response", "excerpts",
     "applicability", "qualifications")
)
RESPONSE_FIELDS = frozenset(
    ("http_status", "content_type", "bytes", "content_sha256", "hash_scope",
     "null_reason")
)
EXCERPT_FIELDS = frozenset(("anchor", "text", "content_sha256"))
CLAIM_FIELDS = (
    "claim_id", "statement", "basis", "documented_versions", "applicability",
    "qualifications", "source_refs", "premise_claim_ids", "reasoning",
    "review_status",
)
REF_FIELDS = frozenset(("source_id", "anchor"))
CITATION_FIELDS = frozenset(
    ("source_id", "url", "document_version", "observed_at", "content_sha256")
)
CORPUS_FIELDS = frozenset(CLAIM_FIELDS) | {"chunk_id", "text", "citations"}
HASH_RE = re.compile(r"[0-9a-f]{64}\Z")
VERSION_RE = re.compile(r"[0-9]+(?:\.[0-9]+)+\Z")
UTC_RE = re.compile(
    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)\Z"
)
DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}\Z")


class StrictJSONError(ValueError):
    """Carries only a fixed diagnostic code, never rejected source text."""


def _object_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise StrictJSONError("JSON_DUPLICATE_KEY")
        result[key] = value
    return result


def _reject_constant(_value):
    raise StrictJSONError("JSON_NONFINITE_NUMBER")


def _finite_float(value):
    number = float(value)
    if not math.isfinite(number):
        raise StrictJSONError("JSON_NONFINITE_NUMBER")
    return number


def _loads(text):
    return json.loads(text, object_pairs_hook=_object_pairs,
                      parse_constant=_reject_constant, parse_float=_finite_float)


class _Errors:
    def __init__(self):
        self.items = []
        self.total = 0

    def add(self, code, location):
        self.total += 1
        if len(self.items) < 200:
            self.items.append({"code": code, "location": location})

    def check(self, condition, code, location):
        if not condition:
            self.add(code, location)
        return condition


def _object(value, fields, errors, location):
    if not isinstance(value, dict):
        errors.add("OBJECT_REQUIRED", location)
        return False
    keys = set(value)
    if keys - set(fields):
        errors.add("UNKNOWN_FIELD", location)
    if set(fields) - keys:
        errors.add("MISSING_FIELD", location)
    return keys == set(fields)


def _string(value, errors, location):
    return errors.check(isinstance(value, str) and bool(value.strip()),
                        "NONEMPTY_STRING_REQUIRED", location)


def _string_array(value, errors, location, nonempty=True):
    if not isinstance(value, list):
        errors.add("ARRAY_REQUIRED", location)
        return []
    if nonempty and not value:
        errors.add("NONEMPTY_ARRAY_REQUIRED", location)
    valid = []
    for index, item in enumerate(value):
        if _string(item, errors, f"{location}[{index}]"):
            valid.append(item)
    if len(set(valid)) != len(valid):
        errors.add("DUPLICATE_ARRAY_VALUE", location)
    return valid


def _enum(value, choices, errors, location):
    return errors.check(isinstance(value, str) and value in choices,
                        "INVALID_ENUM", location)


def _hash(value, errors, location):
    return errors.check(isinstance(value, str) and HASH_RE.fullmatch(value) is not None,
                        "INVALID_SHA256", location)


def _version(value, errors, location):
    return errors.check(isinstance(value, str) and VERSION_RE.fullmatch(value) is not None,
                        "INVALID_DOCUMENT_VERSION", location)


def _timestamp(value, errors, location):
    valid = isinstance(value, str) and UTC_RE.fullmatch(value) is not None
    if valid:
        try:
            parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
            valid = parsed.utcoffset() == dt.timedelta(0)
        except ValueError:
            valid = False
    return errors.check(valid, "INVALID_UTC_TIMESTAMP", location)


def _anchor(value, errors, location):
    valid = (isinstance(value, str) and len(value) > 1 and value.startswith("#")
             and "#" not in value[1:] and not any(char.isspace() for char in value)
             and not any(ord(char) < 32 for char in value))
    return errors.check(valid, "INVALID_ANCHOR", location)


def _url_version(value, errors, location):
    """Return latest or the numeric path version, without fetching a URL."""
    if not _string(value, errors, location):
        return None
    try:
        parsed = urlsplit(value)
        valid = (parsed.scheme == "https" and parsed.hostname == "techdocs.zebra.com"
                 and parsed.username is None and parsed.password is None
                 and parsed.port in (None, 443) and not parsed.query
                 and not parsed.fragment and "\\" not in value
                 and not any(char.isspace() or ord(char) < 32 for char in value))
        path = unquote(parsed.path)
        valid = valid and not any(part in (".", "..") for part in path.split("/"))
        match = re.match(r"^/datawedge/(latest|[0-9]+(?:-[0-9]+)+)/", parsed.path)
        valid = valid and match is not None
    except (ValueError, TypeError):
        valid = False
        match = None
    if not errors.check(valid, "INVALID_OFFICIAL_URL", location):
        return None
    version = match.group(1)
    return version if version == "latest" else version.replace("-", ".")


def _read_file(path, errors, location):
    """Read a regular file without following a final-component symbolic link."""
    descriptor = None
    try:
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
        descriptor = os.open(path, flags)
        if not stat.S_ISREG(os.fstat(descriptor).st_mode):
            errors.add("REGULAR_FILE_REQUIRED", location)
            return None
        with os.fdopen(descriptor, "rb") as handle:
            descriptor = None
            return handle.read()
    except OSError:
        errors.add("FILE_READ_FAILED", location)
        return None
    finally:
        if descriptor is not None:
            os.close(descriptor)


def _json_bytes(data, errors, location):
    if data is None:
        return False, None
    try:
        return True, _loads(data.decode("utf-8"))
    except StrictJSONError as exc:
        errors.add(exc.args[0], location)
    except (UnicodeDecodeError, ValueError, RecursionError):
        errors.add("INVALID_JSON_OR_UTF8", location)
    return False, None


def _inventory(root, errors, require_release_files):
    evidence = root / "evidence"
    regular = set()
    ignored_runtime_files = 0
    if evidence.is_symlink() or not evidence.is_dir():
        errors.add("EVIDENCE_DIRECTORY_REQUIRED", "evidence")
        return regular, ignored_runtime_files, []
    allowed_dirs = {"evidence", "evidence/corpus", "evidence/tests"}
    try:
        for current, directories, filenames in os.walk(evidence, followlinks=False):
            current_path = Path(current)
            parts = current_path.relative_to(root).parts
            in_cache = "__pycache__" in parts
            for dirname in list(directories):
                directory = current_path / dirname
                if directory.is_symlink():
                    errors.add("SYMLINK_DIRECTORY_FORBIDDEN", "public_inventory")
                    directories.remove(dirname)
                elif dirname != "__pycache__" and not in_cache:
                    relative = directory.relative_to(root).as_posix()
                    if relative not in allowed_dirs:
                        errors.add("UNEXPECTED_DIRECTORY", "public_inventory")
            for filename in filenames:
                path = current_path / filename
                mode = path.lstat().st_mode
                if stat.S_ISLNK(mode):
                    errors.add("SYMLINK_FILE_FORBIDDEN", "public_inventory")
                elif not stat.S_ISREG(mode):
                    errors.add("REGULAR_FILE_REQUIRED", "public_inventory")
                elif in_cache:
                    ignored_runtime_files += 1
                else:
                    relative = path.relative_to(root).as_posix()
                    if relative not in PUBLIC_FILES:
                        errors.add("UNEXPECTED_PUBLIC_FILE", "public_inventory")
                    else:
                        regular.add(relative)
    except OSError:
        errors.add("INVENTORY_READ_FAILED", "public_inventory")
    deferred = []
    for path in PUBLIC_FILES:
        if path not in regular:
            if path in DEFERRED_FILES and not require_release_files:
                deferred.append(path)
            else:
                errors.add("MISSING_PUBLIC_FILE", path)
    return regular, ignored_runtime_files, deferred


def _sources(document, errors):
    registry = {}
    if not _object(document, {"schema_version", "sources"}, errors, "sources"):
        return registry, []
    _enum(document["schema_version"], {"1.0"}, errors, "sources.schema_version")
    records = document["sources"]
    if not isinstance(records, list):
        errors.add("ARRAY_REQUIRED", "sources.sources")
        return registry, []
    for index, source in enumerate(records):
        location = f"sources.sources[{index}]"
        if not _object(source, SOURCE_FIELDS, errors, location):
            continue
        if _string(source["source_id"], errors, location + ".source_id"):
            if source["source_id"] in registry:
                errors.add("DUPLICATE_SOURCE_ID", location + ".source_id")
            registry[source["source_id"]] = source
        _string(source["title"], errors, location + ".title")
        _string(source["applicability"], errors, location + ".applicability")
        _string_array(source["qualifications"], errors, location + ".qualifications")
        _version(source["document_version"], errors, location + ".document_version")
        _enum(source["version_url_kind"], {"NUMERIC", "MUTABLE_LATEST"}, errors,
              location + ".version_url_kind")
        for field in ("url", "retrieved_url"):
            path_version = _url_version(source[field], errors, location + "." + field)
            if path_version is None:
                continue
            if path_version != "latest":
                errors.check(path_version == source["document_version"],
                             "VERSION_URL_MISMATCH", location + "." + field)
            if source["version_url_kind"] == "NUMERIC":
                errors.check(path_version != "latest", "URL_KIND_MISMATCH", location + "." + field)
            elif field == "url" and source["version_url_kind"] == "MUTABLE_LATEST":
                errors.check(path_version == "latest", "URL_KIND_MISMATCH", location + ".url")
        _timestamp(source["observed_at"], errors, location + ".observed_at")
        publication = source["publication_date"]
        if publication is None:
            _enum(source["publication_date_status"], {"NOT_IDENTIFIED"}, errors,
                  location + ".publication_date_status")
        else:
            valid_date = isinstance(publication, str) and DATE_RE.fullmatch(publication) is not None
            if valid_date:
                try:
                    dt.date.fromisoformat(publication)
                except ValueError:
                    valid_date = False
            errors.check(valid_date, "INVALID_PUBLICATION_DATE", location + ".publication_date")
            _enum(source["publication_date_status"], {"IDENTIFIED"}, errors,
                  location + ".publication_date_status")
        _enum(source["access_status"], {"READ"}, errors, location + ".access_status")
        response = source["response"]
        response_location = location + ".response"
        if _object(response, RESPONSE_FIELDS, errors, response_location):
            errors.check(type(response["http_status"]) is int and response["http_status"] == 200,
                         "HTTP_200_REQUIRED", response_location + ".http_status")
            _string(response["content_type"], errors, response_location + ".content_type")
            _enum(response["hash_scope"], {"HTTP_RESPONSE_BODY_BYTES"}, errors,
                  response_location + ".hash_scope")
            body_hash, byte_count = response["content_sha256"], response["bytes"]
            if body_hash is None and byte_count is None:
                _string(response["null_reason"], errors, response_location + ".null_reason")
            else:
                errors.check(body_hash is not None and byte_count is not None,
                             "RESPONSE_HASH_BYTES_PAIR_REQUIRED", response_location)
                _hash(body_hash, errors, response_location + ".content_sha256")
                errors.check(type(byte_count) is int and byte_count > 0,
                             "POSITIVE_BYTE_COUNT_REQUIRED", response_location + ".bytes")
                errors.check(response["null_reason"] is None,
                             "NULL_REASON_MUST_BE_NULL", response_location + ".null_reason")
        excerpts = source["excerpts"]
        if not isinstance(excerpts, list) or not excerpts:
            errors.add("NONEMPTY_ARRAY_REQUIRED", location + ".excerpts")
        else:
            seen_excerpts = set()
            for excerpt_index, excerpt in enumerate(excerpts):
                excerpt_location = f"{location}.excerpts[{excerpt_index}]"
                if not _object(excerpt, EXCERPT_FIELDS, errors, excerpt_location):
                    continue
                _anchor(excerpt["anchor"], errors, excerpt_location + ".anchor")
                valid_text = _string(excerpt["text"], errors, excerpt_location + ".text")
                _hash(excerpt["content_sha256"], errors, excerpt_location + ".content_sha256")
                if valid_text:
                    actual_hash = hashlib.sha256(excerpt["text"].encode("utf-8")).hexdigest()
                    errors.check(actual_hash == excerpt["content_sha256"],
                                 "EXCERPT_HASH_MISMATCH", excerpt_location)
                fingerprint = json.dumps(excerpt, sort_keys=True, ensure_ascii=True)
                errors.check(fingerprint not in seen_excerpts, "DUPLICATE_ARRAY_VALUE", excerpt_location)
                seen_excerpts.add(fingerprint)
    return registry, records


def _claims(document, source_registry, errors):
    registry = {}
    if not _object(document, {"schema_version", "claims"}, errors, "claims"):
        return registry, []
    _enum(document["schema_version"], {"1.0"}, errors, "claims.schema_version")
    records = document["claims"]
    if not isinstance(records, list):
        errors.add("ARRAY_REQUIRED", "claims.claims")
        return registry, []
    for index, claim in enumerate(records):
        location = f"claims.claims[{index}]"
        if not _object(claim, CLAIM_FIELDS, errors, location):
            continue
        if _string(claim["claim_id"], errors, location + ".claim_id"):
            if claim["claim_id"] in registry:
                errors.add("DUPLICATE_CLAIM_ID", location + ".claim_id")
            registry[claim["claim_id"]] = claim
        _string(claim["statement"], errors, location + ".statement")
        _enum(claim["basis"], {"DOCUMENTED", "INFERRED"}, errors, location + ".basis")
        versions = _string_array(claim["documented_versions"], errors, location + ".documented_versions")
        for version_index, version in enumerate(versions):
            _version(version, errors, f"{location}.documented_versions[{version_index}]")
        _string(claim["applicability"], errors, location + ".applicability")
        _string_array(claim["qualifications"], errors, location + ".qualifications")
        premises = _string_array(claim["premise_claim_ids"], errors,
                                 location + ".premise_claim_ids", nonempty=False)
        if claim["basis"] == "DOCUMENTED":
            errors.check(claim["premise_claim_ids"] == [], "DOCUMENTED_PREMISES_MUST_BE_EMPTY", location)
            errors.check(claim["reasoning"] is None, "DOCUMENTED_REASONING_MUST_BE_NULL", location)
        elif claim["basis"] == "INFERRED":
            errors.check(bool(premises), "INFERRED_PREMISES_REQUIRED", location)
            _string(claim["reasoning"], errors, location + ".reasoning")
        _enum(claim["review_status"], {"PENDING", "INDEPENDENT_SOURCE_REVIEWED"}, errors,
              location + ".review_status")
        references = claim["source_refs"]
        referenced_versions = set()
        if not isinstance(references, list) or not references:
            errors.add("NONEMPTY_ARRAY_REQUIRED", location + ".source_refs")
        else:
            seen_refs = set()
            for ref_index, reference in enumerate(references):
                ref_location = f"{location}.source_refs[{ref_index}]"
                if not _object(reference, REF_FIELDS, errors, ref_location):
                    continue
                id_valid = _string(reference["source_id"], errors, ref_location + ".source_id")
                anchor_valid = _anchor(reference["anchor"], errors, ref_location + ".anchor")
                if id_valid:
                    source = source_registry.get(reference["source_id"])
                    if source is None:
                        errors.add("SOURCE_REFERENCE_UNRESOLVED", ref_location)
                    elif isinstance(source.get("document_version"), str):
                        referenced_versions.add(source["document_version"])
                if id_valid and anchor_valid:
                    pair = (reference["source_id"], reference["anchor"])
                    errors.check(pair not in seen_refs, "DUPLICATE_ARRAY_VALUE", ref_location)
                    seen_refs.add(pair)
        errors.check(set(versions) <= referenced_versions, "CLAIM_VERSION_UNSUPPORTED", location)
    graph = {}
    for index, claim in enumerate(records):
        if not isinstance(claim, dict) or not isinstance(claim.get("claim_id"), str):
            continue
        claim_id = claim["claim_id"]
        premises = claim.get("premise_claim_ids")
        if claim_id not in registry or not isinstance(premises, list):
            continue
        valid_premises = []
        for premise in premises:
            if not isinstance(premise, str):
                continue
            if premise not in registry:
                errors.add("PREMISE_REFERENCE_UNRESOLVED", f"claims.claims[{index}].premise_claim_ids")
            else:
                valid_premises.append(premise)
            errors.check(premise != claim_id, "SELF_PREMISE_FORBIDDEN",
                         f"claims.claims[{index}].premise_claim_ids")
        graph[claim_id] = set(valid_premises)
    # Remove leaves iteratively: avoid recursion depth being a source of false passes.
    pending = {claim_id: set(premises) for claim_id, premises in graph.items()}
    ready = [claim_id for claim_id, premises in pending.items() if not premises]
    while ready:
        finished = set(ready)
        for claim_id in finished:
            pending.pop(claim_id, None)
        for premises in pending.values():
            premises.difference_update(finished)
        ready = [claim_id for claim_id, premises in pending.items() if not premises]
    if pending:
        errors.add("PREMISE_CYCLE", "claims.claims")
    return registry, records


def render_claim(claim):
    """Exact corpus text syntax; no trailing newline. Input must be a valid claim."""
    lines = [claim["statement"], "Evidence basis: " + claim["basis"],
             "Documented versions: " + ", ".join(claim["documented_versions"]),
             "Applicability: " + claim["applicability"]]
    lines.extend("Qualification: " + item for item in claim["qualifications"])
    if claim["basis"] == "INFERRED":
        lines.extend(("Premise claims: " + ", ".join(claim["premise_claim_ids"]),
                      "Reasoning: " + claim["reasoning"]))
    return "\n".join(lines)


def expected_corpus(claims, sources):
    """Return corpus rows from valid registry envelopes or valid record lists."""
    claim_records = claims["claims"] if isinstance(claims, dict) else claims
    source_records = sources["sources"] if isinstance(sources, dict) else sources
    registry = {source["source_id"]: source for source in source_records}
    rows = []
    for claim in claim_records:
        row = {key: copy.deepcopy(claim[key]) for key in CLAIM_FIELDS}
        row["chunk_id"] = "CORPUS-" + claim["claim_id"]
        row["text"] = render_claim(claim)
        row["citations"] = []
        for reference in claim["source_refs"]:
            source = registry[reference["source_id"]]
            row["citations"].append({
                "source_id": source["source_id"],
                "url": source["url"] + reference["anchor"],
                "document_version": source["document_version"],
                "observed_at": source["observed_at"],
                "content_sha256": source["response"]["content_sha256"],
            })
        rows.append(row)
    return rows


def _corpus(data, expected, errors):
    if data is None:
        return
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        errors.add("INVALID_JSON_OR_UTF8", "corpus")
        return
    lines = text.split("\n") if text else []
    if lines and lines[-1] == "":
        lines.pop()
    if expected is not None:
        errors.check(len(lines) == len(expected), "CORPUS_ROW_COUNT_MISMATCH", "corpus")
    for index, line in enumerate(lines):
        location = f"corpus[{index}]"
        if not line.strip():
            errors.add("CORPUS_BLANK_LINE", location)
            continue
        ok, row = _json_bytes(line.encode("utf-8"), errors, location)
        if not ok or not _object(row, CORPUS_FIELDS, errors, location):
            continue
        citations = row["citations"]
        if not isinstance(citations, list):
            errors.add("ARRAY_REQUIRED", location + ".citations")
        else:
            for citation_index, citation in enumerate(citations):
                _object(citation, CITATION_FIELDS, errors, f"{location}.citations[{citation_index}]")
        if expected is None or index >= len(expected):
            continue
        desired = expected[index]
        errors.check(all(row[key] == desired[key] for key in CLAIM_FIELDS),
                     "CORPUS_CLAIM_FIELDS_MISMATCH", location)
        errors.check(row["chunk_id"] == desired["chunk_id"], "CORPUS_CHUNK_ID_MISMATCH", location)
        errors.check(row["text"] == desired["text"], "CORPUS_TEXT_MISMATCH", location)
        errors.check(row["citations"] == desired["citations"], "CORPUS_CITATIONS_MISMATCH", location)


def validate(root, require_release_files=False):
    """Return a redacted structural report. Missing release records may be deferred.

    With require_release_files=True all 11 public files must exist. HTML anchor
    existence, semantic support, and HTTP-body authenticity require separate review.
    """
    errors = _Errors()
    checks = []
    corpus_data = None
    deferred = []
    ignored = 0
    source_records, claim_records = [], []
    try:
        root = Path(root).resolve()
        before = errors.total
        regular, ignored, deferred = _inventory(root, errors, require_release_files)
        checks.append({"check_id": "PUBLIC_PATH_ALLOWLIST", "status": "PASS" if errors.total == before else "FAIL"})
        blobs = {}
        for path in PUBLIC_FILES:
            if path in regular:
                blobs[path] = _read_file(root / path, errors, path)
                errors.check(bool(blobs[path]) or path.endswith(".jsonl"), "EMPTY_PUBLIC_FILE", path)
        before = errors.total
        ok, source_document = _json_bytes(blobs.get("evidence/sources.json"), errors, "sources")
        source_registry, source_records = _sources(source_document, errors) if ok else ({}, [])
        sources_valid = ok and errors.total == before
        checks.append({"check_id": "SOURCE_REGISTRY_STRUCTURE", "status": "PASS" if sources_valid else "FAIL"})
        before = errors.total
        ok, claim_document = _json_bytes(blobs.get("evidence/claims.json"), errors, "claims")
        _, claim_records = _claims(claim_document, source_registry, errors) if ok else ({}, [])
        claims_valid = ok and errors.total == before
        checks.append({"check_id": "CLAIM_REGISTRY_STRUCTURE", "status": "PASS" if claims_valid else "FAIL"})
        before = errors.total
        corpus_data = blobs.get("evidence/corpus/official-context.jsonl")
        expected = expected_corpus(claim_records, source_records) if sources_valid and claims_valid else None
        _corpus(corpus_data, expected, errors)
        corpus_valid = corpus_data is not None and expected is not None and errors.total == before
        checks.append({"check_id": "EXACT_CORPUS_PROJECTION", "status": "PASS" if corpus_valid else "FAIL"})
        # Release record schemas are deliberately separate from the source/claim
        # format. Validate their JSON encoding, duplicate keys, and finite numbers.
        before = errors.total
        for path in ("evidence/tests/results.json", "evidence/tests/source-review.json"):
            if path in blobs:
                ok, record = _json_bytes(blobs[path], errors, path)
                if ok and not isinstance(record, dict):
                    errors.add("OBJECT_REQUIRED", path)
        checks.append({"check_id": "RELEASE_RECORD_JSON_INTEGRITY", "status": "PASS" if errors.total == before else "FAIL"})
    except Exception:
        # A malformed value must not escape through an exception traceback.
        # This fixed failure is visible and fails closed, rather than claiming pass.
        errors.add("INTERNAL_VALIDATOR_ERROR", "validator")
    return {
        "schema_version": "1.0",
        "scope": "PUBLIC_ARTIFACT_STRUCTURE_ONLY",
        "status": "PASS" if errors.total == 0 and all(item["status"] == "PASS" for item in checks) else "FAIL",
        "checks": checks,
        "errors": errors.items,
        "error_count": errors.total,
        "omitted_error_count": errors.total - len(errors.items),
        "source_count": len(source_records),
        "claim_count": len(claim_records),
        "corpus_sha256": hashlib.sha256(corpus_data).hexdigest() if corpus_data is not None else None,
        "deferred_release_files": deferred,
        "ignored_runtime_file_count": ignored,
        "runtime_files_must_not_be_published": True,
        "limitations": [
            "Structural checks do not establish technical correctness or source support.",
            "HTML heading existence and excerpt occurrence require the separate source review.",
            "HTTP response-body hashes are checked for format and propagation, not re-fetched.",
            "Publication inventory and release-record content require separate acceptance.",
            "No model, device, expert, customer, CI, or main-branch integration result is implied.",
        ],
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=".", help="Project root containing evidence/")
    parser.add_argument("--require-release-files", action="store_true",
                        help="Require the test result, validation log and source review files")
    arguments = parser.parse_args(argv)
    report = validate(arguments.root, require_release_files=arguments.require_release_files)
    print(json.dumps(report, ensure_ascii=True, indent=2))
    return 0 if report["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
