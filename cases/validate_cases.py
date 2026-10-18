#!/usr/bin/env python3
"""Offline integrity checks for the frozen module 01 development collection.

Only the five JSON/CSV data files named below are read.  Passing establishes
their structural and cross-file consistency; it does not independently verify
source prose, historical wording, expert authority, technical correctness,
model/device behavior, or acceptance.  Source comparison remains a manual gate.

The public helpers are intentionally usable without the original attachments,
repository history, a network connection, or third-party packages (Python 3.12).
"""

from __future__ import annotations

import argparse
from collections import Counter
import csv
from datetime import datetime
import hashlib
import itertools
import json
import math
from pathlib import Path, PurePosixPath
import re
from typing import Any
from urllib.parse import unquote_to_bytes, urlsplit, urlunsplit


CONTRACT_VERSION = "1.0"
CASE_SET_VERSION = "dw-public-dev-2026-10-18-v1"
SELECTED_IDS = tuple(
    "DW-SO-" + number
    for number in ("69180232", "67463829", "63054714", "76280041", "58771736")
)
BLOCKED_ID = "DW-FORUM-CANDIDATE-SETCONFIG"
EXCLUDED_ID = "DW-SO-77349392"
BLOCKED_URL = "https://developer.zebra.com/content/datawedge-setconfig-broken"
CATALOG_IDS = (
    "DW-FAQ-001", "DW-FAQ-002", "DW-FAQ-003",
    "DW-PROBE-004", "DW-PROBE-005", "SN-PROBE-006",
)
CASE_KEYS = {
    "case_id", "kind", "question", "source_url", "source_observed_at",
    "question_version_context", "verification_status", "partition", "missing_facts",
}
PROJECTED_KEYS = {"case_id", "question", "question_version_context"}
TEXT_CONTEXT_KEYS = {
    "device_model", "android_version", "development_environment",
    "profile_configuration", "intent_configuration",
}
VERSION_CONTEXT_KEYS = {"datawedge_version", "reported_datawedge_api_version"}
CONTEXT_KEYS = TEXT_CONTEXT_KEYS | VERSION_CONTEXT_KEYS | {
    "code_facts", "input_representation", "collector_omissions",
}
OMISSIONS = {"full_inline_code", "linked_code", "screenshot", "revision_history"}
COUNTS = {
    "selected_forum_real": 5,
    "selected_official_faq_dev": 0,
    "selected_synthetic_fixture": 0,
    "existing_official_faq_dev": 3,
    "existing_documentation_probes": 3,
    "blocked_forum_candidates": 1,
    "excluded_forum_candidates": 1,
}
DEDUP_COLUMNS = [
    "candidate_id", "canonical_key", "decision", "kept_case_id",
    "comparison_scope", "reason",
]
JSON_FILES = (
    "questions.json", "question-only.json", "case_inventory.json",
    "source_observations.json",
)
_URL_IN_TEXT = re.compile(r"https?://|www\.", re.IGNORECASE)
_HEX64 = re.compile(r"[0-9a-f]{64}\Z")
_HEX40 = re.compile(r"[0-9a-f]{40}\Z")
_TIMESTAMP = re.compile(
    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[.,]\d+)?"
    r"(?:Z|[+-]\d{2}:[0-5]\d)\Z"
)


def normalize_source_url(url: str) -> str:
    """Normalize an absolute, credential-free HTTP(S) URL without fetching it.

    Unknown query segments retain their original encoding, order, repetitions,
    and blank-value form.  Only keys are decoded to recognize ASCII tracking
    names; retained segments are never re-encoded.  Path case and explicit ports
    are preserved.
    """
    if not isinstance(url, str) or not url or any(c.isspace() for c in url):
        raise ValueError("source URL must be a nonblank URL without whitespace")
    if "\\" in url or any(ord(c) < 32 or ord(c) == 127 for c in url):
        raise ValueError("source URL contains an unsafe control or backslash")
    try:
        parsed = urlsplit(url)
        hostname = parsed.hostname
        port = parsed.port  # Access also validates port syntax and range.
    except ValueError as exc:
        raise ValueError(f"invalid source URL: {exc}") from exc
    if parsed.scheme.lower() not in {"http", "https"} or not hostname:
        raise ValueError("source URL must be absolute HTTP(S) with a hostname")
    if parsed.username is not None or parsed.password is not None:
        raise ValueError("source URL credentials are forbidden")
    if any(c in hostname for c in "/?#@\\") or parsed.netloc.endswith(":"):
        raise ValueError("source URL has an invalid hostname or port")
    # Lowercasing netloc affects only the hostname: credentials are rejected,
    # and an explicit numeric port has no letter case to change.
    netloc = parsed.netloc.lower()
    if port is not None and not 0 <= port <= 65535:
        raise ValueError("source URL port is out of range")
    path = parsed.path.rstrip("/") if parsed.path != "/" else "/"
    segments = []
    for segment in parsed.query.split("&"):
        key = unquote_to_bytes(segment.partition("=")[0]).lower()
        if not key.startswith(b"utm_") and key not in {b"gclid", b"fbclid", b"msclkid"}:
            segments.append(segment)
    return urlunsplit((parsed.scheme.lower(), netloc, path, "&".join(segments), ""))


def thread_key(url: str) -> str:
    """Use numeric SO /questions/ identity; leave other safe URLs unresolved."""
    normalized = normalize_source_url(url)
    parsed = urlsplit(normalized)
    match = re.fullmatch(r"/questions/([0-9]+)(?:/.*)?", parsed.path)
    if parsed.hostname == "stackoverflow.com" and match:
        return "stackoverflow.com/questions/" + match.group(1)
    return normalized


def _object_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key {key!r}")
        result[key] = value
    return result


def _constant(value: str) -> Any:
    raise ValueError(f"nonfinite JSON number {value!r}")


def _float(value: str) -> float:
    parsed = float(value)
    if not math.isfinite(parsed):
        raise ValueError(f"nonfinite JSON number {value!r}")
    return parsed


def _check_strings(value: Any, path: str = "$") -> None:
    if isinstance(value, str):
        if not value.strip():
            raise ValueError(f"{path}: empty or blank JSON string")
        if any(0xD800 <= ord(char) <= 0xDFFF for char in value):
            raise ValueError(f"{path}: unpaired Unicode surrogate")
    elif isinstance(value, dict):
        for key, child in value.items():
            _check_strings(key, path + ".<key>")
            _check_strings(child, path + "." + key)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            _check_strings(child, f"{path}[{index}]")


def _parse_json(raw_bytes: bytes) -> Any:
    if not isinstance(raw_bytes, bytes):
        raise ValueError("JSON input must be UTF-8 bytes")
    try:
        result = json.loads(
            raw_bytes.decode("utf-8"), object_pairs_hook=_object_pairs,
            parse_constant=_constant, parse_float=_float,
        )
        _check_strings(result)
    except (UnicodeError, RecursionError) as exc:
        raise ValueError(f"invalid UTF-8 JSON: {exc}") from exc
    return result


def _projection(data: Any, raw_bytes: bytes) -> dict[str, Any]:
    if not isinstance(data, dict) or not isinstance(data.get("cases"), list):
        raise ValueError("projection requires an object containing a cases array")
    try:
        projected = [
            {key: record[key] for key in ("case_id", "question", "question_version_context")}
            for record in data["cases"]
        ]
        return {
            "contract_version": data["contract_version"],
            "case_set_version": data["case_set_version"],
            "questions_sha256": hashlib.sha256(raw_bytes).hexdigest(),
            "cases": projected,
        }
    except (KeyError, TypeError) as exc:
        raise ValueError("projection input is missing required fields or case objects") from exc


def project_questions(raw_bytes: bytes) -> dict[str, Any]:
    """Parse strict JSON and copy the exact allowlisted projection and byte hash.

    This helper does not certify bundle validity or repair nested context.  A
    caller must use validate_bundle for the closed schemas and source checks.
    """
    return _projection(_parse_json(raw_bytes), raw_bytes)


class _Checks:
    def __init__(self) -> None:
        self.errors: list[str] = []

    def error(self, path: str, message: str) -> None:
        self.errors.append(f"{path}: {message}")

    def keys(self, value: Any, required: set[str], path: str, *, closed: bool = False) -> bool:
        if not isinstance(value, dict):
            self.error(path, "expected an object")
            return False
        missing = required - value.keys()
        extra = value.keys() - required
        if missing:
            self.error(path, "missing keys: " + ", ".join(sorted(missing)))
        if closed and extra:
            self.error(path, "unexpected keys: " + ", ".join(sorted(extra)))
        return True

    def exact(self, actual: Any, expected: Any, path: str) -> None:
        if type(actual) is not type(expected) or actual != expected:
            self.error(path, f"expected {expected!r}, found {actual!r}")

    def string(self, value: Any, path: str, *, nullable: bool = False) -> bool:
        if nullable and value is None:
            return True
        if not isinstance(value, str) or not value.strip():
            self.error(path, "expected a nonempty string" + (" or null" if nullable else ""))
            return False
        return True

    def array(self, value: Any, path: str, *, nonempty: bool = False) -> list[Any]:
        if not isinstance(value, list):
            self.error(path, "expected an array")
            return []
        if nonempty and not value:
            self.error(path, "expected a nonempty array")
        return value

    def strings(self, value: Any, path: str, *, choices: set[str] | None = None,
                nonempty: bool = False) -> list[str]:
        result = []
        for index, item in enumerate(self.array(value, path, nonempty=nonempty)):
            item_path = f"{path}[{index}]"
            if self.string(item, item_path):
                if item in result:
                    self.error(item_path, "duplicate array item")
                if choices is not None and item not in choices:
                    self.error(item_path, "unexpected value")
                result.append(item)
        return result

    def timestamp(self, value: Any, path: str) -> None:
        if not self.string(value, path):
            return
        try:
            if not _TIMESTAMP.fullmatch(value):
                raise ValueError("expected an ISO8601 timestamp with a timezone and seconds")
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo is None or parsed.utcoffset() is None:
                raise ValueError("timezone is required")
        except ValueError as exc:
            self.error(path, f"invalid observation timestamp ({exc})")

    def sha(self, value: Any, path: str, *, git: bool = False, nullable: bool = False) -> None:
        if nullable and value is None:
            return
        pattern = _HEX40 if git else _HEX64
        if not isinstance(value, str) or not pattern.fullmatch(value):
            self.error(path, "expected a lowercase " + ("Git SHA-1" if git else "SHA-256"))

    def url(self, value: Any, path: str) -> str | None:
        try:
            return thread_key(value)
        except (TypeError, ValueError) as exc:
            self.error(path, str(exc))
            return None

    def model_strings(self, value: Any, path: str) -> None:
        if isinstance(value, str) and _URL_IN_TEXT.search(value):
            self.error(path, "URLs are forbidden in model-visible question/context")
        elif isinstance(value, dict):
            for key, child in value.items():
                self.model_strings(key, path + ".<key>")
                self.model_strings(child, path + "." + key)
        elif isinstance(value, list):
            for index, child in enumerate(value):
                self.model_strings(child, f"{path}[{index}]")


def _context(check: _Checks, value: Any, path: str) -> None:
    check.model_strings(value, path)
    if not check.keys(value, CONTEXT_KEYS, path, closed=True):
        return
    for key in sorted(TEXT_CONTEXT_KEYS):
        check.string(value.get(key), path + "." + key, nullable=True)
    for key in sorted(VERSION_CONTEXT_KEYS):
        version = value.get(key)
        version_path = path + "." + key
        if version is None:
            continue
        if not check.keys(version, {"source_label", "value"}, version_path, closed=True):
            continue
        check.string(version.get("value"), version_path + ".value")
        label = version.get("source_label")
        if check.string(label, version_path + ".source_label"):
            if key == "reported_datawedge_api_version":
                check.exact(label, "DataWedge API version", version_path + ".source_label")
            elif re.search(r"\bapi\b", label, re.IGNORECASE):
                check.error(version_path, "an API version label cannot populate installed datawedge_version")
    check.strings(value.get("code_facts"), path + ".code_facts")
    check.exact(value.get("input_representation"), "concise_paraphrase", path + ".input_representation")
    check.strings(value.get("collector_omissions"), path + ".collector_omissions", choices=OMISSIONS)


def _normalized_projection(value: Any) -> Any:
    if isinstance(value, str):
        return " ".join(value.split()).casefold()
    if isinstance(value, dict):
        return {key: _normalized_projection(child) for key, child in value.items()}
    if isinstance(value, list):
        return [_normalized_projection(child) for child in value]
    return value


def _questions(check: _Checks, data: Any, *, projected: bool = False) -> dict[str, dict[str, Any]]:
    name = "question-only.json" if projected else "questions.json"
    root_keys = {"contract_version", "case_set_version", "cases"}
    if projected:
        root_keys.add("questions_sha256")
    if not check.keys(data, root_keys, name, closed=True):
        return {}
    check.exact(data.get("contract_version"), CONTRACT_VERSION, name + ".contract_version")
    check.exact(data.get("case_set_version"), CASE_SET_VERSION, name + ".case_set_version")
    if projected:
        check.sha(data.get("questions_sha256"), name + ".questions_sha256")
    records = check.array(data.get("cases"), name + ".cases")
    ids = [record.get("case_id") if isinstance(record, dict) else None for record in records]
    check.exact(ids, list(SELECTED_IDS), name + ".cases IDs/order/count")
    by_id: dict[str, dict[str, Any]] = {}
    threads: dict[str, str] = {}
    projections: dict[str, tuple[str, str | None]] = {}
    for index, record in enumerate(records):
        path = f"{name}.cases[{index}]"
        if not check.keys(record, PROJECTED_KEYS if projected else CASE_KEYS, path, closed=True):
            continue
        case_id = record.get("case_id")
        if check.string(case_id, path + ".case_id"):
            if case_id in by_id:
                check.error(path + ".case_id", "duplicate case ID")
            by_id[case_id] = record
        check.string(record.get("question"), path + ".question")
        check.model_strings(record.get("question"), path + ".question")
        _context(check, record.get("question_version_context"), path + ".question_version_context")
        if projected:
            continue
        check.exact(record.get("kind"), "forum_real", path + ".kind")
        check.exact(record.get("verification_status"), "VERIFIED", path + ".verification_status")
        check.exact(record.get("partition"), "development", path + ".partition")
        check.timestamp(record.get("source_observed_at"), path + ".source_observed_at")
        check.strings(record.get("missing_facts"), path + ".missing_facts")
        url = record.get("source_url")
        identity = check.url(url, path + ".source_url")
        if identity is not None:
            parsed = urlsplit(url)
            match = re.fullmatch(r"/questions/([0-9]+)/[^/]+", parsed.path)
            if parsed.scheme != "https" or parsed.hostname != "stackoverflow.com" or not match:
                check.error(path + ".source_url", "expected a full HTTPS Stack Overflow /questions/ID/slug URL")
            elif case_id != "DW-SO-" + match.group(1):
                check.error(path + ".case_id", "immutable case ID does not match source thread ID")
            if url != normalize_source_url(url):
                check.error(path + ".source_url", "source URL must already be normalized")
            if identity in threads:
                check.error(path + ".source_url", f"duplicate thread identity shared with {threads[identity]}")
            threads[identity] = str(case_id)
        fingerprint = json.dumps(
            _normalized_projection({key: record.get(key) for key in ("question", "question_version_context")}),
            sort_keys=True, ensure_ascii=False, separators=(",", ":"),
        )
        if fingerprint in projections and projections[fingerprint][1] != identity:
            check.error(path, f"projected collision with {projections[fingerprint][0]} despite different source IDs")
        projections[fingerprint] = (str(case_id), identity)
    return by_id


def _safe_relative(value: Any) -> bool:
    if not isinstance(value, str) or not value or "\\" in value:
        return False
    path = PurePosixPath(value)
    return not path.is_absolute() and ".." not in path.parts and value != "."


def _inventory(check: _Checks, data: Any, cases: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    root = "case_inventory.json"
    required = {
        "schema_version", "module_id", "case_set_version", "input_artifacts", "repository_inputs",
        "counts", "candidates", "within_set_comparisons", "existing_catalog_comparisons",
        "team_dedup_status", "exposure", "scope_acceptance",
    }
    if not check.keys(data, required, root):
        return {}
    for key, expected in {"schema_version": "1.0", "module_id": "01", "case_set_version": CASE_SET_VERSION,
                          "team_dedup_status": "PENDING"}.items():
        check.exact(data.get(key), expected, root + "." + key)
    for list_key, fields, identity_key in (
        ("input_artifacts", {"name", "type", "bytes", "sha256", "read_state", "read_scope"}, "name"),
        ("repository_inputs", {"path", "ref", "git_blob_sha", "read_state"}, "path"),
    ):
        seen: set[str] = set()
        for index, entry in enumerate(check.array(data.get(list_key), root + "." + list_key, nonempty=True)):
            path = f"{root}.{list_key}[{index}]"
            if not check.keys(entry, fields, path):
                continue
            for key in sorted(fields - {"bytes", "sha256", "git_blob_sha"}):
                check.string(entry.get(key), path + "." + key)
            identity = entry.get(identity_key)
            if isinstance(identity, str):
                if identity in seen:
                    check.error(path, "duplicate input record")
                seen.add(identity)
            if list_key == "input_artifacts":
                if type(entry.get("bytes")) is not int or entry["bytes"] < 0:
                    check.error(path + ".bytes", "expected a nonnegative integer")
                check.sha(entry.get("sha256"), path + ".sha256")
            else:
                check.sha(entry.get("git_blob_sha"), path + ".git_blob_sha", git=True)
                if not _safe_relative(entry.get("path")):
                    check.error(path + ".path", "expected a safe repository-relative path")
    counts = data.get("counts")
    if check.keys(counts, set(COUNTS), root + ".counts"):
        for key, expected in COUNTS.items():
            check.exact(counts.get(key), expected, root + ".counts." + key)
        for kind, key in (("forum_real", "selected_forum_real"), ("official_faq_dev", "selected_official_faq_dev"),
                          ("synthetic_fixture", "selected_synthetic_fixture")):
            actual = sum(record.get("kind") == kind for record in cases.values())
            if cases and counts.get(key) != actual:
                check.error(root + ".counts." + key, f"does not match actual selected {kind} count {actual}")
    candidates: dict[str, dict[str, Any]] = {}
    rows = check.array(data.get("candidates"), root + ".candidates")
    decisions: Counter[str] = Counter()
    kept_order = []
    for index, entry in enumerate(rows):
        path = f"{root}.candidates[{index}]"
        if not check.keys(entry, {"case_id", "source_url", "decision", "reason"}, path):
            continue
        for key in ("case_id", "decision", "reason"):
            check.string(entry.get(key), path + "." + key)
        case_id, decision = entry.get("case_id"), entry.get("decision")
        check.url(entry.get("source_url"), path + ".source_url")
        if isinstance(case_id, str):
            if case_id in candidates:
                check.error(path, "duplicate candidate ID")
            candidates[case_id] = entry
        if isinstance(decision, str):
            decisions[decision] += 1
        if decision == "KEEP":
            kept_order.append(case_id)
            if case_id not in SELECTED_IDS:
                check.error(path, "KEEP candidate is not a selected immutable ID")
            if isinstance(case_id, str) and case_id in cases:
                check.exact(entry.get("source_url"), cases[case_id].get("source_url"), path + ".source_url")
    check.exact(kept_order, list(SELECTED_IDS), root + ".candidates KEEP IDs/order")
    check.exact(dict(decisions), {"KEEP": 5, "BLOCKED": 1, "EXCLUDE": 1}, root + ".candidate decision counts")
    check.exact(sorted(candidates), sorted((*SELECTED_IDS, BLOCKED_ID, EXCLUDED_ID)), root + ".candidate IDs")
    if BLOCKED_ID in candidates:
        check.exact(candidates[BLOCKED_ID].get("decision"), "BLOCKED", root + ".blocked candidate decision")
        check.exact(candidates[BLOCKED_ID].get("source_url"), BLOCKED_URL, root + ".blocked candidate URL")
    if EXCLUDED_ID in candidates:
        check.exact(candidates[EXCLUDED_ID].get("decision"), "EXCLUDE", root + ".excluded candidate decision")
        key = check.url(candidates[EXCLUDED_ID].get("source_url"), root + ".excluded candidate URL")
        check.exact(key, "stackoverflow.com/questions/77349392", root + ".excluded thread identity")
    expected_pairs = {frozenset(pair) for pair in itertools.combinations(SELECTED_IDS, 2)}
    pairs: set[frozenset[str]] = set()
    comparisons = check.array(data.get("within_set_comparisons"), root + ".within_set_comparisons")
    if len(comparisons) != 10:
        check.error(root + ".within_set_comparisons", "expected all ten within-set pair decisions")
    for index, entry in enumerate(comparisons):
        path = f"{root}.within_set_comparisons[{index}]"
        if not check.keys(entry, {"left", "right", "decision", "reason"}, path):
            continue
        for key in ("left", "right", "decision", "reason"):
            check.string(entry.get(key), path + "." + key)
        left, right = entry.get("left"), entry.get("right")
        if isinstance(left, str) and isinstance(right, str):
            pair = frozenset((left, right))
            if pair not in expected_pairs or pair in pairs:
                check.error(path, "invalid or duplicate unordered within-set pair")
            pairs.add(pair)
        if entry.get("decision") == "EXCLUDE":
            check.error(path, "an EXCLUDE pair cannot survive in this fixed selected set; revise the design/data")
        elif entry.get("decision") != "DISTINCT":
            check.error(path + ".decision", "expected DISTINCT or EXCLUDE")
    if pairs != expected_pairs:
        check.error(root + ".within_set_comparisons", "pair coverage does not match the ten selected pairs")
    catalog_ids = []
    for index, entry in enumerate(check.array(data.get("existing_catalog_comparisons"), root + ".existing_catalog_comparisons")):
        path = f"{root}.existing_catalog_comparisons[{index}]"
        if not check.keys(entry, {"catalog_case_id", "related_selected_cases", "decision", "reason"}, path):
            continue
        check.string(entry.get("catalog_case_id"), path + ".catalog_case_id")
        catalog_ids.append(entry.get("catalog_case_id"))
        related = check.strings(entry.get("related_selected_cases"), path + ".related_selected_cases", choices=set(SELECTED_IDS))
        check.string(entry.get("reason"), path + ".reason")
        decision = entry.get("decision")
        if decision not in ("THEMATIC_OVERLAP", "NO_SAME_INTENT"):
            check.error(path + ".decision", "unexpected catalog decision")
        elif decision == "THEMATIC_OVERLAP" and not related:
            check.error(path, "THEMATIC_OVERLAP must identify related selected cases")
        elif decision == "NO_SAME_INTENT" and related:
            check.error(path, "NO_SAME_INTENT must have no related selected cases")
    if len(catalog_ids) != 6 or any(not isinstance(item, str) for item in catalog_ids) or set(catalog_ids) != set(CATALOG_IDS):
        check.error(root + ".existing_catalog_comparisons", "expected one record for each of the six pinned catalog IDs")
    for section, expected in {
        "exposure": {"collector_saw_replies": True, "collector_saw_seed_answer_points": True,
                     "blind_baseline_claimed": False, "model_training_exposure": "UNKNOWN"},
        "scope_acceptance": {"source_population": "Stack Overflow originals",
                             "source_substitution_acceptance": "PENDING", "client_acceptance": "PENDING"},
    }.items():
        value = data.get(section)
        if check.keys(value, set(expected), root + "." + section):
            for key, expected_value in expected.items():
                check.exact(value.get(key), expected_value, root + "." + section + "." + key)
    return candidates


def _range(check: _Checks, value: Any, path: str) -> tuple[int, int] | None:
    if (not isinstance(value, list) or len(value) != 2
            or any(type(item) is not int for item in value)
            or value[0] < 0 or value[1] < value[0]):
        check.error(path, "expected a nonnegative ordered [start, end] line range")
        return None
    return value[0], value[1]


def _field_exists(record: dict[str, Any], path: str) -> bool:
    current: Any = record
    for part in path.split("."):
        if isinstance(current, dict) and part in current:
            current = current[part]
        elif isinstance(current, list):
            if not part.isascii() or not part.isdigit():
                return False
            try:
                index = int(part)
            except ValueError:
                # Oversized decimal strings can exceed Python's conversion limit.
                return False
            if index >= len(current):
                return False
            current = current[index]
        else:
            return False
    return True


def _observations(check: _Checks, data: Any, cases: dict[str, dict[str, Any]]) -> None:
    root = "source_observations.json"
    if not check.keys(data, {"schema_version", "case_set_version", "sources"}, root):
        return
    check.exact(data.get("schema_version"), "1.0", root + ".schema_version")
    check.exact(data.get("case_set_version"), CASE_SET_VERSION, root + ".case_set_version")
    records = check.array(data.get("sources"), root + ".sources")
    ids = [record.get("case_id") if isinstance(record, dict) else None for record in records]
    check.exact(ids, list(SELECTED_IDS), root + ".sources IDs/order/count")
    source_keys = {
        "case_id", "source_url", "title", "author_display_name", "posted_at_display", "edited_at_display",
        "display_timezone", "observed_at", "source_refs", "question_ranges", "metadata_ranges",
        "field_support", "short_quote", "coverage", "content_review", "http_content_sha256",
    }
    for index, record in enumerate(records):
        path = f"{root}.sources[{index}]"
        if not check.keys(record, source_keys, path):
            continue
        for key in ("case_id", "title", "author_display_name", "posted_at_display", "short_quote"):
            check.string(record.get(key), path + "." + key)
        for key in ("edited_at_display", "display_timezone"):
            check.string(record.get(key), path + "." + key, nullable=True)
        check.timestamp(record.get("observed_at"), path + ".observed_at")
        check.url(record.get("source_url"), path + ".source_url")
        check.sha(record.get("http_content_sha256"), path + ".http_content_sha256", nullable=True)
        case_id = record.get("case_id")
        case = cases.get(case_id) if isinstance(case_id, str) else None
        if case is not None:
            check.exact(record.get("source_url"), case.get("source_url"), path + ".source_url")
            check.exact(record.get("observed_at"), case.get("source_observed_at"), path + ".observed_at")
        refs = check.strings(record.get("source_refs"), path + ".source_refs", nonempty=True)
        ranges: dict[str, list[tuple[int, int]]] = {}
        for key in ("question_ranges", "metadata_ranges"):
            ranges[key] = []
            for range_index, item in enumerate(check.array(record.get(key), path + "." + key, nonempty=True)):
                parsed = _range(check, item, f"{path}.{key}[{range_index}]")
                if parsed is not None:
                    ranges[key].append(parsed)
        supported: set[str] = set()
        for support_index, support in enumerate(check.array(record.get("field_support"), path + ".field_support", nonempty=True)):
            support_path = f"{path}.field_support[{support_index}]"
            if not check.keys(support, {"field_path", "source_ref", "line_range"}, support_path):
                continue
            field = support.get("field_path")
            if check.string(field, support_path + ".field_path"):
                if case is not None and not _field_exists(case, field):
                    check.error(support_path + ".field_path", "does not name a field in the selected case")
                supported.add(field)
            ref = support.get("source_ref")
            if not isinstance(ref, str) or ref not in refs:
                check.error(support_path + ".source_ref", "not an exact member of this source's source_refs")
            lines = _range(check, support.get("line_range"), support_path + ".line_range")
            if lines is not None and not any(start <= lines[0] <= lines[1] <= end for start, end in ranges["question_ranges"]):
                check.error(support_path + ".line_range", "field support is outside the question-only ranges")
        if case is not None:
            needed = {"question"}
            if case.get("missing_facts"):
                needed.add("missing_facts")
            context = case.get("question_version_context")
            if isinstance(context, dict):
                needed.update("question_version_context." + key for key in TEXT_CONTEXT_KEYS | VERSION_CONTEXT_KEYS | {"code_facts"}
                              if context.get(key) is not None and context.get(key) != [])
            for field in sorted(needed):
                if not any(field == parent or field.startswith(parent + ".") for parent in supported):
                    check.error(path + ".field_support", f"missing recorded question-only support for {field}")
        coverage = record.get("coverage")
        coverage_keys = {"current_question_text", "inline_code", "linked_code", "screenshot", "revision_history",
                         "first_revision_claimed", "full_inline_code_in_model_input"}
        if check.keys(coverage, coverage_keys, path + ".coverage"):
            for key, expected in {"current_question_text": "READ_COMPLETE", "revision_history": "NOT_READ",
                                  "first_revision_claimed": False, "full_inline_code_in_model_input": False}.items():
                check.exact(coverage.get(key), expected, path + ".coverage." + key)
            for key, choices in {"inline_code": ("READ_COMPLETE", "NONE_IN_QUESTION"),
                                 "linked_code": ("NOT_READ", "NOT_APPLICABLE"),
                                 "screenshot": ("NOT_INSPECTED", "NONE_OBSERVED")}.items():
                if coverage.get(key) not in choices:
                    check.error(path + ".coverage." + key, "invalid inspection/omission status")
            context = case.get("question_version_context") if case else None
            if isinstance(context, dict):
                omissions = context.get("collector_omissions")
                if isinstance(omissions, list):
                    for omission, omitted in {
                        "full_inline_code": coverage.get("inline_code") == "READ_COMPLETE",
                        "linked_code": coverage.get("linked_code") == "NOT_READ",
                        "screenshot": coverage.get("screenshot") == "NOT_INSPECTED",
                        "revision_history": coverage.get("revision_history") == "NOT_READ",
                    }.items():
                        if (omission in omissions) != omitted:
                            check.error(path + ".coverage", f"{omission} disagrees with model-visible collector_omissions")
                facts = context.get("code_facts")
                if coverage.get("inline_code") == "NONE_IN_QUESTION" and facts != []:
                    check.error(path + ".coverage.inline_code", "no inline code requires an empty code_facts array")
                if coverage.get("inline_code") == "READ_COMPLETE" and not facts:
                    check.error(path + ".coverage.inline_code", "read inline implementation requires material code_facts")
        review = record.get("content_review")
        if check.keys(review, {"question_only_paraphrase", "solution_bearing_update_screen", "reviewer", "details"}, path + ".content_review"):
            for key in ("question_only_paraphrase", "solution_bearing_update_screen"):
                check.exact(review.get(key), "PASS", path + ".content_review." + key)
            check.string(review.get("reviewer"), path + ".content_review.reviewer")
            check.string(review.get("details"), path + ".content_review.details")
        if "observation_interval" in record:
            interval = record["observation_interval"]
            if check.keys(interval, {"started_at", "completed_at"}, path + ".observation_interval"):
                for key in ("started_at", "completed_at"):
                    check.timestamp(interval.get(key), path + ".observation_interval." + key)
                try:
                    start, observed, end = (
                        datetime.fromisoformat(value.replace("Z", "+00:00"))
                        for value in (interval.get("started_at"), record.get("observed_at"), interval.get("completed_at"))
                    )
                    if not start <= observed <= end:
                        check.error(path + ".observation_interval", "does not contain the observed_at timestamp")
                except (AttributeError, TypeError, ValueError):
                    pass  # Timestamp diagnostics were already recorded above.


def _dedup(check: _Checks, cases_dir: Path, candidates: dict[str, dict[str, Any]]) -> None:
    root = "dedup.csv"
    try:
        with (cases_dir / root).open(encoding="utf-8", newline="") as stream:
            reader = csv.DictReader(stream, strict=True)
            if reader.fieldnames != DEDUP_COLUMNS:
                check.error(root, "column names/order must exactly match the dedup interface")
            rows = list(reader)
    except (OSError, UnicodeError, csv.Error) as exc:
        check.error(root, f"cannot read CSV ({exc})")
        return
    if len(rows) != 7:
        check.error(root, "expected five KEEP, one BLOCKED, and one EXCLUDE row")
    seen: set[str] = set()
    decisions: Counter[str] = Counter()
    kept_keys: set[str] = set()
    for index, row in enumerate(rows):
        path = f"{root}.rows[{index}]"
        if set(row) != set(DEDUP_COLUMNS) or any(not isinstance(value, str) for value in row.values()):
            check.error(path, "malformed CSV row or column count")
            continue
        for key in set(DEDUP_COLUMNS) - {"kept_case_id"}:
            check.string(row[key], path + "." + key)
        candidate_id = row["candidate_id"]
        if candidate_id in seen:
            check.error(path + ".candidate_id", "duplicate candidate row")
        seen.add(candidate_id)
        decisions[row["decision"]] += 1
        candidate = candidates.get(candidate_id)
        if candidate is None:
            check.error(path + ".candidate_id", "no matching inventory candidate")
        else:
            check.exact(row["decision"], candidate.get("decision"), path + ".decision")
            identity = check.url(candidate.get("source_url"), path + ".inventory source URL")
            if identity is not None:
                check.exact(row["canonical_key"], identity, path + ".canonical_key")
        if row["decision"] == "KEEP":
            check.exact(row["kept_case_id"], candidate_id, path + ".kept_case_id")
            if candidate_id not in SELECTED_IDS:
                check.error(path, "KEEP row is not a selected immutable ID")
            if row["canonical_key"] in kept_keys:
                check.error(path + ".canonical_key", "duplicate kept thread identity")
            kept_keys.add(row["canonical_key"])
        elif row["decision"] in {"BLOCKED", "EXCLUDE"}:
            check.exact(row["kept_case_id"], "", path + ".kept_case_id")
        else:
            check.error(path + ".decision", "unexpected candidate decision")
    check.exact(dict(decisions), {"KEEP": 5, "BLOCKED": 1, "EXCLUDE": 1}, root + ".decision counts")
    if seen != set(candidates):
        check.error(root, "candidate IDs do not exactly match inventory")


def validate_bundle(cases_dir: Path) -> list[str]:
    """Return all found local data-integrity errors, or [] on scoped success."""
    check = _Checks()
    cases_dir = Path(cases_dir)
    parsed: dict[str, Any] = {}
    raw: dict[str, bytes] = {}
    for name in JSON_FILES:
        try:
            raw[name] = (cases_dir / name).read_bytes()
            parsed[name] = _parse_json(raw[name])
            if not raw[name].endswith(b"\n"):
                check.error(name, "JSON file must end with LF")
        except (OSError, ValueError) as exc:
            check.error(name, f"cannot read valid JSON ({exc})")
    cases = _questions(check, parsed["questions.json"]) if "questions.json" in parsed else {}
    if "question-only.json" in parsed:
        _questions(check, parsed["question-only.json"], projected=True)
    if "questions.json" in parsed and "question-only.json" in parsed:
        try:
            expected = _projection(parsed["questions.json"], raw["questions.json"])
            if parsed["question-only.json"] != expected:
                check.error("question-only.json", "not the exact selected-field projection and SHA-256 of questions.json bytes")
        except ValueError as exc:
            check.error("questions.json", str(exc))
    candidates = _inventory(check, parsed["case_inventory.json"], cases) if "case_inventory.json" in parsed else {}
    if "source_observations.json" in parsed:
        _observations(check, parsed["source_observations.json"], cases)
    _dedup(check, cases_dir, candidates)
    return check.errors


class _ArgumentParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        self.print_usage()
        self.exit(1, f"{self.prog}: error: {message}\n")


def main(argv: list[str] | None = None) -> int:
    parser = _ArgumentParser(description="Validate module 01 local JSON/CSV data integrity offline.")
    parser.add_argument("--cases-dir", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args(argv)
    errors = validate_bundle(args.cases_dir)
    if errors:
        print(f"FAIL: module 01 local data integrity; {len(errors)} error(s).")
        for error in errors:
            print("- " + error)
    else:
        print("PASS: module 01 local data integrity; 5 forum_real development cases.")
    print("Scope: schema, projection/hash, counts, and recorded provenance/dedup consistency.")
    print("Source fidelity, technical correctness, expert authority, model/device results, and acceptance require separate evidence.")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
