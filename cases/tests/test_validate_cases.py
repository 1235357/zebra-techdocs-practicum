"""Offline integrity checks using disposable copies of the selected case bundle.

The production bundle is validated before any fixture-derived check runs. A
missing or invalid production fixture is an error, never a skipped success.
Synthetic mutations remain in temporary directories and are never case data.
Run from the repository root with:
    python3 -m unittest discover -s cases/tests -v
"""

from __future__ import annotations

import copy
import csv
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


CASES_DIR = Path(__file__).resolve().parents[1]
VALIDATOR_PATH = CASES_DIR / "validate_cases.py"
DATA_FILES = (
    "questions.json",
    "question-only.json",
    "case_inventory.json",
    "source_observations.json",
    "dedup.csv",
)

sys.path.insert(0, str(CASES_DIR))
import validate_cases as validator  # noqa: E402


class UrlIdentityTests(unittest.TestCase):
    def test_known_tracking_keys_are_removed_without_changing_path_case(self):
        actual = validator.normalize_source_url(
            "HTTPS://StackOverflow.COM/questions/12345/Keep-Case/"
            "?utm_source=mail&Case=Keep&UTM_CAMPAIGN=run&gClId=1"
            "&FBCLID=2&MsClKiD=3#answer"
        )
        self.assertEqual(
            actual, "https://stackoverflow.com/questions/12345/Keep-Case?Case=Keep"
        )

    def test_unknown_query_pairs_keep_order_repetitions_and_blank_values(self):
        actual = validator.normalize_source_url(
            "https://example.org/Path/?x=1&utm_medium=mail&blank=&x=2"
            "&unknown=A&unknown=&utm=keep&gclid_extra=yes&myutm_source=keep"
            "&utm_source=remove&tag=Python&gclid=remove#part"
        )
        self.assertEqual(
            actual,
            "https://example.org/Path?x=1&blank=&x=2&unknown=A&unknown="
            "&utm=keep&gclid_extra=yes&myutm_source=keep&tag=Python",
        )

    def test_root_slash_is_preserved(self):
        self.assertEqual(
            validator.normalize_source_url("HTTP://Example.ORG/#fragment"),
            "http://example.org/",
        )

    def test_opaque_unknown_query_values_remain_exact_and_distinct(self):
        normalized_urls = []
        thread_keys = []
        for token in ("%FF", "%FE"):
            with self.subTest(token=token):
                url = (
                    f"HTTPS://Example.ORG/Path/?token={token}"
                    "&repeat=one&repeat=&bare&blank=&%75tm_source=remove"
                    "&g%63lid=remove&literal=%2f%2F#fragment"
                )
                expected = (
                    f"https://example.org/Path?token={token}"
                    "&repeat=one&repeat=&bare&blank=&literal=%2f%2F"
                )
                normalized = validator.normalize_source_url(url)
                identity = validator.thread_key(url)
                normalized_urls.append(normalized)
                thread_keys.append(identity)
                self.assertEqual(normalized, expected)
                self.assertEqual(identity, expected)
        self.assertNotEqual(normalized_urls[0], normalized_urls[1])
        self.assertNotEqual(thread_keys[0], thread_keys[1])

    def test_unsafe_or_non_http_urls_are_rejected(self):
        for url in (
            "",
            "/questions/12345/example",
            "ftp://example.org/file",
            "https://user:password@example.org/questions/12345/example",
        ):
            with self.subTest(url=url), self.assertRaises(ValueError):
                validator.normalize_source_url(url)

    def test_alternate_slugs_and_fragments_share_one_so_thread_identity(self):
        urls = (
            "https://stackoverflow.com/questions/69180232/original-slug",
            "https://stackoverflow.com/questions/69180232/alternate-slug/#answer",
            "HTTP://STACKOVERFLOW.COM/questions/69180232?unknown=retained",
        )
        for url in urls:
            with self.subTest(url=url):
                self.assertEqual(
                    validator.thread_key(url),
                    "stackoverflow.com/questions/69180232",
                )

    def test_other_hosts_and_short_links_are_not_resolved_as_so_questions(self):
        for url in (
            "https://www.stackoverflow.com/questions/12345/a-slug",
            "https://stackoverflow.com.example.org/questions/12345/a-slug",
            "https://stackoverflow.com/q/12345",
            "https://stackoverflow.com/a/12345?unknown=",
            "https://stackoverflow.com/questions/12345letters/a-slug",
            "https://stackoverflow.com/Questions/12345/a-slug",
        ):
            with self.subTest(url=url):
                self.assertEqual(
                    validator.thread_key(url), validator.normalize_source_url(url)
                )


class BundleIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture_bytes = {}
        for name in DATA_FILES:
            path = CASES_DIR / name
            if not path.is_file():
                raise AssertionError(f"Required production fixture is missing: {path}")
            cls.fixture_bytes[name] = path.read_bytes()
        errors = validator.validate_bundle(CASES_DIR)
        if errors:
            raise AssertionError(
                "Production fixture must pass before mutation checks:\n"
                + "\n".join(str(error) for error in errors)
            )

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="module01-validator-")
        self.addCleanup(temporary.cleanup)
        self.cases_dir = Path(temporary.name)
        self.restore_fixture()

    def restore_fixture(self):
        for name, raw in self.fixture_bytes.items():
            (self.cases_dir / name).write_bytes(raw)

    def fresh_json(self, name):
        return json.loads(self.fixture_bytes[name])

    def write_json(self, name, value):
        raw = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        (self.cases_dir / name).write_bytes(raw)
        return raw

    def refresh_projection(self, questions, raw):
        """Keep derived metadata consistent while testing another invariant.

        This explicit expected-field copy deliberately does not call the
        validator: malformed nested structures must reach validate_bundle.
        """
        projection = self.fresh_json("question-only.json")
        projection["contract_version"] = questions["contract_version"]
        projection["case_set_version"] = questions["case_set_version"]
        projection["questions_sha256"] = hashlib.sha256(raw).hexdigest()
        projection["cases"] = [
            {key: copy.deepcopy(case[key]) for key in (
                "case_id", "question", "question_version_context"
            )}
            for case in questions["cases"]
        ]
        self.write_json("question-only.json", projection)

    def write_questions(self, questions):
        raw = self.write_json("questions.json", questions)
        self.refresh_projection(questions, raw)

    def assert_rejected(self):
        errors = validator.validate_bundle(self.cases_dir)
        self.assertIsInstance(errors, list)
        self.assertTrue(all(isinstance(error, str) for error in errors), errors)
        self.assertTrue(errors, "The deliberately corrupted bundle was accepted")
        return errors

    def test_production_bundle_and_exact_temporary_copy_pass(self):
        self.assertEqual(validator.validate_bundle(CASES_DIR), [])
        self.assertEqual(validator.validate_bundle(self.cases_dir), [])

    def test_projection_is_exact_allowlisted_copy_with_raw_byte_hash(self):
        raw = self.fixture_bytes["questions.json"]
        questions = self.fresh_json("questions.json")
        projected = validator.project_questions(raw)
        self.assertEqual(
            set(projected),
            {"contract_version", "case_set_version", "questions_sha256", "cases"},
        )
        self.assertEqual(projected["contract_version"], questions["contract_version"])
        self.assertEqual(projected["case_set_version"], questions["case_set_version"])
        self.assertEqual(projected["questions_sha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual(len(projected["cases"]), len(questions["cases"]))
        for original, actual in zip(questions["cases"], projected["cases"]):
            self.assertEqual(set(actual), {"case_id", "question", "question_version_context"})
            for key in actual:
                self.assertEqual(actual[key], original[key])
        self.assertEqual(projected, self.fresh_json("question-only.json"))

    def test_projection_hash_changes_with_equivalent_json_bytes(self):
        original_raw = self.fixture_bytes["questions.json"]
        compact_raw = json.dumps(
            self.fresh_json("questions.json"), ensure_ascii=False, separators=(",", ":")
        ).encode("utf-8")
        original = validator.project_questions(original_raw)
        compact = validator.project_questions(compact_raw)
        self.assertNotEqual(original_raw, compact_raw)
        self.assertEqual(original["cases"], compact["cases"])
        self.assertNotEqual(original["questions_sha256"], compact["questions_sha256"])
        self.assertEqual(compact["questions_sha256"], hashlib.sha256(compact_raw).hexdigest())

    def test_projection_parser_rejects_duplicate_root_and_nested_json_keys(self):
        raw = json.dumps(self.fresh_json("questions.json")).encode("utf-8")
        for marker in (
            b'"contract_version": "1.0"',
            b'"input_representation": "concise_paraphrase"',
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, raw)
                duplicate = raw.replace(marker, marker + b", " + marker, 1)
                with self.assertRaises(ValueError):
                    validator.project_questions(duplicate)

    def test_projection_parser_rejects_nonfinite_numbers(self):
        for number in (float("nan"), float("inf"), -float("inf")):
            with self.subTest(number=str(number)):
                questions = self.fresh_json("questions.json")
                questions["cases"][0]["question_version_context"]["android_version"] = number
                with self.assertRaises(ValueError):
                    validator.project_questions(json.dumps(questions).encode("utf-8"))

    def test_blank_model_input_strings_are_rejected(self):
        for location in ("question", "device_model", "code_facts"):
            with self.subTest(location=location):
                questions = self.fresh_json("questions.json")
                case = questions["cases"][0]
                if location == "question":
                    case["question"] = " \t\n "
                elif location == "code_facts":
                    case["question_version_context"]["code_facts"] = [""]
                else:
                    case["question_version_context"][location] = ""
                self.write_questions(questions)
                with self.assertRaises(ValueError):
                    validator.project_questions((self.cases_dir / "questions.json").read_bytes())
                self.assert_rejected()

    def test_duplicate_json_keys_are_rejected_in_every_json_input(self):
        for name in DATA_FILES:
            if not name.endswith(".json"):
                continue
            with self.subTest(file=name):
                self.restore_fixture()
                parsed = self.fresh_json(name)
                key = next(iter(parsed))
                repeated = json.dumps(key) + ": " + json.dumps(parsed[key]) + ","
                raw = self.fixture_bytes[name].replace(b"{", b"{" + repeated.encode("utf-8"), 1)
                (self.cases_dir / name).write_bytes(raw)
                if name == "questions.json":
                    self.refresh_projection(parsed, raw)
                self.assert_rejected()

    def test_nonfinite_json_is_rejected_by_bundle_validation(self):
        questions = self.fresh_json("questions.json")
        questions["cases"][0]["question_version_context"]["android_version"] = float("nan")
        self.write_questions(questions)
        self.assert_rejected()

    def test_duplicate_so_thread_with_alternate_slug_is_rejected(self):
        questions = self.fresh_json("questions.json")
        first, second = questions["cases"][:2]
        self.assertNotEqual(first["case_id"], second["case_id"])
        question_id = first["case_id"].removeprefix("DW-SO-")
        second["source_url"] = (
            f"https://stackoverflow.com/questions/{question_id}/synthetic-alias#fragment"
        )
        self.write_questions(questions)
        observations = self.fresh_json("source_observations.json")
        for source in observations["sources"]:
            if source["case_id"] == second["case_id"]:
                source["source_url"] = second["source_url"]
        self.write_json("source_observations.json", observations)
        self.assert_rejected()

    def test_recursive_answer_fields_and_nonstring_code_facts_are_rejected(self):
        for location in ("context", "installed_version", "api_version", "code_facts"):
            with self.subTest(location=location):
                questions = self.fresh_json("questions.json")
                context = questions["cases"][0]["question_version_context"]
                if location == "context":
                    context["answer"] = {"nested": [{"solution": "synthetic fixture"}]}
                elif location == "installed_version":
                    context["datawedge_version"] = {
                        "source_label": "DataWedge version", "value": "7.0",
                        "answer": {"text": "synthetic fixture"},
                    }
                elif location == "api_version":
                    context["reported_datawedge_api_version"] = {
                        "source_label": "DataWedge API version", "value": "7.0",
                        "rubric": ["synthetic fixture"],
                    }
                else:
                    context["code_facts"] = [{"reference_answer": "synthetic fixture"}]
                self.write_questions(questions)
                self.assert_rejected()

    def test_source_urls_cannot_enter_model_visible_text(self):
        for location in ("question", "code_facts", "version_value"):
            with self.subTest(location=location):
                questions = self.fresh_json("questions.json")
                case = questions["cases"][0]
                if location == "question":
                    case["question"] += " See https://example.org/source."
                elif location == "code_facts":
                    case["question_version_context"]["code_facts"].append("See www.example.org/source")
                else:
                    case["question_version_context"]["datawedge_version"] = {
                        "source_label": "DataWedge version", "value": "http://example.org/version",
                    }
                self.write_questions(questions)
                self.assert_rejected()

    def test_source_kind_partition_and_verification_contamination_are_rejected(self):
        for field, value in (
            ("kind", "official_faq_dev"),
            ("kind", "synthetic_fixture"),
            ("partition", "holdout"),
            ("verification_status", "PENDING"),
        ):
            with self.subTest(field=field, value=value):
                questions = self.fresh_json("questions.json")
                questions["cases"][0][field] = value
                self.write_questions(questions)
                self.assert_rejected()

    def test_projection_content_and_order_mismatches_are_rejected(self):
        for mutation in ("content", "order", "extra_field"):
            with self.subTest(mutation=mutation):
                projection = self.fresh_json("question-only.json")
                if mutation == "content":
                    projection["cases"][0]["question"] += " Changed only in the projection."
                elif mutation == "order":
                    projection["cases"].reverse()
                else:
                    projection["cases"][0]["source_url"] = "https://example.org/source"
                self.write_json("question-only.json", projection)
                self.assert_rejected()

    def test_incorrect_source_byte_hash_is_rejected(self):
        projection = self.fresh_json("question-only.json")
        projection["questions_sha256"] = "0" * 64
        self.write_json("question-only.json", projection)
        self.assert_rejected()

    def test_source_kind_and_candidate_counts_must_match(self):
        for field, value in (
            ("selected_forum_real", 6),
            ("selected_official_faq_dev", 1),
            ("selected_synthetic_fixture", 1),
            ("existing_official_faq_dev", 2),
            ("blocked_forum_candidates", 0),
        ):
            with self.subTest(field=field):
                inventory = self.fresh_json("case_inventory.json")
                inventory["counts"][field] = value
                self.write_json("case_inventory.json", inventory)
                self.assert_rejected()

    def test_reported_api_version_cannot_be_relabelled_as_installed_version(self):
        questions = self.fresh_json("questions.json")
        matching = [
            case for case in questions["cases"]
            if case["question_version_context"]["reported_datawedge_api_version"] is not None
        ]
        self.assertTrue(matching, "The frozen production set must retain its reported API-version case")
        context = matching[0]["question_version_context"]
        context["datawedge_version"] = copy.deepcopy(context["reported_datawedge_api_version"])
        context["reported_datawedge_api_version"] = None
        self.write_questions(questions)
        self.assert_rejected()

    def test_reported_api_version_requires_its_exact_source_label(self):
        questions = self.fresh_json("questions.json")
        questions["cases"][0]["question_version_context"]["reported_datawedge_api_version"] = {
            "source_label": "DataWedge version", "value": "7.0",
        }
        self.write_questions(questions)
        self.assert_rejected()

    def test_distinct_sources_cannot_share_casefolded_whitespace_normalized_input(self):
        questions = self.fresh_json("questions.json")
        first, second = questions["cases"][:2]
        self.assertNotEqual(first["case_id"], second["case_id"])
        self.assertNotEqual(validator.thread_key(first["source_url"]), validator.thread_key(second["source_url"]))
        variant = lambda value: " \t".join(value.swapcase().split())
        second["question"] = variant(first["question"])
        second["question_version_context"] = copy.deepcopy(first["question_version_context"])
        context = second["question_version_context"]
        for field in (
            "device_model", "android_version", "development_environment",
            "profile_configuration", "intent_configuration",
        ):
            if isinstance(context[field], str):
                context[field] = variant(context[field])
        context["code_facts"] = [variant(value) for value in context["code_facts"]]
        self.write_questions(questions)
        self.assert_rejected()

    def test_impossible_naive_and_malformed_observation_timestamps_are_rejected(self):
        for timestamp in (
            "2026-02-30T12:00:00+00:00",
            "2026-10-18T12:00:00",
            "2026-10-18T24:00:00Z",
            "not-a-timestamp",
        ):
            with self.subTest(timestamp=timestamp):
                questions = self.fresh_json("questions.json")
                questions["cases"][0]["source_observed_at"] = timestamp
                self.write_questions(questions)
                self.assert_rejected()

    def test_source_observation_timestamp_is_validated_independently(self):
        observations = self.fresh_json("source_observations.json")
        observations["sources"][0]["observed_at"] = "2026-10-18T12:00:00"
        self.write_json("source_observations.json", observations)
        self.assert_rejected()

    def test_source_observation_url_must_match_its_selected_case(self):
        observations = self.fresh_json("source_observations.json")
        observations["sources"][0]["source_url"] = (
            "https://stackoverflow.com/questions/99999999/unrelated-synthetic-fixture"
        )
        self.write_json("source_observations.json", observations)
        self.assert_rejected()

    def test_malformed_field_support_indices_report_scoped_failure_without_traceback(self):
        for label, index in (("unicode_digit", "²"), ("oversized_decimal", "9" * 5000)):
            with self.subTest(index_kind=label):
                observations = self.fresh_json("source_observations.json")
                support = copy.deepcopy(observations["sources"][0]["field_support"][0])
                support["field_path"] = "question_version_context.code_facts." + index
                observations["sources"][0]["field_support"].append(support)
                self.write_json("source_observations.json", observations)
                errors = self.assert_rejected()
                self.assertTrue(
                    any("field_support" in error or "field_path" in error for error in errors),
                    errors,
                )
                result = subprocess.run(
                    [sys.executable, str(VALIDATOR_PATH), "--cases-dir", str(self.cases_dir)],
                    cwd=self.cases_dir, capture_output=True, text=True, timeout=20, check=False,
                )
                self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
                self.assertIn("FAIL", result.stdout)
                self.assertIn("Scope:", result.stdout)
                self.assertNotIn("Traceback", result.stdout + result.stderr)

    def test_every_selected_case_requires_a_source_observation(self):
        observations = self.fresh_json("source_observations.json")
        observations["sources"].pop()
        self.write_json("source_observations.json", observations)
        self.assert_rejected()

    def test_all_ten_within_set_pairs_are_required(self):
        inventory = self.fresh_json("case_inventory.json")
        self.assertEqual(len(inventory["within_set_comparisons"]), 10)
        inventory["within_set_comparisons"].pop()
        self.write_json("case_inventory.json", inventory)
        self.assert_rejected()

    def test_an_excluded_pair_cannot_leave_both_cases_selected(self):
        inventory = self.fresh_json("case_inventory.json")
        inventory["within_set_comparisons"][0]["decision"] = "EXCLUDE"
        self.write_json("case_inventory.json", inventory)
        self.assert_rejected()

    def test_existing_catalog_comparison_records_cannot_be_missing(self):
        inventory = self.fresh_json("case_inventory.json")
        inventory["existing_catalog_comparisons"] = []
        self.write_json("case_inventory.json", inventory)
        self.assert_rejected()

    def test_missing_selected_dedup_row_is_rejected(self):
        reader = csv.DictReader(io.StringIO(self.fixture_bytes["dedup.csv"].decode("utf-8")))
        fieldnames = reader.fieldnames
        rows = list(reader)
        selected = next(index for index, row in enumerate(rows) if row["decision"] == "KEEP")
        del rows[selected]
        with (self.cases_dir / "dedup.csv").open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(rows)
        self.assert_rejected()

    def test_cli_accepts_cases_dir_and_reports_success(self):
        result = subprocess.run(
            [sys.executable, str(VALIDATOR_PATH), "--cases-dir", str(self.cases_dir)],
            cwd=self.cases_dir, capture_output=True, text=True, timeout=20, check=False,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue((result.stdout + result.stderr).strip())

    def test_cli_reports_invalid_fixture_with_exit_one(self):
        inventory = self.fresh_json("case_inventory.json")
        inventory["counts"]["selected_forum_real"] = 999
        self.write_json("case_inventory.json", inventory)
        result = subprocess.run(
            [sys.executable, str(VALIDATOR_PATH), "--cases-dir", str(self.cases_dir)],
            cwd=self.cases_dir, capture_output=True, text=True, timeout=20, check=False,
        )
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertTrue((result.stdout + result.stderr).strip())


if __name__ == "__main__":
    unittest.main()
