#!/usr/bin/env python3
"""Validate a 07-intake-v1 bundle locally, without judging or changing records."""
from __future__ import annotations

import argparse
from datetime import datetime
import hashlib
import json
import math
import os
from pathlib import Path
import re
import stat
from urllib.parse import urlsplit


MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_TOTAL_BYTES = 128 * 1024 * 1024
MAX_NUMBER_CHARS = 256
DIMENSIONS = (
    "technical_correctness", "citation_support", "version_fit",
    "clarification", "uncertainty",
)
REFERENCE_DIMENSIONS = DIMENSIONS[:3]
ROLE_FIELDS = (
    "case_set_path", "runs_path", "evidence_path", "reviews_path",
    "review_notes_path", "run_audits_path",
)
MANIFEST_FIELDS = (
    "format_version", "dataset_role", *ROLE_FIELDS, "case_set_sha256",
    "files", "baseline_freeze", "rubric_sha256",
)
CASE_FIELDS = (
    "case_id", "kind", "question", "source_url", "source_observed_at",
    "question_version_context", "verification_status", "partition", "missing_facts",
)
EVIDENCE_FIELDS = (
    "evidence_id", "case_id", "url", "document_version", "observed_at",
    "content_sha256", "supported_claims", "applicability", "uncertainty",
)
RUN_FIELDS = (
    "run_id", "case_set_sha256", "case_id", "condition", "model_display_name",
    "model_exact_version", "started_at", "settings", "input", "output",
    "tool_access", "status", "latency_ms", "cost",
)
REVIEW_FIELDS = (
    "run_id", "reviewer", *DIMENSIONS, "critical_error", "rationale", "expert_status",
)
AUDIT_FIELDS = (
    "run_id", "record_status", "record_note", "question_sha256", "input_mode",
    "output_mode", "input_path", "output_path", "tool_trace_path", "protocol_status",
    "protocol_note", "exposure_status", "exposure_note", "retrieval_status",
    "retrieval_path", "reference_status", "reference_path", "evidence_paths",
)
NOTES_FIELDS = (
    "run_id", "reviewer", "reviewed_at", "first_review_receipt_path", "dimensions",
    "critical_error_note", "blind_status", "blind_limitations", "expert_attestation_path",
)
RECEIPT_FIELDS = (
    "run_id", "reviewer", "reviewed_at", "rubric_sha256", "review_sha256",
    "notes_sha256", "unblinded_at", "custody_note",
)
ATTESTATION_FIELDS = (
    "run_id", "reviewer", "reviewer_role", "reviewed_at", "decision", "scope",
)


class ValidationError(Exception):
    """An invalid or unreadable bundle, with an optional package-relative path."""

    def __init__(self, message: str, path: str | None = None):
        self.message = message
        self.path = path
        super().__init__(message)


def _require(condition, message, path=None):
    if not condition:
        raise ValidationError(message, path)


def _object(value, label, path, fields=None):
    _require(type(value) is dict, f"{label} must be an object", path)
    if fields is not None:
        _require(set(value) == set(fields), f"{label} has missing or unexpected fields", path)


def _text(value, label, path, allow_empty=False):
    _require(type(value) is str, f"{label} must be a string", path)
    if not allow_empty:
        _require(bool(value.strip()), f"{label} must contain non-whitespace text", path)


def _enum(value, allowed, label, path):
    _require(type(value) is str and value in allowed, f"invalid {label}", path)


def _hash(value, label, path):
    _require(type(value) is str and re.fullmatch(r"[0-9a-f]{64}", value) is not None,
             f"{label} must be a lowercase SHA-256 digest", path)


def _strings(value, label, path, unique=False):
    _require(type(value) is list, f"{label} must be an array", path)
    for item in value:
        _text(item, label + " item", path)
    if unique:
        _require(len(value) == len(set(value)), f"{label} contains duplicate values", path)


def _timestamp(value, label, path):
    _text(value, label, path)
    try:
        # fromisoformat supplies calendar/offset checks; T marks a timestamp.
        _require("T" in value, f"{label} must be an ISO-8601 timestamp", path)
        parsed = datetime.fromisoformat(value[:-1] + "+00:00" if value.endswith("Z") else value)
        _require(parsed.tzinfo is not None and parsed.utcoffset() is not None,
                 f"{label} needs an explicit UTC offset or Z", path)
        return parsed
    except (ValueError, OverflowError) as exc:
        raise ValidationError(f"invalid {label}: {exc}", path) from None


def _url(value, label, path):
    _text(value, label, path)
    try:
        parsed = urlsplit(value)
        _require(parsed.scheme in ("http", "https") and bool(parsed.hostname)
                 and not any(c.isspace() or ord(c) < 32 for c in value),
                 f"{label} must be an HTTP(S) URL with a hostname", path)
    except ValueError as exc:
        raise ValidationError(f"invalid {label}: {exc}", path) from None


def _relative_path(value, label, path=None):
    _require(type(value) is str and bool(value), f"{label} must be a relative path", path)
    _require(not any(c in value for c in ("\\", ":", "\0"))
             and all(part not in ("", ".", "..") for part in value.split("/")),
             f"{label} has a forbidden path component", path)
    return value


def _digest(raw):
    return hashlib.sha256(raw).hexdigest()


def _canonical_digest(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True,
                     separators=(",", ":"), allow_nan=False).encode("utf-8")
    return _digest(raw)


def _decode(raw, path):
    try:
        return raw.decode("utf-8", "strict")
    except UnicodeError as exc:
        raise ValidationError(f"invalid UTF-8: {exc}", path) from None


def _json(raw, path):
    def pairs(items):
        result = {}
        for key, value in items:
            _require(key not in result, "duplicate JSON object key", path)
            result[key] = value
        return result

    def number(token, conversion):
        _require(token.isascii() and len(token) <= MAX_NUMBER_CHARS,
                 "JSON number token exceeds 256 ASCII characters", path)
        value = conversion(token)
        _require(type(value) is not float or math.isfinite(value),
                 "JSON number is not finite", path)
        return value

    def constant(_):
        raise ValidationError("nonfinite JSON constant", path)

    try:
        value = json.loads(_decode(raw, path), object_pairs_hook=pairs,
                           parse_int=lambda x: number(x, int),
                           parse_float=lambda x: number(x, float), parse_constant=constant)
        pending = [value]
        while pending:
            item = pending.pop()
            if type(item) is str:
                _require(not any(0xD800 <= ord(c) <= 0xDFFF for c in item),
                         "unpaired Unicode surrogate in parsed JSON", path)
            elif type(item) is dict:
                pending.extend(item.keys())
                pending.extend(item.values())
            elif type(item) is list:
                pending.extend(item)
        return value
    except (ValueError, RecursionError, OverflowError) as exc:
        raise ValidationError(f"invalid JSON: {exc}", path) from None


def _bounded_read(file_path, label, limit):
    """One bounded byte read; stat/open failures are rejected inputs."""
    try:
        info = file_path.lstat()
        _require(stat.S_ISREG(info.st_mode), "expected a regular nonsymlink file", label)
        _require(info.st_size <= limit, "file or aggregate byte limit exceeded", label)
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
        descriptor = os.open(file_path, flags)
        with os.fdopen(descriptor, "rb") as stream:
            _require(stat.S_ISREG(os.fstat(stream.fileno()).st_mode),
                     "expected a regular file", label)
            raw = stream.read(limit + 1)
        _require(len(raw) <= limit, "file or aggregate byte limit exceeded", label)
        return raw
    except OSError as exc:
        raise ValidationError(f"file access failed: {exc.strerror or exc}", label) from None


class _Snapshot:
    def __init__(self, root, file_hashes):
        self.data = {}
        self.parsed = {}
        folded = {"intake.json": "intake.json"}
        for relative, digest in file_hashes.items():
            _relative_path(relative, "listed path", "intake.json")
            _require(relative != "intake.json", "files must exclude intake.json", "intake.json")
            _hash(digest, "listed file hash", "intake.json")
            components = relative.split("/")
            for end in range(1, len(components) + 1):
                prefix = "/".join(components[:end])
                previous = folded.setdefault(prefix.casefold(), prefix)
                _require(previous == prefix, "case-fold path collision", "intake.json")
        total = 0
        for relative, digest in file_hashes.items():
            current = root
            components = relative.split("/")
            for component in components[:-1]:
                current = current / component
                try:
                    mode = current.lstat().st_mode
                except OSError as exc:
                    raise ValidationError(f"file access failed: {exc.strerror or exc}", relative) from None
                _require(stat.S_ISDIR(mode), "path component must be a nonsymlink directory", relative)
            raw = _bounded_read(current / components[-1], relative,
                                min(MAX_FILE_BYTES, MAX_TOTAL_BYTES - total))
            total += len(raw)
            _require(_digest(raw) == digest, "listed raw-byte SHA-256 mismatch", relative)
            self.data[relative] = raw

    def path(self, value, label, source_path, optional=False, nonempty=False):
        if optional and value is None:
            return None
        relative = _relative_path(value, label, source_path)
        _require(relative in self.data, f"{label} is not listed", source_path)
        if nonempty:
            _require(bool(self.data[relative]), f"{label} artifact must be nonempty", relative)
        return relative

    def json(self, relative):
        if relative not in self.parsed:
            self.parsed[relative] = _json(self.data[relative], relative)
        return self.parsed[relative]

    def ledger(self, relative):
        raw = self.data[relative]
        if not raw:
            return []
        # Split on LF only: Unicode line separators inside JSON strings are data.
        lines = _decode(raw, relative).split("\n")
        if lines[-1] == "":
            lines.pop()
        rows = []
        for number, line in enumerate(lines, 1):
            _require(bool(line.strip()), f"blank JSONL line {number}", relative)
            row = _json(line.encode("utf-8"), relative)
            _object(row, f"JSONL line {number}", relative)
            rows.append(row)
        return rows


def _unique(rows, fields, path):
    indexed = {}
    for row in rows:
        identity = tuple(row[field] for field in fields)
        _require(identity not in indexed, "duplicate row identity", path)
        indexed[identity] = row
    return indexed


def _case(row, role, path):
    _object(row, "case", path, CASE_FIELDS)
    for key in ("case_id", "question"):
        _text(row[key], key, path)
    _enum(row["kind"], ("forum_real", "official_faq_dev", "synthetic_fixture"), "case kind", path)
    _enum(row["verification_status"], ("VERIFIED", "PENDING", "BLOCKED"), "verification status", path)
    _enum(row["partition"], ("development", "pilot_holdout"), "case partition", path)
    _object(row["question_version_context"], "question_version_context", path)
    _strings(row["missing_facts"], "missing_facts", path)
    _require((row["source_url"] is None) == (row["source_observed_at"] is None),
             "source URL and observation time must be null together", path)
    if row["source_url"] is not None:
        _url(row["source_url"], "source_url", path)
        _timestamp(row["source_observed_at"], "source_observed_at", path)
    if role == "pilot":
        _require(row["kind"] == "forum_real" and row["verification_status"] == "VERIFIED"
                 and row["source_url"] is not None,
                 "pilot requires verified real forum cases with original partition and source context", path)
    else:
        _require(row["kind"] == "synthetic_fixture" and row["partition"] == "development",
                 "fixture requires synthetic development cases", path)


def _evidence(row, cases, path):
    _object(row, "evidence", path, EVIDENCE_FIELDS)
    for key in ("evidence_id", "case_id", "document_version", "applicability"):
        _text(row[key], key, path)
    _require((row["case_id"],) in cases, "evidence references an unknown case", path)
    _url(row["url"], "evidence URL", path)
    _timestamp(row["observed_at"], "evidence observation time", path)
    if row["content_sha256"] is not None:
        _hash(row["content_sha256"], "evidence digest", path)
    for key in ("supported_claims", "uncertainty"):
        _strings(row[key], key, path)


def _run(row, cases, case_hash, path):
    _object(row, "run", path, RUN_FIELDS)
    for key in ("run_id", "case_id", "model_display_name", "tool_access"):
        _text(row[key], key, path)
    _require((row["case_id"],) in cases, "run references an unknown case", path)
    _hash(row["case_set_sha256"], "run case-set hash", path)
    _require(row["case_set_sha256"] == case_hash, "run case-set hash mismatch", path)
    _enum(row["condition"], ("A_question_only", "B_given_evidence", "C_retrieval"), "condition", path)
    _enum(row["status"], ("PASS", "FAIL", "NOT_RUN", "BLOCKED"), "run status", path)
    if row["model_exact_version"] is not None:
        _text(row["model_exact_version"], "model_exact_version", path)
    _timestamp(row["started_at"], "started_at", path)
    _object(row["settings"], "settings", path)
    for key in ("input", "output"):
        _text(row[key], key, path, allow_empty=True)
    for key in ("latency_ms", "cost"):
        value = row[key]
        if value is not None:
            _require(type(value) in (int, float) and value >= 0
                     and (type(value) is int or math.isfinite(value)),
                     f"{key} must be a finite nonnegative number or null", path)


def _review(row, runs, path):
    _object(row, "review", path, REVIEW_FIELDS)
    for key in ("run_id", "reviewer", "rationale"):
        _text(row[key], key, path)
    _require((row["run_id"],) in runs, "review references an unknown run", path)
    _require(runs[(row["run_id"],)]["status"] in ("PASS", "FAIL"),
             "NOT_RUN/BLOCKED records cannot have reviews", path)
    for key in DIMENSIONS:
        value = row[key]
        _require((type(value) is int and value in (0, 1, 2))
                 or (type(value) is str and value == "UNSCORABLE"), f"invalid {key} score", path)
    _require(type(row["critical_error"]) is bool, "critical_error must be boolean", path)
    _enum(row["expert_status"], ("PENDING", "REVIEWED"), "expert_status", path)


def _audit(row, runs, cases, evidence, snapshot, path):
    _object(row, "run audit", path, AUDIT_FIELDS)
    _text(row["run_id"], "run_id", path)
    _require((row["run_id"],) in runs, "audit references an unknown run", path)
    run = runs[(row["run_id"],)]
    _require(run["status"] in ("PASS", "FAIL"), "only PASS/FAIL runs may have audits", path)
    _enum(row["record_status"], ("COMPLETE", "INCOMPLETE"), "record_status", path)
    for key in ("record_note", "protocol_note", "exposure_note"):
        _text(row[key], key, path)
    _hash(row["question_sha256"], "question_sha256", path)
    _require(row["question_sha256"] == _digest(cases[(run["case_id"],)]["question"].encode("utf-8")),
             "audit frozen-question hash mismatch", path)
    for name in ("input", "output"):
        artifact = snapshot.path(row[name + "_path"], name + "_path", path, optional=True)
        mode = row[name + "_mode"]
        if artifact is None:
            _require(mode is None and run[name] == "", "missing capture needs null mode and empty shared text", path)
        else:
            _enum(mode, ("INLINE", "FILE"), name + "_mode", path)
            expected = _decode(snapshot.data[artifact], artifact) if mode == "INLINE" else artifact
            _require(run[name] == expected, f"shared {name} does not match its artifact binding", path)
    snapshot.path(row["tool_trace_path"], "tool_trace_path", path, optional=True)
    if row["record_status"] == "COMPLETE":
        for name in ("input_path", "output_path", "tool_trace_path"):
            snapshot.path(row[name], name, path, nonempty=name != "output_path")
    _enum(row["protocol_status"], ("MATCHED", "DEVIATION", "UNKNOWN"), "protocol_status", path)
    _enum(row["exposure_status"], ("ISOLATED", "EXPOSED", "UNKNOWN"), "exposure_status", path)
    if row["protocol_status"] == "MATCHED":
        _require(row["record_status"] == "COMPLETE" and row["exposure_status"] == "ISOLATED",
                 "MATCHED requires COMPLETE records and ISOLATED protected-answer exposure", path)
    _enum(row["retrieval_status"], ("COMPLETE", "INCOMPLETE", "NOT_APPLICABLE"), "retrieval_status", path)
    snapshot.path(row["retrieval_path"], "retrieval_path", path, optional=True)
    if run["condition"] != "C_retrieval":
        _require(row["retrieval_status"] == "NOT_APPLICABLE" and row["retrieval_path"] is None,
                 "non-C runs require NOT_APPLICABLE retrieval with no capture path", path)
    else:
        _require(row["retrieval_status"] in ("COMPLETE", "INCOMPLETE"), "C requires a retrieval record state", path)
        if row["retrieval_status"] == "COMPLETE":
            snapshot.path(row["retrieval_path"], "retrieval_path", path, nonempty=True)
        if row["protocol_status"] == "MATCHED":
            _require(row["retrieval_status"] == "COMPLETE", "MATCHED C requires COMPLETE retrieval", path)
    _enum(row["reference_status"], ("READY", "PENDING", "CONFLICTED"), "reference_status", path)
    snapshot.path(row["reference_path"], "reference_path", path,
                  optional=row["reference_status"] != "READY", nonempty=row["reference_status"] == "READY")
    _object(row["evidence_paths"], "evidence_paths", path)
    for evidence_id, artifact in row["evidence_paths"].items():
        _text(evidence_id, "mapped evidence ID", path)
        _require((evidence_id,) in evidence, "mapped evidence ID is unknown", path)
        source = evidence[(evidence_id,)]
        _require(source["case_id"] == run["case_id"], "mapped evidence belongs to another case", path)
        _require(source["content_sha256"] is not None, "mapped evidence needs its source digest", path)
        artifact = snapshot.path(artifact, "evidence snapshot", path)
        _require(_digest(snapshot.data[artifact]) == source["content_sha256"], "evidence snapshot hash mismatch", artifact)


def _notes(row, reviews, audits, snapshot, rubric_hash, path):
    _object(row, "review notes", path, NOTES_FIELDS)
    for key in ("run_id", "reviewer", "critical_error_note", "blind_limitations"):
        _text(row[key], key, path)
    pair = (row["run_id"], row["reviewer"])
    _require(pair in reviews, "orphan review notes", path)
    review = reviews[pair]
    audit = audits[(row["run_id"],)]
    _require(audit["record_status"] == "COMPLETE", "INCOMPLETE records cannot have reviews", path)
    reviewed_at = _timestamp(row["reviewed_at"], "reviewed_at", path)
    _enum(row["blind_status"], ("BLINDED", "PARTIAL", "OPEN"), "blind_status", path)
    _object(row["dimensions"], "dimensions", path, DIMENSIONS)
    for name in DIMENSIONS:
        dimension = row["dimensions"][name]
        _object(dimension, name + " notes", path, ("reason", "evidence_ids", "artifact_paths"))
        _text(dimension["reason"], name + " reason", path)
        _strings(dimension["evidence_ids"], name + " evidence_ids", path, unique=True)
        _strings(dimension["artifact_paths"], name + " artifact_paths", path, unique=True)
        for evidence_id in dimension["evidence_ids"]:
            _require(evidence_id in audit["evidence_paths"], "note evidence is not mapped by this run", path)
        for artifact in dimension["artifact_paths"]:
            snapshot.path(artifact, "dimension artifact", path)
        _require(audit["output_path"] in dimension["artifact_paths"], "every dimension must cite the output artifact", path)
        if name in REFERENCE_DIMENSIONS and type(review[name]) is int:
            _require(audit["reference_status"] == "READY", "numeric technical/citation/version scores require READY reference", path)
            _require(audit["reference_path"] in dimension["artifact_paths"], "numeric score must cite the READY reference artifact", path)

    receipt_path = snapshot.path(row["first_review_receipt_path"], "first_review_receipt_path", path)
    receipt = snapshot.json(receipt_path)
    _object(receipt, "first-review receipt", receipt_path, RECEIPT_FIELDS)
    for key in ("run_id", "reviewer", "reviewed_at"):
        _require(receipt[key] == row[key], "receipt identity/time mismatch", receipt_path)
    for key in ("rubric_sha256", "review_sha256", "notes_sha256"):
        _hash(receipt[key], key, receipt_path)
    _require(receipt["rubric_sha256"] == rubric_hash, "receipt rubric hash mismatch", receipt_path)
    _require(receipt["review_sha256"] == _canonical_digest(review), "receipt first-review hash mismatch", receipt_path)
    _require(receipt["notes_sha256"] == _canonical_digest(row), "receipt first-notes hash mismatch", receipt_path)
    _text(receipt["custody_note"], "custody_note", receipt_path)
    if receipt["unblinded_at"] is not None:
        disclosed_at = _timestamp(receipt["unblinded_at"], "unblinded_at", receipt_path)
        if row["blind_status"] in ("BLINDED", "PARTIAL"):
            _require(disclosed_at > reviewed_at, "full disclosure must follow the frozen first review", receipt_path)
    if review["expert_status"] == "PENDING":
        _require(row["expert_attestation_path"] is None, "PENDING requires null expert attestation", path)
    else:
        attestation_path = snapshot.path(row["expert_attestation_path"], "expert_attestation_path", path)
        attestation = snapshot.json(attestation_path)
        _object(attestation, "expert attestation", attestation_path, ATTESTATION_FIELDS)
        for key in ("run_id", "reviewer"):
            _require(attestation[key] == row[key], "expert attestation identity mismatch", attestation_path)
        for key in ("reviewer_role", "scope"):
            _text(attestation[key], key, attestation_path)
        _timestamp(attestation["reviewed_at"], "expert reviewed_at", attestation_path)
        _enum(attestation["decision"], ("CONFIRMED", "REVISED"), "expert decision", attestation_path)


def _validate(bundle_dir):
    root = Path(bundle_dir)
    try:
        _require(stat.S_ISDIR(root.lstat().st_mode), "bundle root must be a nonsymlink directory")
    except OSError as exc:
        raise ValidationError(f"bundle access failed: {exc.strerror or exc}") from None
    manifest = _json(_bounded_read(root / "intake.json", "intake.json", MAX_FILE_BYTES), "intake.json")
    _object(manifest, "manifest", "intake.json", MANIFEST_FIELDS)
    _enum(manifest["format_version"], ("07-intake-v1",), "format_version", "intake.json")
    _enum(manifest["dataset_role"], ("pilot", "fixture"), "dataset_role", "intake.json")
    _object(manifest["files"], "files", "intake.json")
    _hash(manifest["case_set_sha256"], "case_set_sha256", "intake.json")
    _hash(manifest["rubric_sha256"], "rubric_sha256", "intake.json")
    roles = [manifest[key] for key in ROLE_FIELDS]
    for role in roles:
        _relative_path(role, "JSONL role path", "intake.json")
        _require(role in manifest["files"], "JSONL role path is not listed", "intake.json")
    _require(len(set(roles)) == len(roles), "JSONL role paths must be distinct", "intake.json")
    _require(manifest["files"][manifest["case_set_path"]] == manifest["case_set_sha256"],
             "case-set hash must equal its listed file hash", "intake.json")
    rubric = _bounded_read(Path(__file__).with_name("rubric.md"), None, MAX_FILE_BYTES)
    _require(_digest(rubric) == manifest["rubric_sha256"], "installed rubric hash mismatch", "intake.json")
    snapshot = _Snapshot(root, manifest["files"])
    freeze = manifest["baseline_freeze"]
    _object(freeze, "baseline_freeze", "intake.json", ("status", "artifact_path"))
    _enum(freeze["status"], ("PENDING", "FROZEN"), "baseline freeze status", "intake.json")
    if freeze["status"] == "PENDING":
        _require(freeze["artifact_path"] is None, "PENDING freeze requires null artifact", "intake.json")
    else:
        snapshot.path(freeze["artifact_path"], "freeze artifact", "intake.json", nonempty=True)
    ledgers = {key: snapshot.ledger(manifest[key]) for key in ROLE_FIELDS}
    case_rows, run_rows, evidence_rows, review_rows, notes_rows, audit_rows = [ledgers[key] for key in ROLE_FIELDS]
    for row in case_rows:
        _case(row, manifest["dataset_role"], manifest["case_set_path"])
    cases = _unique(case_rows, ("case_id",), manifest["case_set_path"])
    for row in evidence_rows:
        _evidence(row, cases, manifest["evidence_path"])
    evidence = _unique(evidence_rows, ("evidence_id",), manifest["evidence_path"])
    for row in run_rows:
        _run(row, cases, manifest["case_set_sha256"], manifest["runs_path"])
    runs = _unique(run_rows, ("run_id",), manifest["runs_path"])
    for row in audit_rows:
        _audit(row, runs, cases, evidence, snapshot, manifest["run_audits_path"])
    audits = _unique(audit_rows, ("run_id",), manifest["run_audits_path"])
    invocations = {key for key, run in runs.items() if run["status"] in ("PASS", "FAIL")}
    _require(set(audits) == invocations, "exactly one audit is required for each PASS/FAIL run", manifest["run_audits_path"])
    if review_rows:
        _require(freeze["status"] == "FROZEN", "reviews require a FROZEN baseline", "intake.json")
    for row in review_rows:
        _review(row, runs, manifest["reviews_path"])
    reviews = _unique(review_rows, ("run_id", "reviewer"), manifest["reviews_path"])
    for row in notes_rows:
        _notes(row, reviews, audits, snapshot, manifest["rubric_sha256"], manifest["review_notes_path"])
    notes = _unique(notes_rows, ("run_id", "reviewer"), manifest["review_notes_path"])
    _require(set(notes) == set(reviews), "exactly one notes row is required per review", manifest["review_notes_path"])

    dimension_counts = {name: {"0": 0, "1": 0, "2": 0, "UNSCORABLE": 0} for name in DIMENSIONS}
    for row in review_rows:
        for name in DIMENSIONS:
            dimension_counts[name][str(row[name])] += 1
    return {
        "validation_status": "PASS",
        "review_state": "RECORDED" if review_rows else "NOT_RUN",
        "dataset_role": manifest["dataset_role"],
        "real_evaluation": False if manifest["dataset_role"] == "fixture" else None,
        "counts": {
            "cases": len(case_rows), "run_records": len(run_rows),
            "producer_declared_invocations": len(invocations),
            "not_run_or_blocked": {key: sum(r["status"] == key for r in run_rows) for key in ("NOT_RUN", "BLOCKED")},
            "artifact_records": {key: sum(r["record_status"] == key for r in audit_rows) for key in ("COMPLETE", "INCOMPLETE")},
            "protocol": {key: sum(r["protocol_status"] == key for r in audit_rows) for key in ("MATCHED", "DEVIATION", "UNKNOWN")},
            "reviewed_runs": len({r["run_id"] for r in review_rows}),
            "review_rows": len(review_rows),
            "pending_expert_rows": sum(r["expert_status"] == "PENDING" for r in review_rows),
        },
        "critical_error_records": [{"run_id": r["run_id"], "reviewer": r["reviewer"]}
                                   for r in review_rows if r["critical_error"]],
        "dimension_counts": dimension_counts,
        "off_protocol_records": [
            {key: r[key] for key in ("run_id", "protocol_status", "protocol_note", "exposure_status", "exposure_note")}
            for r in audit_rows if r["protocol_status"] in ("DEVIATION", "UNKNOWN")
        ],
        "incomplete_records": [{"run_id": r["run_id"], "record_note": r["record_note"]}
                               for r in audit_rows if r["record_status"] == "INCOMPLETE"],
    }


def validate_bundle(bundle_dir: Path | str) -> dict:
    """Return record counts, or raise ValidationError for rejected input."""
    try:
        _require(isinstance(bundle_dir, (str, Path)) and bool(str(bundle_dir)), "bundle must be a directory path")
        return _validate(bundle_dir)
    except ValidationError:
        raise
    except (OSError, UnicodeError, ValueError, TypeError, RecursionError, OverflowError, MemoryError) as exc:
        raise ValidationError(f"invalid or unreadable bundle: {type(exc).__name__}: {exc}") from None


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True, help="directory containing intake.json and its listed files")
    args = parser.parse_args(argv)
    try:
        report = validate_bundle(args.bundle)
    except ValidationError as exc:
        print(json.dumps({"validation_status": "FAIL", "errors": [{"path": exc.path, "message": exc.message}]},
                         ensure_ascii=False, separators=(",", ":")))
        return 2
    print(json.dumps(report, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
