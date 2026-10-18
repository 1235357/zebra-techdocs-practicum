"""Invented contract fixtures only; no forum data, model runs, or human reviews.

Even rows shaped like ``forum_real`` are deliberately fictional parser examples.
This helper implements hashes from intake-contract.md independently and imports
no validator code or helper.
"""

from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path


NOTICE = "INVENTED FIXTURE ONLY: no real forum, model invocation, or human review."
DIMENSIONS = (
    "technical_correctness",
    "citation_support",
    "version_fit",
    "clarification",
    "uncertainty",
)
SOURCE_DIMENSIONS = DIMENSIONS[:3]
REVIEW_DIR = Path(__file__).resolve().parents[1]
MODULE_DIR = REVIEW_DIR.parent
ROLE_PATHS = {
    "case_set_path": "cases.jsonl",
    "runs_path": "runs.jsonl",
    "evidence_path": "evidence.jsonl",
    "reviews_path": "reviews.jsonl",
    "review_notes_path": "review-notes.jsonl",
    "run_audits_path": "run-audits.jsonl",
}


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def canonical_digest(row: dict) -> str:
    """The contract's canonical object hash, not the raw JSONL line hash."""
    return digest(
        json.dumps(
            row, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ).encode("utf-8")
    )


def json_bytes(value, *, ensure_ascii=False) -> bytes:
    return (json.dumps(value, ensure_ascii=ensure_ascii, indent=2) + "\n").encode(
        "utf-8"
    )


def jsonl_bytes(rows, *, ensure_ascii=False) -> bytes:
    return b"".join(
        (json.dumps(row, ensure_ascii=ensure_ascii) + "\n").encode("utf-8")
        for row in rows
    )


class Bundle:
    """Mutable invented input builder. Only test-owned temporary paths are used."""

    def __init__(self, root: Path, *, role="fixture"):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.cases = []
        self.evidence = []
        self.runs = []
        self.reviews = []
        self.notes = []
        self.audits = []
        self.artifacts: dict[str, bytes] = {}
        self.manifest = {
            "format_version": "07-intake-v1",
            "dataset_role": role,
            **ROLE_PATHS,
            "case_set_sha256": digest(b""),
            "files": {},
            "baseline_freeze": {"status": "PENDING", "artifact_path": None},
            "rubric_sha256": digest((REVIEW_DIR / "rubric.md").read_bytes()),
        }

    def add_case(self, *, pilot_shaped=False):
        """pilot_shaped is still wholly invented, never authentic pilot data."""
        case = {
            "case_id": f"fictional-case-{len(self.cases) + 1}",
            "kind": "forum_real" if pilot_shaped else "synthetic_fixture",
            "question": NOTICE + " Fictional clock question: café?\r\n",
            "source_url": (
                "https://fictional.invalid/forum/example" if pilot_shaped else None
            ),
            "source_observed_at": (
                "2030-05-04T08:00:00Z" if pilot_shaped else None
            ),
            "question_version_context": {"fixture_warning": NOTICE},
            "verification_status": "VERIFIED" if pilot_shaped else "PENDING",
            "partition": "pilot_holdout" if pilot_shaped else "development",
            "missing_facts": [],
        }
        self.cases.append(case)
        return case

    def add_evidence(self, case=None):
        case = case or (self.cases[0] if self.cases else self.add_case())
        eid = f"fictional-evidence-{len(self.evidence) + 1}"
        path = f"sources/{eid}.txt"
        self.artifacts[path] = (NOTICE + " Invented versioned source.\n").encode()
        row = {
            "evidence_id": eid,
            "case_id": case["case_id"],
            "url": "https://fictional.invalid/docs/example-version",
            "document_version": "Fictional version X",
            "observed_at": "2030-05-04T08:01:00+00:00",
            "content_sha256": digest(self.artifacts[path]),
            "supported_claims": ["Invented source text for a format check only."],
            "applicability": NOTICE,
            "uncertainty": ["No actual product or source is represented."],
        }
        self.evidence.append(row)
        return row, path

    def add_run(
        self,
        case=None,
        *,
        condition="A_question_only",
        status="PASS",
        record_status="COMPLETE",
    ):
        case = case or (self.cases[0] if self.cases else self.add_case())
        rid = f"fictional-run-{len(self.runs) + 1}"
        row = {
            "run_id": rid,
            "case_set_sha256": digest(b""),
            "case_id": case["case_id"],
            "condition": condition,
            "model_display_name": "Invented fixture model; never invoked",
            "model_exact_version": None,
            "started_at": "2030-05-04T10:00:00Z",
            "settings": {"fixture_warning": NOTICE, "temperature": "unknown"},
            "input": "",
            "output": "",
            "tool_access": NOTICE,
            "status": status,
            "latency_ms": None,
            "cost": None,
        }
        self.runs.append(row)
        if status not in ("PASS", "FAIL"):
            return row, None

        prefix = f"artifacts/{rid}"
        inp, out, trace = (f"{prefix}/{name}.txt" for name in ("input", "output", "trace"))
        ref = f"{prefix}/reference.txt"
        self.artifacts[inp] = (NOTICE + "\nInput: " + case["question"]).encode()
        self.artifacts[out] = (NOTICE + "\nInvented response Ω.\n").encode()
        self.artifacts[trace] = (NOTICE + "\nInvented access record: no real tools.\n").encode()
        self.artifacts[ref] = (NOTICE + "\nFormat-only partial reference criteria.\n").encode()
        row["input"] = self.artifacts[inp].decode()
        row["output"] = self.artifacts[out].decode()
        evidence, source_path = self.add_evidence(case)
        retrieval_path = None
        if condition == "C_retrieval":
            retrieval_path = f"{prefix}/retrieval.json"
            self.artifacts[retrieval_path] = json_bytes(
                {"fixture_warning": NOTICE, "hits": []}
            )
        audit = {
            "run_id": rid,
            "record_status": record_status,
            "record_note": NOTICE + " Complete invented capture.",
            "question_sha256": digest(case["question"].encode("utf-8")),
            "input_mode": "INLINE",
            "output_mode": "INLINE",
            "input_path": inp,
            "output_path": out,
            "tool_trace_path": trace,
            "protocol_status": "MATCHED",
            "protocol_note": NOTICE + " F0 bytes and settings represented.",
            "exposure_status": "ISOLATED",
            "exposure_note": NOTICE + " Invented protected-answer isolation record.",
            "retrieval_status": "COMPLETE" if retrieval_path else "NOT_APPLICABLE",
            "retrieval_path": retrieval_path,
            "reference_status": "READY",
            "reference_path": ref,
            "evidence_paths": {evidence["evidence_id"]: source_path},
        }
        if record_status == "INCOMPLETE":
            audit.update(
                record_note=NOTICE + " Full output capture unavailable; retained lead only.",
                output_mode=None,
                output_path=None,
                protocol_status="UNKNOWN",
            )
            row["output"] = ""
            del self.artifacts[out]
            self.artifacts[f"{prefix}/cropped-lead.txt"] = (
                NOTICE + " Partial invented lead, not complete output."
            ).encode()
        self.audits.append(audit)
        return row, audit

    def add_review(
        self,
        run=None,
        *,
        reviewer=None,
        scores=None,
        critical=False,
        expert="PENDING",
        blind="PARTIAL",
    ):
        run = run or (self.runs[0] if self.runs else self.add_run()[0])
        audit = next(a for a in self.audits if a["run_id"] == run["run_id"])
        index = len(self.reviews) + 1
        reviewer = reviewer or f"invented-rater-{index}"
        scores = dict.fromkeys(DIMENSIONS, "UNSCORABLE") if scores is None else scores
        row = {
            "run_id": run["run_id"],
            "reviewer": reviewer,
            **scores,
            "critical_error": critical,
            "rationale": NOTICE + " Synthetic ordinal fields, not an answer judgment.",
            "expert_status": expert,
        }
        dimensions = {}
        for dimension in DIMENSIONS:
            paths = [audit["output_path"]]
            if dimension in SOURCE_DIMENSIONS and scores[dimension] != "UNSCORABLE":
                paths.append(audit["reference_path"])
            dimensions[dimension] = {
                "reason": NOTICE + " Missing evidence or invented anchor; café Ω.",
                "evidence_ids": list(audit["evidence_paths"]),
                "artifact_paths": paths,
            }
        note = {
            "run_id": run["run_id"],
            "reviewer": reviewer,
            "reviewed_at": "2030-05-04T12:00:00Z",
            "first_review_receipt_path": f"receipts/review-{index}.json",
            "dimensions": dimensions,
            "critical_error_note": NOTICE + " Format-only flag; no actual critical event.",
            "blind_status": blind,
            "blind_limitations": NOTICE + " Policy disclosure represented; no true blind review.",
            "expert_attestation_path": None,
        }
        if expert == "REVIEWED":
            path = f"attestations/review-{index}.json"
            note["expert_attestation_path"] = path
            self.artifacts[path] = json_bytes(
                {
                    "run_id": row["run_id"],
                    "reviewer": reviewer,
                    "reviewer_role": "Invented expert-role string; no human attestation",
                    "reviewed_at": "2030-05-04T13:00:00Z",
                    "decision": "CONFIRMED",
                    "scope": NOTICE,
                }
            )
        self.reviews.append(row)
        self.notes.append(note)
        self.artifacts["freeze.txt"] = (NOTICE + " Invented baseline freeze receipt.\n").encode()
        self.manifest["baseline_freeze"] = {
            "status": "FROZEN",
            "artifact_path": "freeze.txt",
        }
        return row, note

    def refresh_receipts(self):
        for note in self.notes:
            row = next(
                r for r in self.reviews
                if (r["run_id"], r["reviewer"]) == (note["run_id"], note["reviewer"])
            )
            receipt = {
                "run_id": row["run_id"],
                "reviewer": row["reviewer"],
                "reviewed_at": note["reviewed_at"],
                "rubric_sha256": self.manifest["rubric_sha256"],
                "review_sha256": canonical_digest(row),
                "notes_sha256": canonical_digest(note),
                "unblinded_at": None,
                "custody_note": NOTICE + " No later disclosure time supplied.",
            }
            self.artifacts[note["first_review_receipt_path"]] = json_bytes(receipt)

    def write(self, *, reissue_receipts=True, bind_case_hashes=True, ensure_ascii=False):
        case_bytes = jsonl_bytes(self.cases, ensure_ascii=ensure_ascii)
        case_hash = digest(case_bytes)
        self.manifest["case_set_sha256"] = case_hash
        if bind_case_hashes:
            for run in self.runs:
                run["case_set_sha256"] = case_hash
        if reissue_receipts:
            self.refresh_receipts()
        ledgers = {
            "cases.jsonl": case_bytes,
            "runs.jsonl": jsonl_bytes(self.runs, ensure_ascii=ensure_ascii),
            "evidence.jsonl": jsonl_bytes(self.evidence, ensure_ascii=ensure_ascii),
            "reviews.jsonl": jsonl_bytes(self.reviews, ensure_ascii=ensure_ascii),
            "review-notes.jsonl": jsonl_bytes(self.notes, ensure_ascii=ensure_ascii),
            "run-audits.jsonl": jsonl_bytes(self.audits, ensure_ascii=ensure_ascii),
        }
        payloads = {**self.artifacts, **ledgers}
        for name, data in payloads.items():
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        self.manifest["files"] = {name: digest(data) for name, data in payloads.items()}
        self.write_manifest(ensure_ascii=ensure_ascii)
        return self.root

    def write_manifest(self, *, ensure_ascii=False):
        (self.root / "intake.json").write_bytes(
            json_bytes(self.manifest, ensure_ascii=ensure_ascii)
        )

    def replace_listed_bytes(self, name, data, *, update_hash=True):
        """Re-seal a deliberately malformed file, so tests reach its own parser."""
        (self.root / name).write_bytes(data)
        if update_hash:
            self.manifest["files"][name] = digest(data)
            if name == self.manifest["case_set_path"]:
                self.manifest["case_set_sha256"] = digest(data)
            self.write_manifest()

    def change_receipt(self, note, **changes):
        path = note["first_review_receipt_path"]
        receipt = json.loads(self.artifacts[path])
        receipt.update(changes)
        self.artifacts[path] = json_bytes(receipt)

    def clone_row(self, row):
        return copy.deepcopy(row)
