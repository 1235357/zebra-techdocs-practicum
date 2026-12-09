# Customer-first browser harness review — private development proposal

## Problem
In the v0.56.0 repository CWS package, 29 button elements are present, seven h2 labels and three disclosure elements. The historical 9-case run has zero verified revision drafts, eight unresolved and one provisional retain decision, yet five answers are partial and four insufficient. The existing report leads with engineering metadata, models, endpoint and traces, which obscures actionable findings. A customer needs to decide what to do, not inspect the pipeline.

## Product direction
Start with a short three-step flow: select a public question, connect/authorize a model only when needed, review the outcome. Keep technical setup, budgets, agent diagnostics and raw audit behind explicit details. For completed runs lead with a conclusion, documentation disposition, separate answerability, and source links. Never interpret no-change as complete answerability. Keep audit JSON and detailed exports independent. Preserve the submitted CWS package, native permissions, agent workflow and store listing.

## Technical design
The isolated customer-summary adapter consumes the existing run ledger and human decisions. The existing effective disposition and cross-case pattern functions remain authoritative. Deduplicate case identity before counting both result dimensions. Unknown distinctions fail closed; empty/incomplete run states never claim results. Only public forum/TechDocs URLs, case IDs and classifications enter the customer summary. Provider endpoints, model metadata, free-form model content and raw traces remain in internal data. Output is deterministic Markdown; a separately run upstream Guizang Page renderer can generate a reader-friendly HTML design without changing plugin bytes.

## Acceptance
Replay exact archived nine-case ledger (not a new run), assert 9/0/1/8 and separate 0 complete/5 partial/4 insufficient. Unknown enum, empty and incomplete run, duplicate, non-public URL, private query fields and absence of evidence must not create false results. Use independent actual native browser acceptance only when supported; 380px side panel and full-tab, keyboard, download and actual model run remain NOT_RUN until verified. Product UI implementation and approved release remain separate.

## Result view prototype

The same adapter now renders a dependency-free standalone HTML result view: decision first, distinct documentation and answerability summaries, per-case next action, and collapsible official evidence. It has no network calls, model invocation or runtime permission changes. This original CSS follows the reviewed Guizang Swiss hierarchy without incorporating upstream implementation code. Native extension integration is explicitly not included. The archived replay produces nine case cards; browser visual and keyboard acceptance remain NOT_RUN.
