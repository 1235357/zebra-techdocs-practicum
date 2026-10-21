"""Explicit isolated-target migration candidate; never invoked by import/build/runtime.

Requires separately authorized target identity, reviewed digest and existing privileges.
No roles, permissions, repair, drop, production target or automatic deployment supported.
"""
import argparse
import hashlib
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from backend.contracts import StartupError, canonical_json, load_seed
from backend.postgres_schema import (MIGRATION, SCHEMA, expected_metadata,
                                     migration_sha256, verify_database)
from backend.postgres_store import PostgresStore, apply_transaction_settings


def migrate(database_url, seed, *, reviewed_sha256, expected_host,
            expected_database, expected_role, connection_factory=None):
    """Call only after authorizing this exact isolated host/database/role externally.

    Network identity alone cannot prove a provider project/branch or authorization.
    The caller must verify those before invoking this explicit write operation.
    """
    migration_bytes = MIGRATION.read_bytes()
    if reviewed_sha256 != hashlib.sha256(migration_bytes).hexdigest():
        raise StartupError("Migration digest requires independent review")
    if not all(type(v) is str and v for v in (expected_host, expected_database, expected_role)):
        raise StartupError("Explicit independently verified target identity is required")
    store = PostgresStore(database_url, seed, migration_sha256=reviewed_sha256,
                          connection_factory=connection_factory)
    connection = store._connect()
    try:
        connection.execute("SET TRANSACTION ISOLATION LEVEL READ COMMITTED READ WRITE")
        apply_transaction_settings(connection)
        actual = connection.execute("SELECT current_database(),current_user").fetchone()
        if (connection.info.host != expected_host or
                tuple(actual) != (expected_database, expected_role)):
            raise StartupError("Migration target identity does not match")
        # Fixed transaction-scoped lock, bounded by lock_timeout.
        connection.execute("SELECT pg_catalog.pg_advisory_xact_lock(%s)", (718236491,))
        exists = connection.execute(
            "SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname=%s", (SCHEMA,)).fetchone()
        if exists is None:
            # All statements are fixed reviewed local SQL; no dynamic identifiers.
            for statement in migration_bytes.decode("utf-8").split(";"):
                if statement.strip():
                    connection.execute(statement)
            for key, value in expected_metadata(seed, reviewed_sha256).items():
                connection.execute("INSERT INTO zebra_research.metadata(key,value) VALUES (%s,%s)",
                                   (key, value))
            for case in seed["cases"]:
                connection.execute("INSERT INTO zebra_research.cases(id,payload) VALUES (%s,%s)",
                                   (case["id"], canonical_json(case)))
            for run in seed["runs"]:
                connection.execute(
                    "INSERT INTO zebra_research.runs(id,case_id,payload) VALUES (%s,%s,%s)",
                    (run["id"], run["caseId"], canonical_json(run)))
        # Existing even-empty schema is rejected unless it matches exactly. Never repair.
        verify_database(connection, seed, reviewed_sha256)
        connection.commit()
    except BaseException:
        try:
            connection.rollback()
        finally:
            connection.close()
        raise
    else:
        connection.close()
    # Independent fresh connection/readback, not the committing transaction.
    return store.readiness()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply-confirmed-isolated-target", action="store_true", required=True)
    parser.add_argument("--reviewed-sha256", required=True)
    parser.add_argument("--expected-host", required=True)
    parser.add_argument("--expected-database", required=True)
    parser.add_argument("--expected-role", required=True)
    args = parser.parse_args()
    try:
        seed = load_seed(ROOT / "data" / "seed.json")
        migrate(os.environ.get("DATABASE_URL"), seed,
                reviewed_sha256=args.reviewed_sha256, expected_host=args.expected_host,
                expected_database=args.expected_database, expected_role=args.expected_role)
    except Exception:
        # Never display driver diagnostics, URI, role, SQL or provider body.
        print("Migration failed or could not be independently verified; no success claimed.", file=sys.stderr)
        return 1
    print("Migration and independent schema/seed readback verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
