"""Offline meeting-demo boundaries, not deployment/device/customer acceptance."""
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = {"VERCEL_ENV": "production", "VERCEL_PROJECT_PRODUCTION_URL": PUBLIC_HOST}


class MeetingDemoTests(unittest.TestCase):
    def test_every_public_case_preserves_exact_records_and_source_review(self):
        seed_bytes = (ROOT / "data/seed.json").read_bytes()
        reviews_bytes = (ROOT / "backend/source_review_data.json").read_bytes()
        seed, reviews = json.loads(seed_bytes), json.loads(reviews_bytes)
        with patch("socket.socket.connect", side_effect=AssertionError("External connection")), TestClient(create_vercel_app(PUBLIC)) as client:
            for case in seed["cases"]:
                with self.subTest(case=case["id"]):
                    detail = client.get("/api/cases/" + case["id"]).json()
                    self.assertEqual(detail["case"], case)
                    self.assertEqual(detail["runs"], sorted((r for r in seed["runs"] if r["caseId"] == case["id"]), key=lambda r: r["id"]))
                    self.assertEqual(detail.get("sourceReview"), reviews.get(case["id"]))
                    self.assertEqual(urlsplit(case["sourceUrl"]).hostname, "stackoverflow.com")
                    for run in detail["runs"]:
                        self.assertEqual(run["kind"], "RECORDED_EXPLORATORY")
                        self.assertFalse(run["live"])
                        self.assertFalse(run["deviceTested"])
                        self.assertFalse(run["baselineEligible"])
                        self.assertIsNone(run["exactModelVersion"])
            tc51 = client.get("/api/cases/DW-SO-58771736").json()
            self.assertIsNone(tc51["case"]["reportedContext"]["installedDataWedgeVersion"])
            self.assertEqual(tc51["case"]["reportedContext"]["reportedApiVersion"], "6.8.50")
            self.assertEqual(tc51["runs"], [])
        self.assertEqual((ROOT / "data/seed.json").read_bytes(), seed_bytes)
        self.assertEqual((ROOT / "backend/source_review_data.json").read_bytes(), reviews_bytes)

    def test_browser_policy_disallows_remote_embedding_tracking_and_forms(self):
        with TestClient(create_vercel_app(PUBLIC)) as client:
            for route in ["/", "/app.js", "/style.css", "/api/cases"]:
                with self.subTest(route=route):
                    response = client.get(route)
                    self.assertEqual(response.status_code, 200)
                    policy = dict(part.strip().split(" ", 1) for part in response.headers["content-security-policy"].split(";") if part.strip())
                    for key in ["default-src", "img-src", "font-src", "object-src", "base-uri", "form-action", "frame-ancestors"]:
                        self.assertEqual(policy[key], "'none'")
                    for key in ["script-src", "style-src", "connect-src"]:
                        self.assertEqual(policy[key], "'self'")
                    self.assertEqual(policy.get("frame-src", policy["default-src"]), "'none'")
                    self.assertEqual(response.headers["referrer-policy"], "no-referrer")

    def test_public_demo_cannot_write_or_expose_private_artifacts(self):
        with TestClient(create_vercel_app(PUBLIC)) as client:
            before = client.get("/api/cases").json()
            for case in before["cases"]:
                response = client.post("/api/analyses", json={"caseId": case["id"], "idempotencyKey": "meeting-boundary-test"}, headers={"Origin": "https://" + PUBLIC_HOST})
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json()["error"]["code"], "PUBLIC_READ_ONLY")
            for route in ["/DEMO_CONTRACT.md", "/DEMO_ACCEPTANCE.md", "/SOURCE_REVIEW_CHANGE.md", "/tests/test_meeting_demo.py", "/frontend/meeting-demo.test.js", "/.git/config", "/transcript", "/api/proxy?url=https://techdocs.zebra.com"]:
                self.assertEqual(client.get(route).status_code, 404, route)
            self.assertEqual(client.get("/api/cases").json(), before)


class MeetingPreviewIsolationTests(unittest.TestCase):
    BRANCH = "dev/client-meeting-demo-20261023"

    def test_exact_meeting_preview_is_fixed_readonly_without_database_access(self):
        class NoDatabaseRead(dict):
            def get(self, key, *args):
                if key == "DATABASE_URL":
                    raise AssertionError("Meeting Preview read private database configuration")
                return super().get(key, *args)
        values = NoDatabaseRead(VERCEL_ENV="preview", VERCEL_GIT_COMMIT_REF=self.BRANCH)
        with patch("backend.vercel_preview.create_vercel_preview_app", side_effect=AssertionError("Persistent preview factory")), patch("backend.store.Store.__init__", side_effect=AssertionError("SQLite")), patch("backend.postgres_store.PostgresStore.__init__", side_effect=AssertionError("Postgres")), TestClient(create_vercel_app(values)) as client:
            catalog = client.get("/api/cases").json()
            self.assertEqual(catalog["mode"], "PUBLIC_READ_ONLY")
            self.assertFalse(client.get("/api/health").json()["persistentStorage"])
            seed = json.loads((ROOT / "data/seed.json").read_text())
            self.assertEqual({c["id"] for c in catalog["cases"]}, {c["id"] for c in seed["cases"]} | {"ZF-TC52X-MAUI-SERIAL", "ZF-WEB-INTEGRATION"})
            for case in seed["cases"]:
                self.assertEqual(client.get("/api/cases/" + case["id"]).json()["case"], case)
            self.assertEqual(client.post("/api/analyses", json={"caseId": seed["cases"][0]["id"], "idempotencyKey": "meeting-preview-test"}).status_code, 403)
            self.assertEqual(client.get("/api/analyses/private-sentinel").status_code, 403)

    def test_near_match_preview_branches_keep_existing_factory(self):
        for branch in [None, "", self.BRANCH.upper(), self.BRANCH + "/", self.BRANCH + "-evil", "refs/heads/" + self.BRANCH, " " + self.BRANCH, self.BRANCH + "\n", "main"]:
            with self.subTest(branch=branch), patch("backend.vercel_preview.create_vercel_preview_app", return_value="existing-preview-factory") as factory:
                values = {"VERCEL_ENV": "preview", "VERCEL_GIT_COMMIT_REF": branch}
                self.assertEqual(create_vercel_app(values), "existing-preview-factory")
                factory.assert_called_once_with(values)

    def test_branch_name_cannot_enable_other_environment_or_untrusted_production_host(self):
        for environment in [None, "", "Preview", "development", "production"]:
            values = {"VERCEL_ENV": environment, "VERCEL_GIT_COMMIT_REF": self.BRANCH, "VERCEL_PROJECT_PRODUCTION_URL": "evil.example"}
            with self.subTest(environment=environment), TestClient(create_vercel_app(values)) as client:
                self.assertEqual(client.get("/api/cases").status_code, 503)
                self.assertEqual(client.post("/api/analyses").status_code, 503)

    def test_meeting_preview_seed_failure_fails_closed_without_persistent_fallback(self):
        from backend.contracts import StartupError
        for failure in [StartupError("invalid fixture"), OSError("unavailable fixture")]:
            with self.subTest(failure=type(failure).__name__), patch("backend.public_demo.create_public_demo_app", side_effect=failure), patch("backend.vercel_preview.create_vercel_preview_app", side_effect=AssertionError("Must not fall back to persistence")), TestClient(create_vercel_app({"VERCEL_ENV": "preview", "VERCEL_GIT_COMMIT_REF": self.BRANCH})) as client:
                self.assertEqual(client.get("/api/cases").status_code, 503)
                self.assertEqual(client.post("/api/analyses").status_code, 503)
