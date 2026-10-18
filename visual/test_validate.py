"""Meaningful contract mutations; all changed artifacts live in temporary copies.

Run with PYTHONDONTWRITEBYTECODE=1 to keep the deliverable free of bytecode files:
    python -m unittest discover -s visual -p 'test_*.py' -v
"""

from pathlib import Path
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

from validate import validate


ARTIFACTS = (
    "source-map.json", "diagram.svg", "text-equivalent.md",
    "storyboard.md", "subtitles.srt",
)


class ContractMutationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="module06-validator-")
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name) / "visual"
        self.root.mkdir()
        self.original = Path(__file__).resolve().parent
        for name in ARTIFACTS:
            shutil.copyfile(self.original / name, self.root / name)

    def replace(self, name, old, new):
        path = self.root / name
        text = path.read_text(encoding="utf-8")
        self.assertIn(old, text, f"mutation target missing in {name}")
        path.write_text(text.replace(old, new), encoding="utf-8")

    def change_map(self, change):
        path = self.root / "source-map.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        change(data)
        path.write_text(json.dumps(data, indent=2), encoding="utf-8")

    def change_timeline(self, change):
        path = self.root / "storyboard.md"
        raw = path.read_text(encoding="utf-8")
        pattern = r"(<!-- timeline:start -->\s*```json\n)(.*?)(\n```\s*<!-- timeline:end -->)"
        match = re.search(pattern, raw, re.DOTALL)
        self.assertIsNotNone(match)
        data = json.loads(match[2])
        change(data)
        path.write_text(raw[:match.start(2)] + json.dumps(data, indent=2) + raw[match.end(2):], encoding="utf-8")

    def fails(self, message):
        result = validate(self.root)
        self.assertEqual(result["status"], "FAIL", result)
        self.assertIn(message, "\n".join(result["errors"]), result)

    def test_reference_artifacts_pass_and_repository_root_is_accepted(self):
        self.assertEqual(validate(self.root), {"status": "PASS", "errors": []})
        self.assertEqual(validate(self.root.parent), {"status": "PASS", "errors": []})

    def test_cli_emits_json_and_uses_zero_and_one_exit_codes(self):
        shutil.copyfile(self.original / "validate.py", self.root / "validate.py")
        command = [sys.executable, str(self.root / "validate.py")]
        environment = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
        good = subprocess.run(command, capture_output=True, text=True, env=environment, check=False)
        self.assertEqual(good.returncode, 0, good.stderr + good.stdout)
        self.assertEqual(json.loads(good.stdout)["status"], "PASS")
        self.change_map(lambda data: data["case"].update(partition="holdout"))
        bad = subprocess.run(command, capture_output=True, text=True, env=environment, check=False)
        self.assertEqual(bad.returncode, 1, bad.stderr + bad.stdout)
        self.assertEqual(json.loads(bad.stdout)["status"], "FAIL")
        self.assertEqual(bad.stderr, "")

    def test_coordinated_wrong_nesting_is_rejected_against_frozen_graph(self):
        self.change_map(lambda data: data["edges"][4].update({"from": "main"}))
        self.replace("diagram.svg", 'data-from="barcode-plugin" data-to="barcode-params"',
                     'data-from="main" data-to="barcode-params"')
        self.fails("source-map.json.edges[4].from")
        self.fails("diagram.svg#E5.data-from")

    def test_missing_support_in_evidence_record_fails(self):
        self.change_map(lambda data: data["evidence"][3]["supported_claims"].remove("C5"))
        self.fails("source-map.json.evidence[3].supported_claims")

    def test_missing_edge_and_claim_evidence_fails(self):
        self.change_map(lambda data: data["edges"][0].update(evidence_ids=["S1"]))
        self.change_map(lambda data: data["claims"][0].update(evidence_ids=["S1"]))
        self.fails("source-map.json.edges[0].evidence_ids")
        self.fails("source-map.json.claims[0].evidence_ids")

    def test_wrong_legacy_version_fails(self):
        self.change_map(lambda data: data["case"]["question_version_context"].update(legacy_single_bundle_version="6.6"))
        self.fails("legacy_single_bundle_version")

    def test_wrong_visible_legacy_version_fails(self):
        self.replace("diagram.svg", '>6.5</text>', '>6.4</text>')
        self.fails("6.5 single-plugin Bundle")

    def test_wrong_multi_plugin_boundary_in_text_fails(self):
        self.replace("text-equivalent.md", "6.6+ multi-plugin form", "6.5 multi-plugin form")
        self.fails("text-equivalent.md#c2: missing required anchor: 6.6+ multi-plugin form")

    def test_wrong_visible_plugin_label_fails(self):
        self.replace("diagram.svg", '>BARCODE plugin Bundle</text>', '>INTENT plugin Bundle</text>')
        self.fails("missing visible exact node label 'BARCODE plugin Bundle'")

    def test_coordinated_wrong_node_labels_do_not_redefine_the_contract(self):
        self.change_map(lambda data: data["nodes"][3].update(label="INTENT plugin Bundle"))
        self.replace("diagram.svg", '>BARCODE plugin Bundle</text>', '>INTENT plugin Bundle</text>')
        self.fails("source-map.json.nodes[3].label")
        self.fails("missing visible exact node label 'BARCODE plugin Bundle'")

    def test_wrong_visible_plugin_name_fails(self):
        self.replace("diagram.svg", '>PLUGIN_NAME = BARCODE</text>', '>PLUGIN_NAME = INTENT</text>')
        self.fails("missing visible PLUGIN_NAME=BARCODE")

    def test_hidden_correct_label_cannot_rescue_a_wrong_label(self):
        self.replace("diagram.svg", '>BARCODE plugin Bundle</text>',
                     '>INTENT plugin Bundle<tspan fill="none">BARCODE plugin Bundle</tspan></text>')
        self.fails("missing visible exact node label 'BARCODE plugin Bundle'")

    def test_functional_color_cannot_conceal_a_required_label(self):
        self.replace("diagram.svg", ">BARCODE plugin Bundle</text>",
                     ">INTENT plugin Bundle<tspan fill=\"rgba(0,0,0,0)\">BARCODE plugin Bundle</tspan></text>")
        self.fails("unsupported indirect paint value")

    def test_untracked_arrow_fails(self):
        self.replace("diagram.svg", "</svg>",
                     '<path id="E7" d="M0 0 L10 10" marker-end="url(#arrow)"/></svg>')
        self.fails("untracked arrow/marker")

    def test_css_marker_cannot_bypass_arrow_tracking(self):
        self.replace("diagram.svg", "</style>", ".extra { marker-end: url(#arrow); }</style>")
        self.fails("forbidden active/external or unsupported CSS syntax")

    def test_missing_arrow_marker_fails(self):
        self.replace("diagram.svg", 'marker-end="url(#arrow)"', '')
        self.fails("arrow must reference an existing local marker")

    def test_arrow_with_no_visible_stroke_fails(self):
        self.replace("diagram.svg", 'id="E1" class="edge"', 'id="E1" class="edge" style="stroke:none"')
        self.fails("arrow path must have a visible stroke")

    def test_unknown_claim_anchor_and_missing_text_section_fail(self):
        self.replace("diagram.svg", 'id="claim-C5" data-claim="C5"', 'id="claim-C9" data-claim="C9"')
        self.replace("text-equivalent.md", '### C5\n', '### C9\n')
        self.fails("required claim group/data-claim is missing or wrong")
        self.fails("expected exactly the ordered headings")

    def test_missing_visible_source_fails(self):
        self.replace("diagram.svg", 'E5 / C5 · S1, S4', 'E5 / C5 · S1')
        self.fails("diagram.svg#claim-C5: visible evidence must be")

    def test_missing_result_validation_limit_fails(self):
        self.replace("text-equivalent.md", 'does **not** verify', 'does verify')
        self.fails("success alone does not verify")

    def test_wrong_source_url_version_or_timestamp_fails(self):
        self.change_map(lambda data: data["evidence"][0].update(url="https://example.invalid/", document_version="6.5", observed_at="2026-10-18"))
        self.fails("source-map.json.evidence[0].url")
        self.fails("source-map.json.evidence[0].document_version")
        self.fails("source-map.json.evidence[0].observed_at")

    def test_closed_schema_and_honest_statuses(self):
        self.change_map(lambda data: data.update(extra_field=True))
        self.change_map(lambda data: data["empirical_status"].update(device_validation="PASS"))
        self.change_map(lambda data: data["dependency_status"].update(module02_formal_case="READY"))
        self.fails("unexpected keys ['extra_field']")
        self.fails("source-map.json.empirical_status.device_validation")
        self.fails("source-map.json.dependency_status.module02_formal_case")

    def test_boolean_is_not_an_integer(self):
        self.change_map(lambda data: data.update(schema_version=True))
        self.change_timeline(lambda scenes: scenes[0].update(start_ms=False))
        self.fails("schema_version: expected 1 (int), got True")
        self.fails("start_ms: expected 0 (int), got False")

    def test_extra_nested_key_fails(self):
        self.change_map(lambda data: data["case"]["question_version_context"].update(runtime_verified=False))
        self.fails("unexpected keys ['runtime_verified']")

    def test_duplicate_json_keys_at_root_and_in_timeline_fail(self):
        self.replace("source-map.json", '"schema_version": 1,', '"schema_version": 1, "schema_version": 1,')
        self.replace("storyboard.md", '"id":"scene-1",', '"id":"scene-1","id":"scene-1",')
        self.fails("source-map.json: invalid JSON: duplicate JSON key")
        self.fails("storyboard.md timeline: invalid JSON: duplicate JSON key")

    def test_non_finite_json_numbers_are_rejected_including_overflow(self):
        path = self.root / "source-map.json"
        original = path.read_text(encoding="utf-8")
        for value in ("NaN", "Infinity", "-Infinity", "1e999"):
            with self.subTest(value=value):
                path.write_text(original.replace('"schema_version": 1', '"schema_version": ' + value), encoding="utf-8")
                self.fails("non-finite JSON")

    def test_null_document_is_not_silently_accepted(self):
        (self.root / "source-map.json").write_text("null", encoding="utf-8")
        self.fails("source-map.json: expected object")

    def test_duplicate_string_array_members_fail(self):
        self.change_map(lambda data: data["case"]["missing_facts"].append(data["case"]["missing_facts"][0]))
        self.fails("duplicate strings are not permitted")

    def test_srt_invalid_timestamp_fails(self):
        self.replace("subtitles.srt", '00:00:05,000', '00:00:05.000')
        self.fails("use strict HH:MM:SS,mmm")

    def test_srt_gap_fails(self):
        self.replace("subtitles.srt", '00:00:05,000 --> 00:00:10,000', '00:00:05,100 --> 00:00:10,000')
        self.fails("contiguous without gaps or overlaps")

    def test_srt_empty_draft_fails(self):
        self.replace("subtitles.srt", 'Where do BARCODE and INTENT parameters\nbelong in a SET_CONFIG request?', '...')
        self.fails("actual nonempty draft text")

    def test_valid_contiguous_srt_can_still_mismatch_storyboard(self):
        # Still twelve contiguous cues spanning 0–75000, but cue 2 crosses scene 1.
        self.replace("subtitles.srt", '00:00:10,000', '00:00:10,500')
        self.fails("storyboard/SRT scene-1")
        self.fails("expected exact interval")

    def test_coordinated_timeline_change_still_violates_frozen_expectation(self):
        # The two artifacts agree with each other; the frozen 10-second boundary wins.
        self.replace("subtitles.srt", '00:00:10,000', '00:00:10,500')
        self.change_timeline(lambda scenes: (scenes[0].update(end_ms=10500), scenes[1].update(start_ms=10500)))
        self.fails("storyboard.md timeline[0].end_ms")
        self.fails("expected exact interval")

    def test_timeline_claims_evidence_and_extra_fields_fail(self):
        self.change_timeline(lambda scenes: scenes[4].update(claim_ids=["C8"], evidence_ids=["S5"], measured=True))
        self.fails("unexpected keys ['measured']")
        self.fails("storyboard.md timeline[4].claim_ids[0]")
        self.fails("storyboard.md timeline[4].evidence_ids")

    def test_svg_active_external_and_foreign_content_fail(self):
        path = self.root / "diagram.svg"
        original = path.read_text(encoding="utf-8")
        additions = {
            "script": '<script>alert(1)</script>',
            "event handler": '<g onload="alert(1)"/>',
            "external image": '<image href="https://example.invalid/a.png"/>',
            "foreignObject": '<foreignObject><p xmlns="http://www.w3.org/1999/xhtml">HTML</p></foreignObject>',
            "CSS import": '<style>@import "https://example.invalid/a.css";</style>',
            "CSS external URL": '<style>.extra { fill: url(https://example.invalid/a.svg); }</style>',
            "CSS escape": '<style>.extra { fill: u\\72l(https://example.invalid/a.svg); }</style>',
            "animation": '<animate attributeName="x" from="0" to="1"/>',
        }
        for name, addition in additions.items():
            with self.subTest(name=name):
                path.write_text(original.replace("</svg>", addition + "</svg>"), encoding="utf-8")
                self.fails("forbidden")

    def test_xml_external_entity_and_stylesheet_processing_instruction_fail(self):
        path = self.root / "diagram.svg"
        original = path.read_text(encoding="utf-8")
        for prefix in (
            '<!DOCTYPE svg [<!ENTITY external SYSTEM "https://example.invalid/a">]>',
            '<?xml-stylesheet href="https://example.invalid/a.css"?>',
        ):
            with self.subTest(prefix=prefix):
                path.write_text(prefix + original, encoding="utf-8")
                self.fails("DTDs, entities and non-XML processing instructions are forbidden")

    def test_missing_file_is_actionable(self):
        (self.root / "subtitles.srt").unlink()
        self.fails("subtitles.srt: cannot read UTF-8 file")


if __name__ == "__main__":
    unittest.main()
