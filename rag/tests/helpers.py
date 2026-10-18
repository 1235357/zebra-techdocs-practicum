"""Explicit in-memory fixtures for public-contract tests.

The helpers named ``official_branch_unit_test_*`` exercise the official
execution branch with local Python stubs.  They are not official source
evidence, actual model integrations, or evaluation records.  No helper writes
files, invokes a provider, or makes a network request.
"""

from __future__ import annotations

import copy
import hashlib
import json

from rag import CallableAdapter, ModelResponse, RunContext, load_corpus


CONTEXT_FIELDS = (
    "device_model",
    "android_version",
    "build_version",
    "scan_engine",
    "datawedge_version",
    "feature",
)

ANSWER_KEYS = {
    "case_id", "status", "answer", "clarifying_questions", "citations",
    "uncertainty", "model_run_id",
}
RUN_KEYS = {
    "run_id", "case_set_sha256", "case_id", "condition", "model_display_name",
    "model_exact_version", "started_at", "settings", "input", "output",
    "tool_access", "status", "latency_ms", "cost",
}
EXECUTION_KEYS = {"status", "reason", "invoked", "fixture_invoked", "fixture_check"}
SETTINGS_KEYS = {
    "provider_settings", "execution_kind", "invoked", "fixture_invoked", "reason",
    "corpus_sha256", "retrieval_id", "guidance_only", "source_content_sha256",
    "partition", "case_kind", "unknowns",
}


def canonical(value):
    """Independent stdlib encoding, deliberately not the production helper."""
    return json.dumps(
        value, sort_keys=True, separators=(",", ":"), ensure_ascii=False,
        allow_nan=False,
    )


def digest(raw):
    if isinstance(raw, str):
        raw = raw.encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def normalized_context(values=None):
    """Build expected complete context only from already-normalized values."""
    values = {} if values is None else values
    return {key: values.get(key) for key in CONTEXT_FIELDS}


def document(
    evidence_id="doc-a", *, title="alpha", text="Alpha supports marker output.",
    applicability=None, requires_context=None, general_guidance=True,
    claim_key=None, claim_value=None, uncertainty=None,
):
    restrictions = {} if applicability is None else copy.deepcopy(applicability)
    required = list(restrictions) if requires_context is None else list(requires_context)
    return {
        "evidence_id": evidence_id,
        "title": title,
        "text": text,
        "url": "https://example.invalid/" + evidence_id,
        "document_version": "fixture-v1",
        "observed_at": "2026-01-01T00:00:00+00:00",
        "content_sha256": digest(text),
        "scope": "datawedge_mobile",
        "applicability": restrictions,
        "requires_context": required,
        "general_guidance": general_guidance,
        "claim_key": claim_key,
        "claim_value": claim_value,
        "uncertainty": [] if uncertainty is None else list(uncertainty),
    }


def corpus_data(documents=None):
    return {
        "schema_version": 1,
        "corpus_id": "unit-test-fixture",
        "kind": "synthetic_fixture",
        "producer": "module04_fixture",
        "documents": [document()] if documents is None else copy.deepcopy(documents),
    }


def fixture_corpus(documents=None):
    return load_corpus(corpus_data(documents), allow_fixtures=True)


def official_branch_unit_test_data(documents=None):
    """Fabricated source-shaped input, used only for in-memory branch tests."""
    data = corpus_data(documents)
    data.update(
        corpus_id="official-branch-unit-test-stub",
        kind="official_frozen", producer="module02",
    )
    for item in data["documents"]:
        item["url"] = "https://techdocs.zebra.com/datawedge/unit-test-stub/" + item["evidence_id"]
    return data


def official_branch_unit_test_corpus(documents=None):
    data = official_branch_unit_test_data(documents)
    return load_corpus(data, expected_sha256=digest(canonical(data)))


def case(
    *, question="alpha", context=None, case_id="unit-test-case",
    kind="synthetic_fixture", verification_status="VERIFIED", partition="development",
):
    return {
        "case_id": case_id,
        "kind": kind,
        "question": question,
        "source_url": None,
        "source_observed_at": None,
        "question_version_context": {} if context is None else copy.deepcopy(context),
        "verification_status": verification_status,
        "partition": partition,
        "missing_facts": [],
    }


def case_bytes(cases):
    return canonical(cases).encode("utf-8")


def run_context_from_cases(cases, *, case_id=None, allow_fixtures=True):
    raw = case_bytes(cases)
    selected_id = cases[0]["case_id"] if case_id is None else case_id
    return RunContext.from_case_set(
        raw, expected_sha256=digest(raw), case_id=selected_id,
        allow_fixtures=allow_fixtures,
    )


def fixture_run_context(**kwargs):
    return run_context_from_cases([case(**kwargs)])


def official_branch_unit_test_run_context(**kwargs):
    """Case-shaped in-memory input for branch tests, not a real evaluation case."""
    kwargs.setdefault("case_id", "official-branch-unit-test-case")
    kwargs["kind"] = "official_faq_dev"
    return run_context_from_cases([case(**kwargs)], allow_fixtures=False)


def official_branch_unit_test_adapter(callback, *, settings=None, version=None):
    """Authorized LOCAL TEST STUB; no external model or network is involved."""
    supplied = {"unit_test_stub": True, "network_used": False}
    if settings is not None:
        supplied.update(copy.deepcopy(settings))
    return CallableAdapter(
        callback,
        authorized=True,
        model_display_name="UNIT TEST STUB — no model or provider",
        model_exact_version=version,
        settings=supplied,
    )


def response_payload(
    *, status="ANSWERED", evidence_id="doc-a", quote="Alpha supports marker output.",
    statement="The selected passage describes marker output.",
):
    return {
        "status": status,
        "statements": (
            [{"text": statement, "evidence_id": evidence_id, "quote": quote}]
            if status == "ANSWERED" else []
        ),
        "clarifying_questions": ["Which feature is needed?"] if status == "NEEDS_CLARIFICATION" else [],
        "uncertainty": ["The response is a synthetic unit-test value."]
        if status in {"ERROR", "INSUFFICIENT_EVIDENCE"} else [],
    }


def response(**kwargs):
    return ModelResponse(canonical(response_payload(**kwargs)))


class RecordingCallback:
    """Local callback that records its actual request without persisting it."""

    def __init__(self, result=None, error=None):
        self.requests = []
        self.result = response() if result is None else result
        self.error = error

    def __call__(self, request):
        self.requests.append(request)
        if self.error is not None:
            raise self.error
        return self.result
