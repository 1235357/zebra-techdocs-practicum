"""Source association and non-mutation tests; no hardware/model claims."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
from fastapi.testclient import TestClient
from backend.app import create_app
from backend.source_review import source_review

ROOT = Path(__file__).resolve().parents[1]
SEED = json.loads((ROOT / "data/seed.json").read_text())

class SourceReviewTests(unittest.TestCase):
    def test_exact_case_binding_and_deep_copy(self):
        for case in SEED["cases"]:
            review = source_review(case)
            if case["id"] not in ("DW-SO-63054714", "DW-SO-58771736", "DW-SO-69180232"):
                self.assertIsNone(review)
                continue
            self.assertFalse(review["modelRun"])
            self.assertFalse(review["deviceTested"])
            altered = deepcopy(case)
            altered["question"] += " changed"
            self.assertIsNone(source_review(altered))
            review["finding"] = "tampered"
            self.assertNotEqual(source_review(case)["finding"], "tampered")

    def test_api_source_research_does_not_rewrite_analysis_or_seed(self):
        with tempfile.TemporaryDirectory() as directory:
            client = TestClient(create_app(Path(directory) / "test.db", ROOT / "data/seed.json", ROOT / "frontend", "http://127.0.0.1:8765"))
            case_id = "DW-SO-58771736"
            detail = client.get("/api/cases/" + case_id).json()
            self.assertEqual(detail["sourceReview"]["applicability"], "INSTALLED_VERSION_UNKNOWN")
            self.assertIsNone(detail["case"]["reportedContext"]["installedDataWedgeVersion"])
            self.assertEqual(detail["runs"], [])
            result = client.post("/api/analyses", json={"caseId": case_id, "idempotencyKey": "source-review-test"}, headers={"Origin": "http://127.0.0.1:8765"}).json()["analysis"]
            self.assertEqual(client.get("/api/analyses/" + result["id"]).json()["analysis"], result)
            self.assertFalse(result["liveModelRun"])
            self.assertEqual(result["recordedRunIds"], [])
            self.assertNotIn("sourceReview", result)

    def test_family_match_is_not_patch_or_device_validation(self):
        case = next(c for c in SEED["cases"] if c["id"] == "DW-SO-63054714")
        review = source_review(case)
        self.assertEqual(review["documentVersion"], "7.0")
        self.assertEqual(case["reportedContext"]["installedDataWedgeVersion"], "7.0.4")
        self.assertEqual(review["applicability"], "VERSION_FAMILY_MATCH_NOT_DEVICE_VERIFIED")

    def test_tc75_legacy_review_preserves_unknown_runtime_and_no_model(self):
        case = next(c for c in SEED["cases"] if c["id"] == "DW-SO-69180232")
        review = source_review(case)
        self.assertEqual(review["documentVersion"], "6.2")
        self.assertEqual(case["reportedContext"]["installedDataWedgeVersion"], "6.2.24")
        self.assertEqual(review["applicability"], "VERSION_FAMILY_MATCH_NOT_DEVICE_VERIFIED")
        self.assertIn("ACTION_SCANNERINPUTPLUGIN", review["finding"])
        self.assertIn("author-reported", review["notEstablished"])
        self.assertFalse(review["modelRun"])
        self.assertFalse(review["deviceTested"])
        with tempfile.TemporaryDirectory() as directory:
            with TestClient(create_app(Path(directory) / "test.db", ROOT / "data/seed.json", ROOT / "frontend", "http://127.0.0.1:8765")) as client:
                detail = client.get("/api/cases/" + case["id"]).json()
                self.assertEqual(detail["sourceReview"], review)
                self.assertEqual(detail["runs"], [])
                self.assertEqual(detail["case"], case)
