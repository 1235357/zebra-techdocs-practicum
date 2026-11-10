"""Stdlib-only offline checks for the fixed two-case report and its build boundary."""

import copy
import hashlib
from html.parser import HTMLParser
import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "mobile_evidence_builder", ROOT / "research-platform/tools/build_mobile_evidence.py")
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)


class ReportParser(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.elements = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))


class MobileEvidenceBuildTests(unittest.TestCase):
    def inputs(self):
        return builder.read_inputs(ROOT)

    def fixture(self):
        temporary = tempfile.TemporaryDirectory(prefix="zebra-mobile-report-")
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        (root / builder.SNAPSHOT).mkdir(parents=True)
        for name in builder.INPUT_SHA256:
            shutil.copyfile(ROOT / builder.SNAPSHOT / name, root / builder.SNAPSHOT / name)
        return root

    def test_checked_in_outputs_are_current(self):
        self.assertEqual(builder.build(ROOT, check=True),
                         ("index.html", "style.css", "question-only.json"))

    def test_generation_is_deterministic_with_fixed_input_bytes(self):
        first = builder.expected_artifacts(ROOT)
        self.assertEqual(first, builder.expected_artifacts(ROOT))
        root = self.fixture()
        builder.build(root)
        before = {path.name: path.read_bytes() for path in (root / builder.OUTPUT).iterdir()}
        builder.build(root)
        after = {path.name: path.read_bytes() for path in (root / builder.OUTPUT).iterdir()}
        self.assertEqual(first, before)
        self.assertEqual(before, after)

    def test_question_download_is_exact_frozen_byte_copy(self):
        _dataset, _questions, _sources, raw = self.inputs()
        output = builder.expected_artifacts(ROOT)["question-only.json"]
        self.assertEqual(output, raw)
        self.assertEqual(hashlib.sha256(output).hexdigest(),
                         builder.INPUT_SHA256["question-only.json"])
        for forbidden in (b"8.1.45", b"reply_summary", b"finding", b"evidence", b"gold", b"archive_member"):
            # Dataset identity contains the word evidence; check field names for that token.
            if forbidden == b"evidence":
                self.assertNotIn(b'"evidence"', output)
            else:
                self.assertNotIn(forbidden, output)

    def test_check_never_writes_or_opens_network(self):
        with patch.object(Path, "write_bytes", side_effect=AssertionError("write forbidden")), \
                patch.object(Path, "write_text", side_effect=AssertionError("write forbidden")), \
                patch.object(Path, "mkdir", side_effect=AssertionError("mkdir forbidden")), \
                patch("socket.socket", side_effect=AssertionError("network forbidden")):
            builder.build(ROOT, check=True)

    def test_missing_outputs_fail_without_creating_anything(self):
        root = self.fixture()
        with self.assertRaisesRegex(ValueError, "missing or stale"):
            builder.build(root, check=True)
        self.assertFalse((root / builder.OUTPUT).exists())

    def test_stale_outputs_fail_without_repairing_them(self):
        root = self.fixture()
        builder.build(root)
        target = root / builder.OUTPUT / "index.html"
        target.write_bytes(b"STALE SENTINEL")
        with self.assertRaisesRegex(ValueError, "missing or stale: index.html"):
            builder.build(root, check=True)
        self.assertEqual(target.read_bytes(), b"STALE SENTINEL")

    def test_each_input_is_pinned_and_cannot_add_a_case_or_answer(self):
        for name in builder.INPUT_SHA256:
            with self.subTest(name=name):
                root = self.fixture()
                target = root / builder.SNAPSHOT / name
                target.write_bytes(target.read_bytes() + b" ")
                with self.assertRaisesRegex(ValueError, "snapshot digest mismatch"):
                    builder.build(root)
                self.assertFalse((root / builder.OUTPUT).exists())

    def test_symlink_inputs_and_outputs_fail_closed(self):
        root = self.fixture()
        source = root / builder.SNAPSHOT / "sources.json"
        source.unlink()
        source.symlink_to(ROOT / builder.SNAPSHOT / "sources.json")
        with self.assertRaisesRegex(ValueError, "Symlink"):
            builder.build(root)
        root = self.fixture()
        output = root / builder.OUTPUT
        output.mkdir(parents=True)
        outside = root / "untouched.html"
        outside.write_bytes(b"UNCHANGED")
        (output / "index.html").symlink_to(outside)
        with self.assertRaisesRegex(ValueError, "Symlink"):
            builder.build(root)
        self.assertEqual(outside.read_bytes(), b"UNCHANGED")
        self.assertFalse((output / "style.css").exists())

    def test_symlink_parent_directory_is_rejected(self):
        root = self.fixture()
        outside = root / "outside"
        outside.mkdir()
        (root / "research-platform").symlink_to(outside, target_is_directory=True)
        with self.assertRaisesRegex(ValueError, "Symlink"):
            builder.build(root)
        self.assertEqual(list(outside.iterdir()), [])

    def test_non_file_output_is_rejected_before_any_output_is_written(self):
        root = self.fixture()
        (root / builder.OUTPUT / "style.css").mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, "not a regular file"):
            builder.build(root)
        self.assertFalse((root / builder.OUTPUT / "index.html").exists())

    def test_only_safe_exact_zebra_https_hosts_and_plain_paths(self):
        safe = "https://techdocs.zebra.com/datawedge/8-1/guide/about/"
        self.assertEqual(builder.safe_source_url(safe), safe)
        unsafe = (
            "http://techdocs.zebra.com/datawedge/", "//techdocs.zebra.com/path",
            "https://techdocs.zebra.com.evil.example/path",
            "https://techdocs.zebra.com@evil.example/path",
            "https://evil.example@techdocs.zebra.com/path",
            "https://techdocs.zebra.com:443/path", "https://techdocs.zebra.com./path",
            "https://TECHDOCS.zebra.com/path", "HTTPS://techdocs.zebra.com/path",
            "https://techdocs.zebra.com/path?secret=x", "https://techdocs.zebra.com/path?",
            "https://techdocs.zebra.com/path#fragment", "https://techdocs.zebra.com/path#",
            "https://techdocs.zebra.com/%2f%2fevil", "https://techdocs.zebra.com/a/../b",
            "https://techdocs.zebra.com/a/./b", "https://techdocs.zebra.com/\\evil",
            "https://techdocs.zebra.com/\npath", " https://techdocs.zebra.com/path",
            "https://techdocs.zebra.com/\tpath", "https://techdocs.zebra.com/\x00path",
            'https://techdocs.zebra.com/\"onclick=\"alert(1)',
            "https://techdocs.zebra.com/é", "javascript:alert(1)", "data:text/html,test",
        )
        for url in unsafe:
            with self.subTest(url=url), self.assertRaises(ValueError):
                builder.safe_source_url(url)

    def test_source_text_is_escaped_not_interpreted_as_markup(self):
        dataset, questions, sources, _raw = self.inputs()
        attack = '</p><script>alert("x")</script><img src=x onerror="bad()">& private'
        case = dataset["cases"][0]
        for field in ("topic", "question_summary", "reply_summary", "finding"):
            case[field] = attack
        questions["cases"][0]["question"] = attack
        case["missing_evidence"] = [attack]
        case["evidence"][0]["quote"] = attack
        case["version_facts"][0]["product"] = attack
        questions["cases"][0]["version_facts"] = copy.deepcopy(case["version_facts"])
        sources["xamarin70"]["title"] = attack
        output = builder.render_html(dataset, questions, sources)
        self.assertIn("&lt;script&gt;", output)
        self.assertIn("&quot;x&quot;", output)
        self.assertNotIn(attack, output)
        parser = ReportParser(output)
        self.assertFalse(any(tag in ("script", "img") for tag, _attrs in parser.elements))
        self.assertFalse(any(name.startswith("on") for _tag, attrs in parser.elements for name in attrs))

    def test_render_rejects_answer_promotion_and_extra_question_fields(self):
        mutations = (
            lambda d, q, s: d["cases"][0].update(gold=True),
            lambda d, q, s: d["cases"][0].update(qa_admitted=True),
            lambda d, q, s: d["cases"][0].update(expert_signoff=True),
            lambda d, q, s: d["cases"][0].update(model_run="PASS"),
            lambda d, q, s: d["cases"][0].update(device_run="PASS"),
            lambda d, q, s: d["cases"][0].update(answer_correctness="CORRECT"),
            lambda d, q, s: d["cases"][0].update(absolute_post_date="2026-01-01"),
            lambda d, q, s: d["counts"].update(verified_qa=1),
            lambda d, q, s: q["cases"][0].update(answer="leaked answer"),
            lambda d, q, s: s["xamarin70"].update(historical_page_at_question_date_verified=True),
            lambda d, q, s: d["cases"][0]["source_capture"].update(live_forum_refresh="SUCCESS"),
        )
        for mutation in mutations:
            dataset, questions, sources, _raw = self.inputs()
            mutation(dataset, questions, sources)
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                builder.render_html(dataset, questions, sources)

    def test_render_has_two_cases_distinct_evidence_and_explicit_limits(self):
        html = builder.expected_artifacts(ROOT)["index.html"].decode()
        parser = ReportParser(html)
        self.assertEqual([attrs["id"] for tag, attrs in parser.elements if tag == "article"],
                         list(builder.CASE_IDS))
        self.assertEqual(html.count("Original question report"), 2)
        self.assertEqual(html.count("Reported / referenced versions"), 2)
        self.assertEqual(html.count("Historical replies"), 2)
        self.assertEqual(html.count('class="tag warning">UNVERIFIED'), 2)
        self.assertEqual(html.count("Official documentation evidence"), 2)
        self.assertEqual(html.count("Later-version resolution status"), 2)
        self.assertEqual(html.count('class="status-code">NOT_VERIFIED'), 2)
        self.assertEqual(html.count("NOT A PROVEN FIX"), 2)
        self.assertIn("No later-version resolution or device outcome is established", html)
        self.assertIn("Not a blind holdout", html)
        self.assertIn("Not customer accepted", html)
        self.assertIn("Verified QA: 0", html)
        self.assertIn("Expert gold: 0", html)
        self.assertIn("Professional-series devices", html)
        self.assertIn("8.1.39", html)
        self.assertIn("8.1.45", html)
        self.assertIn("Linked reference version; not the installed version", html)
        self.assertIn("No model or device runs", html)
        self.assertIn("not a historical page snapshot", html)
        self.assertIn("<strong>Included:</strong> Zebra mobile-computing software", html)
        self.assertIn("<strong>Excluded:</strong> Independent RFID SDK and reader business line", html)
        self.assertIn("<strong>Selection:</strong>", html)
        self.assertIn("automatic external requests", html)
        self.assertNotIn("automatic network fetches", html)
        for forbidden in ("threads/00976.html", "archive_sha256", "member_sha256",
                          "source_html_sha256", "13→15", "/workspace/", "forum_snapshot.html"):
            self.assertNotIn(forbidden, html)

    def test_case_specific_impacts_and_proposals_are_labeled_not_source_facts(self):
        dataset, _questions, sources, question_bytes = self.inputs()
        self.assertEqual(set(builder.REPORT_INTERPRETATION), set(builder.CASE_IDS))
        for index, case in enumerate(dataset["cases"], 1):
            with self.subTest(case=case["record_id"]):
                rendered = builder.render_case(case, sources, index)
                self.assertIn("Potential developer impact (not device-verified)", rendered)
                self.assertIn("Suggested documentation / investigation improvement (proposal, not confirmed gap)", rendered)
                self.assertIn("Proposed edits: pending Zebra review; not implemented or API-validated", rendered)
                self.assertIn("These proposed edits have not been submitted to or approved by Zebra.", rendered)
                interpretation = builder.REPORT_INTERPRETATION[case["record_id"]]
                self.assertIn(builder.escaped(interpretation["impact"]), rendered)
                self.assertIn(builder.escaped(interpretation["proposal"]), rendered)
                self.assertNotIn(interpretation["impact"].encode(), question_bytes)
                self.assertNotIn(interpretation["proposal"].encode(), question_bytes)
                self.assertNotIn("impact", case)
                self.assertNotIn("proposal", case)
                self.assertEqual(len(interpretation["proposed_edits"]), 3)
                parsed = ReportParser(rendered)
                self.assertEqual(sum(tag == "ol" and "proposed-edits" in attrs.get("class", "").split()
                                     for tag, attrs in parsed.elements), 1)
                self.assertEqual(sum(tag == "li" and attrs.get("class") == "proposed-edit"
                                     for tag, attrs in parsed.elements), 3)
                for step in interpretation["proposed_edits"]:
                    self.assertIn(builder.escaped(step), rendered)
                    self.assertNotIn(step.encode(), question_bytes)
        tc26 = builder.REPORT_INTERPRETATION[builder.CASE_IDS[0]]
        self.assertIn("GetInstance", tc26["impact"])
        self.assertIn("which component owns the scanner", tc26["impact"])
        self.assertIn("tutorial already describes a complete lifecycle", tc26["proposal"])
        self.assertIn("has not been implemented or tested", tc26["proposal"])
        self.assertIn("tutorial already contains these steps", tc26["proposed_edits"][0])
        self.assertIn("identify scanner ownership", tc26["proposed_edits"][1])
        self.assertIn("Ask Zebra to review", tc26["proposed_edits"][2])
        datawedge = builder.REPORT_INTERPRETATION[builder.CASE_IDS[1]]
        self.assertIn("8.1.39", datawedge["impact"])
        self.assertIn("8.1.45", datawedge["impact"])
        self.assertIn("not a proven licensing failure or software defect", datawedge["impact"])
        self.assertIn("inspect historical page bytes", datawedge["proposal"])
        self.assertIn("seek an authorized 8.1.39 UI/profile retest", datawedge["proposal"])
        self.assertIn("unimplemented proposal", datawedge["proposal"])
        self.assertIn("applicability table", datawedge["proposed_edits"][0])
        self.assertIn("Check historical page evidence", datawedge["proposed_edits"][1])
        self.assertIn("Ask Zebra to verify", datawedge["proposed_edits"][2])
        self.assertIn("later release-note evidence", datawedge["proposed_edits"][2])

    def test_no_active_content_only_valid_anchors_and_allowlisted_links(self):
        output = builder.expected_artifacts(ROOT)
        parser = ReportParser(output["index.html"].decode())
        ids = [attrs["id"] for _tag, attrs in parser.elements if "id" in attrs]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(sum(tag == "h1" for tag, _attrs in parser.elements), 1)
        forbidden_tags = {"script", "style", "form", "input", "button", "textarea", "iframe", "object", "embed", "img", "video", "audio", "base"}
        for tag, attrs in parser.elements:
            self.assertNotIn(tag, forbidden_tags)
            self.assertNotIn("style", attrs)
            self.assertFalse(any(name.startswith("on") for name in attrs))
            self.assertNotIn("http-equiv", attrs)
            if tag == "link":
                self.assertEqual(attrs, {"rel": "stylesheet", "href": "/mobile-evidence/style.css"})
            if tag == "a":
                href = attrs["href"]
                if href.startswith("#"):
                    self.assertIn(href[1:], ids)
                elif href.startswith("https://"):
                    builder.safe_source_url(href)
                    self.assertEqual(set(attrs["rel"].split()), {"noopener", "noreferrer", "external"})
                    self.assertEqual(attrs["target"], "_blank")
                else:
                    self.assertIn(href, ("/", "/mobile-evidence/question-only.json", "/mobile-evidence/datawedge-comparison/", "/mobile-evidence/tc26-comparison/", "/documentation-proposals/#ZF-5fa823583b6e52d5", "/documentation-proposals/#ZF-16e8ae12dd7704f0", "/documentation-proposals/#ZF-2d4d077ffd880919", "/documentation-proposals/#ZF-b0ecae85e7c986ea", "/documentation-proposals/#ZF-bcf0e6c203210172"))
        css = output["style.css"].decode().lower()
        for token in ("@import", "url(", "expression(", "javascript:"):
            self.assertNotIn(token, css)
        self.assertIn(":focus-visible", css)
        self.assertIn("@media (max-width: 480px)", css)
        self.assertIn("@media print", css)


if __name__ == "__main__":
    unittest.main()
