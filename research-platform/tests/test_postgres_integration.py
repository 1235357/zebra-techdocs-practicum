"""Opt-in real PostgreSQL tests, NEVER a mock substitute for integration evidence.

Requires an explicitly disposable local CI service, database zebra_fixture,
role postgres, ZEBRA_PG_FIXTURE_ALLOW=1 and
ZEBRA_PG_FIXTURE_DSN. Without opt-in: NOT_RUN. No remote hosts accepted.
The suite owns only its newly created zebra_research schema; no real data allowed.
Run: python -m unittest discover -s tests -p test_postgres_integration.py -v
"""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import os
from pathlib import Path
import threading
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend.app import _compose_app, _frontend_assets
from backend.contracts import StartupError
from backend.postgres_schema import migration_sha256
from backend.postgres_store import PostgresStore
from backend.storage import StorageUnavailableError, IdempotencyConflictError
from scripts.migrate_postgres import migrate
from test_backend import fixture_seed

OPT_IN = os.environ.get("ZEBRA_PG_FIXTURE_ALLOW") == "1"
DSN = os.environ.get("ZEBRA_PG_FIXTURE_DSN", "")
PLACEHOLDER = "postgresql://fixture:placeholder@fixture.invalid/db?sslmode=verify-full"
ORIGIN = "http://127.0.0.1:8765"


@unittest.skipUnless(OPT_IN, "NOT_RUN: explicit disposable PostgreSQL fixture not configured")
class PostgresIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not DSN:
            raise RuntimeError("Explicit fixture opt-in requires ZEBRA_PG_FIXTURE_DSN")
        import psycopg
        from psycopg.conninfo import conninfo_to_dict
        cls.driver = psycopg
        params = conninfo_to_dict(DSN)
        # No service files, hostaddr override, URI options, remote hosts, or implicit target.
        allowed = {"host", "port", "dbname", "user", "password", "sslmode"}
        if (set(params) - allowed or params.get("host") not in {"127.0.0.1", "::1"}
                or params.get("dbname") != "zebra_fixture"
                or params.get("user") != "postgres"
                or params.get("sslmode", "disable") != "disable"):
            raise RuntimeError("Refusing non-local or non-fixture integration target")
        cls.fixture_params = params
        with cls.raw_connection() as conn:
            identity = conn.execute("SELECT current_database(),current_user").fetchone()
            if identity != ("zebra_fixture", "postgres"):
                raise RuntimeError("Fixture identity mismatch")
            exists = conn.execute("SELECT 1 FROM pg_namespace WHERE nspname='zebra_research'").fetchone()
            if exists:
                raise RuntimeError("Refusing pre-existing schema: provision a fresh disposable fixture")

    @classmethod
    def raw_connection(cls):
        return cls.driver.connect(**cls.fixture_params, connect_timeout=5,
                                  options="-c statement_timeout=5000 -c lock_timeout=2000 "
                                          "-c idle_in_transaction_session_timeout=10000")

    def setUp(self):
        self.seed = fixture_seed()
        self.digest = migration_sha256()
        self.pids = []
        self.pid_lock = threading.Lock()
        self.barrier = None
        self.addCleanup(self.cleanup_schema)

    def cleanup_schema(self):
        # The class refuses pre-existing schema before any test; only fixture DDL here.
        with self.raw_connection() as conn:
            conn.execute("DROP SCHEMA IF EXISTS zebra_research CASCADE")

    def factory(self, _uri, **kwargs):
        self.assertEqual(kwargs["sslmode"], "verify-full")
        self.assertEqual(kwargs["connect_timeout"], 5)
        self.assertNotIn("options", kwargs)
        import certifi
        self.assertEqual(kwargs.pop("sslrootcert"), certifi.where())
        kwargs["sslmode"] = "disable"  # Test-only service, not application TLS policy.
        params = dict(self.fixture_params)
        params.pop("sslmode", None)
        connection = self.driver.connect(**params, **kwargs)
        with self.pid_lock:
            self.pids.append(connection.info.backend_pid)
        if self.barrier:
            try:
                self.barrier.wait(timeout=10)
            except BaseException:
                connection.close()
                raise
        return connection

    def store(self):
        return PostgresStore(PLACEHOLDER, self.seed, migration_sha256=self.digest,
                             connection_factory=self.factory, database_errors=(self.driver.OperationalError, self.driver.InterfaceError))

    def migrate(self, seed=None):
        return migrate(PLACEHOLDER, seed if seed is not None else self.seed,
                       reviewed_sha256=self.digest, expected_host=self.fixture_params["host"],
                       expected_database="zebra_fixture", expected_role="postgres",
                       connection_factory=self.factory)

    def test_migration_repeat_and_exact_readback(self):
        self.assertEqual(self.migrate()["storage"], "postgres")
        self.assertEqual(self.migrate()["status"], "ok")
        self.assertEqual(self.store().get_case("fixture-recorded"),
                         {"case": self.seed["cases"][0], "runs": self.seed["runs"]})
        with self.raw_connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM zebra_research.cases").fetchone()[0], 2)
            self.assertEqual(conn.execute("SELECT count(*) FROM zebra_research.metadata").fetchone()[0], 3)

    def test_migration_failure_is_atomic(self):
        bad_seed = deepcopy(self.seed)
        bad_seed["runs"][0]["caseId"] = "missing-fixture-parent"
        with self.assertRaises(self.driver.Error):
            self.migrate(bad_seed)
        with self.raw_connection() as conn:
            self.assertIsNone(conn.execute(
                "SELECT 1 FROM pg_namespace WHERE nspname='zebra_research'").fetchone())
        self.assertEqual(self.migrate()["status"], "ok")

    def test_digest_mismatch_rejected_before_connection(self):
        # Exercise the public reviewed-digest gate, not an unused helper mock.
        self.digest = "0" * 64
        with self.assertRaises(StartupError):
            self.migrate()
        self.assertEqual(self.pids, [])

    def test_content_tamper_rejected_without_repair(self):
        self.migrate()
        with self.raw_connection() as conn:
            conn.execute("UPDATE zebra_research.cases SET payload='{}' WHERE id='fixture-recorded'")
        with self.assertRaises(StorageUnavailableError):
            self.store().readiness()
        with self.assertRaises(StartupError):
            self.migrate()
        with self.raw_connection() as conn:
            self.assertEqual(conn.execute("SELECT payload FROM zebra_research.cases "
                                          "WHERE id='fixture-recorded'").fetchone()[0], "{}")

    def client(self):
        assets = Path(__file__).resolve().parents[1] / "frontend"
        return TestClient(_compose_app(self.store(), _frontend_assets(assets), ORIGIN), base_url=ORIGIN)

    def test_actual_api_write_read_reopen_replay_and_conflict(self):
        self.migrate()
        body = {"caseId": "fixture-recorded", "idempotencyKey": "fixture-postgres-key-001"}
        with self.client() as client:
            first = client.post("/api/analyses", json=body, headers={"Origin": ORIGIN})
            self.assertEqual(first.status_code, 200, first.text)
            result = first.json()
            self.assertFalse(result["reused"])
        with self.client() as reopened:
            read = reopened.get("/api/analyses/" + result["analysis"]["id"])
            self.assertEqual(read.json(), {"analysis": result["analysis"]})
            replay = reopened.post("/api/analyses", json=body, headers={"Origin": ORIGIN})
            self.assertEqual(replay.json(), {"analysis": result["analysis"], "reused": True})
            conflict = reopened.post("/api/analyses", json={**body, "caseId": "fixture-no-run"},
                                     headers={"Origin": ORIGIN})
            self.assertEqual(conflict.status_code, 409)
            self.assertEqual(conflict.json()["error"]["code"], "IDEMPOTENCY_CONFLICT")
        with self.raw_connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM zebra_research.analyses").fetchone()[0], 1)

    def test_transaction_characteristics_and_readonly_write_rejection(self):
        self.migrate()
        for readonly in (True, False):
            with self.store()._transaction(readonly=readonly) as conn:
                self.assertEqual(conn.execute("SHOW transaction_isolation").fetchone()[0], "read committed")
                self.assertEqual(conn.execute("SHOW search_path").fetchone()[0], "pg_catalog")
                self.assertEqual(conn.execute("SHOW statement_timeout").fetchone()[0], "5s")
                self.assertEqual(conn.execute("SHOW lock_timeout").fetchone()[0], "2s")
                self.assertEqual(conn.execute("SHOW idle_in_transaction_session_timeout").fetchone()[0], "10s")
                self.assertEqual(conn.execute("SHOW transaction_read_only").fetchone()[0],
                                 "on" if readonly else "off")
        with self.assertRaises(self.driver.errors.ReadOnlySqlTransaction):
            with self.store()._transaction(readonly=True) as conn:
                conn.execute("UPDATE zebra_research.metadata SET value=value")
        self.assertEqual(self.store().readiness()["status"], "ok")

    def test_collation_drift_rejected(self):
        self.migrate()
        with self.raw_connection() as conn:
            conn.execute('ALTER TABLE zebra_research.cases ALTER COLUMN payload '
                         'TYPE text COLLATE "POSIX"')
        with self.assertRaises(StorageUnavailableError):
            self.store().readiness()

    def test_concurrent_different_cases_same_key_conflict(self):
        self.migrate()
        self.pids.clear()
        self.barrier = threading.Barrier(2)
        def create(case_id):
            try:
                return self.store().create_analysis(case_id, "fixture-racing-conflict-key")
            except IdempotencyConflictError:
                return "conflict"
        try:
            with ThreadPoolExecutor(max_workers=2) as executor:
                results = list(executor.map(create, ("fixture-recorded", "fixture-no-run")))
        finally:
            self.barrier = None
        self.assertEqual(len(set(self.pids)), 2)
        self.assertEqual(results.count("conflict"), 1)
        winners = [result for result in results if isinstance(result, dict)]
        self.assertEqual(len(winners), 1)
        self.assertFalse(winners[0]["reused"])
        with self.raw_connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM zebra_research.analyses").fetchone()[0], 1)

    def test_concurrent_distinct_connections_one_winner(self):
        self.migrate()
        self.pids.clear()
        self.barrier = threading.Barrier(2)
        def create(_):
            return self.store().create_analysis("fixture-recorded", "fixture-concurrent-key-001")
        try:
            with ThreadPoolExecutor(max_workers=2) as executor:
                results = list(executor.map(create, range(2)))
        finally:
            self.barrier = None
        self.assertEqual(len(set(self.pids)), 2)
        self.assertEqual(sum(not item["reused"] for item in results), 1)
        self.assertEqual(results[0]["analysis"], results[1]["analysis"])
        with self.raw_connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM zebra_research.analyses").fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
