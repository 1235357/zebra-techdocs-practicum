"""Fixed schema contract and bounded read-only verification; never repairs drift."""
import hashlib
from pathlib import Path
from .contracts import StartupError, canonical_json

SCHEMA = "zebra_research"
MIGRATION = Path(__file__).resolve().parents[1] / "migrations" / "001_initial.sql"
COLUMNS = {
    "metadata": ("key", "value"), "cases": ("id", "payload"),
    "runs": ("id", "case_id", "payload"),
    "analyses": ("id", "case_id", "idempotency_key", "request_hash", "payload", "created_at"),
}
INDEXES = {
    "metadata_pkey": ("metadata", True, ("key",)),
    "cases_pkey": ("cases", True, ("id",)),
    "runs_pkey": ("runs", True, ("id",)),
    "runs_case_id_idx": ("runs", False, ("case_id",)),
    "analyses_pkey": ("analyses", True, ("id",)),
    "analyses_idempotency_key_key": ("analyses", True, ("idempotency_key",)),
}


def migration_sha256():
    return hashlib.sha256(MIGRATION.read_bytes()).hexdigest()


def _require(condition):
    if not condition:
        raise StartupError("PostgreSQL schema or evidence does not match the reviewed contract")


def expected_metadata(seed, digest):
    return {"schema_version": "1", "migration_sha256": digest,
            "seed_sha256": hashlib.sha256(canonical_json(seed).encode("utf-8")).hexdigest()}


def verify_schema(connection):
    """Only qualified catalogs / fixed identifiers; bounded unexpected-object rejection."""
    rows = connection.execute(
        "SELECT c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity "
        "FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname=%s ORDER BY c.relname LIMIT 100", (SCHEMA,)).fetchall()
    expected = [(name, "r", False, False) for name in COLUMNS]
    expected += [(name, "i", False, False) for name in INDEXES]
    _require(sorted(map(tuple, rows)) == sorted(expected))
    types = connection.execute(
        "SELECT t.typname,t.typtype,t.typcategory FROM pg_catalog.pg_type t "
        "JOIN pg_catalog.pg_namespace n ON n.oid=t.typnamespace "
        "WHERE n.nspname=%s ORDER BY t.typname LIMIT 100", (SCHEMA,)).fetchall()
    _require(sorted(map(tuple, types)) == sorted(
        [(table, "c", "C") for table in COLUMNS] +
        [("_" + table, "b", "A") for table in COLUMNS]))
    rows = connection.execute(
        "SELECT c.relname,a.attname,t.typname,a.attnotnull,a.atthasdef,a.attidentity,a.attgenerated,cn.nspname,col.collname "
        "FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid "
        "JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace "
        "JOIN pg_catalog.pg_type t ON t.oid=a.atttypid "
        "JOIN pg_catalog.pg_collation col ON col.oid=a.attcollation "
        "JOIN pg_catalog.pg_namespace cn ON cn.oid=col.collnamespace "
        "WHERE n.nspname=%s AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped "
        "ORDER BY c.relname,a.attnum LIMIT 100", (SCHEMA,)).fetchall()
    _require(list(map(tuple, rows)) == [(table, name, "text", True, False, "", "", "pg_catalog", "C")
                                      for table in sorted(COLUMNS) for name in COLUMNS[table]])
    rows = connection.execute(
        "SELECT c.relname,con.contype,pg_catalog.pg_get_constraintdef(con.oid),"
        "con.convalidated,con.condeferrable,con.condeferred, "
        "COALESCE((pg_catalog.to_jsonb(con)->>'conenforced')::boolean,true) "
        "FROM pg_catalog.pg_constraint con JOIN pg_catalog.pg_class c ON c.oid=con.conrelid "
        "JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname=%s LIMIT 100", (SCHEMA,)).fetchall()
    expected = [(table, "p", "PRIMARY KEY (" + columns[0] + ")", True, False, False)
                for table, columns in COLUMNS.items()]
    expected += [(table, "f", "FOREIGN KEY (case_id) REFERENCES zebra_research.cases(id)",
                  True, False, False) for table in ("runs", "analyses")]
    expected += [("analyses", "u", "UNIQUE (idempotency_key)", True, False, False)]
    # PostgreSQL 18 represents every NOT NULL in pg_constraint; 17 uses
    # attnotnull only. Accept exactly either complete representation, not a
    # filtered constraint set, and reject 18's NOT ENFORCED constraints.
    _require(all(len(row) == 7 and row[6] is True for row in rows))
    actual_constraints = sorted(tuple(row[:6]) for row in rows)
    with_not_null = expected + [
        (table, "n", "NOT NULL " + column, True, False, False)
        for table, columns in COLUMNS.items() for column in columns]
    _require(actual_constraints in (sorted(expected), sorted(with_not_null)))
    rows = connection.execute(
        "SELECT i.relname,c.relname,x.indisunique,x.indisvalid,x.indisready,"
        "x.indpred IS NULL,x.indexprs IS NULL,x.indnkeyatts=x.indnatts,"
        "ARRAY(SELECT a.attname FROM unnest(x.indkey) WITH ORDINALITY k(num,ord) "
        "JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.num ORDER BY k.ord), "
        "ARRAY(SELECT n.nspname || '.' || col.collname FROM unnest(x.indcollation) "
        "WITH ORDINALITY k(oid,ord) JOIN pg_catalog.pg_collation col ON col.oid=k.oid "
        "JOIN pg_catalog.pg_namespace n ON n.oid=col.collnamespace ORDER BY k.ord) "
        "FROM pg_catalog.pg_index x JOIN pg_catalog.pg_class i ON i.oid=x.indexrelid "
        "JOIN pg_catalog.pg_class c ON c.oid=x.indrelid "
        "JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname=%s LIMIT 100", (SCHEMA,)).fetchall()
    actual = {r[0]: (r[1], r[2], tuple(r[8])) for r in rows}
    _require(actual == INDEXES and all(all(r[3:8]) and
             list(r[9]) == ["pg_catalog.C"] * len(r[8]) for r in rows))
    # Internal FK triggers are expected; all custom triggers, rules and functions forbidden.
    row = connection.execute(
        "SELECT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c "
        "ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname=%s AND (NOT t.tgisinternal OR t.tgenabled <> 'O')) "
        "OR EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n "
        "ON n.oid=p.pronamespace WHERE n.nspname=%s) "
        "OR EXISTS(SELECT 1 FROM pg_catalog.pg_rewrite r JOIN pg_catalog.pg_class c "
        "ON c.oid=r.ev_class JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname=%s) "
        "OR EXISTS(SELECT 1 FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c "
        "ON c.oid=p.polrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname=%s) "
        "OR EXISTS(SELECT 1 FROM pg_catalog.pg_collation o JOIN pg_catalog.pg_namespace n "
        "ON n.oid=o.collnamespace WHERE n.nspname=%s) "
        "OR EXISTS(SELECT 1 FROM pg_catalog.pg_operator o JOIN pg_catalog.pg_namespace n "
        "ON n.oid=o.oprnamespace WHERE n.nspname=%s)", (SCHEMA,) * 6).fetchone()
    _require(row is not None and row[0] is False)


def verify_database(connection, seed, digest):
    verify_schema(connection)
    metadata = connection.execute("SELECT key,value FROM zebra_research.metadata LIMIT 4").fetchall()
    _require(dict(metadata) == expected_metadata(seed, digest))
    cases = connection.execute("SELECT id,payload FROM zebra_research.cases LIMIT %s",
                               (len(seed["cases"]) + 1,)).fetchall()
    runs = connection.execute("SELECT id,case_id,payload FROM zebra_research.runs LIMIT %s",
                              (len(seed["runs"]) + 1,)).fetchall()
    _require(dict(cases) == {c["id"]: canonical_json(c) for c in seed["cases"]})
    _require({r[0]: (r[1], r[2]) for r in runs} ==
             {r["id"]: (r["caseId"], canonical_json(r)) for r in seed["runs"]})
