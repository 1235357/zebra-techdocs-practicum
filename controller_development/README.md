# Development pilot preparation bridge

This controller increment consumes the already-delivered five VERIFIED public forum development cases and the eleven original-wording excerpt adapter seeds. It never relabels cases as holdout or fixtures, never edits baseline/record_run.py and never calls a model.

Why: Module01 intentionally labels all five cases development. Module03 baseline-1.0 only admits pilot_holdout live preparation. This separate format permits honest input preparation for development process diagnosis without weakening the original recorder.

Scope: 10 prepared A/B inputs. Only messages may go to a separately authorized model surface. Never upload the whole directory to condition A: it also contains B inputs. Minimal snippets are not a complete answer corpus. No real model run, score, CI acceptance, customer acceptance or course acceptance is claimed. The new format is intentionally NOT admitted by the original recorder.

## Development capture, not model verification

`capture.admit(input_raw, expected_input_sha256, capture_raw, fixture=False)` validates an operator-supplied capture against an independently pinned prepared-input digest. It reuses module03's complete capture schema, binds the initial system/user messages, limits follow-ups to two frozen replies, rejects additional system messages and separates synthetic provenance. It supports completed/error captures after initial input dispatch. Pre-dispatch failures must remain separately logged, not forced into this format.

`capture.persist(parent, ...)` exclusively creates a per-run directory with exact input and capture bytes and a derived manifest. `capture.verify(directory)` independently reconstructs and compares the manifest. Duplicate directories are never overwritten; incomplete interrupted directories are rejected, not repaired or called successful. No remote call is made.

Every artifact keeps `model_execution_verified=false`, `answer_correctness=NOT_EVALUATED` and `holdout_eligible=false`. An operator's provenance claim or a hash is not proof of an actual model invocation. A reviewer must check the separately retained provider/UI evidence before any real-experiment claim. A trusted original input digest must be retained outside the writable capture directory; this is integrity checking, not cryptographic authenticity. Module07 export and actual authorized model calls remain pending.

The 10 new capture tests use explicitly synthetic fixtures in temporary directories. Together with 11 preparation tests, 21 distinct tests pass; imported duplicate discovery was removed before the final count. No fixture was written to a real run ledger.

Dependency: exact baseline/record_run.py from PR4 head cca966f6ba5b02ca65a7c93e53843171eb4bdfe7, SHA256 1dffa619b2d653b01c0bcf47974166c16d3eea43e423022ee6f170dd1b5967ee. No new dependencies.

Run tests from repository root:
python -B -m unittest discover -s controller_development -p 'test_*.py' -v

Sources: Module01 PR1 head0b67fbce094d2c108e21fd3fdf5ce26ed2cd7a7a and Module02 PR8 head38220ddf14241e7346db8a1ccfc0c590428de743; exact input digests are in manifest.json. No restricted reviewer answers or customer material included.
