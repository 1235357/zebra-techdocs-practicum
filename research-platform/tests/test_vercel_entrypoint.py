"""Bounded credential-free runtime tests; not cloud/database verification."""
import contextlib
import io
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from backend.contracts import StartupError
from backend.postgres_store import PostgresStore
from backend.vercel_preview import create_vercel_preview_app, preview_origin, verified_database_url

ROOT = Path(__file__).resolve().parents[1]
BRANCH = "zebra-git-demo-example.vercel.app"
DEPLOYMENT = "zebra-123-example.vercel.app"
URI = "postgresql://fixture:DO_NOT_DISCLOSE@fixture.example.com/neondb?sslmode=require&channel_binding=require"
VALUES = {"VERCEL_ENV": "preview", "VERCEL_BRANCH_URL": BRANCH,
          "VERCEL_URL": DEPLOYMENT, "DATABASE_URL": URI}


class VercelEntrypointTests(unittest.TestCase):
    def client(self, values):
        client = TestClient(create_vercel_preview_app(values))
        self.addCleanup(client.close)
        return client

    def test_tls_strengthening_is_in_memory_and_lazy(self):
        values = dict(VALUES)
        with patch.object(PostgresStore, "_connect", side_effect=AssertionError("unexpected connection")):
            app = create_vercel_preview_app(values)
        self.assertIsInstance(app.state.store, PostgresStore)
        self.assertEqual(values, VALUES)
        self.assertIn("sslmode=verify-full", app.state.store._database_url)
        self.assertIn("sslrootcert=system", app.state.store._database_url)
        self.assertIn("channel_binding=require", app.state.store._database_url)

    def test_production_development_and_absent_config_fail_closed(self):
        configurations = [{}, {**VALUES, "VERCEL_ENV": "production"},
                          {**VALUES, "VERCEL_ENV": "development"},
                          {**VALUES, "DATABASE_URL": None},
                          {**VALUES, "VERCEL_BRANCH_URL": None, "VERCEL_URL": None}]
        for values in configurations:
            with self.subTest(environment=values.get("VERCEL_ENV")), \
                    patch.object(PostgresStore, "_connect", side_effect=AssertionError("unexpected connection")):
                client = self.client(values)
                self.assertEqual(client.get("/").status_code, 200)
                self.assertEqual(client.get("/app.js").status_code, 200)
                for route in ["/api/health", "/api/cases", "/api/cases/known", "/api/analyses/known"]:
                    self.assertEqual(client.get(route).status_code, 503)
                response = client.post("/api/analyses", json={}, headers={"Origin": "https://" + BRANCH})
                self.assertEqual(response.status_code, 503)
                self.assertNotIn("DO_NOT_DISCLOSE", response.text)

    def test_branch_origin_exact_no_header_inference(self):
        app = create_vercel_preview_app(VALUES)
        app.state.store.create_analysis = Mock(return_value={"fixture": True})
        with TestClient(app) as client:
            for origin in [None, "https://" + DEPLOYMENT, "https://evil.example.com", "https://" + BRANCH + "/"]:
                headers = {"X-Forwarded-Host": BRANCH, "Host": BRANCH}
                if origin:
                    headers["Origin"] = origin
                response = client.post("/api/analyses", json={"caseId": "known", "idempotencyKey": "fixture-key"}, headers=headers)
                self.assertEqual(response.status_code, 403)
            app.state.store.create_analysis.assert_not_called()
            response = client.post("/api/analyses", json={"caseId": "known", "idempotencyKey": "fixture-key"},
                                   headers={"Origin": "https://" + BRANCH})
            self.assertEqual(response.status_code, 200)
            duplicate = client.post("/api/analyses", json={}, headers=[("Origin", "https://" + BRANCH)] * 2)
            self.assertEqual(duplicate.status_code, 403)
        self.assertEqual(preview_origin({**VALUES, "VERCEL_BRANCH_URL": ""}), "https://" + DEPLOYMENT)

    def test_malformed_origin_does_not_fallback_or_disclose(self):
        for host in ["https://" + BRANCH, BRANCH + "/", BRANCH + "?", BRANCH + "#", "localhost",
                     "127.0.0.1", "fixture.local", "UPPER.vercel.app", "evil@" + BRANCH,
                     BRANCH + "\n", BRANCH + ":443", "*.vercel.app"]:
            client = self.client({**VALUES, "VERCEL_BRANCH_URL": host})
            self.assertEqual(client.get("/api/health").status_code, 503)

    def test_invalid_database_urls_and_diagnostics_are_sanitized(self):
        invalid = [None, "", URI.replace("sslmode=require", "sslmode=disable"),
                   URI + "&sslmode=require", URI + "&options=secret", URI + "&sslrootcert=/tmp/ca",
                   URI.replace("fixture.example.com", "localhost"),
                   URI.replace("fixture.example.com", "127.0.0.1"), URI + "#fragment",
                   URI.replace("DO_NOT_DISCLOSE", "DO_NOT_DISCLOSE%zz"), URI + "\n"]
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr), \
                self.assertLogs("zebra.runtime", level="WARNING") as logs:
            for value in invalid:
                with self.assertRaises(StartupError) as raised:
                    verified_database_url(value)
                self.assertNotIn("DO_NOT_DISCLOSE", str(raised.exception))
                self.assertEqual(self.client({**VALUES, "DATABASE_URL": value}).get("/api/health").status_code, 503)
        self.assertEqual(stdout.getvalue() + stderr.getvalue(), "")
        self.assertTrue(all(record.getMessage() == "ZEBRA_RUNTIME DATABASE_CONFIG_REJECTED"
                            and record.exc_info is None for record in logs.records))

    def test_schema_digest_drift_fails_closed_before_connection(self):
        with patch("backend.vercel_preview.migration_sha256", return_value="0" * 64):
            self.assertEqual(self.client(VALUES).get("/api/health").status_code, 503)

    def test_fresh_entrypoint_import_never_connects_imports_driver_or_writes(self):
        code = '''
import os, sys
from unittest.mock import patch
os.environ.update(VERCEL_ENV="preview", VERCEL_BRANCH_URL="fixture.vercel.app", DATABASE_URL="postgresql://fixture:fake@fixture.example.com/neondb?sslmode=require")
def audit(event, args):
    if event == "open" and ((isinstance(args[1], str) and any(c in args[1] for c in "wax+")) or (isinstance(args[2], int) and args[2] & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC))):
        raise AssertionError("import wrote a file")
sys.addaudithook(audit)
with patch("sqlite3.connect", side_effect=AssertionError("SQLite")), patch("socket.socket.connect", side_effect=AssertionError("Network")), patch("socket.create_connection", side_effect=AssertionError("Network")):
    import app
    assert app.app.state.store.__class__.__name__ == "PostgresStore"
    assert "psycopg" not in sys.modules
'''
        result = subprocess.run([sys.executable, "-B", "-c", code], cwd=ROOT,
                                capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout + result.stderr, "")
