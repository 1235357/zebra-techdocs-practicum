"""Lazy PostgreSQL persistence. No connection, DDL, seed writes or fallback at import.

Contract fakes do not establish PostgreSQL integration or deployment readiness.
"""
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import parse_qsl, urlsplit
from uuid import uuid4

from .contracts import StartupError, canonical_json
from .evidence import build_analysis
from .runtime_diagnostics import connection_failure_code, report_stage
from .storage import IdempotencyConflictError, NotFoundError, StorageUnavailableError


_UNAVAILABLE = "Persistent storage is unavailable"

# Transaction-local settings work through transaction poolers without unsupported
# startup options or session state leaking to the next pooled client. Bound the
# subsequent setup statements before any schema/application query runs.
TRANSACTION_SETTINGS = (
    "SET LOCAL statement_timeout = 5000",
    "SET LOCAL lock_timeout = 2000",
    "SET LOCAL idle_in_transaction_session_timeout = 10000",
    "SET LOCAL search_path = pg_catalog",
)


def apply_transaction_settings(connection):
    """Call immediately after SET TRANSACTION, before any target/data query."""
    for statement in TRANSACTION_SETTINGS:
        connection.execute(statement)


def validate_database_url(value):
    """Accept a single verified-TLS URI, never libpq services or injected options."""
    try:
        if (type(value) is not str or not value or not value.isascii()
                or any(c.isspace() for c in value) or "\\" in value):
            raise ValueError
        url = urlsplit(value)
        pairs = parse_qsl(url.query, strict_parsing=True)
        params = dict(pairs)
        if (url.scheme not in {"postgres", "postgresql"} or not url.hostname
                or not url.username or not url.password or url.fragment
                or re.fullmatch(r"/[A-Za-z0-9_-]+", url.path) is None
                or "," in url.netloc or "%" in url.hostname
                or url.port not in {None, 5432}
                or len(params) != len(pairs)
                or set(params) - {"sslmode", "sslrootcert", "channel_binding"}
                or params.get("sslmode") != "verify-full"
                or params.get("sslrootcert", "system") != "system"
                or params.get("channel_binding", "require") not in {"require", "prefer"}):
            raise ValueError
    except (ValueError, TypeError):
        raise StartupError("Configure a verified-TLS PostgreSQL connection URI") from None
    return value


class PostgresStore:
    """One bounded connection and transaction per operation; immutable seed contract.

    The injected factory is a trusted test seam with psycopg's connect signature.
    It must return a synchronous connection with execute/commit/rollback/close.
    No database is contacted until an operation is requested.
    """
    def __init__(self, database_url, seed, *, migration_sha256,
                 connection_factory=None, database_errors=()):
        self._database_url = validate_database_url(database_url)
        if (type(migration_sha256) is not str
                or re.fullmatch(r"[0-9a-f]{64}", migration_sha256) is None):
            raise StartupError("Configure the reviewed migration SHA256")
        # Snapshot caller-owned seed; do not allow post-construction mutation.
        self._seed = json.loads(canonical_json(seed))
        self._migration_sha256 = migration_sha256
        self._connection_factory = connection_factory
        self._database_errors = tuple(database_errors)

    def _connect(self):
        factory = self._connection_factory
        if factory is None:
            try:
                import psycopg
            except ImportError:
                report_stage("DRIVER_IMPORT_FAILED")
                raise StorageUnavailableError(_UNAVAILABLE) from None
            factory = psycopg.connect
            self._database_errors = (psycopg.OperationalError, psycopg.InterfaceError)
        try:
            # The existing pinned certifi package supplies the CA bundle. Never
            # infer a path from the DSN, environment or user input. Discovery is
            # lazy so import/build remains independent of TLS/driver resources.
            import certifi
            ca_bundle = certifi.where()
            if type(ca_bundle) is not str or not Path(ca_bundle).is_absolute() or not Path(ca_bundle).is_file():
                raise ValueError
        except (ImportError, OSError, ValueError, TypeError):
            report_stage("TLS_TRUST_FAILED")
            raise StorageUnavailableError(_UNAVAILABLE) from None
        try:
            return factory(self._database_url, connect_timeout=5, sslmode="verify-full", sslrootcert=ca_bundle,
                           autocommit=False)
        except self._database_errors as exc:
            report_stage(connection_failure_code(exc))
            # One attempt only. Never retry authentication, weaken TLS, or expose
            # the driver's diagnostic through application responses/log records.
            raise StorageUnavailableError(_UNAVAILABLE) from None

    def _verify(self, connection):
        # Shared verifier is read-only and rejects drift, not an initializer.
        from .postgres_schema import verify_database
        verify_database(connection, self._seed, self._migration_sha256)

    @contextmanager
    def _transaction(self, *, readonly=True):
        connection = None
        stage = "CONNECT_TLS_FAILED"
        try:
            connection = self._connect()
            stage = "TRANSACTION_BEGIN_FAILED"
            connection.execute("SET TRANSACTION ISOLATION LEVEL READ COMMITTED" +
                               (" READ ONLY" if readonly else " READ WRITE"))
            apply_transaction_settings(connection)
            stage = "SCHEMA_CONTRACT_FAILED"
            self._verify(connection)
            stage = "OPERATION_FAILED"
            yield connection
            # Returning from callers' with blocks occurs only after successful commit.
            stage = "COMMIT_FAILED"
            connection.commit()
        except BaseException as exc:
            if connection is not None:
                try:
                    connection.rollback()
                except Exception:
                    pass  # Preserve the original error; no speculative success.
            if isinstance(exc, (StartupError, *self._database_errors)):
                report_stage(stage)
                raise StorageUnavailableError(_UNAVAILABLE) from None
            raise
        finally:
            if connection is not None:
                try:
                    connection.close()
                except self._database_errors:
                    report_stage("CLOSE_FAILED")
                    raise StorageUnavailableError(_UNAVAILABLE) from None

    def readiness(self):
        with self._transaction():
            pass
        return {"status": "ok", "storage": "postgres", "liveModel": "NOT_CONFIGURED"}

    def list_cases(self):
        with self._transaction() as connection:
            rows = connection.execute(
                "SELECT c.id,c.payload,COUNT(r.id) FROM zebra_research.cases c "
                "LEFT JOIN zebra_research.runs r ON r.case_id=c.id "
                "GROUP BY c.id,c.payload ORDER BY c.id").fetchall()
            result = [{"id": row[0], "question": json.loads(row[1])["question"],
                       "recordedRunCount": row[2]} for row in rows]
        return result

    @staticmethod
    def _case(connection, case_id):
        row = connection.execute("SELECT payload FROM zebra_research.cases WHERE id=%s",
                                 (case_id,)).fetchone()
        if row is None:
            raise NotFoundError("Case not found")
        rows = connection.execute(
            "SELECT payload FROM zebra_research.runs WHERE case_id=%s ORDER BY id",
            (case_id,)).fetchall()
        return json.loads(row[0]), [json.loads(run[0]) for run in rows]

    def get_case(self, case_id):
        with self._transaction() as connection:
            case, runs = self._case(connection, case_id)
        return {"case": case, "runs": runs}

    def get_analysis(self, analysis_id):
        with self._transaction() as connection:
            row = connection.execute("SELECT payload FROM zebra_research.analyses WHERE id=%s",
                                     (analysis_id,)).fetchone()
            if row is None:
                raise NotFoundError("Analysis not found")
            result = json.loads(row[0])
        return result

    @staticmethod
    def _existing(connection, key):
        return connection.execute(
            "SELECT request_hash,payload FROM zebra_research.analyses WHERE idempotency_key=%s",
            (key,)).fetchone()

    @staticmethod
    def _replay(row, request_hash):
        if row is None:
            raise RuntimeError("Missing idempotency winner")
        if row[0] != request_hash:
            raise IdempotencyConflictError("Idempotency key belongs to a different request")
        return {"analysis": json.loads(row[1]), "reused": True}

    def create_analysis(self, case_id, idempotency_key):
        request_hash = hashlib.sha256(canonical_json({
            "caseId": case_id, "idempotencyKey": idempotency_key}).encode("utf-8")).hexdigest()
        with self._transaction(readonly=False) as connection:
            case, runs = self._case(connection, case_id)
            existing = self._existing(connection, idempotency_key)
            if existing is not None:
                result = self._replay(existing, request_hash)
            else:
                analysis = build_analysis(
                    case, runs, analysis_id=str(uuid4()),
                    created_at=datetime.now(timezone.utc).isoformat(
                        timespec="microseconds").replace("+00:00", "Z"))
                row = connection.execute(
                    "INSERT INTO zebra_research.analyses "
                    "(id,case_id,idempotency_key,request_hash,payload,created_at) "
                    "VALUES (%s,%s,%s,%s,%s,%s) "
                    "ON CONFLICT (idempotency_key) DO NOTHING RETURNING payload",
                    (analysis["id"], case_id, idempotency_key, request_hash,
                     canonical_json(analysis), analysis["createdAt"])).fetchone()
                # READ COMMITTED's subsequent statement sees the committed winner.
                result = ({"analysis": json.loads(row[0]), "reused": False} if row is not None
                          else self._replay(self._existing(connection, idempotency_key), request_hash))
        return result
