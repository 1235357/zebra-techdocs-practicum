# Shared EHS configuration-lifecycle revision

This collection adds two source-reviewed original questions, one shared revision
group, two insertion points, one six-item proposed checklist and one cross-reference.
It is a bounded EGM-derived review adaptation, not an official EGM gate or a
completed all-cases analysis. It establishes no verified runtime repair, official
edit, device run, SDK execution, model evaluation or measured reader benefit.

## Public interface

- `/documentation-proposals/ehs-lifecycle/`
- `/documentation-proposals/ehs-lifecycle/evidence.json`
- `/documentation-proposals/ehs-lifecycle/question-only.json`

These are fixed GET assets on the existing read-only application. One homepage
link is added. No request chooses filesystem paths, no runtime source fetch is
performed and existing CSS is unchanged. Raw captured source bodies are not served.

The two question anchors are `question-user-mode-link` and
`question-managed-reboot`. The one group anchor is
`ehs-configuration-lifecycle`. Its stable sections are `ehs-lifecycle-before`,
`ehs-lifecycle-after`, `ehs-lifecycle-insertions`, `ehs-lifecycle-checks`,
`ehs-lifecycle-limits` and `ehs-lifecycle-sources`.

The canonical proposed note appears once under the local after anchor. EHS 2.8
Link Removal is its proposed insertion point. EB 1.8 Mass Deployment receives only
a pointer to that same note. The local proposed-wording link is distinct from the
existing official section link: no dedicated official anchor has been assigned,
and the proposal has not been applied to the official documentation.

## Evidence boundaries

ZF-00924fd080651624 asks about removing an EHS web link. User Mode is the
documentation-routing category, not an explicitly reported original observation.
TC55/KitKat and an
unreproduced claimed resolution occur only in separately labelled author
follow-ups. ZF-fbf5a630bfcb9f4f describes MC92N0/Android/SOTI enrollment success and
reboot launch failure. Its original XML tree and numeric versions are unavailable.
Do not reconstruct missing tags or diagnose paths, licensing or omitted settings.
Delivery, configuration application and startup are separate observations.

EHS 2.8 and EB 1.8 are captured archived documentation families. Installed-version
match is unknown; their wording at the historical question date is not established.
Replies, hidden comments, debugging changes, resets and the unrelated auto-launch
delay example are not operational authority. Eight checks are NOT_RUN and four
maintainer questions are NOT_SENT. The evidence preserves full receipts; the page
shows the before annotations, question mappings, all source section links and
scope caveats. Normalized spans use the input's explicit normalization contract;
raw byte-span hashes remain primary. Inline image counts cover only the captured
question/reply bodies, not external attachments or the whole archive.

The original-question-only file is independently pinned and examined, not held
out. It includes only identity, source URL, question and basis. It is not admitted
to frozen evaluation. Existing 13 cases, frozen evaluation files and the dated
143-group / 2,854-record planning snapshot remain unchanged.

## Offline build and verification

From the repository root, using existing dependencies only:

```sh
python -B research-platform/tools/build_ehs_lifecycle.py
python -B research-platform/tools/build_ehs_lifecycle.py --check
python -B research-platform/tools/build_ehs_lifecycle.py --questions-only --check
PYTHONPATH=research-platform:research-platform/tests python -B -m unittest discover -s research-platform/tests -p test_ehs_lifecycle.py -v
PYTHONPATH=research-platform:research-platform/tests python -O -B -m unittest discover -s research-platform/tests -p test_ehs_lifecycle.py -v
```

The builder owns fixed paths, exact raw and canonical pins, IDs, joins, statuses,
URL allowlist and a 256 KiB limit. Counts reject booleans. It imports unchanged
fixed sibling I/O helpers without mutating their globals or using their renderer
or validators. UTF-8 is required; duplicate keys and nonfinite JSON are rejected.
Question-only mode does not read or stat full evidence and works with it absent.

All root ancestors and input/output paths must be safe: no traversal, symlinks,
hardlinked files, special files or oversized content. All output destinations are
validated before the first replacement. Writes use descriptor-relative temporary
files, per-file atomic replacement and independent byte readback. Safe missing
output directories may be created. This provides cooperative race resistance,
not an adversarial filesystem sandbox or a crash-atomic multi-file transaction.
Check mode writes nothing and rejects missing or stale outputs.

Focused tests are repository-self-contained and cover every nested semantic node,
encoding and raw/canonical drift, question-only forbidden-access traps, joins,
path/output safety, deterministic rendering, escaping, exact fixed HTTP bytes,
security headers, write denial and private paths. A fixed baseline Git-blob map
protects all 347 unchanged pre-existing files. The review manifest includes every
research-platform regular file except itself and `__pycache__`, with sorted keys,
two-space indentation and a final newline. It never hashes itself.

Focused software tests are not hardware, screen-reader, broad-browser, reader or
model evaluation. Full regression and exact-code independent review are separate
publication gates. Deployment and live-byte verification must be observed, not
inferred from a push. Existing local PostgreSQL fixture/real-driver skips and any
local dependency differences from the lock must be reported separately.
