"""Offline failure-stage diagnostics; all inputs are non-secret test fixtures."""
import sys
import unittest
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from backend.contracts import StartupError
from backend.postgres_store import PostgresStore
from backend.runtime_diagnostics import connection_failure_code, report_stage
from backend.storage import StorageUnavailableError
from backend.vercel_preview import create_vercel_preview_app

CANARY = "DO_NOT_LOG_fixture_password_URI_host_SQL"
VALUES = {"VERCEL_ENV": "preview", "VERCEL_BRANCH_URL": "fixture.vercel.app",
          "DATABASE_URL": "postgresql://fixture:fake@fixture.example.com/db?sslmode=require"}


class FixtureDriverError(Exception):
    pass


class RuntimeDiagnosticTests(unittest.TestCase):
    def assert_codes(self, logs, *codes):
        self.assertEqual([r.getMessage() for r in logs.records],
                         ["ZEBRA_RUNTIME " + code for code in codes])
        for record in logs.records:
            self.assertIsNone(record.exc_info)
            self.assertIsNone(record.stack_info)
            self.assertNotIn(CANARY, record.getMessage())

    def test_factory_failures_are_fixed_codes_not_public_diagnostics(self):
        cases = [({**VALUES, "VERCEL_ENV": "production"}, "ENVIRONMENT_REJECTED"),
                 ({**VALUES, "VERCEL_BRANCH_URL": CANARY}, "ORIGIN_REJECTED"),
                 ({**VALUES, "DATABASE_URL": CANARY}, "DATABASE_CONFIG_REJECTED")]
        for values, code in cases:
            with self.assertLogs("zebra.runtime", level="WARNING") as logs:
                app = create_vercel_preview_app(values)
            self.assert_codes(logs, code)
            with TestClient(app) as client:
                response = client.get("/api/health")
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.json(), {"error": {"code": "STORAGE_UNAVAILABLE",
                                                              "message": "Persistent storage is unavailable."}})
                self.assertNotIn(code, response.text)

    def test_local_seed_digest_store_stages(self):
        cases = [("migration_sha256", "MIGRATION_DIGEST_REJECTED"),
                 ("load_seed", "SEED_REJECTED"), ("PostgresStore", "STORE_CONFIG_REJECTED")]
        for name, code in cases:
            with patch("backend.vercel_preview." + name, side_effect=StartupError(CANARY)), \
                    self.assertLogs("zebra.runtime", level="WARNING") as logs:
                create_vercel_preview_app(VALUES)
            self.assert_codes(logs, code)

    def store(self, factory):
        store = PostgresStore("postgresql://fixture:fake@fixture.example.com/db?sslmode=verify-full",
                              {}, migration_sha256="0" * 64, connection_factory=factory,
                              database_errors=(FixtureDriverError,))
        store._verify = Mock()
        return store

    def test_driver_import_failure_does_not_disclose(self):
        store = self.store(None)
        with patch.dict(sys.modules, {"psycopg": None}), \
                self.assertLogs("zebra.runtime", level="WARNING") as logs, \
                self.assertRaises(StorageUnavailableError):
            store.readiness()
        self.assert_codes(logs, "DRIVER_IMPORT_FAILED")

    def test_connection_and_transaction_failure_stages(self):
        for stage in ["CONNECT_TLS_FAILED", "TRANSACTION_BEGIN_FAILED", "SCHEMA_CONTRACT_FAILED",
                      "OPERATION_FAILED", "COMMIT_FAILED", "CLOSE_FAILED"]:
            connection = Mock()
            factory = Mock(return_value=connection)
            store = self.store(factory)
            failure = FixtureDriverError(CANARY)
            if stage == "CONNECT_TLS_FAILED":
                factory.side_effect = failure
            elif stage == "TRANSACTION_BEGIN_FAILED":
                connection.execute.side_effect = failure
            elif stage == "SCHEMA_CONTRACT_FAILED":
                store._verify.side_effect = StartupError(CANARY)
            elif stage == "COMMIT_FAILED":
                connection.commit.side_effect = failure
            elif stage == "CLOSE_FAILED":
                connection.close.side_effect = failure
            with self.subTest(stage=stage), self.assertLogs("zebra.runtime", level="WARNING") as logs, \
                    self.assertRaises(StorageUnavailableError) as raised:
                with store._transaction():
                    if stage == "OPERATION_FAILED":
                        raise failure
            self.assertNotIn(CANARY, str(raised.exception))
            self.assert_codes(logs, stage)
            if stage not in {"CONNECT_TLS_FAILED", "CLOSE_FAILED"}:
                connection.rollback.assert_called_once_with()
            if stage != "CONNECT_TLS_FAILED":
                connection.close.assert_called_once_with()

    def test_success_emits_nothing_and_diagnostics_cannot_break_request(self):
        with self.assertNoLogs("zebra.runtime", level="WARNING"):
            app = create_vercel_preview_app(VALUES)
            self.assertIsInstance(app.state.store, PostgresStore)
            self.assertEqual(self.store(Mock(return_value=Mock())).readiness()["status"], "ok")
        with patch("backend.runtime_diagnostics.LOGGER.warning", side_effect=RuntimeError(CANARY)):
            app = create_vercel_preview_app({})
            with TestClient(app) as client:
                self.assertEqual(client.get("/api/health").status_code, 503)

    def test_unknown_diagnostics_never_log_values_or_exception_objects(self):
        with self.assertLogs("zebra.runtime", level="WARNING") as logs:
            report_stage(CANARY)
            report_stage(RuntimeError(CANARY))
        self.assert_codes(logs, "DIAGNOSTIC_UNKNOWN", "DIAGNOSTIC_UNKNOWN")


    def test_connection_failure_categories_emit_only_fixed_code_and_never_retry(self):
        for wording, code in [
            ("root certificate file does not exist", "TLS_TRUST_FAILED"),
            ("SSL error: certificate verify failed", "TLS_TRUST_FAILED"),
            ("unsupported startup parameter: options", "STARTUP_OPTIONS_REJECTED"),
            ("password authentication failed for user", "AUTHENTICATION_FAILED"),
            ("password authentication failed; certificate verify failed", "AUTHENTICATION_FAILED"),
            ("unrecognized connection failure", "CONNECT_TLS_FAILED"),
        ]:
            factory = Mock(side_effect=FixtureDriverError(CANARY + " " + wording + " " + CANARY))
            store = self.store(factory)
            with self.subTest(code=code), self.assertLogs("zebra.runtime", level="WARNING") as logs, \
                    self.assertRaises(StorageUnavailableError) as raised:
                store.readiness()
            self.assert_codes(logs, code)
            self.assertEqual(logs.records[0].args, (code,))
            self.assertEqual(str(raised.exception), "Persistent storage is unavailable")
            factory.assert_called_once()
            store._verify.assert_not_called()

    def test_unknown_or_broken_exception_rendering_remains_generic(self):
        class BrokenException(Exception):
            def __str__(self):
                raise RuntimeError(CANARY)
        with self.assertNoLogs("zebra.runtime", level="WARNING"):
            self.assertEqual(connection_failure_code(BrokenException()), "CONNECT_TLS_FAILED")
            self.assertEqual(connection_failure_code(FixtureDriverError(CANARY)), "CONNECT_TLS_FAILED")

    def test_classified_connect_failure_still_has_generic_public_response(self):
        app = create_vercel_preview_app(VALUES)
        app.state.store._database_errors = (FixtureDriverError,)
        app.state.store._connection_factory = Mock(side_effect=FixtureDriverError(
            "password authentication failed " + CANARY))
        with self.assertLogs("zebra.runtime", level="WARNING") as logs, TestClient(app) as client:
            response = client.get("/api/health")
        self.assert_codes(logs, "AUTHENTICATION_FAILED")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"error": {"code": "STORAGE_UNAVAILABLE",
                                                      "message": "Persistent storage is unavailable."}})
        app.state.store._connection_factory.assert_called_once()
