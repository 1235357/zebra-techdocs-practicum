"""Credential-free preparation tests; no claim of PostgreSQL or cloud verification."""
from copy import deepcopy
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from backend.app import create_preview_app
from backend.contracts import StartupError, canonical_json, load_seed
from backend.evidence import build_analysis
from backend.preview_config import PreviewSettings
from backend.storage import StorageUnavailableError
from backend.store import Store

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://zebra-preview.example.com"


class PreviewPreparationTests(unittest.TestCase):
    def client(self, store=None):
        client = TestClient(create_preview_app(PreviewSettings(ORIGIN), ROOT / "frontend", store=store),
                            base_url=ORIGIN)
        self.addCleanup(client.close)
        return client

    def test_exact_https_origin_configuration(self):
        self.assertEqual(PreviewSettings.from_mapping({"APP_ORIGIN": ORIGIN}).origin, ORIGIN)
        invalid = [None, "", "http://zebra.example.com", "https://*.vercel.app",
                   "https://localhost", "https://127.0.0.1", "https://[::1]",
                   "https://preview.localhost", "https://preview.local",
                   "https://127.1", "https://0177.0.0.1", "https://0x7f.0.0.1",
                   "https://foo.123", "https://foo.0x7f", "https://foo.0x",
                   ORIGIN + "/", ORIGIN + "?", ORIGIN + "#", ORIGIN + ":443",
                   "https://user:pass@zebra.example.com", "https://UPPER.example.com",
                   "https://-bad.example.com", "https://a..example.com", "https://a.example.com.",
                   "https://a.example.com\n", "https://zebra.example.com\\evil", "https://例.example.com"]
        for origin in invalid:
            with self.subTest(origin=origin), self.assertRaises(StartupError):
                PreviewSettings(origin)
        with self.assertRaises(StartupError):
            create_preview_app({"origin": ORIGIN}, ROOT / "frontend")

    def test_default_store_never_claims_storage_success(self):
        client = self.client()
        for path in ["/api/health", "/api/cases", "/api/cases/known", "/api/analyses/known"]:
            response = client.get(path)
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json(), {"error": {"code": "STORAGE_UNAVAILABLE",
                                                         "message": "Persistent storage is unavailable."}})
            self.assertEqual(response.headers["cache-control"], "no-store")
        response = client.post("/api/analyses", json={"caseId": "known", "idempotencyKey": "test-key-123"},
                               headers={"Origin": ORIGIN})
        self.assertEqual(response.status_code, 503)

    def test_composition_is_lazy_and_uses_injected_store(self):
        store = Mock()
        store.readiness.return_value = {"status": "fixture-only"}
        with patch("sqlite3.connect", side_effect=AssertionError("SQLite fallback")), \
             patch("socket.create_connection", side_effect=AssertionError("Network connection")):
            client = self.client(store)
            self.assertEqual(store.mock_calls, [])
            self.assertEqual(client.get("/api/health").json(), {"status": "fixture-only"})
        store.readiness.assert_called_once_with()

    def test_origin_not_inferred_from_host_or_forwarded_headers(self):
        store = Mock()
        client = self.client(store)
        for origin in [None, "https://evil.example.com", ORIGIN + "/"]:
            headers = {"Host": "evil.example.com", "Forwarded": "host=evil.example.com;proto=https",
                       "X-Forwarded-Host": "evil.example.com", "X-Forwarded-Proto": "https"}
            if origin is not None:
                headers["Origin"] = origin
            response = client.post("/api/analyses", json={"caseId": "known", "idempotencyKey": "test-key-123"},
                                   headers=headers)
            self.assertEqual(response.status_code, 403)
        store.create_analysis.assert_not_called()

    def test_request_validation_precedes_unavailable_persistence(self):
        client = self.client()
        for body, content_type, expected in [(b'{"caseId":1}', "application/json", 422),
                                              (b'{}', "text/plain", 415),
                                              (b'{"x":1,"x":2}', "application/json", 400),
                                              (b'x' * 20481, "application/json", 413)]:
            response = client.post("/api/analyses", content=body,
                                   headers={"Origin": ORIGIN, "Content-Type": content_type})
            self.assertEqual(response.status_code, expected)

    def test_preview_assets_allowlist_and_sanitized_failure(self):
        store = Mock()
        store.list_cases.side_effect = StorageUnavailableError("secret DSN must not escape")
        client = self.client(store)
        self.assertEqual(client.get("/").status_code, 200)
        self.assertEqual(client.get("/data/seed.json").status_code, 404)
        response = client.get("/api/cases")
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("secret", response.text)
        self.assertIn("default-src 'none'", response.headers["content-security-policy"])

    def test_pure_builder_matches_local_wrapper_without_mutating_evidence(self):
        seed = load_seed(ROOT / "data/seed.json")
        before = deepcopy(seed)
        for case in seed["cases"]:
            runs = sorted([r for r in seed["runs"] if r["caseId"] == case["id"]], key=lambda r: r["id"])
            actual = Store._analysis(case, runs)
            expected = build_analysis(case, runs, analysis_id=actual["id"], created_at=actual["createdAt"])
            self.assertEqual(canonical_json(actual), canonical_json(expected))
            self.assertEqual(expected, build_analysis(case, runs, analysis_id=actual["id"], created_at=actual["createdAt"]))
            self.assertFalse(expected["liveModelRun"])
            self.assertEqual(expected["benchmarkStatus"], "NOT_RUN")
        self.assertEqual(seed, before)

    def test_clean_import_and_preview_construction_have_no_connect_or_sqlite_write(self):
        # Fresh interpreter avoids cached modules masking import side effects.
        code = '''
from unittest.mock import patch
from pathlib import Path
with patch("sqlite3.connect", side_effect=AssertionError("SQLite access")), patch("socket.socket.connect", side_effect=AssertionError("Network access")), patch("socket.create_connection", side_effect=AssertionError("Network access")):
    from backend.app import create_preview_app
    from backend.preview_config import PreviewSettings
    app = create_preview_app(PreviewSettings("https://zebra.example.com"), Path("frontend"))
    assert app.state.store.__class__.__name__ == "UnavailablePreviewStore"
'''
        result = subprocess.run([sys.executable, "-c", code], cwd=ROOT, capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stderr)
