"""Bounded offline adapter contracts. Real PostgreSQL integration: NOT_RUN here."""
import hashlib
import certifi
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

from backend.contracts import StartupError, canonical_json, load_seed
from backend.evidence import build_analysis
from backend.postgres_schema import migration_sha256, verify_database
from backend.postgres_store import PostgresStore, TRANSACTION_SETTINGS, validate_database_url
from backend.storage import IdempotencyConflictError, NotFoundError, StorageUnavailableError

ROOT = Path(__file__).resolve().parents[1]
DSN = "postgresql://fixture:placeholder@fixture.invalid/db?sslmode=verify-full"


class DriverError(Exception):
    pass


class FakeConnection:
    def __init__(self, rows=(), *, commit_error=None):
        self.rows = iter(rows)
        self.calls = []
        self.committed = self.rolled_back = self.closed = False
        self.commit_error = commit_error

    def execute(self, sql, parameters=None):
        self.calls.append((sql, parameters))
        cursor = Mock()
        value = None if sql.startswith(("SET TRANSACTION", "SET LOCAL")) else next(self.rows)
        cursor.fetchone.return_value = value
        cursor.fetchall.return_value = value
        return cursor

    def commit(self):
        if self.commit_error:
            raise self.commit_error
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def close(self):
        self.closed = True


class PostgresContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.seed = load_seed(ROOT / "data/seed.json")
        cls.case = cls.seed["cases"][0]
        cls.runs = sorted([r for r in cls.seed["runs"] if r["caseId"] == cls.case["id"]],
                          key=lambda r: r["id"])
        cls.analysis = build_analysis(cls.case, cls.runs, analysis_id="saved-id",
                                      created_at="2026-10-20T00:00:00.000000Z")

    def store(self, connection):
        factory = Mock(return_value=connection)
        store = PostgresStore(DSN, self.seed, migration_sha256=migration_sha256(),
                              connection_factory=factory, database_errors=(DriverError,))
        store._verify = Mock()
        return store, factory

    def case_rows(self):
        return [(canonical_json(self.case),), [(canonical_json(r),) for r in self.runs]]

    def request_hash(self, case_id=None):
        return hashlib.sha256(canonical_json({"caseId": case_id or self.case["id"],
                                              "idempotencyKey": "same-key"}).encode()).hexdigest()

    def test_construction_is_lazy_and_timeout_tls_parameters_are_fixed(self):
        connection = FakeConnection()
        store, factory = self.store(connection)
        factory.assert_not_called()
        self.assertEqual(store.readiness(), {"status": "ok", "storage": "postgres",
                                             "liveModel": "NOT_CONFIGURED"})
        kwargs = factory.call_args.kwargs
        self.assertEqual(kwargs["connect_timeout"], 5)
        self.assertEqual(kwargs["sslmode"], "verify-full")
        self.assertEqual(kwargs["sslrootcert"], certifi.where())
        self.assertTrue(Path(kwargs["sslrootcert"]).is_file())
        self.assertNotIn("options", kwargs)
        self.assertEqual([sql for sql, _ in connection.calls[1:]], list(TRANSACTION_SETTINGS))
        self.assertTrue(connection.committed and connection.closed)
        self.assertIn("READ ONLY", connection.calls[0][0])
        store._verify.assert_called_once_with(connection)

    def test_missing_packaged_ca_fails_closed_before_connection(self):
        for missing in ("/nonexistent/zebra-fixture-ca.pem", ".", "relative-ca.pem", None):
            store, factory = self.store(FakeConnection())
            with self.subTest(missing=missing), patch("certifi.where", return_value=missing), \
                    self.assertLogs("zebra.runtime", level="WARNING") as logs, \
                    self.assertRaises(StorageUnavailableError):
                store.readiness()
            self.assertEqual([record.getMessage() for record in logs.records],
                             ["ZEBRA_RUNTIME TLS_TRUST_FAILED"])
            factory.assert_not_called()
            store._verify.assert_not_called()

    def test_ca_discovery_error_is_sanitized_and_never_falls_back(self):
        store, factory = self.store(FakeConnection())
        with patch("certifi.where", side_effect=OSError("DO_NOT_LOG_CA_PATH")), \
                self.assertLogs("zebra.runtime", level="WARNING") as logs, \
                self.assertRaises(StorageUnavailableError) as raised:
            store.readiness()
        self.assertEqual(str(raised.exception), "Persistent storage is unavailable")
        self.assertEqual([record.getMessage() for record in logs.records],
                         ["ZEBRA_RUNTIME TLS_TRUST_FAILED"])
        factory.assert_not_called()

    def test_transaction_settings_precede_verification_for_reads_and_writes(self):
        for readonly in (True, False):
            connection = FakeConnection()
            store, _ = self.store(connection)
            def verify(conn):
                self.assertEqual([sql for sql, _ in conn.calls], [
                    "SET TRANSACTION ISOLATION LEVEL READ COMMITTED" +
                    (" READ ONLY" if readonly else " READ WRITE"), *TRANSACTION_SETTINGS])
            store._verify.side_effect = verify
            with store._transaction(readonly=readonly):
                store._verify.assert_called_once_with(connection)
            self.assertTrue(connection.committed)

    def test_each_local_setting_failure_rolls_back_before_verification(self):
        for setting in TRANSACTION_SETTINGS:
            connection = FakeConnection()
            execute = connection.execute
            def fail_setting(sql, parameters=None):
                if sql == setting:
                    raise DriverError("fixture failure")
                return execute(sql, parameters)
            connection.execute = fail_setting
            store, _ = self.store(connection)
            with self.subTest(setting=setting), self.assertRaises(StorageUnavailableError):
                store.readiness()
            store._verify.assert_not_called()
            self.assertTrue(connection.rolled_back and connection.closed)
            self.assertFalse(connection.committed)

    def test_rejects_weaker_tls_and_dsn_option_injection(self):
        for dsn in (None, "", "host=localhost", DSN.replace("verify-full", "require"),
                    DSN + "&options=-c%20statement_timeout=0", DSN + "&sslmode=disable",
                    DSN + "&host=evil.invalid", DSN + "#secret", DSN + "\n",
                    DSN + "&sslrootcert=/private/cert"):
            with self.subTest(dsn=repr(dsn)), self.assertRaises(StartupError) as caught:
                validate_database_url(dsn)
            self.assertNotIn("placeholder", str(caught.exception))

    def test_case_and_analysis_reads_parameterized(self):
        connection = FakeConnection(self.case_rows())
        store, _ = self.store(connection)
        self.assertEqual(store.get_case("' OR true --"), {"case": self.case, "runs": self.runs})
        self.assertEqual(connection.calls[1 + len(TRANSACTION_SETTINGS)][1], ("' OR true --",))
        connection = FakeConnection([(canonical_json(self.analysis),)])
        store, _ = self.store(connection)
        self.assertEqual(store.get_analysis("saved-id"), self.analysis)

    def test_same_key_replay_preserves_original_record(self):
        connection = FakeConnection(self.case_rows() + [(self.request_hash(), canonical_json(self.analysis))])
        store, _ = self.store(connection)
        self.assertEqual(store.create_analysis(self.case["id"], "same-key"),
                         {"analysis": self.analysis, "reused": True})
        self.assertFalse(any("INSERT" in sql for sql, _ in connection.calls))

    def test_insert_loser_reads_winner_and_does_not_overwrite(self):
        connection = FakeConnection(self.case_rows() + [None, None,
                                     (self.request_hash(), canonical_json(self.analysis))])
        store, _ = self.store(connection)
        self.assertEqual(store.create_analysis(self.case["id"], "same-key"),
                         {"analysis": self.analysis, "reused": True})
        inserts = [sql for sql, _ in connection.calls if sql.startswith("INSERT")]
        self.assertEqual(len(inserts), 1)
        self.assertIn("ON CONFLICT (idempotency_key) DO NOTHING RETURNING payload", inserts[0])
        self.assertNotIn("UPDATE", inserts[0])
        self.assertTrue(connection.committed)

    def test_winner_returns_persisted_payload(self):
        connection = FakeConnection(self.case_rows() + [None, (canonical_json(self.analysis),)])
        store, _ = self.store(connection)
        result = store.create_analysis(self.case["id"], "same-key")
        self.assertEqual(result, {"analysis": self.analysis, "reused": False})
        insert_args = next(args for sql, args in connection.calls if sql.startswith("INSERT"))
        produced = json.loads(insert_args[4])
        expected = build_analysis(self.case, self.runs, analysis_id=produced["id"],
                                  created_at=produced["createdAt"])
        self.assertEqual(canonical_json(produced), canonical_json(expected))

    def test_conflict_and_missing_winner_roll_back(self):
        for row, error in ((('different-hash', canonical_json(self.analysis)), IdempotencyConflictError),
                           (None, RuntimeError)):
            connection = FakeConnection(self.case_rows() + [None, None, row])
            store, _ = self.store(connection)
            with self.assertRaises(error):
                store.create_analysis(self.case["id"], "same-key")
            self.assertTrue(connection.rolled_back and connection.closed)
            self.assertFalse(connection.committed)

    def test_missing_case_does_not_write(self):
        connection = FakeConnection([None])
        store, _ = self.store(connection)
        with self.assertRaises(NotFoundError):
            store.create_analysis("missing", "same-key")
        self.assertFalse(any("INSERT" in sql for sql, _ in connection.calls))

    def test_commit_failure_is_not_success_and_is_sanitized(self):
        connection = FakeConnection(commit_error=DriverError("DSN secret provider details"))
        store, _ = self.store(connection)
        with self.assertRaises(StorageUnavailableError) as caught:
            store.readiness()
        self.assertEqual(str(caught.exception), "Persistent storage is unavailable")
        self.assertTrue(connection.rolled_back and connection.closed)

    def test_unknown_programming_error_not_misclassified(self):
        connection = FakeConnection()
        store, _ = self.store(connection)
        store._verify.side_effect = RuntimeError("bug")
        with self.assertRaises(RuntimeError) as caught:
            store.readiness()
        self.assertNotIsInstance(caught.exception, StorageUnavailableError)
        self.assertTrue(connection.rolled_back and connection.closed)

    def test_real_driver_programming_error_is_not_outage(self):
        try:
            import psycopg
        except ImportError:
            self.skipTest("psycopg driver unavailable; actual driver classification NOT_RUN")
        connection = FakeConnection()
        store = PostgresStore(DSN, self.seed, migration_sha256=migration_sha256())
        store._verify = Mock(side_effect=psycopg.ProgrammingError("broken SQL"))
        with patch.object(psycopg, "connect", return_value=connection):
            with self.assertRaises(psycopg.ProgrammingError):
                store.readiness()
        self.assertTrue(connection.rolled_back and connection.closed)

    def test_drift_is_unavailable_without_write(self):
        connection = FakeConnection()
        store, _ = self.store(connection)
        store._verify.side_effect = StartupError("schema mismatch")
        with self.assertRaises(StorageUnavailableError):
            store.create_analysis(self.case["id"], "same-key")
        self.assertEqual(len(connection.calls), 1 + len(TRANSACTION_SETTINGS))

    def test_complete_seed_mismatch_rejected(self):
        with patch("backend.postgres_schema.verify_schema"):
            connection = FakeConnection([[('schema_version', '1')]])
            with self.assertRaises(StartupError):
                verify_database(connection, self.seed, migration_sha256())


class SchemaContractTests(unittest.TestCase):
    def rows(self):
        from backend.postgres_schema import COLUMNS, INDEXES
        relations = [(n, "r", False, False) for n in COLUMNS]
        relations += [(n, "i", False, False) for n in INDEXES]
        types = [(t, "c", "C") for t in COLUMNS] + [("_" + t, "b", "A") for t in COLUMNS]
        columns = [(t, c, "text", True, False, "", "", "pg_catalog", "C")
                   for t in sorted(COLUMNS) for c in COLUMNS[t]]
        constraints = [(t, "p", "PRIMARY KEY (" + c[0] + ")", True, False, False)
                       for t, c in COLUMNS.items()]
        constraints += [(t, "f", "FOREIGN KEY (case_id) REFERENCES zebra_research.cases(id)",
                         True, False, False) for t in ("runs", "analyses")]
        constraints += [("analyses", "u", "UNIQUE (idempotency_key)", True, False, False)]
        indexes = [(n, t, u, True, True, True, True, True, list(c), ["pg_catalog.C"])
                   for n, (t, u, c) in INDEXES.items()]
        return [relations, types, columns, [row + (True,) for row in constraints], indexes, (False,)]

    def test_exact_catalog_contract_passes(self):
        from backend.postgres_schema import verify_schema
        connection = FakeConnection(self.rows())
        verify_schema(connection)
        self.assertEqual(len(connection.calls), 6)
        self.assertTrue(all(sql.startswith("SELECT") for sql, _ in connection.calls))

    def test_pg18_complete_not_null_catalog(self):
        from backend.postgres_schema import verify_schema, COLUMNS
        rows = self.rows()
        rows[3] += [(t, "n", "NOT NULL " + c, True, False, False, True)
                    for t, columns in COLUMNS.items() for c in columns]
        verify_schema(FakeConnection(rows))
        rows[3].pop()
        with self.assertRaises(StartupError):
            verify_schema(FakeConnection(rows))

    def test_not_enforced_constraint_rejected(self):
        from backend.postgres_schema import verify_schema
        rows = self.rows()
        rows[3][0] = rows[3][0][:-1] + (False,)
        with self.assertRaises(StartupError):
            verify_schema(FakeConnection(rows))

    def test_schema_drift_fails_closed(self):
        from backend.postgres_schema import verify_schema
        for location in range(6):
            rows = self.rows()
            if location == 5:
                rows[location] = (True,)
            else:
                rows[location] = rows[location][1:]
            with self.subTest(location=location), self.assertRaises(StartupError):
                verify_schema(FakeConnection(rows))

    def test_column_and_index_collation_changes_rejected(self):
        from backend.postgres_schema import verify_schema
        for location in (2, 4):
            rows = self.rows()
            row = list(rows[location][0])
            row[-1] = "POSIX" if location == 2 else ["pg_catalog.POSIX"]
            rows[location][0] = tuple(row)
            with self.assertRaises(StartupError):
                verify_schema(FakeConnection(rows))


class MigrationContractTests(unittest.TestCase):
    def setUp(self):
        self.seed = load_seed(ROOT / "data/seed.json")

    def migrate(self, factory, **overrides):
        from scripts.migrate_postgres import migrate
        values = dict(reviewed_sha256=migration_sha256(), expected_host="fixture.invalid",
                      expected_database="db", expected_role="fixture", connection_factory=factory)
        values.update(overrides)
        return migrate(DSN, self.seed, **values)

    def test_unreviewed_digest_never_connects(self):
        factory = Mock()
        with self.assertRaises(StartupError):
            self.migrate(factory, reviewed_sha256="0" * 64)
        factory.assert_not_called()

    def test_wrong_target_rolls_back_without_ddl(self):
        connection = FakeConnection([("wrong", "fixture")])
        connection.info = Mock(host="fixture.invalid")
        with self.assertRaises(StartupError):
            self.migrate(Mock(return_value=connection))
        self.assertTrue(connection.rolled_back and connection.closed)
        self.assertFalse(any("CREATE" in sql or "INSERT" in sql for sql, _ in connection.calls))

    def test_local_setting_failure_prevents_migration_queries(self):
        for setting in TRANSACTION_SETTINGS:
            connection = FakeConnection()
            execute = connection.execute
            def fail_setting(sql, parameters=None):
                if sql == setting:
                    raise DriverError("fixture failure")
                return execute(sql, parameters)
            connection.execute = fail_setting
            with self.subTest(setting=setting), self.assertRaises(DriverError):
                self.migrate(Mock(return_value=connection))
            self.assertTrue(connection.rolled_back and connection.closed)
            self.assertFalse(connection.committed)
            self.assertTrue(all(sql.startswith("SET ") for sql, _ in connection.calls))

    def test_existing_schema_is_readonly_noop_and_independent_readback(self):
        connection = FakeConnection([("db", "fixture"), None, (1,)])
        connection.info = Mock(host="fixture.invalid")
        readback = FakeConnection()
        factory = Mock(side_effect=[connection, readback])
        with patch("scripts.migrate_postgres.verify_database") as initial, patch(
                "backend.postgres_schema.verify_database") as independent:
            self.assertEqual(self.migrate(factory)["storage"], "postgres")
        self.assertEqual(factory.call_count, 2)
        initial.assert_called_once()
        independent.assert_called_once()
        self.assertIsNot(initial.call_args.args[0], independent.call_args.args[0])
        self.assertTrue(connection.committed and readback.committed)
        for conn in (connection, readback):
            self.assertEqual([sql for sql, _ in conn.calls[1:5]], list(TRANSACTION_SETTINGS))
        self.assertEqual(connection.calls[5][0], "SELECT current_database(),current_user")
        for call in factory.call_args_list:
            self.assertNotIn("options", call.kwargs)
        self.assertFalse(any("CREATE" in sql or "INSERT" in sql for sql, _ in connection.calls))

    def test_existing_drift_is_not_repaired(self):
        connection = FakeConnection([("db", "fixture"), None, (1,)])
        connection.info = Mock(host="fixture.invalid")
        factory = Mock(return_value=connection)
        with patch("scripts.migrate_postgres.verify_database", side_effect=StartupError("drift")):
            with self.assertRaises(StartupError):
                self.migrate(factory)
        self.assertEqual(factory.call_count, 1)
        self.assertTrue(connection.rolled_back and connection.closed)
        self.assertFalse(connection.committed)
        self.assertFalse(any("CREATE" in sql or "INSERT" in sql for sql, _ in connection.calls))


if __name__ == "__main__":
    unittest.main()
