"""Strict local input validation; this module does not fetch source URLs."""

from datetime import date, datetime
import json
from pathlib import Path
import re
from urllib.parse import urlsplit


class StartupError(ValueError):
    """The supplied local configuration or evidence cannot be opened safely."""


def canonical_json(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False)


def strict_json(raw):
    """Reject duplicate keys, nonfinite numbers and invalid UTF-8/surrogates."""
    def object_pairs(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("Duplicate JSON key")
            result[key] = value
        return result

    def reject_constant(_):
        raise ValueError("Nonfinite JSON number")

    value = json.loads(raw.decode("utf-8"), object_pairs_hook=object_pairs,
                       parse_constant=reject_constant)
    # Also rejects exponent overflow (1e999) and unpaired Unicode surrogates.
    canonical_json(value).encode("utf-8")
    return value


def _fields(value, expected, location):
    if type(value) is not dict or set(value) != set(expected):
        raise StartupError(f"Invalid fields at {location}")


def _string(value, location):
    if type(value) is not str or not value.strip():
        raise StartupError(f"Expected nonempty string at {location}")


def _source_url(value, location):
    _string(value, location)
    if any(character.isspace() for character in value) or "\\" in value:
        raise StartupError(f"Invalid public HTTPS source at {location}")
    try:
        parsed = urlsplit(value)
        allowed = (parsed.scheme == "https"
                   and parsed.hostname in {"stackoverflow.com", "techdocs.zebra.com"}
                   and parsed.username is None and parsed.password is None
                   and parsed.port in {None, 443})
    except ValueError as exc:
        raise StartupError(f"Invalid public HTTPS source at {location}") from exc
    if not allowed:
        raise StartupError(f"Invalid public HTTPS source at {location}")


def _string_list(value, location):
    if type(value) is not list:
        raise StartupError(f"Expected string array at {location}")
    for item in value:
        _string(item, location)


def load_seed(seed_path):
    """Validate exact schema, but allow explicitly supplied smaller test fixtures."""
    try:
        seed = strict_json(Path(seed_path).read_bytes())
    except (OSError, ValueError, RecursionError) as exc:
        raise StartupError("Unable to read strict JSON seed") from exc
    _fields(seed, {"schemaVersion", "cases", "runs"}, "seed")
    if type(seed["schemaVersion"]) is not int or seed["schemaVersion"] != 1:
        raise StartupError("Unsupported seed schemaVersion")
    if type(seed["cases"]) is not list or type(seed["runs"]) is not list:
        raise StartupError("Seed cases and runs must be arrays")
    case_ids = set()
    for case in seed["cases"]:
        _fields(case, {"id", "question", "sourceUrl", "reportedContext",
                       "missingContext", "sourceObservedAt"}, "case")
        for key in ("id", "question"):
            _string(case[key], f"case.{key}")
        if case["id"] in case_ids:
            raise StartupError("Duplicate case ID")
        case_ids.add(case["id"])
        _source_url(case["sourceUrl"], "case.sourceUrl")
        context = case["reportedContext"]
        if type(context) is not dict or any(
                type(key) is not str or (value is not None and type(value) is not str)
                for key, value in context.items()):
            raise StartupError("Invalid case.reportedContext")
        _string_list(case["missingContext"], "case.missingContext")
        timestamp = case["sourceObservedAt"]
        if timestamp is not None:
            _string(timestamp, "case.sourceObservedAt")
            try:
                # Evidence timestamps need a time component; no current-time fallback.
                if "T" not in timestamp:
                    raise ValueError("Not an ISO8601 timestamp")
                datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
            except ValueError as exc:
                raise StartupError("Invalid case.sourceObservedAt") from exc
    run_ids = set()
    for run in seed["runs"]:
        _fields(run, {"id", "caseId", "kind", "live", "modelDisplay",
                      "exactModelVersion", "observedAt", "steps", "sources",
                      "baselineEligible", "deviceTested"}, "run")
        for key in ("id", "caseId", "modelDisplay"):
            _string(run[key], f"run.{key}")
        if run["id"] in run_ids:
            raise StartupError("Duplicate run ID")
        run_ids.add(run["id"])
        if run["caseId"] not in case_ids:
            raise StartupError("Run refers to unknown case")
        if (run["kind"] != "RECORDED_EXPLORATORY"
                or run["exactModelVersion"] is not None
                or any(run[field] is not False for field in
                       ("live", "baselineEligible", "deviceTested"))):
            raise StartupError("Invalid recorded-evidence status")
        try:
            if (type(run["observedAt"]) is not str
                    or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", run["observedAt"])):
                raise ValueError("Not a recorded date")
            date.fromisoformat(run["observedAt"])
        except ValueError as exc:
            raise StartupError("Invalid run.observedAt") from exc
        if type(run["steps"]) is not list or type(run["sources"]) is not list:
            raise StartupError("Run steps and sources must be arrays")
        for step in run["steps"]:
            _fields(step, {"title", "text"}, "run.step")
            _string(step["title"], "run.step.title")
            _string(step["text"], "run.step.text")
        for source in run["sources"]:
            _fields(source, {"title", "url"}, "run.source")
            _string(source["title"], "run.source.title")
            _source_url(source["url"], "run.source.url")
    return seed
