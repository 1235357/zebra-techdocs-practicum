"""Credential-free public deployment isolation, not live deployment evidence."""
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST
from backend.contracts import load_seed

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = {"VERCEL_ENV": "production", "VERCEL_PROJECT_PRODUCTION_URL": PUBLIC_HOST}


class NoDatabaseRead(dict):
    def get(self, key, *args):
        if key == "DATABASE_URL":
            raise AssertionError("Public runtime read database configuration")
        return super().get(key, *args)


class PublicDemoTests(unittest.TestCase):
    def test_public_cases_and_reviews_are_fixed_seed_only(self):
        with patch("backend.postgres_store.PostgresStore.__init__", side_effect=AssertionError("Postgres")), \
                patch("backend.store.Store.__init__", side_effect=AssertionError("SQLite")):
            with TestClient(create_vercel_app(NoDatabaseRead(PUBLIC))) as client:
                seed = load_seed(ROOT / "data/seed.json")
                catalog = client.get("/api/cases").json()
                self.assertEqual(catalog["mode"], "PUBLIC_READ_ONLY")
                self.assertEqual({c["id"] for c in catalog["cases"]}, {c["id"] for c in seed["cases"]} | {"ZF-TC52X-MAUI-SERIAL", "ZF-WEB-INTEGRATION"})
                self.assertFalse(client.get("/api/health").json()["persistentStorage"])
                for case in seed["cases"]:
                    response = client.get("/api/cases/" + case["id"])
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()["case"], case)
                    self.assertEqual(response.json()["runs"], sorted([r for r in seed["runs"] if r["caseId"] == case["id"]], key=lambda r:r["id"]))
                self.assertEqual(client.get("/api/cases/DW-SO-58771736").json()["sourceReview"]["applicability"], "INSTALLED_VERSION_UNKNOWN")
                self.assertEqual(client.get("/api/cases/private-case-sentinel").status_code, 404)

    def test_all_analysis_access_denied_even_with_matching_origin(self):
        with TestClient(create_vercel_app(NoDatabaseRead(PUBLIC))) as client:
            for origin in [None, "https://" + PUBLIC_HOST, "https://evil.example"]:
                headers = {"Origin": origin} if origin else {}
                for body in [b"", b"not json", b"x" * 21000]:
                    response = client.post("/api/analyses", content=body, headers=headers)
                    self.assertEqual(response.status_code, 403)
                    self.assertEqual(response.json()["error"]["code"], "PUBLIC_READ_ONLY")
            self.assertEqual(client.get("/api/analyses/private-analysis-sentinel").status_code, 403)
            for method in ["put", "patch", "delete"]:
                self.assertEqual(getattr(client, method)("/api/analyses").status_code, 404)
            for route in ["/data/seed.json", "/backend/source_review_data.json", "/.env", "/openapi.json"]:
                self.assertEqual(client.get(route).status_code, 404)

    def test_unknown_environment_and_noncanonical_host_remain_unavailable(self):
        configs = [{}, {**PUBLIC, "VERCEL_ENV": "development"}, {**PUBLIC, "VERCEL_ENV": "PRODUCTION"},
                   {**PUBLIC, "VERCEL_ENV": "unknown"}]
        configs += [{**PUBLIC, "VERCEL_PROJECT_PRODUCTION_URL": host} for host in
                    [None, "", PUBLIC_HOST.upper(), "https://" + PUBLIC_HOST, PUBLIC_HOST + "/", "evil.example"]]
        for values in configs:
            with self.subTest(values=values), TestClient(create_vercel_app(NoDatabaseRead(values))) as client:
                self.assertEqual(client.get("/").status_code, 200)
                self.assertEqual(client.get("/api/cases", headers={"Host": PUBLIC_HOST, "X-Forwarded-Host": PUBLIC_HOST}).status_code, 503)
                self.assertEqual(client.post("/api/analyses").status_code, 503)

    def test_fresh_public_import_and_requests_never_import_driver_or_connect(self):
        code = '''
import os, sys
from unittest.mock import patch
os.environ.update(VERCEL_ENV="production", VERCEL_PROJECT_PRODUCTION_URL="zebra-techdocs-practicum.vercel.app", DATABASE_URL="PRIVATE_SENTINEL_MUST_NOT_BE_READ")
from fastapi.testclient import TestClient
def audit(event,args):
    if event == "open" and ((isinstance(args[1],str) and any(c in args[1] for c in "wax+")) or (isinstance(args[2],int) and args[2] & (os.O_WRONLY|os.O_RDWR|os.O_CREAT|os.O_TRUNC))):
        raise AssertionError("file write")
sys.addaudithook(audit)
with patch("sqlite3.connect",side_effect=AssertionError("SQLite")), patch("socket.socket.connect",side_effect=AssertionError("Network")), patch("socket.create_connection",side_effect=AssertionError("Network")):
    import app
    with TestClient(app.app) as client:
        for route in ["/", "/app.js", "/style.css", "/api/health", "/api/cases", "/api/cases/DW-SO-58771736"]:
            response=client.get(route)
            assert response.status_code == 200
            assert "PRIVATE_SENTINEL_MUST_NOT_BE_READ" not in response.text
        assert client.get("/api/analyses/private").status_code == 403
        assert client.post("/api/analyses").status_code == 403
    assert "psycopg" not in sys.modules
    assert "backend.postgres_store" not in sys.modules
'''
        result = subprocess.run([sys.executable, "-B", "-c", code], cwd=ROOT, capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
