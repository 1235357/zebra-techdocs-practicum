# Device-readiness documentation proposals

Two additional public-source editorial cases connect the original reported
question to existing guide sections, exact insertion points and proposed wording.
They add **zero verified answers**. No official document has been changed.

## Review each change

The fixed collection route is `/documentation-proposals/device-readiness/`.
Each case has six independently addressable sections: reported context, before,
proposed edit, checks, limitations/status and sources.

- `#oeminfo-uri-authorization-before` and `#oeminfo-uri-authorization-after`:
  TC21 OEMinfo. The posted sample already submits separate service profiles.
  The proposed addition follows each configured URI through its actual query
  and observed outcome. Missing helper code and unverified provisioning outcomes
  do not establish a missing grant, cursor exception, provider defect or repair.
- `#mx-startup-readiness-before` and `#mx-startup-readiness-after`:
  MC2200 startup. The proposed addition distinguishes StageNow preparation for
  staging from a custom application's MX operation. It preserves the staging
  timing scope and supplies an observation record, not a fixed sleep, readiness
  callback, retry recipe or upgrade cure. The original author's separate
  U01-to-U07 follow-up still reports later delays.

The six official page receipts have sixteen exact section URLs: four pages for
the TC21 case and two for MC2200. All proposed paragraphs are visible in the page.
Current OEMinfo guidance displays 9.0.1.894, but the question does not establish
the installed package. The XML 10.4 fields are submitted-profile metadata.
StageNow 5.0 is an archived documentation family, not measured device inventory.
Current Android API contracts support diagnostic distinctions, not device results.

## Independent public inputs

The publication inputs contain original paraphrases, original proposed wording,
public links and immutable receipt values. They do not contain raw source captures,
forum author identities, device identifiers, signing material, customer attachments
or private local paths. Public availability does not establish a republication or
training license. The original forum URLs returned HTTP 403 when checked; pinned
archive receipts support the reported source boundaries, not current resolution.

| Input | Raw SHA-256 | Canonical-content SHA-256 |
| --- | --- | --- |
| `device-readiness.json` | `6f9cb600104dcba0df813a72fc40d66919dac8f5c7a898c0d1511bd9f2d437f5` | `4c9553f2e981f7e9c0e3249e461851403675a4a1ec501a00d71449da41312e86` |
| `device-readiness-questions.json` | `0b023c992755677c6345a7946fb1f58075dc1c6778f6b7fe1c1023feba59202e` | `5dfa522a95aab0e239d07ef5b71eeefdf9fab0192238e44a76e3158a2caf1e6a` |

The question-only projection is examined, not held-out. It preserves the original
reported questions and context, without replies, proposed instructions, official
source receipts, answer keys, status or rubrics. Its bytes are independently pinned.
The full build reads it first, then verifies exact cross-file question, source and
context equality. Canonical pins close every nested field and value independently
of the raw-byte digest, including if that outer digest is locally changed.

## Offline build and fixed routes

From the repository root, using the existing standard-library Python environment:

```sh
python -B research-platform/tools/build_device_readiness.py
python -B research-platform/tools/build_device_readiness.py --check
python -B research-platform/tools/build_device_readiness.py --questions-only
python -B research-platform/tools/build_device_readiness.py --questions-only --check
```

An optional `--root` selects an isolated repository-shaped fixture. Full mode writes
exactly three fixed files in `research-platform/frontend/mobile-evidence/`:

| GET route | Fixed asset |
| --- | --- |
| `/documentation-proposals/device-readiness/` | `device-readiness.html` |
| `/documentation-proposals/device-readiness/evidence.json` | `device-readiness.json` |
| `/documentation-proposals/device-readiness/question-only.json` | `device-readiness-questions.json` |

Question-only mode works with full evidence absent and never reads or stats that
input or its two outputs. It generates or checks only the question JSON. Neither
mode requires captures, private files, downloads, a database, SDK or model. HTML
uses the unchanged `/mobile-evidence/style.css`, no JavaScript and no runtime fetch.
The homepage adds one link. These records are not added to the model workspace.

The new module imports only its fixed unchanged sibling helper module, which
performs no evidence reads on import. It owns its pins, identities, URL allowlist,
validators, renderer and output writer; it never modifies the old module's globals.
Strict UTF-8 decoding precedes JSON parsing, so UTF-16/32, invalid UTF-8, duplicate
keys and nonfinite values are rejected even with locally repinned raw bytes.

Descriptor-relative input and output operations reject missing input/root ancestors,
traversal, symlinked ancestors, symlink/hardlinked/special files and oversized files.
Outputs are bounded to 256 KiB and require final LF. After every applicable input
and output validates, safe missing output directories may be created. Every target
is checked before any file is replaced. A bad later target leaves earlier existing
files unchanged. Replacements are individually atomic with independent byte readback
and temporary-file cleanup. This is cooperative race resistance, not an adversarial
filesystem sandbox or a crash-atomic multi-file transaction. Check mode writes
nothing and rejects absent or stale bytes.

## Verification and preservation

From `research-platform`, with the repository's existing dependencies:

```sh
python -B -m unittest discover -s tests -p 'test_device_readiness.py' -v
python -O -B -m unittest discover -s tests -p 'test_device_readiness.py' -v
python -B -m unittest discover -s tests -p 'test_*.py' -v
python -O -B -m unittest discover -s tests -p 'test_*.py' -v
node --test frontend/*.test.js
```

The focused suite covers both pins, every nested object's closure and required
keys, semantic/type/status changes, outer-digest repinning, strict encoding,
question-only no-read/no-stat traps, source joins, malformed and unsafe paths,
all-target preflight, bounded output, atomic replacement/readback and cleanup,
determinism, escaping, all visible prose, two articles/twelve sections, literal
anchors, runtime bytes/security headers, read-only methods and private-path 404s.
DB/network and private-input traps guard production composition.

The preservation test freezes 339 original Git blob identities from main
`3eb5afe16e45188bfc83c89ad7a577215343c3cc`, tree
`a13a4a6fb2e1ed2cfe1ea70983b81f3a296cbf23`. Only the route module and existing
review manifest are excluded as the two permitted modifications. Eight files are
added; no old builder, test, evidence, generated asset or preservation map changes.
The eleven older public cases, frozen evaluation records and 143-group dated
planning snapshot remain unchanged. A complete candidate has 349 repository blobs.
The research-platform review manifest retains its existing sorted SHA-256 contract,
excluding itself and bytecode directories.

Run the existing root Node tests, frozen-record checks and existing builders in
check mode separately. Actual command logs, full-suite totals and skip reasons
belong to the exact candidate review, not a presumed success here. Baseline skips
include nine PostgreSQL fixture checks and one real-driver integration check;
skips do not establish runtime compatibility. HTTP test-client checks do not
replace a separately observed production-composition loopback run or live checks.

## Evidence limits

Device runs, SDK execution, model evaluation and reader evaluation remain
`NOT_RUN`; evaluation admission is `NOT_ADMITTED`; the official edit is
`NOT_APPLIED`; Zebra approval is `NONE`. Question answering, root cause, gold
labels, frozen evaluation admission and model-input use remain false.

Local software checks do not establish hosted deployment, browser appearance,
narrow-screen fit, screen-reader accessibility, broad-browser support or device
behavior. Prepublication browser visual verification may remain `NOT_RUN` when
the browser cannot reach the local fixture. Deployment and live verification
require their own exact-commit receipts and observed asset bytes. No source capture
or customer material is required or published by this collection.

This is a bounded EGM-derived design/review adaptation, not a claim of completing
the official EGM gate. Learning-oriented checks expose missing distinctions and
evidence; they do not measure or claim improved learning.
