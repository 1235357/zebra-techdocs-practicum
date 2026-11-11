# Two Android integration documentation proposals

This additive, read-only collection contains two source-reviewed editorial proposals, not two verified answers. It does not update official Zebra documentation or admit records to the frozen evaluation dataset.

## Review flow

Open `/documentation-proposals/android-integration/` and review each case in order:

1. Original-question paraphrase and reported context.
2. Existing-guide paraphrases with exact official section links.
3. Proposed wording and its precise insertion point.
4. Unexecuted diagnostic checks and the evidence each would require.
5. Known unknowns, source receipts and explicit execution boundaries.

OEMConfig 13.5 highlights the documented string type of the manual-mode value beside integer brightness and separates stored restrictions from device application. Conflicting package identifiers in the official guide remain a maintainer question. A type mismatch is not a proven failure cause.

EMDK 11.0 adds a conditional setup note linking existing mixed-device and manager-lifecycle guidance. An optional shared library permits installation without that library, not EMDK functionality. Apps that require EMDK retain the mandatory requirement. A separate forum reply is not attributed to the original poster.

## Source and publication boundaries

The two original question containers were inspected in immutable members of a public archive at commit `0e3372ca06aa23b511c6e10e32cd0ec73b885b00`. Current forum fetches returned 403. The archive does not establish the current live thread or later replies. Eight fresh official-page captures support exact sections in the 13.5/11.0 guides and separately labeled current Android contracts. Captures do not establish an immutable historical official revision or installed device patch.

Only original paraphrases, original proposed text, source URLs and capture receipts are published. No source prose quotations, raw forum bodies, author identities, local screening records or private review artifacts are included. Public availability is not a general republication or training license.

Device, SDK, model and reader evaluations are NOT_RUN. Official edits are NOT_APPLIED. No root cause, verified fix, gold answer, Zebra approval or evaluation admission is claimed. The existing 143-group planning snapshot, older nine public cases and frozen evaluation dataset remain unchanged. Its old counts are a dated snapshot, not a live progress total.

## Rebuild and verify

From the repository root, using the existing Python environment:

```sh
python research-platform/tools/build_android_integration.py
python research-platform/tools/build_android_integration.py --check
python research-platform/tools/build_android_integration.py --questions-only --check
```

The builder is offline and standard-library-only. Full generation validates independently pinned inputs, exact closed content, cross-file question equality and fixed output paths. Question-only generation reads only `android-integration-questions.json`, works with the evidence input absent and does not generate a full evidence page. It is an examined question set, not held-out evaluation material.

The three fixed GET routes expose HTML, `evidence.json` and `question-only.json`. No new JavaScript, model, database, SDK execution, account, credential or runtime network retrieval is added. The unchanged existing stylesheet provides responsive presentation. Tests include malformed/drifting inputs, unsafe paths, output freshness, rendering, read-only routes and baseline preservation. Any skipped external/device/browser tests must be reported separately from local passes.
