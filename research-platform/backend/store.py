"""Transactional, isolated SQLite persistence for recorded-evidence review."""

from contextlib import closing
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sqlite3
from uuid import uuid4

from .contracts import StartupError, canonical_json
from .evidence import EXISTING_RECORDED_REVIEWS, build_analysis
from .storage import IdempotencyConflictError, NotFoundError


SCHEMA_STATEMENTS = {
    "metadata": "CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    "cases": "CREATE TABLE cases (id TEXT PRIMARY KEY, payload TEXT NOT NULL)",
    "runs": "CREATE TABLE runs (id TEXT PRIMARY KEY, case_id TEXT NOT NULL "
            "REFERENCES cases(id), payload TEXT NOT NULL)",
    "analyses": "CREATE TABLE analyses (id TEXT PRIMARY KEY, case_id TEXT NOT NULL "
                "REFERENCES cases(id), idempotency_key TEXT NOT NULL UNIQUE, "
                "request_hash TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL)",
}


class Store:
    def __init__(self, db_path, seed):
        self.path = Path(db_path)
        self._initialize(seed)

    def _connect(self):
        connection = sqlite3.connect(self.path, timeout=5, isolation_level=None)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA busy_timeout = 5000")
        return connection

    @staticmethod
    def _validate_schema(connection):
        """Fail closed on altered tables/constraints, without trying a migration.

        Explicit PRAGMA checks cover columns, FK links and full unique indexes.
        The conservative CREATE contract also rejects extra CHECK/conflict rules
        that PRAGMA table_info cannot expose. Only our own schema is accepted;
        an equivalent but differently declared schema requires explicit review.
        """
        columns = {
            "metadata": ("key", "value"),
            "cases": ("id", "payload"),
            "runs": ("id", "case_id", "payload"),
            "analyses": ("id", "case_id", "idempotency_key", "request_hash", "payload", "created_at"),
        }
        if connection.execute("SELECT 1 FROM sqlite_master WHERE type IN ('trigger','view')").fetchone():
            raise StartupError("Stored database schema has unexpected triggers or views")
        for table, names in columns.items():
            # The table identifiers below come only from this fixed internal map.
            actual = [tuple(row) for row in connection.execute(f'PRAGMA table_xinfo("{table}")')]
            expected = [(index, name, "TEXT", 0 if index == 0 else 1, None,
                         1 if index == 0 else 0, 0) for index, name in enumerate(names)]
            if actual != expected:
                raise StartupError(f"Stored database schema columns conflict: {table}")
            foreign_keys = [tuple(row) for row in connection.execute(f'PRAGMA foreign_key_list("{table}")')]
            expected_fks = [(0, 0, "cases", "case_id", "id", "NO ACTION", "NO ACTION", "NONE")] if table in {"runs", "analyses"} else []
            if foreign_keys != expected_fks:
                raise StartupError(f"Stored database schema foreign keys conflict: {table}")
            unique_columns = []
            for index in connection.execute(f'PRAGMA index_list("{table}")'):
                if not index["unique"]:
                    continue
                if index["partial"]:
                    raise StartupError(f"Stored database schema has partial uniqueness: {table}")
                # Parameterized table-valued PRAGMA avoids interpolating a stored index name.
                indexed = tuple(row["name"] for row in connection.execute(
                    "SELECT name FROM pragma_index_info(?) ORDER BY seqno", (index["name"],)))
                if any(name is None for name in indexed):
                    raise StartupError(f"Stored database schema has expression uniqueness: {table}")
                unique_columns.append(indexed)
            expected_unique = [(names[0],)] + ([("idempotency_key",)] if table == "analyses" else [])
            if sorted(unique_columns) != sorted(expected_unique):
                raise StartupError(f"Stored database schema unique constraints conflict: {table}")
            stored_sql = connection.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?",
                                            (table,)).fetchone()[0]
            if " ".join(stored_sql.split()).casefold() != " ".join(SCHEMA_STATEMENTS[table].split()).casefold():
                raise StartupError(f"Stored database schema declaration conflicts: {table}")

    def _initialize(self, seed):
        digest = hashlib.sha256(canonical_json(seed).encode("utf-8")).hexdigest()
        expected_cases = {case["id"]: canonical_json(case) for case in seed["cases"]}
        expected_runs = {run["id"]: (run["caseId"], canonical_json(run))
                         for run in seed["runs"]}
        try:
            with closing(self._connect()) as connection:
                connection.execute("BEGIN IMMEDIATE")
                try:
                    existing_tables = {row[0] for row in connection.execute(
                        "SELECT name FROM sqlite_master WHERE type='table' "
                        "AND name NOT GLOB 'sqlite_*'")}
                    if existing_tables and existing_tables != {
                            "metadata", "cases", "runs", "analyses"}:
                        raise StartupError("Existing database schema is incompatible; no migration performed")
                    if not existing_tables:
                        for statement in SCHEMA_STATEMENTS.values():
                            connection.execute(statement)
                    self._validate_schema(connection)
                    if not existing_tables:
                        connection.executemany("INSERT INTO metadata(key,value) VALUES (?,?)",
                                               [("schema_version", "1"), ("seed_sha256", digest)])
                        connection.executemany("INSERT INTO cases(id,payload) VALUES (?,?)",
                                               expected_cases.items())
                        connection.executemany("INSERT INTO runs(id,case_id,payload) VALUES (?,?,?)",
                                               ((key, *value) for key, value in expected_runs.items()))
                    else:
                        metadata = dict(connection.execute("SELECT key,value FROM metadata"))
                        if metadata != {"schema_version": "1", "seed_sha256": digest}:
                            raise StartupError("Seed or schema changed; explicit review is required")
                        actual_cases = dict(connection.execute("SELECT id,payload FROM cases"))
                        actual_runs = {row[0]: (row[1], row[2]) for row in connection.execute(
                            "SELECT id,case_id,payload FROM runs")}
                        if actual_cases != expected_cases or actual_runs != expected_runs:
                            raise StartupError("Stored evidence conflicts with the configured seed")
                    if connection.execute("PRAGMA foreign_key_check").fetchone() is not None:
                        raise StartupError("Stored data violates foreign-key integrity")
                    connection.commit()
                except BaseException:
                    connection.rollback()
                    raise
        except sqlite3.Error as exc:
            raise StartupError("Unable to initialize the configured local database") from exc

    def list_cases(self):
        with closing(self._connect()) as connection:
            rows = connection.execute(
                "SELECT c.id,c.payload,COUNT(r.id) AS run_count FROM cases c "
                "LEFT JOIN runs r ON r.case_id=c.id GROUP BY c.id ORDER BY c.id").fetchall()
        return [{"id": row["id"], "question": json.loads(row["payload"])["question"],
                 "recordedRunCount": row["run_count"]} for row in rows]

    @staticmethod
    def _case(connection, case_id):
        row = connection.execute("SELECT payload FROM cases WHERE id=?", (case_id,)).fetchone()
        if row is None:
            raise NotFoundError("Case not found")
        runs = connection.execute("SELECT payload FROM runs WHERE case_id=? ORDER BY id",
                                  (case_id,)).fetchall()
        return json.loads(row[0]), [json.loads(run[0]) for run in runs]

    def get_case(self, case_id):
        with closing(self._connect()) as connection:
            case, runs = self._case(connection, case_id)
        return {"case": case, "runs": runs}

    def get_analysis(self, analysis_id):
        with closing(self._connect()) as connection:
            row = connection.execute("SELECT payload FROM analyses WHERE id=?",
                                     (analysis_id,)).fetchone()
        if row is None:
            raise NotFoundError("Analysis not found")
        return json.loads(row[0])

    @staticmethod
    def _analysis(case, runs):
        return build_analysis(
            case, runs, analysis_id=str(uuid4()),
            created_at=datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z"))

    def readiness(self):
        # Preserve the local slice's health contract; cloud adapters must verify DB access.
        return {"status": "ok", "storage": "sqlite-local", "liveModel": "NOT_CONFIGURED"}

    def create_analysis(self, case_id, idempotency_key):
        request_hash = hashlib.sha256(canonical_json({
            "caseId": case_id, "idempotencyKey": idempotency_key}).encode("utf-8")).hexdigest()
        with closing(self._connect()) as connection:
            connection.execute("BEGIN IMMEDIATE")
            try:
                case, runs = self._case(connection, case_id)
                existing = connection.execute(
                    "SELECT request_hash,payload FROM analyses WHERE idempotency_key=?",
                    (idempotency_key,)).fetchone()
                if existing is not None:
                    if existing["request_hash"] != request_hash:
                        raise IdempotencyConflictError("Idempotency key belongs to a different request")
                    result = {"analysis": json.loads(existing["payload"]), "reused": True}
                else:
                    analysis = self._analysis(case, runs)
                    connection.execute(
                        "INSERT INTO analyses(id,case_id,idempotency_key,request_hash,payload,created_at) "
                        "VALUES (?,?,?,?,?,?)",
                        (analysis["id"], case_id, idempotency_key, request_hash,
                         canonical_json(analysis), analysis["createdAt"]))
                    result = {"analysis": analysis, "reused": False}
                connection.commit()
                return result
            except BaseException:
                connection.rollback()
                raise
