# Executed local test evidence

Run from the repository or result ZIP root:

```bash
python -m unittest discover -s review/tests -v
```

The current root-run suite executed **60 test methods, exit 0**, on CPython 3.12.14 / Linux. `unittest-current.stderr.log` contains its complete unittest output; stdout is deliberately zero bytes. The current run record in `results.json` includes exact command, environment, times, exit code, source hashes before/after and raw-log hashes. Source bytes were unchanged across execution.

## Preserved history

| Phase | Observed result | Meaning |
|---|---|---|
| Initial suite | 57 methods; exit 1; one failing subtest | The test assumed an unpublished JSON depth cap. `test-correction.md` records the diagnosis and controlled decoder-exhaustion correction. |
| Earlier complete suite (`unittest-final.*`, a historical filename) | 57 methods; exit 0 | Validates the earlier holdout-only receiving specification, before the later integration clarification. |
| New receiving tests against the old gate | 4 targeted methods; exit 1; 10 subtest errors | Development-case positive controls failed at the old holdout-only gate; equivalent holdout controls and exclusions passed. See `receiving-regression-before.md` and raw logs. |
| Current complete suite | 60 methods; exit 0 | Includes real-shaped development admission without relabeling, supported informed first reviews, and successful positive controls before rejecting exposed/unknown MATCHED A/B/C records. |

The three new methods are included within the current 60, not added to that count again. Initial-run source bytes were not separately pinned; the later runs identify their tested source snapshots. Earlier failures remain historical evidence, not unresolved current failures or model quality outcomes.

All cases, outputs, ratings and human-attestation shapes are invented. Pilot-shaped fixture fields test validation rules; they are not genuine forum questions, model invocations or human reviews. Byte limits are exercised at scaled suite boundaries; the original independent code review additionally observed the actual 32 MiB file boundary. The suite's recursion test explicitly selects the standard-library Python scanner and first establishes real exhaustion, without imposing a fixed depth cap on the default C scanner.

These records show local structural tests. Real pilot scoring, source truth, model execution, expert confirmation, live integration and CI are not established by them. GitHub status can change after submission; the accompanying result ZIP records the exact-commit inspection separately.
