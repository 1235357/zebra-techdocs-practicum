"""Exact main/host production showcase gate; isolated, no deployment evidence."""
import unittest
from contextlib import ExitStack
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend.contracts import StartupError
from backend.vercel_runtime import PUBLIC_HOST, create_vercel_app


class NoDatabaseRead(dict):
    def get(self, key, *args):
        if key == "DATABASE_URL":
            raise AssertionError("Production must not read database configuration")
        return super().get(key, *args)


class MainForumRuntimeTests(unittest.TestCase):
    def values(self, **overrides):
        values = NoDatabaseRead(VERCEL_ENV="production",
                                VERCEL_PROJECT_PRODUCTION_URL=PUBLIC_HOST,
                                VERCEL_GIT_COMMIT_REF="main")
        values.update(overrides)
        return values

    def test_exact_main_host_serves_snapshot_and_readonly_without_side_effects(self):
        with ExitStack() as stack:
            for target in ("backend.vercel_preview.create_vercel_preview_app",
                           "backend.store.Store.__init__",
                           "backend.postgres_store.PostgresStore.__init__",
                           "socket.socket.connect", "pathlib.Path.write_bytes",
                           "pathlib.Path.write_text"):
                stack.enter_context(patch(target, side_effect=AssertionError(target)))
            client = stack.enter_context(TestClient(create_vercel_app(self.values())))
            self.assertEqual(client.get("/original/").status_code, 200)
            self.assertEqual(client.get("/original/enhancement/overlay.js").status_code, 200)
            health = client.get("/api/health").json()
            self.assertEqual(health["mode"], "PUBLIC_READ_ONLY")
            self.assertFalse(health["persistentStorage"])
            before = client.get("/api/cases").json()
            self.assertEqual(before["mode"], "PUBLIC_READ_ONLY")
            self.assertEqual(len(before["cases"]), 7)
            for response in (client.post("/api/analyses", json={"caseId": before["cases"][0]["id"], "idempotencyKey": "main-gate"}, headers={"Origin": "https://" + PUBLIC_HOST}), client.get("/api/analyses/private-sentinel")):
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json()["error"]["code"], "PUBLIC_READ_ONLY")
            self.assertEqual(client.get("/api/cases").json(), before)

    def test_near_match_refs_preserve_public_mode_without_snapshot_reads(self):
        for ref in (None, "", "MAIN", "main/", "main-other", "refs/heads/main", " main", "main\n", "dev/client-meeting-demo-20261023"):
            with self.subTest(ref=ref), patch("backend.app._original_assets", side_effect=AssertionError("Snapshot read")), TestClient(create_vercel_app(self.values(VERCEL_GIT_COMMIT_REF=ref))) as client:
                self.assertEqual(client.get("/original/").status_code, 404)
                self.assertEqual(client.get("/api/cases").json()["mode"], "PUBLIC_READ_ONLY")
                self.assertEqual(client.post("/api/analyses").status_code, 403)

    def test_unknown_hosts_fail_closed_even_with_main_and_trusted_request_headers(self):
        for host in (None, "", PUBLIC_HOST.upper(), PUBLIC_HOST + ".evil.example", PUBLIC_HOST + "/", "https://" + PUBLIC_HOST, "evil.example"):
            with self.subTest(host=host), patch("backend.app._original_assets", side_effect=AssertionError("Snapshot read")), TestClient(create_vercel_app(self.values(VERCEL_PROJECT_PRODUCTION_URL=host))) as client:
                headers = {"Host": PUBLIC_HOST, "X-Forwarded-Host": PUBLIC_HOST}
                self.assertEqual(client.get("/original/", headers=headers).status_code, 404)
                self.assertEqual(client.get("/api/cases", headers=headers).status_code, 503)
                self.assertEqual(client.post("/api/analyses", headers=headers).status_code, 503)

    def test_unknown_environments_do_not_enable_snapshot(self):
        for env in (None, "", "Production", "development"):
            with self.subTest(env=env), patch("backend.app._original_assets", side_effect=AssertionError("Snapshot read")), TestClient(create_vercel_app(self.values(VERCEL_ENV=env))) as client:
                self.assertEqual(client.get("/original/").status_code, 404)
                self.assertEqual(client.get("/api/cases").status_code, 503)

    def test_snapshot_or_seed_failure_stays_unavailable_without_persistence_fallback(self):
        for failure in (StartupError("invalid fixture"), OSError("unavailable fixture")):
            with self.subTest(failure=type(failure).__name__), patch("backend.mobile_evidence.create_mobile_evidence_app", side_effect=failure), patch("backend.vercel_preview.create_vercel_preview_app", side_effect=AssertionError("Persistent fallback")), TestClient(create_vercel_app(self.values())) as client:
                self.assertEqual(client.get("/original/").status_code, 404)
                self.assertEqual(client.get("/api/cases").status_code, 503)
                self.assertEqual(client.post("/api/analyses").status_code, 503)

    def test_exact_tc75_preview_uses_public_snapshot_without_database(self):
        values = self.values(VERCEL_ENV="preview", VERCEL_GIT_COMMIT_REF="dev/tc75-source-review-20261023")
        with patch("backend.vercel_preview.create_vercel_preview_app", side_effect=AssertionError("Persistent fallback")), TestClient(create_vercel_app(values)) as client:
            self.assertEqual(client.get("/original/").status_code, 200)
            self.assertEqual(client.get("/api/health").json()["mode"], "PUBLIC_READ_ONLY")
            self.assertFalse(client.get("/api/health").json()["persistentStorage"])
            self.assertEqual(client.post("/api/analyses").status_code, 403)
            detail = client.get("/api/cases/DW-SO-69180232").json()
            self.assertEqual(detail["sourceReview"]["documentVersion"], "6.2")
            self.assertEqual(detail["runs"], [])

    def test_tc75_preview_near_match_does_not_select_public_exception(self):
        for ref in ("dev/tc75-source-review-20261023-x", "dev/tc75-source-review-20261023/", "DEV/tc75-source-review-20261023"):
            with self.subTest(ref=ref), patch("backend.vercel_preview.create_vercel_preview_app", return_value="existing-preview-path") as existing:
                self.assertEqual(create_vercel_app(self.values(VERCEL_ENV="preview", VERCEL_GIT_COMMIT_REF=ref)), "existing-preview-path")
                existing.assert_called_once()
