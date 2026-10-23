CREATE SCHEMA zebra_research;
CREATE TABLE zebra_research.metadata (key TEXT COLLATE "C" PRIMARY KEY, value TEXT COLLATE "C" NOT NULL);
CREATE TABLE zebra_research.cases (id TEXT COLLATE "C" PRIMARY KEY, payload TEXT COLLATE "C" NOT NULL);
CREATE TABLE zebra_research.runs (id TEXT COLLATE "C" PRIMARY KEY, case_id TEXT COLLATE "C" NOT NULL REFERENCES zebra_research.cases(id), payload TEXT COLLATE "C" NOT NULL);
CREATE INDEX runs_case_id_idx ON zebra_research.runs(case_id);
CREATE TABLE zebra_research.analyses (id TEXT COLLATE "C" PRIMARY KEY, case_id TEXT COLLATE "C" NOT NULL REFERENCES zebra_research.cases(id), idempotency_key TEXT COLLATE "C" NOT NULL UNIQUE, request_hash TEXT COLLATE "C" NOT NULL, payload TEXT COLLATE "C" NOT NULL, created_at TEXT COLLATE "C" NOT NULL);
