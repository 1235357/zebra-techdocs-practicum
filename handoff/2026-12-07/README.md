# Zebra TechDocs — engineering handoff, 2026-12-07

## Start here
This is a private development handoff, not a production release, customer acceptance, or an authorization to publish customer data. The project is an evidence-oriented Chrome MV3 control panel for Enterprise Mobile Computing software documentation. Freeze the current stable candidate (0.53.1); the isolated 0.53.2 report/storage work retains the 0.53.1 manifest intentionally because browser acceptance has not passed. The single existing published site is unchanged.

## Customer objectives and evidence
- Nov 20 Raj: judge whether developers can find and apply existing docs and whether AI can reliably answer from versioned existing docs. These are two independent outcomes (51:31–52:57). A narrow evidence base warrants narrow recommendations; unique questions and insufficient evidence are valid outcomes (44:29–45:01, 49:01–50:21, 56:03–56:09).
- Nov 30 Catherine: maintenance, update effort, costs and whether an external database is required (06:41–07:53); generalizable writer recommendations, method and raw evidence (20:14–22:06). Raj was not a direct speaker in that meeting.
- Dec 4 Catherine: deliver cross-case report first, actual operating video second, installation optional and subject to Raj's approval; automated answers secondary. The live demo and ZIP transfer were not accepted. Do not claim customer acceptance.
- Scope: public Zebra forum author-only questions and exact version official TechDocs; no private SPR data/replies as gold standard. The 54 retrospective cases and newer model diagnostics are separate; no new approved cross-case pattern is established.

## Current implementation
Browser-only Chrome MV3, local IndexedDB source receipts and native chrome.storage checkpoints. No separate customer database. Sources → author intake → version/operation routing → evidence preparation → analyst and independent cold read → semantic claim verification → bounded corrections and fresh review → targeted evidence follow-up → writer guidance → candidate conclusions and export. Flags for semantic, version, missing evidence, interrupted and failed stages are not approvals; unknown outcomes must not be replayed blindly. UI is a task control panel, not a FAQ chatbot. Markdown and client-compatible CSV export are implemented; evidence is digest-bound, and review candidates cannot auto-publish. Stable prototype previously verified native Chromium separately, and actual campus model calls were verified separately through an authorized local campus connection; browser-native network permission remains unverified. No forwarding or new permissions are part of this handoff.

## Version and tests
- 0.53.1: stable candidate; 140/140 local regression suite; existing actual browser candidate history includes native MV3 load, storage persistence, recovery, public source imports and exports. Historical receipts are not simultaneous full end-to-end online approval.
- Isolated report/storage work: report-only directory with final 143/143 local passing suite. Added candidate report distinction between unresolved research and execution failure, evidence-next-step guidance; local count/free slots/serialized UTF-8 bytes; separate Chrome local quota and origin-wide estimate read-only controls. No native browser quota or online end-to-end test at this isolated revision.
- Current hard limits: 60 receipts per author/source/audit store and 50 model runs. Source blobs reside in IndexedDB; a full-fleet corpus is not accepted. Do not raise limits blindly; use scoped pagination/retention/measurement.
- No approved pattern, no approved answer or correction, no independent held-out generalization, no measured human find/apply benefit yet. Historical development cases are not independent new cases; do not double count repeated runs.
- Default inference should use the institution-approved API via existing approved access, not legacy RTX 3090; no private endpoint exposure or unsupported connectivity changes. Model fine-tuning only after evaluation and verified failure taxonomy.

## Next sessions — in dependency order
1. Load stable candidate in isolated normal Chrome. Grant optional official source/model origin permissions through native user-facing consent only where authorized; validate approved model and official source requests, capture actual receipts/errors. Keep blocked or not-run separate.
2. Run complete new approved public batch; record original author/source, edition and operation, review model claims against exact excerpts. Verify persistence on close/reopen, interruption and export. No automatic answer approval.
3. Measure actual origin storage and per-receipt bytes, then design paged corpus and project-scoped local retention with explicit backup/restore. Do not delete data automatically.
4. Separate human find/apply acceptance from AI grounded answerability. Freeze independent questions, applicable evidence and reviewer labels in advance; evaluate supported answers retained, false positives and appropriate/false abstention.
5. Produce client-facing pattern report with concrete examples, evidence scope, writer-level recommendation and next evidence needs. NO_PATTERN and unresolved are valid results. No external customer sending or deployment without the corresponding approval.

## Mature harness research
DeepSeek Harness (DSH) source is useful for hooks, subagents, skills and goals; selected Node-dependent modules failed a direct browser-target bundle, so do not claim full DSH integration. Pi Core and LangGraph.js were statically bundled in development diagnostics, with bounded state-machine experiments, but full external runtime adoption is not established. Adapt the role contracts and durable checkpointing locally, review dependencies/terms, avoid dynamic remote code. Sources: https://github.com/deepseek-ai/deepseek-harness ; https://github.com/earendil-works/pi ; https://docs.langchain.com/oss/javascript/langgraph/thinking-in-langgraph ; https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle/ ; https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies ; https://agentskills.io/specification ; https://aclanthology.org/2025.acl-long.415/ .

## Deliverable archive and readback
Companion archive contains local extension source snapshots, local regression suite and fixture inputs, public-evidence development receipts, customer report material and selected operating guides. No private meeting transcript, raw customer ticket or secret. SHA and split-part manifest are authoritative. Reconstruct the exact archive, verify digest and extract into a fresh project directory. Run the node test suite from the compatibility directory (not the parent directory); install only pinned reviewed package dependencies as needed. Browser and actual model acceptance require separate setup and authorization.

### Restore and verify from this branch

Clone or download the private handoff branch using your existing authorized GitHub account. From the repository root, run:

```sh
python handoff/2026-12-07/RESTORE.py ../zebra-handoff-restored
cd ../zebra-handoff-restored/zebra-harness-compat-dec6
# Install only reviewed pinned dependencies if needed, then:
node --test *.test.mjs
```

The restore script checks all 11 part digests, the full 458,900-byte archive SHA-256, the safe file list, and each of 2,534 restored files. All parts were read back independently from GitHub and matched exactly. Local restore succeeded. The complete local 143-test suite passed before packing; no fresh installed-browser/live-model acceptance is implied.

- [Customer findings](CUSTOMER_FINDINGS.md) (same final source Markdown as in archive)
- [Customer quick start](QUICK_START.md)
- [Manifest](ARCHIVE_MANIFEST.json) · [Restore utility](RESTORE.py)
- [Existing public site archive](https://github.com/1235357/zebra-public-site-archive) · [Existing public method/pilot repository](https://github.com/1235357/cs496-evidence-agent)

### Scope of archived and external artifacts
The archive includes 31 extension snapshots/deltas from the control-panel rewrite through the latest isolated candidate, historical test dependencies and fixtures, the final customer report PDF/Markdown and customer quick start. It does not replicate the entire vendor website, raw forum archive, private transcripts, external customer communications, model weights, or large school recording assets. These are distinct data sources and deliverables; do not claim they were published or received by a customer. The companion artifact inventory records their exact names and checksums where available.

## Expanded full Windows migration (owner-confirmed)
This supersedes the initial handoff's media/transcript exclusions. It preserves the original available meeting sentence records, project evolution, the development plan, a full historical engineering archive, and the selected final deliverables in this private branch. Do not publish the private branch or merge these archival artifacts into the public site.

- [Project chronology and reasoning](PROJECT_EVOLUTION.md)
- [Windows development and acceptance plan](NEXT_WINDOWS_DEVELOPMENT.md)
- [Meeting index](MEETING_INDEX.md) and [original available transcript records](meetings/) (six time-stamped Fireflies records, Nov 23 metadata only, October cleaned historical transcript; no invented body)
- [227 project directory inventory](PROJECT_DIRECTORY_INDEX.json)
- [History split manifest](ENGINEERING_ARCHIVE_PARTS.json) and [full history restore](RESTORE_HISTORY.py)
- [Final media manifest](FINAL_MEDIA_MANIFEST.json)

Run this from the cloned repository root to restore the broader archive into the owner's designated fresh Windows project folder:

    python handoff/2026-12-07/RESTORE_HISTORY.py handoff/2026-12-07/ENGINEERING_ARCHIVE_PARTS.json "D:\Desktop\Northwestern University MSCS\[Project]\ZebraHistory"

All 17 binary parts match local Git blob identities. The reconstructed zip is 70,410,209 bytes (SHA-256 451b33519f8599340fc10190738ddabaf27fa2bf1ce7eb35f8b7ec70ed7da6bc). A full local restore actually succeeded: 29,214 original paths from 4,970 unique verified objects. Windows path check found no invalid or case-folded duplicate names, but 339 relative paths exceed 200 characters; use the owner's designated directory and stop if Windows reports a long-path issue; do not silently omit files. Windows-native execution itself remains to be verified. The original 2,534-file latest-candidate archive remains separately available as the fastest focused development recovery.
The meeting transcript folder was also independently read back, all 8 records and manifest exact. The final report, editable poster, Pilot/Final slide files and narration, customer actual video, and FORGE slide/video were uploaded. All final media independently verified: ordinary files matched Git blob hashes; the two large FORGE files initially exceeded connector readback, then both were downloaded through the GitHub UI and their full SHA-256 checksums matched the local originals. Use FINAL_MEDIA_MANIFEST.json to verify bytes after clone.
History scope: source, authored docs, editable figure source, evidence/history data and test logs. Generated/dependency/cache/session material, credential-looking paths, opaque prepacked archives, remote-access setup and older rendered media were not indiscriminately ingested. No permission changes, production deployment or new model run. The 227-directory index records the broader inspected workspace, not the number of fully archived directories.
