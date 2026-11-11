# Aggregate planning explorer

The read-only `/batch-review/` page covers 2,854 parsed rows from the fixed 26 October 2026 archive. These are **unadmitted screening records**, not completed analyses, validated answers, a representative sample, or all Zebra forum questions.

`screening-plan-20261111-v1` is a new reproducible planning partition: sort the exact source record IDs lexicographically, then assign consecutive groups of at most 20. SP-001 through SP-142 contain 20 rows and SP-143 contains 14. This does not reconstruct the missing historical 143-batch workflow state.

The public file contains only reviewed numeric aggregates, fixed explanatory labels, new planning IDs, and nine already-public proposal links/titles. It contains no unpublished record identities, source URLs, archive members, literal version values, quotations, authors, source hashes, or source paths. The nine exact public titles are an explicit exception for already-published wording. Group filtering counts all rows contained in matching groups, not rows individually satisfying the filter.

## Evidence bridge and limits

The existing local artifacts cover 50 distinct preliminary records: 34 integrated and 16 standalone-only. Nine existing public editorial proposals are disjoint from those 50. These counts establish artifact existence and integration, not correctness, full review completion, privacy clearance, admission, official changes, or new research. The 187 quality-flag rows, 229 version-pattern rows and 44 official-link-candidate rows retain their unreviewed screening meaning.

No source or private map is included in this directory. Source capture, publication, training and model-input permissions are not expanded by aggregate publication. No device, SDK, reader or model evaluation is executed by the builder or UI. The previously examined questions are not held out. No scientific inference or model comparison follows from the new technical groups.

## Fixed public build

From the repository root, with existing Python dependencies:

    python research-platform/tools/build_batch_review.py
    python research-platform/tools/build_batch_review.py --check

The default build reads only the exact pinned `aggregate.json`. It deterministically generates `frontend/batch-review/index.html` and `data.json`; the separately reviewed JS/CSS are fixed assets. Production serves four exact GET routes. There is no filesystem catch-all, private-file route, API write, database operation, model call, storage write, or review-state transition.

## Explicit offline private planning

The optional planner requires the original, separately retained local source index and private bridge. They are deliberately not distributed with the application. It fails closed if exact hashes, row identities, artifact pointers, status boundaries, aggregate reference, or any required file differs. Absence of those private inputs is not replaced with invented rows.

    python research-platform/tools/build_batch_review.py --plan --screening /absolute/private/screening_index.jsonl --bridge /absolute/private/bridge.json --source-root /absolute/source-root --out /absolute/new/private-output

The source root must explicitly contain all pinned inputs. The output must be new, outside the repository and source directories. All validation precedes output creation. It writes a mode-0700 directory, mode-0600 private map and receipt, plus a byte-identical copy of the public aggregate. A receipt is written last; an interrupted or failed write is not a completed plan. Never commit, serve, upload, or pass the private outputs to a model.

To select one exact group into a separately protected local file:

    python research-platform/tools/build_batch_review.py --select SP-027 --screening /absolute/private/screening_index.jsonl --bridge /absolute/private/bridge.json --source-root /absolute/source-root > /absolute/private/selected-group.json

Selection revalidates the inputs and emits private membership and artifact locators. It does not review the selected records, verify links, execute experiments, promote admission or change source state. Establish an appropriately private output directory/umask before redirecting. No automatic remote execution follows.

The receipt records 2,854 complete unique memberships and 59 verified artifact locators in 11 artifact files, plus the pinned screening index (12 source files total). It explicitly marks the earlier second-queue equality assertion `NOT_REVERIFIED_BY_PLANNER`: the source preparation audit, not this input bridge, examined the historical queue packet set.

## Verification

Run existing research-platform unittest discovery and frontend Node tests. New tests exercise schema tampering, exact publication, group filtering and pagination, private file boundaries, selection, failure behavior, and all four production routes. A real source-level planner run and a live browser check are separate release checks; unit tests alone do not establish those outcomes.
