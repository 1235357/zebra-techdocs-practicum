"""Isolated backend contract tests. Fixtures do not establish source authenticity.

Run from the project root: python -m unittest discover -s tests -p test_backend.py -v
No listener, external network, dependency installation or repository DB is used.
"""

import asyncio
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import hashlib
import importlib
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.parse import quote

import httpx
from fastapi.testclient import TestClient

from backend.app import MAX_BODY_BYTES, create_app
from backend.contracts import StartupError, canonical_json
from backend.store import Store


ORIGIN = "http://127.0.0.1:8765"


def fixture_seed():
    return {
        "schemaVersion": 1,
        "cases": [
            {"id": "fixture-recorded", "question": "Fixture question — 中文",
             "sourceUrl": "https://stackoverflow.com/questions/123/example",
             "reportedContext": {"deviceModel": "FIXTURE", "androidVersion": None},
             "missingContext": ["androidVersion"], "sourceObservedAt": None},
            {"id": "fixture-no-run", "question": "Fixture without model evidence",
             "sourceUrl": "https://stackoverflow.com/questions/456/example",
             "reportedContext": {}, "missingContext": [],
             "sourceObservedAt": "2026-10-18T17:52:52.000Z"},
        ],
        "runs": [
            {"id": "fixture-recorded-run", "caseId": "fixture-recorded",
             "kind": "RECORDED_EXPLORATORY", "live": False,
             "modelDisplay": "Fixture label — exact model unknown",
             "exactModelVersion": None, "observedAt": "2026-10-20",
             "steps": [{"title": "Fixture excerpt", "text": "Not a real model response."}],
             "sources": [{"title": "Fixture source pointer",
                          "url": "https://techdocs.zebra.com/datawedge/8-2/guide/output/intent/"}],
             "baselineEligible": False, "deviceTested": False},
        ],
    }


class BackendTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="zebra-backend-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.seed = fixture_seed()
        self.seed_path = self.root / "seed.json"
        self.db_path = self.root / "isolated.sqlite3"
        self.frontend_dir = self.root / "frontend"
        self.frontend_dir.mkdir()
        for name, value in {"index.html": "<!doctype html><title>Fixture</title>",
                            "app.js": '"use strict";', "style.css": "body { color: black; }",
                            "source-research.html": "<html>Fixture research page</html>", "concept-demo.js": "\"use strict\";", "concept-demo.css": "",
                            "review-workspace.js": "\"use strict\";", "review-workspace.css": ""}.items():
            (self.frontend_dir / name).write_text(value, encoding="utf-8")
        self.write_seed()
        self.app = self.make_app()
        self.client = TestClient(self.app, base_url=ORIGIN)
        self.addCleanup(self.client.close)

    def write_seed(self):
        self.seed_path.write_text(json.dumps(self.seed, ensure_ascii=False), encoding="utf-8")

    def make_app(self, **overrides):
        arguments = dict(db_path=self.db_path, seed_path=self.seed_path,
                         frontend_dir=self.frontend_dir, origin=ORIGIN)
        arguments.update(overrides)
        return create_app(**arguments)

    def post(self, case="fixture-recorded", key="fixture-key-0001", **kwargs):
        return self.client.post("/api/analyses", json={"caseId": case, "idempotencyKey": key},
                                headers={"Origin": ORIGIN}, **kwargs)

    def assert_error(self, response, status, code):
        self.assertEqual(response.status_code, status, response.text)
        data = response.json()
        self.assertEqual(set(data), {"error"})
        self.assertEqual(set(data["error"]), {"code", "message"})
        self.assertEqual(data["error"]["code"], code)
        self.assertIsInstance(data["error"]["message"], str)
        self.assertNotIn("Traceback", response.text)
        self.assertIn("application/json", response.headers["content-type"])

    def analysis_count(self):
        with sqlite3.connect(self.db_path) as connection:
            return connection.execute("SELECT COUNT(*) FROM analyses").fetchone()[0]

    def test_health_list_and_exact_evidence_readback(self):
        self.assertEqual(self.client.get("/api/health").json(), {
            "status": "ok", "storage": "sqlite-local", "liveModel": "NOT_CONFIGURED"})
        summaries = self.client.get("/api/cases").json()["cases"]
        self.assertEqual({case["id"]: case["recordedRunCount"] for case in summaries},
                         {"fixture-recorded": 1, "fixture-no-run": 0})
        for case in summaries:
            self.assertEqual(set(case), {"id", "question", "recordedRunCount"})
        detail = self.client.get("/api/cases/fixture-recorded").json()
        self.assertEqual(detail, {"case": self.seed["cases"][0], "runs": self.seed["runs"]})
        self.assertIsNone(detail["case"]["reportedContext"]["androidVersion"])
        self.assertIsNone(detail["case"]["sourceObservedAt"])
        self.assertEqual(detail["runs"][0]["observedAt"], "2026-10-20")
        self.assert_error(self.client.get("/api/cases/unknown"), 404, "NOT_FOUND")
        self.assert_error(self.client.get("/api/analyses/unknown"), 404, "NOT_FOUND")

    def test_transactional_analysis_persists_and_reopens(self):
        created = self.post()
        self.assertEqual(created.status_code, 200, created.text)
        result = created.json()
        analysis = result["analysis"]
        self.assertFalse(result["reused"])
        self.assertEqual(set(analysis), {"id", "caseId", "createdAt", "method", "recordedRunIds",
                                        "sourceUrls", "finding", "limitations", "nextAction",
                                        "liveModelRun", "benchmarkStatus"})
        self.assertEqual(analysis["caseId"], "fixture-recorded")
        self.assertEqual(analysis["method"], "RECORDED_EVIDENCE_REVIEW")
        self.assertFalse(analysis["liveModelRun"])
        self.assertEqual(analysis["benchmarkStatus"], "NOT_RUN")
        self.assertEqual(analysis["recordedRunIds"], ["fixture-recorded-run"])
        self.assertEqual(analysis["sourceUrls"], [self.seed["cases"][0]["sourceUrl"],
                                               self.seed["runs"][0]["sources"][0]["url"]])
        self.assertIn("unverified", analysis["finding"])
        self.assertEqual(self.client.get("/api/analyses/" + analysis["id"]).json(), {"analysis": analysis})
        with TestClient(self.make_app(), base_url=ORIGIN) as reopened:
            self.assertEqual(reopened.get("/api/analyses/" + analysis["id"]).json(), {"analysis": analysis})
            replay = reopened.post("/api/analyses", headers={"Origin": ORIGIN},
                                   json={"caseId": "fixture-recorded", "idempotencyKey": "fixture-key-0001"})
            self.assertEqual(replay.json(), {"analysis": analysis, "reused": True})
        self.assertEqual(self.analysis_count(), 1)

    def test_idempotent_retry_and_conflicting_key(self):
        first = self.post().json()["analysis"]
        replay = self.post().json()
        self.assertEqual(replay, {"analysis": first, "reused": True})
        self.assert_error(self.post(case="fixture-no-run"), 409, "IDEMPOTENCY_CONFLICT")
        self.assertEqual(self.analysis_count(), 1)
        distinct = self.post(key="distinct-key-0002").json()
        self.assertFalse(distinct["reused"])
        self.assertNotEqual(distinct["analysis"]["id"], first["id"])

    def test_four_concurrent_same_key_requests_create_exactly_one_row(self):
        barrier = threading.Barrier(4)

        def request(_):
            with TestClient(self.app, base_url=ORIGIN) as client:
                barrier.wait(timeout=10)
                response = client.post("/api/analyses", headers={"Origin": ORIGIN},
                                       json={"caseId": "fixture-recorded", "idempotencyKey": "parallel-key-0001"})
                return response.status_code, response.json()

        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(request, range(4)))
        self.assertTrue(all(status == 200 for status, _ in results), results)
        self.assertEqual(len({data["analysis"]["id"] for _, data in results}), 1)
        self.assertEqual(sum(not data["reused"] for _, data in results), 1)
        self.assertEqual(self.analysis_count(), 1)

    def test_unknown_case_does_not_write_and_no_run_case_is_honest(self):
        self.assert_error(self.post(case="not-a-case"), 404, "NOT_FOUND")
        self.assertEqual(self.analysis_count(), 0)
        analysis = self.post(case="fixture-no-run").json()["analysis"]
        self.assertEqual(analysis["recordedRunIds"], [])
        self.assertEqual(analysis["sourceUrls"], [self.seed["cases"][1]["sourceUrl"]])
        self.assertIn("No recorded model evidence", analysis["finding"])
        self.assertIn("authorized experiment", analysis["nextAction"])
        self.assertFalse(analysis["liveModelRun"])
        self.assertEqual(analysis["benchmarkStatus"], "NOT_RUN")

    def test_bad_json_duplicate_keys_nonfinite_and_encoding_fail_closed(self):
        bodies = [b"", b"{", b"null null", b'{"caseId":"fixture-recorded","caseId":"fixture-no-run","idempotencyKey":"valid-key"}',
                  b'{"caseId":"fixture-recorded","idempotencyKey":"valid-key","n":NaN}',
                  b'{"caseId":"fixture-recorded","idempotencyKey":"valid-key","n":Infinity}',
                  b'{"caseId":"fixture-recorded","idempotencyKey":"valid-key","n":1e999}',
                  b'{"caseId":"\\ud800","idempotencyKey":"valid-key"}', b'\xff',
                  b'{"unknown":{"x":1,"x":2}}']
        for body in bodies:
            with self.subTest(body=body[:100]):
                response = self.client.post("/api/analyses", content=body,
                                            headers={"Origin": ORIGIN, "Content-Type": "application/json"})
                self.assert_error(response, 400, "BAD_JSON")
        self.assertEqual(self.analysis_count(), 0)

    def test_valid_nested_json_is_a_schema_error_not_malformed_json(self):
        response = self.client.post("/api/analyses", content=b"[" * 100 + b"]" * 100,
                                    headers={"Origin": ORIGIN, "Content-Type": "application/json"})
        self.assert_error(response, 422, "INVALID_REQUEST")

    def test_existing_review_findings_require_exact_reviewed_case_and_run_content(self):
        # Content-binding checks do not establish authenticity of these reviews.
        real_seed = json.loads((Path(__file__).resolve().parents[1] / "data" / "seed.json").read_text())
        mappings = [
            ("DW-SO-67463829", "ZEBRA-20261020-PUBLIC-EXPLORATORY-01", "data_string",
             "209 words", "receiver registration"),
            ("DW-SO-76280041", "ZEBRA-20261020-PUBLIC-EXPLORATORY-02", "unverified",
             "190 whitespace-delimited words", "DataWedge and Android"),
        ]
        for case_id, run_id, finding_part, limitation_part, action_part in mappings:
            with self.subTest(case=case_id):
                case = next(case for case in real_seed["cases"] if case["id"] == case_id)
                run = next(run for run in real_seed["runs"] if run["id"] == run_id)
                review = Store._analysis(case, [run])
                self.assertTrue(review["finding"].startswith("Existing recorded-evidence review:"))
                self.assertIn(finding_part, review["finding"])
                self.assertIn(limitation_part, " ".join(review["limitations"]))
                self.assertIn(action_part, review["nextAction"])
                self.assertFalse(review["liveModelRun"])
                self.assertEqual(review["benchmarkStatus"], "NOT_RUN")
                self.assertNotIn("Existing recorded-evidence review:", Store._analysis(case, [self.seed["runs"][0]])["finding"])
                self.assertIn("No recorded model evidence", Store._analysis(case, [])["finding"])

    def test_altered_context_steps_or_sources_with_same_ids_do_not_inherit_reviews(self):
        real_seed = json.loads((Path(__file__).resolve().parents[1] / "data" / "seed.json").read_text())
        for case_id in ("DW-SO-67463829", "DW-SO-76280041"):
            original_case = next(case for case in real_seed["cases"] if case["id"] == case_id)
            original_run = next(run for run in real_seed["runs"] if run["caseId"] == case_id)
            for change in ("context", "steps", "sources"):
                with self.subTest(case=case_id, change=change):
                    case, run = deepcopy(original_case), deepcopy(original_run)
                    if change == "context":
                        case["reportedContext"]["developmentEnvironment"] = "Unrelated fixture framework"
                    elif change == "steps":
                        run["steps"] = [{"title": "Unrelated fixture", "text": "No reviewed response is present."}]
                    else:
                        run["sources"] = [{"title": "Unrelated fixture source",
                                           "url": "https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/"}]
                    self.seed = {"schemaVersion": 1, "cases": [case], "runs": [run]}
                    self.write_seed()
                    database = self.root / f"changed-evidence-{case_id}-{change}.sqlite3"
                    with TestClient(self.make_app(db_path=database), base_url=ORIGIN) as client:
                        response = client.post("/api/analyses", headers={"Origin": ORIGIN},
                                               json={"caseId": case_id, "idempotencyKey": "changed-evidence-key"})
                    self.assertEqual(response.status_code, 200, response.text)
                    analysis = response.json()["analysis"]
                    self.assertNotIn("Existing recorded-evidence review:", analysis["finding"])
                    self.assertNotIn("RegisterIntentAction", " ".join(analysis["limitations"]))
                    self.assertNotIn("209", " ".join(analysis["limitations"]))
                    self.assertNotIn("190", " ".join(analysis["limitations"]))
                    self.assertEqual(analysis["recordedRunIds"], [original_run["id"]])
                    self.assertEqual(analysis["caseId"], original_case["id"])

    def test_exact_request_fields_types_and_key_constraints(self):
        requests = [None, [], "string", 12, True, {}, {"caseId": "fixture-recorded"},
                    {"caseId": "fixture-recorded", "idempotencyKey": "valid-key", "extra": None}]
        for case in [None, [], {}, 123, False, ""]:
            requests.append({"caseId": case, "idempotencyKey": "valid-key"})
        for key in [None, [], {}, 12, False, "short", "x" * 81, "eight key", "unicode-中文", "newline-key\n", "<script>"]:
            requests.append({"caseId": "fixture-recorded", "idempotencyKey": key})
        for request in requests:
            with self.subTest(request=request):
                response = self.client.post("/api/analyses", content=json.dumps(request),
                                            headers={"Origin": ORIGIN, "Content-Type": "application/json"})
                self.assert_error(response, 422, "INVALID_REQUEST")
        self.assertEqual(self.analysis_count(), 0)
        for key in ["a" * 8, "B" * 80, "_-_-_-_-"]:
            self.assertEqual(self.post(key=key).status_code, 200)

    def test_origin_exact_missing_duplicate_and_cross_origin_rejected(self):
        data = {"caseId": "fixture-recorded", "idempotencyKey": "origin-test-key"}
        for origin in [None, "null", "https://evil.example", ORIGIN + "/", "http://localhost:8765", ORIGIN + ".evil.example"]:
            with self.subTest(origin=origin):
                headers = {} if origin is None else {"Origin": origin}
                self.assert_error(self.client.post("/api/analyses", json=data, headers=headers),
                                  403, "ORIGIN_DENIED")
        self.assert_error(self.client.post("/api/analyses", json=data,
                                          headers=[("Origin", ORIGIN), ("Origin", ORIGIN)]),
                          403, "ORIGIN_DENIED")
        self.assertEqual(self.analysis_count(), 0)

    def test_json_content_type_required_without_cors_or_cookies(self):
        data = json.dumps({"caseId": "fixture-recorded", "idempotencyKey": "content-type-key"})
        for media_type in [None, "text/plain", "text/json", "application/x-www-form-urlencoded", "application/merge-patch+json"]:
            headers = {"Origin": ORIGIN}
            if media_type is not None:
                headers["Content-Type"] = media_type
            self.assert_error(self.client.post("/api/analyses", content=data, headers=headers),
                              415, "UNSUPPORTED_MEDIA_TYPE")
        self.assert_error(self.client.post("/api/analyses", content=data,
                                          headers={"Origin": ORIGIN, "Content-Type": "application/json",
                                                   "Content-Encoding": "gzip"}), 415, "UNSUPPORTED_MEDIA_TYPE")
        response = self.client.post("/api/analyses", content=data,
                                    headers={"Origin": ORIGIN, "Content-Type": "application/json; charset=utf-8"})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("access-control-allow-origin", response.headers)
        self.assertNotIn("set-cookie", response.headers)

    def test_body_bound_at_limit_and_over_limit_with_length(self):
        data = json.dumps({"caseId": "fixture-recorded", "idempotencyKey": "body-limit-key"}).encode()
        exact = data + b" " * (MAX_BODY_BYTES - len(data))
        headers = {"Origin": ORIGIN, "Content-Type": "application/json"}
        self.assertEqual(self.client.post("/api/analyses", content=exact, headers=headers).status_code, 200)
        self.assert_error(self.client.post("/api/analyses", content=exact + b" ", headers=headers),
                          413, "BODY_TOO_LARGE")
        self.assertEqual(self.analysis_count(), 1)

    def test_streamed_body_bound_stops_before_remaining_chunks(self):
        async def exercise():
            consumed = []

            async def chunks():
                for index in range(100):
                    consumed.append(index)
                    yield b" " * 4096

            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app), base_url=ORIGIN) as client:
                response = await client.post("/api/analyses", content=chunks(),
                                             headers={"Origin": ORIGIN, "Content-Type": "application/json"})
            return response, consumed

        response, consumed = asyncio.run(exercise())
        self.assert_error(response, 413, "BODY_TOO_LARGE")
        self.assertEqual(len(consumed), 6)
        self.assertEqual(self.analysis_count(), 0)

    def test_body_actual_bytes_enforced_even_with_false_small_content_length(self):
        response = self.client.post("/api/analyses", content=b" " * (MAX_BODY_BYTES + 1),
                                    headers={"Origin": ORIGIN, "Content-Type": "application/json", "Content-Length": "1"})
        self.assert_error(response, 413, "BODY_TOO_LARGE")
        for value in ["-1", "nonsense", "9" * 100]:
            self.assert_error(self.client.post("/api/analyses", content=b"{}",
                                              headers={"Origin": ORIGIN, "Content-Type": "application/json",
                                                       "Content-Length": value}), 400, "BAD_JSON")

    def test_fixed_static_allowlist_and_json_unknown_routes(self):
        for route, content_type in [("/", "text/html"), ("/app.js", "application/javascript"), ("/style.css", "text/css")]:
            response = self.client.get(route)
            self.assertEqual(response.status_code, 200)
            self.assertIn(content_type, response.headers["content-type"])
        for path in ["/api/unknown", "/api/cases/", "/docs", "/redoc", "/openapi.json", "/seed.json",
                     "/data/seed.json", "/backend/app.py", "/isolated.sqlite3", "/../seed.json", "/%2e%2e/seed.json"]:
            with self.subTest(path=path):
                self.assert_error(self.client.get(path), 404, "NOT_FOUND")
        self.assert_error(self.client.delete("/api/cases/fixture-recorded"), 404, "NOT_FOUND")
        self.assertEqual(self.analysis_count(), 0)

    def test_security_headers_on_success_and_errors(self):
        for response in [self.client.get("/"), self.client.get("/api/health"), self.client.get("/missing"),
                         self.client.post("/api/analyses", json={})]:
            self.assertEqual(response.headers["x-content-type-options"], "nosniff")
            self.assertEqual(response.headers["referrer-policy"], "no-referrer")
            self.assertEqual(response.headers["x-frame-options"], "DENY")
            csp = response.headers["content-security-policy"]
            self.assertIn("script-src 'self'", csp)
            self.assertIn("style-src 'self'", csp)
            self.assertIn("connect-src 'self'", csp)
            self.assertIn("frame-ancestors 'none'", csp)
            self.assertNotIn("unsafe-inline", csp)
            self.assertNotIn("unsafe-eval", csp)

    def test_unexpected_error_is_sanitized_and_does_not_escape_testclient(self):
        with patch.object(self.app.state.store, "list_cases", side_effect=RuntimeError("secret db path /private/token")):
            response = self.client.get("/api/cases")
        self.assert_error(response, 500, "INTERNAL_ERROR")
        self.assertNotIn("secret", response.text)
        self.assertNotIn("/private", response.text)
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")

    def test_sql_unicode_and_html_probes_cannot_modify_database(self):
        for payload in ["'; DROP TABLE cases; --", "中文✓", '<img src=x onerror="alert(1)">']:
            self.assert_error(self.post(case=payload), 404, "NOT_FOUND")
            self.assert_error(self.client.get("/api/cases/" + quote(payload, safe="")), 404, "NOT_FOUND")
        self.assertEqual(len(self.client.get("/api/cases").json()["cases"]), 2)
        self.assertEqual(self.analysis_count(), 0)
        # Evidence text remains plain JSON data, not server-side HTML rendering.
        self.seed["cases"][0]["question"] = '中文 <script>alert("fixture")</script> ; DROP TABLE cases;'
        self.write_seed()
        with TestClient(self.make_app(db_path=self.root / "probe.sqlite3"), base_url=ORIGIN) as client:
            response = client.get("/api/cases/fixture-recorded")
            self.assertIn("application/json", response.headers["content-type"])
            self.assertEqual(response.json()["case"]["question"], self.seed["cases"][0]["question"])
            self.assertEqual(client.get("/").text, "<!doctype html><title>Fixture</title>")

    def test_unchanged_seed_is_idempotent_and_canonical_hash_is_saved(self):
        self.make_app()
        # Insignificant object-key/whitespace differences have the same canonical hash.
        self.seed_path.write_text(json.dumps(self.seed, sort_keys=True, indent=3), encoding="utf-8")
        self.make_app()
        with sqlite3.connect(self.db_path) as connection:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM cases").fetchone()[0], 2)
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM runs").fetchone()[0], 1)
            digest = connection.execute("SELECT value FROM metadata WHERE key='seed_sha256'").fetchone()[0]
        self.assertEqual(digest, hashlib.sha256(canonical_json(self.seed).encode()).hexdigest())

    def test_changed_seed_and_stored_payload_conflict_fail_without_overwrite(self):
        original = self.seed["cases"][0]["question"]
        self.seed["cases"][0]["question"] = "Changed evidence"
        self.write_seed()
        with self.assertRaisesRegex(StartupError, "Seed or schema changed"):
            self.make_app()
        with sqlite3.connect(self.db_path) as connection:
            self.assertEqual(json.loads(connection.execute("SELECT payload FROM cases WHERE id=?",
                                                           ("fixture-recorded",)).fetchone()[0])["question"], original)
        self.seed["cases"][0]["question"] = original
        self.write_seed()
        with sqlite3.connect(self.db_path) as connection:
            connection.execute("UPDATE cases SET payload=? WHERE id=?", ('{"tampered":true}', "fixture-recorded"))
        with self.assertRaisesRegex(StartupError, "Stored evidence conflicts"):
            self.make_app()
        with sqlite3.connect(self.db_path) as connection:
            self.assertEqual(connection.execute("SELECT payload FROM cases WHERE id=?",
                                                ("fixture-recorded",)).fetchone()[0], '{"tampered":true}')

    def test_conflicting_run_association_fails_startup(self):
        with sqlite3.connect(self.db_path) as connection:
            connection.execute("UPDATE runs SET case_id='fixture-no-run'")
        with self.assertRaisesRegex(StartupError, "Stored evidence conflicts"):
            self.make_app()

    def test_invalid_seed_schema_fields_types_links_and_urls_never_create_db(self):
        variants = []

        def variation(mutate):
            candidate = fixture_seed()
            mutate(candidate)
            variants.append(candidate)

        variation(lambda s: s.update(schemaVersion=True))
        variation(lambda s: s.update(schemaVersion=2))
        variation(lambda s: s.update(extra=True))
        variation(lambda s: s.update(cases={}))
        variation(lambda s: s["cases"].append(deepcopy(s["cases"][0])))
        variation(lambda s: s["runs"].append(deepcopy(s["runs"][0])))
        variation(lambda s: s["runs"][0].update(caseId="missing"))
        variation(lambda s: s["cases"][0].update(reportedContext={"version": 0}))
        variation(lambda s: s["cases"][0].update(missingContext=[None]))
        variation(lambda s: s["cases"][0].update(sourceObservedAt="yesterday"))
        variation(lambda s: s["runs"][0].update(observedAt="2026-10-20T12:00:00Z"))
        variation(lambda s: s["runs"][0].update(observedAt="2026-02-30"))
        variation(lambda s: s["runs"][0].update(exactModelVersion="guessed-model"))
        for field in ["live", "deviceTested", "baselineEligible"]:
            variation(lambda s, field=field: s["runs"][0].update({field: 0}))
            variation(lambda s, field=field: s["runs"][0].update({field: True}))
        variation(lambda s: s["runs"][0]["steps"][0].update(extra="not-allowed"))
        for url in ["http://stackoverflow.com/questions/1", "https://evil.example/", "https://stackoverflow.com.evil.example/",
                    "https://evil.example@stackoverflow.com/", "https://stackoverflow.com:444/", "https://localhost/",
                    "https://stackoverflow.com/ bad", "https://stackoverflow.com\\@evil.example/"]:
            variation(lambda s, url=url: s["cases"][0].update(sourceUrl=url))
            variation(lambda s, url=url: s["runs"][0]["sources"][0].update(url=url))
        for index, candidate in enumerate(variants):
            with self.subTest(index=index):
                self.seed_path.write_text(json.dumps(candidate), encoding="utf-8")
                database = self.root / f"invalid-{index}.sqlite3"
                with self.assertRaises(StartupError):
                    self.make_app(db_path=database)
                self.assertFalse(database.exists())

    def test_duplicate_seed_json_keys_rejected_before_database_creation(self):
        self.seed_path.write_text('{"schemaVersion":1,"schemaVersion":1,"cases":[],"runs":[]}', encoding="utf-8")
        database = self.root / "duplicate-seed.sqlite3"
        with self.assertRaises(StartupError):
            self.make_app(db_path=database)
        self.assertFalse(database.exists())

    def test_foreign_keys_are_enabled_and_failed_write_rolls_back(self):
        connection = self.app.state.store._connect()
        self.addCleanup(connection.close)
        self.assertEqual(connection.execute("PRAGMA foreign_keys").fetchone()[0], 1)
        with self.assertRaises(sqlite3.IntegrityError):
            connection.execute("INSERT INTO runs(id,case_id,payload) VALUES (?,?,?)", ("bad", "missing", "{}"))
        with patch.object(Store, "_analysis", side_effect=RuntimeError("fixture failure")):
            self.assert_error(self.post(), 500, "INTERNAL_ERROR")
        self.assertEqual(self.analysis_count(), 0)
        self.assertEqual(self.post().status_code, 200)

    def test_schema_and_seed_initialization_are_atomic_on_failure(self):
        bad_seed = fixture_seed()
        # Bypass input validation only in this deliberately isolated Store unit test
        # to force an FK failure after schema/case insertion in the transaction.
        bad_seed["runs"][0]["caseId"] = "unknown-case"
        database = self.root / "atomic-failure.sqlite3"
        with self.assertRaises(StartupError):
            Store(database, bad_seed)
        with sqlite3.connect(database) as connection:
            self.assertEqual(connection.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall(), [])

    def test_incompatible_existing_schema_is_not_migrated(self):
        database = self.root / "incompatible.sqlite3"
        with sqlite3.connect(database) as connection:
            connection.execute("CREATE TABLE unrelated (value TEXT)")
        with self.assertRaisesRegex(StartupError, "incompatible"):
            self.make_app(db_path=database)
        with sqlite3.connect(database) as connection:
            self.assertEqual(connection.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall(), [("unrelated",)])

    def test_similar_to_sqlite_prefix_foreign_table_is_not_hidden_or_modified(self):
        # In SQL LIKE, '_' is a wildcard: sqlitex_foreign is not sqlite_ internal.
        for with_expected_schema in (False, True):
            with self.subTest(with_expected_schema=with_expected_schema):
                database = self.root / f"foreign-prefix-{with_expected_schema}.sqlite3"
                if with_expected_schema:
                    self.make_app(db_path=database)
                with sqlite3.connect(database) as connection:
                    connection.execute("CREATE TABLE sqlitex_foreign(value TEXT)")
                    connection.execute("INSERT INTO sqlitex_foreign(value) VALUES (?)", ("retain this foreign data",))
                connection.close()
                before = database.read_bytes()
                with self.assertRaisesRegex(StartupError, "incompatible"):
                    self.make_app(db_path=database)
                self.assertEqual(database.read_bytes(), before, "Failed startup changed a foreign database")

    def test_same_name_altered_analysis_schema_fails_before_startup_without_writes(self):
        declaration = ("CREATE TABLE analyses (id TEXT PRIMARY KEY, case_id TEXT NOT NULL "
                       "REFERENCES cases(id), idempotency_key TEXT NOT NULL UNIQUE, "
                       "request_hash TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL)")
        variants = {
            "missing-payload": declaration.replace("payload TEXT NOT NULL, ", ""),
            "missing-unique": declaration.replace("idempotency_key TEXT NOT NULL UNIQUE", "idempotency_key TEXT NOT NULL"),
            "missing-fk": declaration.replace("REFERENCES cases(id)", ""),
            "missing-pk": declaration.replace("id TEXT PRIMARY KEY", "id TEXT"),
            "nullable-request-hash": declaration.replace("request_hash TEXT NOT NULL", "request_hash TEXT"),
            "wrong-type": declaration.replace("payload TEXT NOT NULL", "payload BLOB NOT NULL"),
            "extra-unique": declaration.replace("request_hash TEXT NOT NULL", "request_hash TEXT NOT NULL UNIQUE"),
            "extra-check": declaration.replace("payload TEXT NOT NULL", "payload TEXT NOT NULL CHECK(length(payload)>0)"),
            "cascade-fk": declaration.replace("REFERENCES cases(id)", "REFERENCES cases(id) ON DELETE CASCADE"),
            "partial-unique": declaration.replace("idempotency_key TEXT NOT NULL UNIQUE", "idempotency_key TEXT NOT NULL"),
            "expression-unique": declaration,
            "trigger": declaration,
        }
        for label, schema in variants.items():
            with self.subTest(schema=label):
                database = self.root / f"schema-mutation-{label}.sqlite3"
                self.make_app(db_path=database)
                with sqlite3.connect(database) as connection:
                    connection.execute("DROP TABLE analyses")
                    connection.execute(schema)
                    if label == "partial-unique":
                        connection.execute("CREATE UNIQUE INDEX partial_key ON analyses(idempotency_key) WHERE case_id='fixture-recorded'")
                    if label == "expression-unique":
                        connection.execute("CREATE UNIQUE INDEX expression_key ON analyses(lower(idempotency_key))")
                    if label == "trigger":
                        connection.execute("CREATE TRIGGER unexpected_trigger BEFORE INSERT ON analyses BEGIN SELECT 1; END")
                    columns = [row[1] for row in connection.execute("PRAGMA table_info(analyses)")]
                    values = {"id": "retained-fixture", "case_id": "fixture-recorded", "idempotency_key": "retained-key",
                              "request_hash": "retained-hash", "payload": "{}", "created_at": "2026-10-20T00:00:00Z"}
                    connection.execute("INSERT INTO analyses(" + ",".join(columns) + ") VALUES (" +
                                       ",".join("?" for _ in columns) + ")", [values[name] for name in columns])
                connection.close()
                before = database.read_bytes()
                with self.assertRaisesRegex(StartupError, "Stored database schema"):
                    self.make_app(db_path=database)
                self.assertEqual(database.read_bytes(), before, "Failed startup changed the database")

    def test_local_configuration_denies_repo_public_paths_and_unsafe_assets(self):
        for database in ["relative.sqlite3", self.frontend_dir / "exposed.sqlite3",
                         Path(__file__).resolve().parents[1] / "bad.sqlite3", self.root / "missing-parent" / "db.sqlite3"]:
            with self.subTest(database=database), self.assertRaises(StartupError):
                self.make_app(db_path=database)
        for origin in ["https://external.example:8765", "http://127.0.0.1:8765/", "http://127.0.0.1", "null",
                       "http://username@127.0.0.1:8765", ORIGIN + "?query=1"]:
            with self.subTest(origin=origin), self.assertRaises(StartupError):
                self.make_app(origin=origin)
        (self.frontend_dir / "app.js").unlink()
        (self.frontend_dir / "app.js").symlink_to(self.seed_path)
        with self.assertRaisesRegex(StartupError, "fixed frontend asset"):
            self.make_app()

    def test_import_has_no_database_write_side_effects(self):
        with patch("sqlite3.connect", side_effect=AssertionError("Import attempted DB access")):
            importlib.reload(importlib.import_module("backend.app"))


if __name__ == "__main__":
    unittest.main()
