# Windows development takeover — start here

This private handoff branch, not the historical root README, is the authoritative migration snapshot. The entire project rationale, archived sources, evidence and known limitations are documented in this branch. No prior chat history is required to recover the working materials.

## 1. Clone into the owner's designated Windows project directory

The designated project root is **D:\Desktop\Northwestern University MSCS\[Project]**. Use a fresh clone folder and a fresh restoration folder; do not overwrite existing work.

```powershell
Set-Location -LiteralPath "D:\Desktop\Northwestern University MSCS\[Project]"
git clone --branch handoff/2026-12-07 --single-branch https://github.com/1235357/zebra-techdocs-practicum.git zebra-techdocs-practicum-handoff
Set-Location -LiteralPath "D:\Desktop\Northwestern University MSCS\[Project]\zebra-techdocs-practicum-handoff"
python handoff/2026-12-07/RESTORE_HISTORY.py handoff/2026-12-07/ENGINEERING_ARCHIVE_PARTS.json "D:\Desktop\Northwestern University MSCS\[Project]\ZebraHistory"
```

Use your existing authorized GitHub account. The restoration script checks all parts and individual objects, and refuses to overwrite an existing destination. The archive was restored in an isolated cloud workspace, not yet on Windows; some historical relative paths exceed 200 characters, so if Windows rejects a long path, stop and record it rather than dropping files or changing system settings silently.

## 2. Read the project in this order

1. [Complete handoff and exact acceptance status](handoff/2026-12-07/README.md).
2. [Project evolution: original requirements, why the design changed, pitfalls](handoff/2026-12-07/PROJECT_EVOLUTION.md).
3. [Meeting index](handoff/2026-12-07/MEETING_INDEX.md) and [source transcripts](handoff/2026-12-07/meetings/) — prioritize November 20, November 30 and December 4.
4. [Customer findings](handoff/2026-12-07/CUSTOMER_FINDINGS.md), [quick-start guide](handoff/2026-12-07/QUICK_START.md) and [final media manifest](handoff/2026-12-07/FINAL_MEDIA_MANIFEST.json).
5. [Next Windows development plan and acceptance gates](handoff/2026-12-07/NEXT_WINDOWS_DEVELOPMENT.md).
6. [Directory inventory](handoff/2026-12-07/PROJECT_DIRECTORY_INDEX.json), [history manifest](handoff/2026-12-07/ENGINEERING_ARCHIVE_PARTS.json), and [latest candidate restore](handoff/2026-12-07/RESTORE.py).

## 3. Continue engineering

Open the stable 0.53.1 extension source and the isolated report/storage candidate in the restored history; preserve the stable candidate. Rerun the local regression suite from the compatibility directory. Confirm normal Chrome installation, authorized provider access, actual public-source collection, persistence, independent review and report export. Native online end-to-end model calls, full corpus capacity, independent held-out accuracy and customer acceptance remain unverified. Do not mistake a proposed revision or model agreement for approval.

The old public site and main branch are unchanged. Do not publish this private archival branch or commit credentials, browser sessions or client data to a public repository. The owner has transferred development to Windows; cloud development is paused to avoid concurrent changes.
