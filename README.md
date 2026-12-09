# TechDocs Guide

**Help developers find answers. Help writers improve documentation.**

Independent Northwestern FORGE research project · Zebra Enterprise Mobile Computing software · Fall 2026.

[**Read the customer decision brief (2 pages)**](https://github.com/1235357/zebra-public-site-archive/blob/main/Zebra_Client_Decision_Brief.pdf) · [Explore the live report](https://zebra-techdocs-practicum.vercel.app/) · [Watch the historical prototype demo](https://github.com/1235357/zebra-public-site-archive/blob/main/FORGE_Actual_Browser_Demo_56s.mp4)

## What the research suggests

| Improve documentation before questions arise | Answer questions from existing documentation |
| --- | --- |
| Start with one practical writer check: make the purpose, parameter description and code examples agree. | Use version-specific official TechDocs to draft an answer; ask for missing facts when needed. |
| Example: StageNow 5.14 describes `Target URI` as a remote upload location, but the input rule calls it the source. DataWedge 15.0 Get Scanner Status similarly describes an active Profile rather than scanner status. | Example: Enterprise Home Screen has version-specific documentation for removing a link; confirm the developer's installed version before applying it. |
| [Review documented contradictions](https://zebra-techdocs-practicum.vercel.app/#live-techdocs-audit) | [Review case evidence](https://zebra-techdocs-practicum.vercel.app/#cases) |

The reviewed register contains 54 public Zebra forum cases and three separately identified historical references. The 54 are classified as 31 editorial candidates (including three priority candidates), 14 provisional retain decisions, eight requiring more facts, and one draft-note correction. These classifications are not proven recurring defects, a model accuracy score, or a reduction in support requests.

## Deliverables

- [Two-page decision brief](https://github.com/1235357/zebra-public-site-archive/blob/main/Zebra_Client_Decision_Brief.pdf): what Zebra can review next, and why.
- [Full case register and draft revisions](https://zebra-techdocs-practicum.vercel.app/#cases): 57 entries with original sources and CSV/XLSX exports.
- [Nine documented findings](https://zebra-techdocs-practicum.vercel.app/#live-techdocs-audit): specific discrepancies reviewed in the current documentation, with engineering confirmation where needed.
- [Historical exhibition materials](https://github.com/1235357/zebra-public-site-archive/releases/tag/forge-2026-exhibition): frozen PDF, slides, demo and provenance.
- [Methods and research scope](https://zebra-techdocs-practicum.vercel.app/document-reader/methods.html): evidence boundaries and limitations.

## Optional browser research tool

The extension is intended for future review of public developer questions. It is not needed to use the report. Version v0.56.0 is a candidate submitted for Chrome Web Store review as reported by the team; public installation and customer use have not yet been independently established.

The prototype workflow collects an original question, finds applicable official documents, reviews claims and missing context, then prepares a cited draft or a documentation recommendation for human review. A separate case register supports cross-case analysis.

[Prototype walkthrough](https://zebra-techdocs-practicum.vercel.app/#agent-progress) · [Harness developer guide](browser-harness/README.md) · [Privacy policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)

Local browser storage is designed to avoid a dedicated database service for the pilot; model inference, maintenance, review and distribution still incur costs. No measured customer operating cost is established.

## Repository map

| Path | Purpose |
| --- | --- |
| [research-platform/](research-platform/) | Live customer report, case evidence and downloads |
| [browser-harness/](browser-harness/) | Optional browser tool, developer verification and candidate packaging |
| [docs/](docs/) | Repository documentation and assets |
| Research and prototype directories | Historical project work and reproducibility evidence |

The public archive is the customer-facing artifact index; this repository is the development source. The single public project site is the report above. See the [previous detailed repository README](https://github.com/1235357/zebra-techdocs-practicum/blob/fdcb2de5bccfa737debaaf82efbd47d20e74960d/README.md) for historical engineering claims and artifact links; those are dated records, not current verified operating results.

## Verification & limitations

GitHub Actions for the customer report merge `fdcb2de` are green (Browser Harness and Research platform checks); desktop production validation confirmed nine findings and 57 rows, with downloads matching the reviewed candidate. This does not establish extension installation, live model performance, customer acceptance, or mobile/full keyboard validation. Prior experiment counts must be attributed to their exact snapshots, not treated as current operational proof.

The team proposes changes for Zebra's review; we do not alter official Zebra documentation. This independent research uses public first posts and versioned official TechDocs. No confidential tickets, device-tested repairs or customer deployment are claimed.
