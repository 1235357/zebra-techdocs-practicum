"""Contract-based tests authored without reading validator implementation.

All cases, outputs, source files, ratings, and expert attestations are invented.
The pilot-shaped examples test syntax, never authentic forums or real results.
No network, model call, credential, or actual human review is used.

Run from module07: python -m unittest discover -s review/tests -v
"""

from __future__ import annotations

import copy
import json
import json.scanner
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from review import validate
from review.tests._fixtures import (
    Bundle,
    DIMENSIONS,
    MODULE_DIR,
    NOTICE,
    REVIEW_DIR,
    canonical_digest,
    digest,
    json_bytes,
    jsonl_bytes,
)


SUCCESS_KEYS = {
    "validation_status", "review_state", "dataset_role", "real_evaluation",
    "counts", "critical_error_records", "dimension_counts",
    "off_protocol_records", "incomplete_records",
}
COUNT_KEYS = {
    "cases", "run_records", "producer_declared_invocations",
    "not_run_or_blocked", "artifact_records", "protocol", "reviewed_runs",
    "review_rows", "pending_expert_rows",
}


class ValidateContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="module07-invented-tests-")
        self.addCleanup(self.temp.cleanup)
        self.parent = Path(self.temp.name)
        self.sequence = 0

    def bundle(self, *, role="fixture"):
        self.sequence += 1
        return Bundle(self.parent / f"bundle-{self.sequence}", role=role)

    def accepted(self, bundle, **write_options):
        path = bundle.write(**write_options)
        report = validate.validate_bundle(path)
        self.assertEqual(report["validation_status"], "PASS")
        self.assertEqual(set(report), SUCCESS_KEYS)
        self.assertEqual(set(report["counts"]), COUNT_KEYS)
        self.assertEqual(set(report["dimension_counts"]), set(DIMENSIONS))
        for counts in report["dimension_counts"].values():
            self.assertEqual(set(counts), {"0", "1", "2", "UNSCORABLE"})
            for value in counts.values():
                self.assertIs(type(value), int)
                self.assertGreaterEqual(value, 0)
        return report

    def rejected(self, bundle, **write_options):
        path = bundle.write(**write_options)
        with self.assertRaises(validate.ValidationError):
            validate.validate_bundle(path)

    def cli(self, path, *, controlled_decoder=False):
        if controlled_decoder:
            # Exercise the real stdlib fallback scanner, not an invented depth
            # rule. The native C scanner need not share Python's recursion
            # budget. All changed interpreter state is restored in finally.
            wrapper = """
import json
import json.scanner
import runpy
import sys
previous_limit = sys.getrecursionlimit()
previous_scanner = json.scanner.make_scanner
previous_decoder = json._default_decoder
try:
    sys.setrecursionlimit(256)
    json.scanner.make_scanner = json.scanner.py_make_scanner
    json._default_decoder = json.JSONDecoder()
    try:
        json.loads("[" * 320 + "0" + "]" * 320)
    except RecursionError:
        pass
    else:
        raise RuntimeError("Controlled decoder did not exhaust its recursion budget")
    sys.argv = sys.argv[1:]
    runpy.run_path(sys.argv[0], run_name="__main__")
finally:
    json._default_decoder = previous_decoder
    json.scanner.make_scanner = previous_scanner
    sys.setrecursionlimit(previous_limit)
"""
            command = [
                sys.executable, "-c", wrapper, str(REVIEW_DIR / "validate.py"),
                "--bundle", str(path),
            ]
        else:
            command = [
                sys.executable, str(REVIEW_DIR / "validate.py"), "--bundle", str(path),
            ]
        return subprocess.run(
            command,
            cwd=MODULE_DIR,
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )

    def assert_cli_failure(self, path, **cli_options):
        result = self.cli(path, **cli_options)
        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
        self.assertEqual(result.stderr.strip(), "")
        body = json.loads(result.stdout)
        self.assertEqual(set(body), {"validation_status", "errors"})
        self.assertEqual(body["validation_status"], "FAIL")
        self.assertIsInstance(body["errors"], list)
        self.assertTrue(body["errors"])
        for error in body["errors"]:
            self.assertEqual(set(error), {"path", "message"})
            self.assertTrue(error["path"] is None or isinstance(error["path"], str))
            self.assertIsInstance(error["message"], str)
            self.assertTrue(error["message"].strip())
        self.assertNotIn("Traceback", result.stdout + result.stderr)

    def test_empty_ledgers_have_exact_zero_counts_and_no_real_claim(self):
        for role, real_evaluation in (("fixture", False), ("pilot", None)):
            with self.subTest(role=role):
                b = self.bundle(role=role)
                report = self.accepted(b)
                self.assertEqual(report["review_state"], "NOT_RUN")
                self.assertEqual(report["dataset_role"], role)
                self.assertIs(report["real_evaluation"], real_evaluation)
                self.assertEqual(report["counts"], {
                    "cases": 0,
                    "run_records": 0,
                    "producer_declared_invocations": 0,
                    "not_run_or_blocked": {"NOT_RUN": 0, "BLOCKED": 0},
                    "artifact_records": {"COMPLETE": 0, "INCOMPLETE": 0},
                    "protocol": {"MATCHED": 0, "DEVIATION": 0, "UNKNOWN": 0},
                    "reviewed_runs": 0,
                    "review_rows": 0,
                    "pending_expert_rows": 0,
                })
                self.assertEqual(report["critical_error_records"], [])
                self.assertEqual(report["off_protocol_records"], [])
                self.assertEqual(report["incomplete_records"], [])
                for value in report["dimension_counts"].values():
                    self.assertEqual(value, {"0": 0, "1": 0, "2": 0, "UNSCORABLE": 0})

    def test_empty_cli_success_matches_api_and_does_not_modify_input(self):
        b = self.bundle()
        b.write()
        paths = [b.root / "intake.json", *(b.root / p for p in b.manifest["files"])]
        before = {p: p.read_bytes() for p in paths}
        api = validate.validate_bundle(str(b.root))
        result = self.cli(b.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stderr, "")
        self.assertEqual(json.loads(result.stdout), api)
        self.assertEqual({p: p.read_bytes() for p in paths}, before)

    def test_fictional_pilot_shaped_rows_do_not_authenticate_real_evaluation(self):
        b = self.bundle(role="pilot")
        case = b.add_case(pilot_shaped=True)
        b.add_run(case)
        report = self.accepted(b)
        self.assertIn(NOTICE, case["question"])
        self.assertIsNone(report["real_evaluation"])
        self.assertEqual(report["review_state"], "NOT_RUN")

    def test_dataset_role_rejects_wrong_case_kind_partition_or_status(self):
        # v3 still permits only overtly synthetic development rows in fixture
        # mode. This positive control prevents a blanket rejection from looking
        # like successful enforcement of the negative cases below.
        b = self.bundle(role="fixture")
        b.add_case()
        report = self.accepted(b)
        self.assertIs(report["real_evaluation"], False)
        invalid = [
            ("fixture", True, {}),
            ("pilot", False, {}),
            ("pilot", True, {"verification_status": "PENDING"}),
            ("pilot", True, {"partition": "development", "verification_status": "PENDING"}),
            ("pilot", True, {"partition": "development", "verification_status": "BLOCKED"}),
            ("pilot", True, {"kind": "official_faq_dev"}),
            ("pilot", True, {"partition": "development", "kind": "official_faq_dev"}),
            ("pilot", True, {"partition": "development", "kind": "synthetic_fixture"}),
            ("pilot", True, {"source_url": None, "source_observed_at": None}),
            ("fixture", False, {"kind": "official_faq_dev"}),
            ("fixture", False, {"partition": "pilot_holdout"}),
        ]
        for role, shaped, changes in invalid:
            with self.subTest(role=role, changes=changes):
                b = self.bundle(role=role)
                b.add_case(pilot_shaped=shaped).update(changes)
                self.rejected(b)

    def test_receiving_verified_development_preserves_partition_and_raw_bytes(self):
        # Every row is invented, including the forum_real-shaped controls.
        # The holdout arm differs only in the original partition field; it
        # proves the rest of this packet is valid under the pre-v3 receiver.
        for partition in ("pilot_holdout", "development"):
            with self.subTest(partition=partition):
                b = self.bundle(role="pilot")
                case = b.add_case(pilot_shaped=True)
                case["partition"] = partition
                run, audit = b.add_run(case, condition="B_given_evidence")
                source_path = next(iter(audit["evidence_paths"].values()))
                exact_source = (" \t" + NOTICE + "\r\nInvented source café Ω.  \r\n").encode("utf-8")
                b.artifacts[source_path] = exact_source
                b.evidence[0]["content_sha256"] = digest(exact_source)
                b.write()
                paths = ["intake.json", *b.manifest["files"]]
                before = {name: (b.root / name).read_bytes() for name in paths}
                expected_case_hash = digest(before["cases.jsonl"])

                report = validate.validate_bundle(b.root)

                self.assertEqual(set(report), SUCCESS_KEYS)
                self.assertEqual(report["validation_status"], "PASS")
                self.assertEqual(report["dataset_role"], "pilot")
                self.assertIsNone(report["real_evaluation"])
                self.assertEqual(report["review_state"], "NOT_RUN")
                self.assertEqual(report["counts"]["cases"], 1)
                self.assertEqual(report["counts"]["review_rows"], 0)
                self.assertEqual(report["off_protocol_records"], [])
                self.assertEqual({name: (b.root / name).read_bytes() for name in paths}, before)
                stored_case = json.loads(before["cases.jsonl"])
                self.assertEqual(stored_case["partition"], partition)
                self.assertEqual(stored_case["question_version_context"]["fixture_warning"], NOTICE)
                self.assertEqual(b.manifest["case_set_sha256"], expected_case_hash)
                self.assertEqual(run["case_set_sha256"], expected_case_hash)
                self.assertEqual(before[source_path], exact_source)

    def test_receiving_informed_development_first_reviews_retain_deviations(self):
        # Numeric values below are format-only examples, not real assessments.
        # A READY partial reference permits citation 0 while behavior remains U.
        for partition in ("pilot_holdout", "development"):
            for condition in ("A_question_only", "B_given_evidence", "C_retrieval"):
                for protocol, exposure in (("DEVIATION", "EXPOSED"), ("UNKNOWN", "UNKNOWN")):
                    with self.subTest(partition=partition, condition=condition, protocol=protocol):
                        b = self.bundle(role="pilot")
                        case = b.add_case(pilot_shaped=True)
                        case["partition"] = partition
                        run, audit = b.add_run(case, condition=condition)
                        audit.update(
                            protocol_status=protocol,
                            exposure_status=exposure,
                            protocol_note=NOTICE + " Informed/descriptive attempt; no matched comparison.",
                            exposure_note=NOTICE + " Prior protected context exposed or not established.",
                        )
                        scores = dict.fromkeys(DIMENSIONS, "UNSCORABLE")
                        scores.update(citation_support=0, clarification=1, uncertainty=2)
                        review, note = b.add_review(
                            run, reviewer="invented-informed-rater", scores=scores, blind="OPEN"
                        )
                        b.refresh_receipts()
                        b.change_receipt(note, unblinded_at="2030-05-04T11:00:00Z")
                        b.write(reissue_receipts=False)
                        packet_paths = (
                            "cases.jsonl", "reviews.jsonl", "review-notes.jsonl",
                            note["first_review_receipt_path"],
                        )
                        before = {name: (b.root / name).read_bytes() for name in packet_paths}
                        receipt = json.loads(before[note["first_review_receipt_path"]])
                        self.assertEqual(receipt["review_sha256"], canonical_digest(review))
                        self.assertEqual(receipt["notes_sha256"], canonical_digest(note))

                        report = validate.validate_bundle(b.root)

                        self.assertEqual(report["validation_status"], "PASS")
                        self.assertIsNone(report["real_evaluation"])
                        self.assertEqual(report["review_state"], "RECORDED")
                        self.assertEqual(report["counts"]["reviewed_runs"], 1)
                        self.assertEqual(report["counts"]["review_rows"], 1)
                        self.assertEqual(report["counts"]["pending_expert_rows"], 1)
                        self.assertEqual(report["counts"]["artifact_records"], {"COMPLETE": 1, "INCOMPLETE": 0})
                        self.assertEqual(report["counts"]["protocol"]["MATCHED"], 0)
                        self.assertEqual(report["counts"]["protocol"][protocol], 1)
                        self.assertEqual(report["off_protocol_records"], [{
                            key: audit[key] for key in (
                                "run_id", "protocol_status", "protocol_note",
                                "exposure_status", "exposure_note",
                            )
                        }])
                        self.assertEqual(report["dimension_counts"]["citation_support"]["0"], 1)
                        self.assertEqual(report["dimension_counts"]["technical_correctness"]["UNSCORABLE"], 1)
                        self.assertEqual(report["dimension_counts"]["version_fit"]["UNSCORABLE"], 1)
                        self.assertEqual({name: (b.root / name).read_bytes() for name in packet_paths}, before)
                        self.assertEqual(json.loads(before["cases.jsonl"])["partition"], partition)

    def test_receiving_development_matched_positive_controls_and_exposure_gates(self):
        for partition in ("pilot_holdout", "development"):
            for condition in ("A_question_only", "B_given_evidence", "C_retrieval"):
                with self.subTest(partition=partition, condition=condition):
                    b = self.bundle(role="pilot")
                    case = b.add_case(pilot_shaped=True)
                    case["partition"] = partition
                    run, audit = b.add_run(case, condition=condition)
                    # Establish that this exact case/condition is receivable
                    # before a rejection can count as an exposure-gate check.
                    report = self.accepted(b)
                    self.assertIsNone(report["real_evaluation"])
                    self.assertEqual(report["counts"]["protocol"]["MATCHED"], 1)
                    self.assertEqual(report["off_protocol_records"], [])
                    for exposure in ("EXPOSED", "UNKNOWN"):
                        audit["exposure_status"] = exposure
                        self.rejected(b)

    def test_inline_and_file_bindings_preserve_whitespace_unicode_and_newlines(self):
        for mode in ("INLINE", "FILE"):
            with self.subTest(mode=mode):
                b = self.bundle()
                run, audit = b.add_run()
                for field in ("input", "output"):
                    path = audit[field + "_path"]
                    text = " \t" + NOTICE + "\r\ncafé Ω  \n"
                    b.artifacts[path] = text.encode("utf-8")
                    audit[field + "_mode"] = mode
                    run[field] = text if mode == "INLINE" else path
                self.accepted(b)
                if mode == "INLINE":
                    run["output"] = run["output"].strip()
                else:
                    run["output"] = b.artifacts[audit["output_path"]].decode()
                self.rejected(b)

    def test_case_question_hash_uses_exact_utf8_without_stripping(self):
        b = self.bundle()
        run, audit = b.add_run()
        audit["question_sha256"] = digest(b.cases[0]["question"].strip().encode())
        self.rejected(b)

    def test_incomplete_invocation_is_retained_without_scores(self):
        b = self.bundle()
        run, audit = b.add_run(record_status="INCOMPLETE")
        report = self.accepted(b)
        self.assertEqual(report["review_state"], "NOT_RUN")
        self.assertEqual(report["counts"]["producer_declared_invocations"], 1)
        self.assertEqual(report["counts"]["artifact_records"], {"COMPLETE": 0, "INCOMPLETE": 1})
        self.assertEqual(report["incomplete_records"], [{
            "run_id": run["run_id"], "record_note": audit["record_note"],
        }])
        self.assertEqual(report["counts"]["protocol"]["UNKNOWN"], 1)

    def test_incomplete_record_does_not_reject_an_unrelated_complete_review(self):
        b = self.bundle()
        complete, _ = b.add_run()
        b.add_run(record_status="INCOMPLETE")
        b.add_review(complete)
        report = self.accepted(b)
        self.assertEqual(report["counts"]["reviewed_runs"], 1)
        self.assertEqual(report["counts"]["artifact_records"], {"COMPLETE": 1, "INCOMPLETE": 1})

    def test_observed_zero_byte_output_is_distinct_from_missing_capture(self):
        b = self.bundle()
        run, audit = b.add_run(status="FAIL")
        b.artifacts[audit["output_path"]] = b""
        run["output"] = ""
        b.artifacts[audit["tool_trace_path"]] = (
            NOTICE + " Invented trace records a zero-byte response."
        ).encode()
        b.add_review(run)
        report = self.accepted(b)
        self.assertEqual(report["counts"]["artifact_records"]["COMPLETE"], 1)
        self.assertEqual(report["counts"]["review_rows"], 1)
        for counts in report["dimension_counts"].values():
            self.assertEqual(counts["UNSCORABLE"], 1)
        audit["output_path"] = None
        audit["output_mode"] = None
        self.rejected(b)

    def test_null_capture_binding_and_complete_required_paths(self):
        mutations = [
            ("input_path", None), ("output_path", None), ("tool_trace_path", None),
            ("input_mode", None), ("output_mode", None),
        ]
        for field, value in mutations:
            with self.subTest(field=field):
                b = self.bundle()
                run, audit = b.add_run()
                audit[field] = value
                self.rejected(b)
        for field in ("input_path", "tool_trace_path"):
            with self.subTest(empty=field):
                b = self.bundle()
                run, audit = b.add_run()
                b.artifacts[audit[field]] = b""
                if field == "input_path":
                    run["input"] = ""
                self.rejected(b)

    def test_missing_capture_requires_null_mode_and_empty_shared_string(self):
        for mode, output in (("INLINE", ""), (None, "invented remembered text")):
            with self.subTest(mode=mode, output=output):
                b = self.bundle()
                run, audit = b.add_run(record_status="INCOMPLETE")
                audit["output_mode"] = mode
                run["output"] = output
                self.rejected(b)

    def test_noninvocation_metadata_has_no_audit_and_never_creates_review_rows(self):
        b = self.bundle()
        b.add_run(status="NOT_RUN")
        b.add_run(status="BLOCKED")
        report = self.accepted(b)
        self.assertEqual(report["counts"]["not_run_or_blocked"], {"NOT_RUN": 1, "BLOCKED": 1})
        self.assertEqual(report["counts"]["producer_declared_invocations"], 0)
        self.assertEqual(report["counts"]["review_rows"], 0)

    def test_no_review_for_not_run_blocked_or_incomplete(self):
        for status in ("NOT_RUN", "BLOCKED", "INCOMPLETE"):
            with self.subTest(status=status):
                b = self.bundle()
                run, audit = b.add_run()
                b.add_review(run)
                if status == "INCOMPLETE":
                    audit["record_status"] = "INCOMPLETE"
                    audit["protocol_status"] = "UNKNOWN"
                else:
                    run["status"] = status
                    b.audits.clear()
                self.rejected(b)

    def test_pass_fail_audit_bijection(self):
        for variation in ("missing", "duplicate", "orphan", "not_run"):
            with self.subTest(variation=variation):
                b = self.bundle()
                run, audit = b.add_run()
                if variation == "missing":
                    b.audits.clear()
                elif variation == "duplicate":
                    b.audits.append(copy.deepcopy(audit))
                elif variation == "orphan":
                    audit["run_id"] = "not-a-run"
                else:
                    run["status"] = "NOT_RUN"
                self.rejected(b)

    def test_every_matched_condition_requires_isolated_exposure(self):
        for condition in ("A_question_only", "B_given_evidence", "C_retrieval"):
            for exposure in ("EXPOSED", "UNKNOWN"):
                with self.subTest(condition=condition, exposure=exposure):
                    b = self.bundle()
                    run, audit = b.add_run(condition=condition)
                    audit["exposure_status"] = exposure
                    self.rejected(b)

    def test_exposed_or_unknown_conditions_remain_descriptively_reviewable(self):
        for condition in ("A_question_only", "B_given_evidence", "C_retrieval"):
            for protocol, exposure in (("DEVIATION", "EXPOSED"), ("UNKNOWN", "UNKNOWN")):
                with self.subTest(condition=condition, protocol=protocol):
                    b = self.bundle()
                    run, audit = b.add_run(condition=condition)
                    audit.update(protocol_status=protocol, exposure_status=exposure)
                    b.add_review(run)
                    report = self.accepted(b)
                    self.assertEqual(report["counts"]["review_rows"], 1)
                    self.assertEqual(report["counts"]["protocol"]["MATCHED"], 0)
                    self.assertEqual(report["off_protocol_records"], [{
                        key: audit[key] for key in (
                            "run_id", "protocol_status", "protocol_note",
                            "exposure_status", "exposure_note",
                        )
                    }])

    def test_c_zero_hit_capture_is_valid_but_missing_capture_is_not_matched(self):
        b = self.bundle()
        run, audit = b.add_run(condition="C_retrieval")
        self.accepted(b)
        audit.update(retrieval_status="INCOMPLETE", retrieval_path=None)
        self.rejected(b)
        audit["protocol_status"] = "UNKNOWN"
        report = self.accepted(b)
        self.assertEqual(report["counts"]["protocol"]["UNKNOWN"], 1)

    def test_retrieval_path_rules_for_c_and_non_c(self):
        for condition in ("A_question_only", "B_given_evidence", "C_retrieval"):
            with self.subTest(condition=condition):
                b = self.bundle()
                run, audit = b.add_run(condition=condition)
                if condition == "C_retrieval":
                    b.artifacts[audit["retrieval_path"]] = b""
                else:
                    audit["retrieval_path"] = audit["tool_trace_path"]
                self.rejected(b)

    def test_partial_ready_reference_allows_citation_zero_with_unknown_behavior(self):
        b = self.bundle()
        run, audit = b.add_run()
        values = dict.fromkeys(DIMENSIONS, "UNSCORABLE")
        values["citation_support"] = 0
        b.add_review(run, scores=values)
        report = self.accepted(b)
        self.assertEqual(report["dimension_counts"]["citation_support"]["0"], 1)
        self.assertEqual(report["dimension_counts"]["technical_correctness"]["UNSCORABLE"], 1)
        self.assertEqual(report["dimension_counts"]["version_fit"]["UNSCORABLE"], 1)

    def test_pending_or_conflicted_references_limit_only_source_dependent_numeric_scores(self):
        for reference_status in ("PENDING", "CONFLICTED"):
            with self.subTest(reference_status=reference_status):
                b = self.bundle()
                run, audit = b.add_run()
                audit.update(reference_status=reference_status, reference_path=None)
                scores = dict.fromkeys(DIMENSIONS, "UNSCORABLE")
                scores.update(clarification=1, uncertainty=2)
                b.add_review(run, scores=scores)
                self.accepted(b)
            for dimension in DIMENSIONS[:3]:
                with self.subTest(reference_status=reference_status, dimension=dimension):
                    b = self.bundle()
                    run, audit = b.add_run()
                    audit["reference_status"] = reference_status
                    scores = dict.fromkeys(DIMENSIONS, "UNSCORABLE")
                    scores[dimension] = 0
                    b.add_review(run, scores=scores)
                    self.rejected(b)

    def test_ready_reference_requires_nonempty_artifact(self):
        for missing in (True, False):
            with self.subTest(missing=missing):
                b = self.bundle()
                run, audit = b.add_run()
                if missing:
                    audit["reference_path"] = None
                else:
                    b.artifacts[audit["reference_path"]] = b""
                self.rejected(b)

    def test_every_dimension_cites_output_and_numeric_source_dimensions_cite_reference(self):
        for dimension in DIMENSIONS:
            with self.subTest(missing_output=dimension):
                b = self.bundle()
                run, audit = b.add_run()
                review, note = b.add_review(run)
                note["dimensions"][dimension]["artifact_paths"] = []
                self.rejected(b)
        for dimension in DIMENSIONS[:3]:
            with self.subTest(missing_reference=dimension):
                b = self.bundle()
                run, audit = b.add_run()
                review, note = b.add_review(run, scores=dict.fromkeys(DIMENSIONS, 0))
                note["dimensions"][dimension]["artifact_paths"].remove(audit["reference_path"])
                self.rejected(b)

    def test_note_links_reject_unknown_unmapped_cross_case_or_duplicate_references(self):
        for fault in ("unknown_evidence", "cross_case", "unmapped", "duplicate_evidence", "duplicate_path", "unlisted_path"):
            with self.subTest(fault=fault):
                b = self.bundle()
                run, audit = b.add_run()
                review, note = b.add_review(run)
                dimension = note["dimensions"]["citation_support"]
                if fault == "unknown_evidence":
                    dimension["evidence_ids"] = ["absent"]
                elif fault == "cross_case":
                    other_case = b.add_case()
                    other, path = b.add_evidence(other_case)
                    audit["evidence_paths"][other["evidence_id"]] = path
                    dimension["evidence_ids"] = [other["evidence_id"]]
                elif fault == "unmapped":
                    other, path = b.add_evidence(b.cases[0])
                    dimension["evidence_ids"] = [other["evidence_id"]]
                elif fault == "duplicate_evidence":
                    dimension["evidence_ids"] *= 2
                elif fault == "duplicate_path":
                    dimension["artifact_paths"] *= 2
                else:
                    dimension["artifact_paths"].append("unlisted.txt")
                self.rejected(b)

    def test_exact_multirater_critical_unscorable_and_inventory_counts(self):
        b = self.bundle()
        r1, a1 = b.add_run()
        r2, a2 = b.add_run(condition="B_given_evidence", status="FAIL")
        a2.update(protocol_status="DEVIATION", exposure_status="EXPOSED")
        r3, a3 = b.add_run(condition="C_retrieval", record_status="INCOMPLETE")
        b.add_run(status="NOT_RUN")
        b.add_run(status="BLOCKED")
        s1 = dict(zip(DIMENSIONS, (2, 0, "UNSCORABLE", 1, 2)))
        s2 = dict(zip(DIMENSIONS, (1, 1, "UNSCORABLE", 2, "UNSCORABLE")))
        s3 = dict(zip(DIMENSIONS, (0, 0, "UNSCORABLE", "UNSCORABLE", 1)))
        q1, _ = b.add_review(r1, reviewer="invented-rater-one", scores=s1, critical=True)
        b.add_review(r1, reviewer="invented-rater-two", scores=s2, expert="REVIEWED")
        q3, _ = b.add_review(r2, reviewer="invented-rater-three", scores=s3, critical=True)
        report = self.accepted(b)
        self.assertEqual(report["review_state"], "RECORDED")
        self.assertIs(report["real_evaluation"], False)
        self.assertEqual(report["counts"], {
            "cases": 1, "run_records": 5, "producer_declared_invocations": 3,
            "not_run_or_blocked": {"NOT_RUN": 1, "BLOCKED": 1},
            "artifact_records": {"COMPLETE": 2, "INCOMPLETE": 1},
            "protocol": {"MATCHED": 1, "DEVIATION": 1, "UNKNOWN": 1},
            "reviewed_runs": 2, "review_rows": 3, "pending_expert_rows": 2,
        })
        expected = {
            "technical_correctness": (1, 1, 1, 0),
            "citation_support": (2, 1, 0, 0),
            "version_fit": (0, 0, 0, 3),
            "clarification": (0, 1, 1, 1),
            "uncertainty": (0, 1, 1, 1),
        }
        self.assertEqual(report["dimension_counts"], {
            dim: dict(zip(("0", "1", "2", "UNSCORABLE"), values))
            for dim, values in expected.items()
        })
        self.assertEqual(report["critical_error_records"], [
            {"run_id": q["run_id"], "reviewer": q["reviewer"]} for q in (q1, q3)
        ])
        self.assertEqual(report["off_protocol_records"], [
            {key: audit[key] for key in (
                "run_id", "protocol_status", "protocol_note", "exposure_status", "exposure_note"
            )} for audit in (a2, a3)
        ])
        self.assertEqual(report["incomplete_records"], [
            {"run_id": r3["run_id"], "record_note": a3["record_note"]}
        ])

    def test_scores_reject_booleans_floats_strings_and_out_of_range_values(self):
        for dimension in DIMENSIONS:
            for value in (True, False, 0.0, 1.0, 2.0, "1", -1, 3, None):
                with self.subTest(dimension=dimension, value=value):
                    b = self.bundle()
                    row, note = b.add_review()
                    row[dimension] = value
                    self.rejected(b)

    def test_critical_flag_and_explanations_have_strict_types_and_nonblank_text(self):
        for fault in ("critical_int", "rationale", "dimension_reason", "critical_note"):
            with self.subTest(fault=fault):
                b = self.bundle()
                row, note = b.add_review()
                if fault == "critical_int":
                    row["critical_error"] = 1
                elif fault == "rationale":
                    row["rationale"] = " \t\n"
                elif fault == "dimension_reason":
                    note["dimensions"]["uncertainty"]["reason"] = " "
                else:
                    note["critical_error_note"] = "\n"
                self.rejected(b)

    def test_duplicate_case_evidence_run_review_and_note_identities(self):
        for ledger in ("cases", "evidence", "runs", "reviews", "notes"):
            with self.subTest(ledger=ledger):
                b = self.bundle()
                b.add_review()
                rows = getattr(b, ledger)
                rows.append(copy.deepcopy(rows[0]))
                self.rejected(b)

    def test_review_notes_require_exact_bijection(self):
        for fault in ("missing", "orphan", "wrong_reviewer"):
            with self.subTest(fault=fault):
                b = self.bundle()
                row, note = b.add_review()
                b.refresh_receipts()
                if fault == "missing":
                    b.notes.clear()
                elif fault == "orphan":
                    b.reviews.clear()
                else:
                    note["reviewer"] = "different-invented-rater"
                self.rejected(b, reissue_receipts=False)

    def test_exact_row_and_manifest_keys_reject_unannounced_schema_changes(self):
        for target in ("manifest", "case", "run", "evidence", "audit", "review", "note", "dimension"):
            with self.subTest(target=target):
                b = self.bundle()
                row, note = b.add_review()
                values = {
                    "manifest": b.manifest, "case": b.cases[0], "run": b.runs[0],
                    "evidence": b.evidence[0], "audit": b.audits[0], "review": row,
                    "note": note, "dimension": note["dimensions"]["clarification"],
                }
                values[target]["unannounced_field"] = "not in contract"
                self.rejected(b)

    def test_manifest_roles_have_distinct_paths_and_listed_bindings(self):
        b = self.bundle()
        b.manifest["reviews_path"] = b.manifest["runs_path"]
        self.rejected(b)
        b = self.bundle()
        b.write()
        del b.manifest["files"]["cases.jsonl"]
        b.write_manifest()
        with self.assertRaises(validate.ValidationError):
            validate.validate_bundle(b.root)

    def test_case_hash_snapshot_hash_rubric_hash_and_references_are_checked(self):
        for fault in ("run_case_hash", "manifest_case_hash", "snapshot_hash", "null_snapshot_hash", "rubric_hash", "orphan_case"):
            with self.subTest(fault=fault):
                b = self.bundle()
                run, audit = b.add_run()
                b.write()
                if fault == "run_case_hash":
                    run["case_set_sha256"] = "0" * 64
                    self.rejected(b, bind_case_hashes=False)
                elif fault == "manifest_case_hash":
                    b.manifest["case_set_sha256"] = "0" * 64
                    b.write_manifest()
                    with self.assertRaises(validate.ValidationError):
                        validate.validate_bundle(b.root)
                elif fault == "snapshot_hash":
                    b.evidence[0]["content_sha256"] = "0" * 64
                    self.rejected(b)
                elif fault == "null_snapshot_hash":
                    b.evidence[0]["content_sha256"] = None
                    self.rejected(b)
                elif fault == "rubric_hash":
                    b.manifest["rubric_sha256"] = "0" * 64
                    self.rejected(b)
                else:
                    run["case_id"] = "missing-case"
                    self.rejected(b)

    def test_raw_byte_changes_fail_even_when_text_is_visually_similar(self):
        b = self.bundle()
        run, audit = b.add_run()
        b.write()
        path = b.root / audit["output_path"]
        path.write_bytes(path.read_bytes().replace(b"\n", b"\r\n"))
        with self.assertRaises(validate.ValidationError):
            validate.validate_bundle(b.root)

    def test_baseline_freeze_gate_and_nonempty_receipt(self):
        for fault in ("pending", "missing", "empty"):
            with self.subTest(fault=fault):
                b = self.bundle()
                b.add_review()
                if fault == "pending":
                    b.manifest["baseline_freeze"] = {"status": "PENDING", "artifact_path": None}
                elif fault == "missing":
                    b.manifest["baseline_freeze"]["artifact_path"] = None
                else:
                    b.artifacts["freeze.txt"] = b""
                self.rejected(b)

    def test_first_review_hashes_use_independent_canonical_objects_not_raw_lines(self):
        b = self.bundle()
        row, note = b.add_review()
        b.write()
        receipt = json.loads(b.artifacts[note["first_review_receipt_path"]])
        self.assertEqual(receipt["review_sha256"], canonical_digest(row))
        self.assertEqual(receipt["notes_sha256"], canonical_digest(note))
        for name, records in (("reviews.jsonl", [row]), ("review-notes.jsonl", [note])):
            different_layout = b"".join(
                (json.dumps(dict(reversed(list(record.items()))), ensure_ascii=True,
                            separators=(",", ":")) + "\n").encode()
                for record in records
            )
            b.replace_listed_bytes(name, different_layout)
        report = validate.validate_bundle(b.root)
        self.assertEqual(report["validation_status"], "PASS")

    def test_first_review_receipt_detects_changed_scores_critical_flags_and_notes(self):
        for fault in ("score", "critical", "notes"):
            with self.subTest(fault=fault):
                b = self.bundle()
                row, note = b.add_review()
                b.write()
                if fault == "score":
                    row["clarification"] = 1
                elif fault == "critical":
                    row["critical_error"] = True
                else:
                    note["dimensions"]["clarification"]["reason"] += " Changed after receipt."
                self.rejected(b, reissue_receipts=False)

    def test_receipt_fields_match_ids_time_rubric_and_object_hashes(self):
        changes = {
            "run_id": "wrong-run", "reviewer": "wrong-reviewer",
            "reviewed_at": "2030-05-04T12:01:00Z", "rubric_sha256": "0" * 64,
            "review_sha256": "0" * 64, "notes_sha256": "0" * 64,
            "custody_note": " \n",
        }
        for key, value in changes.items():
            with self.subTest(key=key):
                b = self.bundle()
                row, note = b.add_review()
                b.refresh_receipts()
                b.change_receipt(note, **{key: value})
                self.rejected(b, reissue_receipts=False)

    def test_blinded_partial_disclosure_chronology_uses_actual_instants(self):
        for blind in ("BLINDED", "PARTIAL"):
            for disclosure, accepted in (
                ("2030-05-04T10:01:00Z", True),
                ("2030-05-04T10:00:00Z", False),
                ("2030-05-04T09:59:00Z", False),
            ):
                with self.subTest(blind=blind, disclosure=disclosure):
                    b = self.bundle()
                    row, note = b.add_review(blind=blind)
                    note["reviewed_at"] = "2030-05-04T12:00:00+02:00"
                    b.refresh_receipts()
                    b.change_receipt(note, unblinded_at=disclosure)
                    if accepted:
                        self.accepted(b, reissue_receipts=False)
                    else:
                        self.rejected(b, reissue_receipts=False)

    def test_open_review_may_record_prior_disclosure_and_unknown_time_is_explicit(self):
        b = self.bundle()
        row, note = b.add_review(blind="OPEN")
        b.refresh_receipts()
        b.change_receipt(note, unblinded_at="2030-05-04T11:00:00Z")
        self.accepted(b, reissue_receipts=False)
        for blind in ("BLINDED", "PARTIAL", "OPEN"):
            with self.subTest(blind=blind):
                b = self.bundle()
                b.add_review(blind=blind)
                self.accepted(b)

    def test_dates_require_timezone_and_urls_require_http_hostname(self):
        for fault in ("run_time", "review_time", "source_time", "source_pair", "url"):
            with self.subTest(fault=fault):
                b = self.bundle()
                row, note = b.add_review()
                if fault == "run_time":
                    b.runs[0]["started_at"] = "2030-05-04T10:00:00"
                elif fault == "review_time":
                    note["reviewed_at"] = "2030-05-04T12:00:00"
                elif fault == "source_time":
                    b.evidence[0]["observed_at"] = "2030-05-04"
                elif fault == "source_pair":
                    b.cases[0]["source_url"] = "https://fictional.invalid/question"
                else:
                    b.evidence[0]["url"] = "file:///local/source"
                self.rejected(b)

    def test_expert_format_attestation_is_not_authentication_and_time_may_be_later(self):
        b = self.bundle()
        row, note = b.add_review(expert="REVIEWED")
        attestation = json.loads(b.artifacts[note["expert_attestation_path"]])
        self.assertNotEqual(attestation["reviewed_at"], note["reviewed_at"])
        report = self.accepted(b)
        self.assertEqual(report["counts"]["pending_expert_rows"], 0)
        self.assertIs(report["real_evaluation"], False)

    def test_reviewed_requires_exact_bound_nonblank_attestation(self):
        invalid = [
            ("missing", None), ("run_id", "other-run"), ("reviewer", "other-rater"),
            ("reviewer_role", " "), ("scope", "\n"), ("decision", "PASS"),
            ("reviewed_at", "2030-05-04T13:00:00"), ("extra", "not allowed"),
        ]
        for field, value in invalid:
            with self.subTest(field=field):
                b = self.bundle()
                row, note = b.add_review(expert="REVIEWED")
                if field == "missing":
                    note["expert_attestation_path"] = None
                else:
                    path = note["expert_attestation_path"]
                    attestation = json.loads(b.artifacts[path])
                    attestation[field] = value
                    b.artifacts[path] = json_bytes(attestation)
                self.rejected(b)

    def test_pending_expert_cannot_attach_a_reviewed_attestation_claim(self):
        b = self.bundle()
        row, note = b.add_review(expert="REVIEWED")
        row["expert_status"] = "PENDING"
        self.rejected(b)

    def test_invalid_paths_casefold_collisions_and_manifest_self_listing(self):
        invalid = ("", ".", "..", "./x", "a//x", "a/../x", "/absolute", "a\\x", "C:x", "a\x00x", "a/./x", "a/")
        for name in invalid:
            with self.subTest(name=name):
                b = self.bundle()
                b.write()
                b.manifest["files"][name] = digest(b"")
                b.write_manifest()
                with self.assertRaises(validate.ValidationError):
                    validate.validate_bundle(b.root)
        b = self.bundle()
        b.artifacts.update({"Extra.txt": b"one", "extra.TXT": b"two"})
        self.rejected(b)
        b = self.bundle()
        b.write()
        b.manifest["files"]["intake.json"] = digest((b.root / "intake.json").read_bytes())
        b.write_manifest()
        with self.assertRaises(validate.ValidationError):
            validate.validate_bundle(b.root)

    def test_symlink_root_manifest_file_and_component_are_rejected(self):
        b = self.bundle()
        b.write()
        alias = self.parent / "linked-bundle"
        alias.symlink_to(b.root, target_is_directory=True)
        with self.assertRaises(validate.ValidationError):
            validate.validate_bundle(alias)
        for kind in ("manifest", "file", "component"):
            with self.subTest(kind=kind):
                b = self.bundle()
                b.write()
                outside = self.parent / f"outside-{kind}"
                if kind == "manifest":
                    outside.write_bytes((b.root / "intake.json").read_bytes())
                    (b.root / "intake.json").unlink()
                    (b.root / "intake.json").symlink_to(outside)
                elif kind == "file":
                    outside.write_bytes(b"")
                    (b.root / "cases.jsonl").unlink()
                    (b.root / "cases.jsonl").symlink_to(outside)
                else:
                    outside.mkdir()
                    (outside / "object.txt").write_bytes(b"fixture")
                    (b.root / "linked").symlink_to(outside, target_is_directory=True)
                    b.manifest["files"]["linked/object.txt"] = digest(b"fixture")
                    b.write_manifest()
                with self.assertRaises(validate.ValidationError):
                    validate.validate_bundle(b.root)

    def test_missing_listed_file_directory_and_missing_bundle_are_input_errors(self):
        for fault in ("missing_file", "directory"):
            with self.subTest(fault=fault):
                b = self.bundle()
                b.write()
                path = b.root / "cases.jsonl"
                path.unlink()
                if fault == "directory":
                    path.mkdir()
                with self.assertRaises(validate.ValidationError):
                    validate.validate_bundle(b.root)
                self.assert_cli_failure(b.root)
        self.assert_cli_failure(self.parent / "absent-bundle")

    def test_unlisted_files_are_ignored_and_never_become_scores(self):
        b = self.bundle()
        b.write()
        (b.root / "unlisted-invalid.json").write_bytes(b"\xffnot-json")
        report = validate.validate_bundle(b.root)
        self.assertEqual(report["review_state"], "NOT_RUN")
        self.assertEqual(report["counts"]["review_rows"], 0)

    def test_scaled_file_and_aggregate_limits_include_exact_boundary(self):
        self.assertEqual(validate.MAX_FILE_BYTES, 32 * 1024 * 1024)
        self.assertEqual(validate.MAX_TOTAL_BYTES, 128 * 1024 * 1024)
        limit = max(16384, len((REVIEW_DIR / "rubric.md").read_bytes()) + 1024)
        b = self.bundle()
        b.artifacts["boundary.bin"] = b"x" * limit
        b.write()
        with patch.object(validate, "MAX_FILE_BYTES", limit), patch.object(validate, "MAX_TOTAL_BYTES", limit):
            report = validate.validate_bundle(b.root)
            self.assertEqual(report["validation_status"], "PASS")
        with patch.object(validate, "MAX_FILE_BYTES", limit), patch.object(validate, "MAX_TOTAL_BYTES", limit - 1):
            with self.assertRaises(validate.ValidationError):
                validate.validate_bundle(b.root)
        b.artifacts["boundary.bin"] += b"x"
        b.write()
        with patch.object(validate, "MAX_FILE_BYTES", limit), patch.object(validate, "MAX_TOTAL_BYTES", limit * 2):
            with self.assertRaises(validate.ValidationError):
                validate.validate_bundle(b.root)

    def test_bootstrap_manifest_has_a_bounded_read_separate_from_listed_total(self):
        b = self.bundle()
        b.write()
        limit = max(16384, len((REVIEW_DIR / "rubric.md").read_bytes()) + 1024)
        path = b.root / "intake.json"
        raw = path.read_bytes()
        path.write_bytes(raw + b" " * (limit + 1 - len(raw)))
        with patch.object(validate, "MAX_FILE_BYTES", limit):
            with self.assertRaises(validate.ValidationError):
                validate.validate_bundle(b.root)

    def test_duplicate_json_keys_are_rejected_in_manifest_and_nested_ledger_objects(self):
        b = self.bundle()
        b.write()
        manifest_path = b.root / "intake.json"
        raw = manifest_path.read_bytes()
        manifest_path.write_bytes(raw.replace(b"{", b'{"format_version":"07-intake-v1",', 1))
        self.assert_cli_failure(b.root)
        b = self.bundle()
        case = b.add_case()
        case["question_version_context"] = {"duplicate_probe": "first"}
        b.write()
        raw = (b.root / "cases.jsonl").read_bytes().replace(
            b'"duplicate_probe": "first"',
            b'"duplicate_probe":"first","duplicate_probe":"second"',
        )
        b.replace_listed_bytes("cases.jsonl", raw)
        with self.assertRaises(validate.ValidationError):
            validate.validate_bundle(b.root)
        self.assert_cli_failure(b.root)

    def test_blank_jsonl_lines_are_rejected_but_normal_final_terminator_is_valid(self):
        b = self.bundle()
        b.add_case()
        self.accepted(b)
        for raw in (b"\n", b" \n", (b.root / "cases.jsonl").read_bytes() + b"\n"):
            with self.subTest(raw_length=len(raw)):
                b.replace_listed_bytes("cases.jsonl", raw)
                with self.assertRaises(validate.ValidationError):
                    validate.validate_bundle(b.root)

    def test_invalid_utf8_and_unpaired_surrogates_have_json_error_envelopes(self):
        b = self.bundle()
        case = b.add_case()
        case["question_version_context"] = {"probe": "BAD_UTF8_PROBE"}
        b.write()
        raw = (b.root / "cases.jsonl").read_bytes().replace(b"BAD_UTF8_PROBE", b"bad-\xff")
        b.replace_listed_bytes("cases.jsonl", raw)
        with self.assertRaises(validate.ValidationError):
            validate.validate_bundle(b.root)
        self.assert_cli_failure(b.root)
        for value in ("\ud800", "\udfff"):
            for position in ("key", "value"):
                with self.subTest(value=repr(value), position=position):
                    b = self.bundle()
                    case = b.add_case()
                    case["question_version_context"] = (
                        {value: "ordinary"} if position == "key" else {"ordinary": value}
                    )
                    b.write(ensure_ascii=True)
                    with self.assertRaises(validate.ValidationError):
                        validate.validate_bundle(b.root)
                    self.assert_cli_failure(b.root)

    def test_valid_astral_unicode_is_not_rejected_as_surrogate_json_escape(self):
        b = self.bundle()
        b.add_case()["question_version_context"] = {"valid": "\U0001f30d"}
        self.accepted(b, ensure_ascii=True)

    def test_actual_content_artifacts_reject_invalid_utf8_without_replacement(self):
        b = self.bundle()
        run, audit = b.add_run()
        b.artifacts[audit["output_path"]] = b"bad-\xff"
        run["output"] = "bad-\ufffd"
        self.rejected(b)

    def test_nonfinite_overflow_oversized_numbers_and_decoder_recursion_are_input_errors(self):
        tokens = [
            "NaN", "Infinity", "-Infinity", "1e309", "-1e309",
            "9" * 257, "0." + "1" * 255,
        ]
        for token in tokens:
            with self.subTest(token_type=token[:20], length=len(token)):
                b = self.bundle()
                run, audit = b.add_run()
                run["settings"]["probe"] = "RAW_NUMBER_PROBE"
                b.write()
                raw = (b.root / "runs.jsonl").read_bytes().replace(
                    b'"RAW_NUMBER_PROBE"', token.encode("ascii")
                )
                b.replace_listed_bytes("runs.jsonl", raw)
                with self.assertRaises(validate.ValidationError):
                    validate.validate_bundle(b.root)
                self.assert_cli_failure(b.root)

        # The contract rejects actual decoder exhaustion; it does not publish a
        # maximum nesting depth. Prove the exhaustion precondition using the
        # stdlib fallback scanner under a controlled, restored Python budget.
        b = self.bundle()
        run, audit = b.add_run()
        run["settings"]["probe"] = "RAW_NUMBER_PROBE"
        b.write()
        token = "[" * 320 + "0" + "]" * 320
        raw = (b.root / "runs.jsonl").read_bytes().replace(
            b'"RAW_NUMBER_PROBE"', token.encode("ascii")
        )
        b.replace_listed_bytes("runs.jsonl", raw)
        previous_limit = sys.getrecursionlimit()
        previous_scanner = json.scanner.make_scanner
        previous_decoder = json._default_decoder
        try:
            sys.setrecursionlimit(256)
            with patch.object(json.scanner, "make_scanner", json.scanner.py_make_scanner):
                with patch.object(json, "_default_decoder", json.JSONDecoder()):
                    with self.assertRaises(RecursionError):
                        json.loads(raw)
                    with self.assertRaises(validate.ValidationError):
                        validate.validate_bundle(b.root)
        finally:
            sys.setrecursionlimit(previous_limit)
        self.assertEqual(sys.getrecursionlimit(), previous_limit)
        self.assertIs(json.scanner.make_scanner, previous_scanner)
        self.assertIs(json._default_decoder, previous_decoder)
        self.assert_cli_failure(b.root, controlled_decoder=True)

    def test_256_character_number_tokens_are_accepted_without_integer_float_coercion(self):
        for token in ("9" * 256, "0." + "1" * 254):
            with self.subTest(token_prefix=token[:3]):
                b = self.bundle()
                run, audit = b.add_run()
                run["settings"]["probe"] = "RAW_NUMBER_PROBE"
                b.write()
                raw = (b.root / "runs.jsonl").read_bytes().replace(
                    b'"RAW_NUMBER_PROBE"', token.encode()
                )
                b.replace_listed_bytes("runs.jsonl", raw)
                report = validate.validate_bundle(b.root)
                self.assertEqual(report["validation_status"], "PASS")

    def test_nonnegative_measurements_exclude_bools_and_allow_unknown_null(self):
        for field in ("latency_ms", "cost"):
            for value in (True, False, -1, -0.01):
                with self.subTest(field=field, value=value):
                    b = self.bundle()
                    run, audit = b.add_run()
                    run[field] = value
                    self.rejected(b)
        b = self.bundle()
        run, audit = b.add_run()
        run.update(latency_ms=0, cost=0.25)
        self.accepted(b)

    def test_syntactically_invalid_json_and_top_level_nonobjects_have_fail_envelopes(self):
        for raw in (b"{", b"[]", b"null", b"true"):
            with self.subTest(raw=raw):
                b = self.bundle()
                b.write()
                (b.root / "intake.json").write_bytes(raw)
                self.assert_cli_failure(b.root)


if __name__ == "__main__":
    unittest.main()
