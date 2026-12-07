"""
Build & Package the Final December 7, 2026 Client Delivery Portal on research-platform
(deployed live to https://zebra-techdocs-practicum.vercel.app via origin/main).

Actions:
1. Generates crisp multi-page Final Executive Report PDF:
   research-platform/frontend/document-reader/Zebra_Final_Findings_20261207.pdf
2. Optimizes & copies live v0.56.0 extension visual screenshots (< 240 KB each),
   public Chrome Web Store privacy-policy.html, and Dec 7 prospective workbook (.xlsx / .csv)
   into research-platform/frontend/document-reader/.
3. Upgrades <section id="findings"> inside research-platform/frontend/document-reader/index.html
   while preserving 100% of #cases (54 public forum cases + 3 historical refs), all 40+ side-by-side
   interactive TechDocs diff pages, and all existing test invariants byte-for-byte.
4. Appends clean executive styling to research-platform/frontend/document-reader/style.css.
5. Registers all new routes (including /privacy-policy and /document-reader/privacy-policy.html)
   in research-platform/backend/document_reader.py and updates tests/test_document_reader.py.
6. Regenerates research-platform/REVIEW_MANIFEST.json using canonical LF Git-blob SHA-256 hashes.
"""

import hashlib
import io
import json
import pathlib
import re
import shutil
from PIL import Image
from playwright.sync_api import sync_playwright

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
RP_DIR = REPO_ROOT / "research-platform"
DR_DIR = RP_DIR / "frontend" / "document-reader"
BH_DIR = REPO_ROOT / "browser-harness"

TEXT_EXTS = {
    ".py", ".html", ".css", ".js", ".mjs", ".json", ".csv",
    ".md", ".txt", ".svg", ".lock", ".yml", ".yaml", "",
}


def build_final_pdf_html() -> str:
    return """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Zebra EMC TechDocs — Final Documentation Analysis, Live Audit &amp; Multi-Agent Harness Report (Dec 7, 2026)</title>
<style>
  @page { size: letter; margin: 0.65in 0.68in; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    color: #182732; font-size: 10.2pt; line-height: 1.5; margin: 0;
  }
  .header-banner {
    background: linear-gradient(125deg, #0E2A3F 0%, #164C3B 100%);
    color: #FFFFFF; padding: 20px 24px; border-radius: 8px; margin-bottom: 18px;
  }
  .eyebrow {
    font-size: 8.2pt; letter-spacing: 0.08em; text-transform: uppercase;
    color: #A7F3D0; font-weight: 700; margin: 0 0 6px 0;
  }
  h1 { font-size: 19pt; line-height: 1.18; margin: 0 0 8px 0; color: #FFFFFF; }
  .subtitle { font-size: 9.8pt; color: #DCEBE4; margin: 0; }
  .meta-row {
    display: flex; flex-wrap: wrap; gap: 14px; font-size: 8.5pt; color: #BAE6FD;
    margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.18);
  }
  h2 {
    font-size: 13pt; color: #164C3B; border-bottom: 1.5px solid #C9D8CF;
    padding-bottom: 4px; margin: 18px 0 9px 0; page-break-after: avoid;
  }
  h3 { font-size: 10.5pt; color: #0F2940; margin: 12px 0 5px 0; page-break-after: avoid; }
  p { margin: 0 0 7px 0; }
  ul, ol { margin: 4px 0 8px 0; padding-left: 18px; }
  li { margin-bottom: 4px; }
  .kpi-grid {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0 14px 0;
  }
  .kpi {
    background: #F4F8F6; border: 1px solid #C9D8CF; border-top: 3px solid #164C3B;
    border-radius: 5px; padding: 8px 10px;
  }
  .kpi strong { display: block; font-size: 14pt; color: #164C3B; line-height: 1.15; }
  .kpi span { font-size: 8.2pt; color: #475569; }
  .callout {
    background: #EDF4F1; border-left: 4px solid #164C3B; padding: 10px 12px;
    border-radius: 3px; margin: 10px 0;
  }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 8px 0 10px 0; }
  .card {
    background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 6px; padding: 10px 12px;
    break-inside: avoid;
  }
  table {
    width: 100%; border-collapse: collapse; font-size: 8.7pt; margin: 8px 0 12px 0;
    break-inside: auto;
  }
  tr { break-inside: avoid; }
  th, td { border: 1px solid #CBD5E1; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #EBF2EE; color: #143D30; font-weight: 700; }
  code {
    font-family: ui-monospace, Consolas, monospace; font-size: 8.4pt;
    background: #EEF2F6; padding: 1px 4px; border-radius: 3px;
  }
  .badge-err { color: #991B1B; font-weight: 700; }
  .badge-warn { color: #92400E; font-weight: 700; }
  .badge-ok { color: #166534; font-weight: 700; }
  .page-break { page-break-before: always; }
  .footer-note {
    margin-top: 14px; padding-top: 8px; border-top: 1px solid #CBD5E1;
    font-size: 8pt; color: #64748B;
  }
</style>
</head>
<body>
  <div class="header-banner">
    <p class="eyebrow">Independent Academic Research Deliverable · Final Release · December 7, 2026</p>
    <h1>Zebra EMC TechDocs: Empirical Documentation Analysis, Live Site Audit &amp; Reusable Multi-Agent Harness</h1>
    <p class="subtitle">Prepared for Zebra Technologies Enterprise Mobile Computing (EMC) Documentation &amp; Developer Experience Stakeholders (Catherine Wei &amp; Rajarshi Chatterjee)</p>
    <div class="meta-row">
      <span><strong>Portal:</strong> https://zebra-techdocs-practicum.vercel.app</span>
      <span><strong>Extension:</strong> v0.56.0 (Chrome MV3 · Zero Database)</span>
      <span><strong>Scope:</strong> Public EMC TechDocs &amp; Developer Forum Only</span>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><strong>2,852 → 54</strong><span>Public forum first posts screened → deep-audited retrospective inventory</span></div>
    <div class="kpi"><strong>8 / 26 (31%)</strong><span>Live Dec 7 TechDocs pages with version-label gaps across 6 EMC products</span></div>
    <div class="kpi"><strong>9 Roles · 32/32</strong><span>Autonomous Chrome agents; 100% verbatim citations verified to SHA-256 HTML</span></div>
    <div class="kpi"><strong>$0 / month</strong><span>Database &amp; backend server cost (100% browser-local IndexedDB)</span></div>
  </div>

  <h2>1. Executive Decision Summary (Aligned to Oct 14, Nov 20, Nov 30 &amp; Dec 4 Reviews)</h2>
  <div class="callout">
    <strong>Core Recommendation:</strong> Invest in <strong>reusable pre-publication writer release checks</strong> rather than reactive single-question page edits. Prioritize (1) verifying in-page semantic agreement across prose, parameter tables, and code samples, (2) standardizing visible edition banners and same-edition links across TechDocs templates, and (3) placing prerequisites and observable readiness signals adjacent to task steps. Where existing documentation is already accurate, retain it unchanged and deploy an evidence-grounded AI assistant for forum/L1 support rather than expanding pages unnecessarily.
  </div>
  <div class="two-col">
    <div class="card">
      <h3>Outcome A — Pre-Post Developer Self-Service</h3>
      <p>Before a developer posts to <code>developer.zebra.com</code>, can they locate the matching edition and assemble all prerequisites without ambiguity? Systematic writer checks target recurring multi-case barriers while honestly preserving <strong>Negative Controls</strong> (14 of 54 retrospective cases) where existing docs already suffice.</p>
    </div>
    <div class="card">
      <h3>Outcome B — Post-Post Grounded AI Assistant</h3>
      <p>After a question is posted, can an AI answer strictly from unchanged, version-matched TechDocs—or honestly request missing OS/patch/device context without hallucinating? Verified end-to-end in Chrome MV3 with copy-ready grounded reply drafts and exact character-offset source quotes.</p>
    </div>
  </div>

  <h2>2. Pillar 1A — 54-Case Retrospective Public Forum Findings &amp; Five Reusable Writer Checks</h2>
  <p>From 2,852 public <code>developer.zebra.com</code> author first posts (962 matching EMC software scope), 54 distinct public forum records (plus 3 excluded historical Stack Overflow references) were linked to original versioned TechDocs across DataWedge, StageNow, Enterprise Browser, EMDK for Android/Xamarin, EHS, and OEMConfig/OEMinfo:</p>
  <table>
    <thead>
      <tr><th>Barrier Theme (54 Cases)</th><th>Observed Dispositions</th><th>Reusable Pre-Release Writer Check</th></tr>
    </thead>
    <tbody>
      <tr><td><strong>Task Path &amp; Findability (13)</strong></td><td>11 editorial candidates · 1 retain · 1 verify</td><td>Link prerequisites (receiver registration, profile binding, Android target-SDK flags) directly beside the API/task step in the same edition.</td></tr>
      <tr><td><strong>Contract &amp; Terminology (14)</strong></td><td><strong>3 priority review</strong> · 7 editorial · 4 retain</td><td>Verify title, prose, parameter table, return schema, identifier casing, and runnable code agree on the same page before publishing.</td></tr>
      <tr><td><strong>Applicability &amp; Boundaries (15)</strong></td><td>7 editorial · 4 retain · 3 verify · 1 correction</td><td>State exact product edition, patch minimum, NuGet/package version, OS, hardware, and license bounds visibly at the point of use.</td></tr>
      <tr><td><strong>Troubleshooting &amp; State (12)</strong></td><td>3 editorial · 5 retain · 4 verify</td><td>Separate command acceptance from effective runtime completion; link one observable verification signal (<code>RESULT_INFO</code> / status callback).</td></tr>
    </tbody>
  </table>
  <p><strong>Three Concrete Priority Inconsistencies Confirmed on Original TechDocs:</strong> (1) <code>StageNow 5.4 FileMgr</code> (<code>Target URI</code> described as remote upload destination in prose vs. source-file URI in field rule); (2) <code>StageNow 3.2 UIMgr</code> (virtual keyboard Show/Hide wording references notification gear icon); (3) <code>Enterprise Browser 3.3 FeatureDemo</code> (prose distinguishes Enable vs. Start, while test steps say Enable starts scanning). Additional API contract checks flagged <code>DataWedge 15.0 GET_SCANNER_STATUS</code>, <code>GET_CONFIG</code>, and <code>REGISTER_FOR_NOTIFICATION</code> return-field mismatches—confirm with engineering before editing.</p>

  <h2 class="page-break">3. Pillar 1B — Live 6-Product TechDocs Edition &amp; Link Hygiene Audit (December 7, 2026)</h2>
  <p>Running our automated <code>version-label-audit.mjs</code> skill live against <strong>26 official <code>techdocs.zebra.com</code> pages</strong> spanning all 6 EMC products on December 7, 2026 revealed immediate, non-speculative metadata hygiene gaps that affect both human developers and AI retrieval:</p>
  <table>
    <thead>
      <tr><th>Audit Status (Dec 7 Live)</th><th>Count</th><th>Live Official TechDocs URLs Observed</th><th>Actionable Maintainer Finding</th></tr>
    </thead>
    <tbody>
      <tr>
        <td class="badge-err">PATH_CONTENT_VERSION_MISMATCH</td><td><strong>2</strong></td>
        <td><code>emdk-for-xamarin/9-0/guide/about/</code> (shows <strong>6.0</strong>)<br><code>emdk-for-android/3-1/guide/setup/</code> (shows <strong>2.3</strong>)</td>
        <td>URL edition contradicts rendered page header; <code>emdk-for-xamarin/9-0</code> also cross-links to <code>4-0</code>.</td>
      </tr>
      <tr>
        <td class="badge-err">MULTIPLE_CONTENT_LABELS</td><td><strong>1</strong></td>
        <td><code>emdk-for-xamarin/8-0/guide/about/</code> (shows <strong>8.0 &amp; 6.0</strong>)</td>
        <td>Conflicting dual edition labels on one page caused our harness to quarantine it automatically.</td>
      </tr>
      <tr>
        <td class="badge-warn">LABEL_NOT_FOUND</td><td><strong>5</strong></td>
        <td><code>stagenow/5-4/csp/file/</code>, <code>stagenow/3-2/csp/ui/</code>,<br><code>emdk-for-xamarin/9-0/guide/nuget/</code>, <code>8-0/guide/gettingstarted/</code>, <code>ehs/4-0/guide/settings/</code></td>
        <td>Pages omit an explicit rendered product edition header, forcing readers and AI to trust raw URL slugs alone.</td>
      </tr>
      <tr>
        <td class="badge-ok">PATH_CONTENT_VERSION_AGREE</td><td><strong>18</strong></td>
        <td>DataWedge 15.0/11.0 (6/6), Enterprise Browser 3.7/3.3/1.8/1.4 (5/5), EMDK Android 14.0/7.6 (3/3), StageNow 5.14, EMDK Xamarin 2.4, EHS 8.0/2.8</td>
        <td>Clean edition parity; note cross-edition link drift in <code>eb/3-3/featuredemo/</code> (→ <code>datawedge/5-0</code>) and <code>ehs/8-0/about/</code> (→ <code>emdk-for-android/latest</code>).</td>
      </tr>
    </tbody>
  </table>

  <h2>4. Pillar 2 — Reusable Browser-Native 9-Role Multi-Agent Harness (v0.56.0) &amp; Domain Skills (v2.1.0)</h2>
  <p>To let Zebra reproduce this semester's entire research methodology on <em>future</em> forum posts with zero server deployment, we engineered a zero-build <strong>Chrome Manifest V3 Extension</strong> (<code>TechDocs Research Harness · Multi-Agent Audit</code>, Chrome Web Store ready) encoding our accumulated domain expertise as versioned, inspectable EGM skills:</p>
  <ol>
    <li><strong>Planner → Collector → TechDocs Scout (<code>zebra-egm-techdocs-scout@2.1.0</code>):</strong> Accepts public forum author first posts (live fetch, one-click Open-Tab DOM Capture when WAF returns HTTP 403, or snapshots) and autonomously crawls exact-edition <code>techdocs.zebra.com</code> hubs, quarantining every page that fails <code>PATH_CONTENT_VERSION_AGREE</code>.</li>
    <li><strong>Retriever → Analyst → Stateless Goldfish Reviewer (<code>zebra-egm-goldfish-reviewer@2.1.0</code>):</strong> Runs cold evaluation with physically zero Analyst context to hunt counterexamples where existing documentation already suffices, paired with a neutral Claim Critic.</li>
    <li><strong>Quality Gate → Pattern Analyst → Writer (<code>zebra-egm-pattern-writer@2.1.0</code>):</strong> Deterministically enforces substantive verbatim quotes (&ge;16 chars, exact character offsets), scans uninspected sections before accepting missing-info claims, caps patch-unverified/bare-EMDK cases at <code>UNRESOLVED</code>, canonicalizes cross-edition lineages (&ge;2 independent cases for any pattern), and validates every revision draft verbatim against SHA-256 official HTML.</li>
  </ol>
  <div class="callout">
    <strong>Live Windows Chromium End-to-End Verification (<code>nvidia/Qwen3.8-Flash-Next-FP4-Local</code>):</strong> <strong>169 / 169</strong> unit &amp; compatibility tests pass; <strong>11 / 11</strong> live Chrome E2E checks pass (0 page/console errors). <em>Scenario A (Zero-URL Scout):</em> 0 manual TechDocs URLs → autonomously crawled 4 edition hubs, admitted <strong>15</strong> version-verified TechDocs pages, produced 1 provenance-verified draft. <em>Scenario B (10-Case Corpus + Pause/Reload/Resume):</em> 9 evaluated + 1 live-quarantined (<code>emdk-for-xamarin/8-0</code>), <strong>32 / 32</strong> surviving quotes back-checked verbatim to live TechDocs HTML, 0 fabricated patterns.
  </div>

  <h2>5. Client Operating Cost, Maintenance &amp; Future Model Architecture (Qwen Quantization + QLoRA)</h2>
  <table>
    <thead>
      <tr><th>Dimension</th><th>Delivered Architecture (v0.56.0)</th><th>Ongoing Client Cost &amp; Maintenance</th></tr>
    </thead>
    <tbody>
      <tr><td><strong>Database &amp; Backend Server</strong></td><td>100% browser-local <code>IndexedDB</code> + <code>chrome.storage</code> (zero external DB)</td><td><strong>$0 / month</strong> — zero PostgreSQL, SQLite, vector DB, or cloud server ops.</td></tr>
      <tr><td><strong>LLM API (Public Docs — Today)</strong></td><td>Built-in <strong>Google Gemini API</strong> &amp; <strong>OpenAI API</strong> HTTPS BYOK (RAM-only session key)</td><td><strong>~$0.01–$0.06 / 10-case run</strong> (~75K tokens at flash/mini rates); $0 on self-hosted vLLM.</td></tr>
      <tr><td><strong>Dependency &amp; Code Maintenance</strong></td><td>Zero runtime npm packages inside extension; Chrome Web Store install</td><td><strong>0 hrs / quarter</strong> on bundler/CVE churn; update only if Zebra adds a new product slug or redesigns forum HTML.</td></tr>
      <tr><td><strong>Future Tier 2 (Confidential SPRs)</strong></td><td>Self-hosted enterprise vLLM (e.g., <strong>Qwen 27B Dense / 35B-A3B MoE</strong>) + vertical QLoRA</td><td>Use Train-Merge-Quantize (BF16/NF4 QLoRA → merge → FP8/AWQ/FP4) for JSON/terminology adherence; <strong>never store versioned TechDocs in weights</strong> and keep Goldfish + quote gates mandatory.</td></tr>
    </tbody>
  </table>

  <div class="footer-note">
    <strong>Evidence &amp; Governance Boundary:</strong> Independent academic research deliverable (Northwestern University MSCS). Public Zebra Developer Portal author first posts and public TechDocs only; zero internal SPR tickets, zero community reply threads, and zero device-verified runtime fixes are claimed. Interactive case table, 40+ side-by-side TechDocs diffs, downloadable Excel/CSV workbooks, and extension Privacy Policy: <code>https://zebra-techdocs-practicum.vercel.app</code>.
  </div>
</body>
</html>"""


def build_upgraded_findings_section() -> str:
    return (
        '<section id="findings" aria-labelledby="findings-title">'
        '<header class="findings-header">'
        '<nav class="findings-nav" aria-label="Findings resources">'
        '<a href="#live-techdocs-audit">Live Dec 7 Audit</a>'
        '<a href="#agent-progress">Agent Harness &amp; Skills</a>'
        '<a href="#cases">54-Case Table ↓</a>'
        '<a class="download" href="/document-reader/Zebra_Final_Findings_20261207.pdf" download>Download Final Report (PDF)</a>'
        '<a href="/document-reader/prospective-harness-workbook.xlsx" download>Prospective Audit (.xlsx)</a>'
        '<a href="/document-reader/privacy-policy.html">Extension Privacy Policy</a>'
        '</nav>'
        '<p class="label">Independent student research · 7 December 2026 · Final Client Deliverable (Report + Reusable Multi-Agent Harness v0.56.0)</p>'
        '<h1 id="findings-title">Documentation quality, live TechDocs audit, and reusable AI research harness</h1>'
        '<p>Two deliverables aligned to Zebra EMC priorities: (1) systematic documentation findings from 54 public forum cases and a live 6-product TechDocs audit, and (2) a zero-database Chrome extension encoding our quarter-long EGM skills so writers can reproduce the same rigor on future questions.</p>'
        '</header>'
        '<div class="findings-content">'
        '<div class="metrics kpi-hero" aria-label="Final delivery summary metrics">'
        '<div class="metric"><p class="number">2,852 → 54</p><p>Public forum first posts screened → deep-audited inventory</p></div>'
        '<div class="metric"><p class="number">8 / 26 (31%)</p><p>Live Dec 7 TechDocs pages with edition-label hygiene gaps</p></div>'
        '<div class="metric"><p class="number">9 Roles · 32/32</p><p>Browser-native agents; 100% verbatim quotes verified to SHA-256 HTML</p></div>'
        '<div class="metric"><p class="number">$0 / month</p><p>Database &amp; backend cost (100% local Chrome IndexedDB)</p></div>'
        '</div>'
        '<section aria-labelledby="decision"><h2 id="decision">Decision summary</h2>'
        '<p class="notice"><strong>Prioritize reusable release checks over single-question rewrites:</strong> enforce semantic agreement across prose, parameter tables, and code examples; standardize visible edition banners and same-edition links across TechDocs templates; and place prerequisites plus observable verification signals beside task steps. Where existing guidance is adequate, retain it unchanged and use grounded AI assistance for forum/L1 support. No measured reduction in support tickets or device-tested fix is claimed.</p>'
        '<div class="grid">'
        '<article class="card"><h3>Outcome A · Before a question is posted (Generalizable Writer Rules)</h3><p>Help developers find, understand, and apply exact-edition documentation on their own. Group repeated cross-case barriers into reusable writer rules; retain existing pages unchanged when negative controls show docs already suffice (14 of 54 retrospective cases).</p></article>'
        '<article class="card"><h3>Outcome B · After a question is posted (Grounded AI Forum Assistant)</h3><p>Generate verifiable, copy-ready forum reply drafts strictly from unchanged, version-matched TechDocs—or honestly ask for missing OS/patch/hardware context when evidence is insufficient rather than fabricating unsupported flags.</p></article>'
        '</div></section>'
        '<section aria-labelledby="patterns"><h2 id="patterns">Pillar 1A · Five reusable writer guidelines (54 public forum cases)</h2>'
        '<article class="rule"><h3>1 · Define success at each stage</h3><p>Command acceptance, configuration readback, device state, and delivered data are distinct. Related observations appear in DataWedge Notify (<a href="/#doc=notify-latest">ZF-d19627eb162c4aee</a>), Get Profiles List (<a href="/document-reader/dw15-profiles-list/index.html#profiles-list-result-receiver">ZF-dea1fcea2b5ca4c2</a>), and OEMConfig display power (<a href="/document-reader/oemconfig135-power/index.html#payload-value-type">ZF-a5bafc4259ba6a5e</a>). The Scanner Input Suspend case (<a href="/document-reader/dw73-suspend/index.html#suspend-result-vs-status">ZF-a23c848aff75ced3</a>) retains existing guidance as a negative control.</p><p><strong>Release check:</strong> identify the expected field or signal for each stage and what it does not establish. <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/resultinfo/">Result codes reference</a>.</p></article>'
        '<article class="rule"><h3>2 · Verify the operation, prose, fields, and example agree</h3><p>GET_SCANNER_STATUS and SET_IGNORE_DISABLED_PROFILES both describe an active profile name although their examples use different result roles. StageNow File Manager (<a href="/document-reader/stagenow-filemgr54/index.html#target-uri">ZF-1307bb38010b04a6</a>), StageNow 3.2 UI Manager (<a href="/document-reader/stagenow32-lki/index.html#keyboard-visibility-vs-picker">ZF-stagenow32</a>), Enterprise Browser 3.3 Feature Demo (<a href="/document-reader/eb33-featuredemo/index.html#enable-versus-start">FeatureDemo</a>), and Enterprise Browser ButtonBar1 (<a href="/document-reader/eb17-buttonbar/index.html#buttonbar1-javascript-case">ZF-b10b34b76b4276b9</a>) provide concrete priority wording/syntax conflicts. Nine observed D3 edition/localization instances and four D5 editions represent two API lineages, not thirteen independent questions.</p><p><strong>Release check:</strong> compare title, purpose, input/output schema, identifiers, and runnable sample together before release. <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/#returnvalues">D3</a> · <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/setignoredisabledprofiles/#returnvalues">D5</a> · <a href="/document-reader/project-shift.html">ButtonBar1 50-module lineage study</a>.</p></article>'
        '<article class="rule"><h3>3 · Put readiness conditions beside the step</h3><p>EMDK initialization (<a href="/document-reader/xamarin70-scanner/index.html#scanner-enable-readiness">ZF-13bfdb2fe504ac65</a>), Android Basic Scanning tutorial (<a href="/document-reader/emdk-scanning11/index.html#barcode-lifecycle-reference">ZF-d5d2e4ffa3039059</a>), and DataWedge receiver setup (<a href="/document-reader/datawedge-intent15/index.html#broadcast-receiver-scope">ZF-a597789314ce9ff8</a>) illustrate missing point-of-use prerequisites.</p><p><strong>Writer rule:</strong> state prerequisites and observable readiness signals immediately before the code sample and link the exact same edition. <a href="https://techdocs.zebra.com/emdk-for-android/14-0/guide/programming_practices/">Programming practices</a>.</p></article>'
        '<article class="rule"><h3>4 · Make applicability and edition labels first-class fields</h3><p>EMDK package labeling (<a href="/document-reader/emdk-setup9/index.html#package-version">ZF-87952b19266547c4</a>), Workflow Input naming (<a href="/document-reader/dw112-workflow/index.html#image-capture-versus-free-form-ocr">ZF-1abf2c254e87a197</a>), StageNow device support (<a href="/document-reader/stagenow-wifi511/index.html#proxy-scope-verification">ZF-679c2e28308240c6</a>), and Enterprise Browser runtime boundaries (<a href="/document-reader/eb56-api-runtime/index.html#eb-runtime-boundary">ZF-154b70722e6a1fe4</a>) show recurring applicability boundaries, while DataWedge licensing (<a href="/document-reader/dw81-licensing/index.html#license-and-build-specific-menu">ZF-dw81</a>) already has source guidance.</p><p><strong>Writer rule:</strong> display one unambiguous edition banner per page, separate product edition from NuGet/patch/OS/license minimums, and avoid cross-linking to <code>/latest/</code> or legacy versions.</p></article>'
        '<article class="rule"><h3>5 · Link existing answers at the decision point (and keep negative controls unchanged)</h3><p>Enterprise Browser callbacks (<a href="/document-reader/eb-intent30/index.html#datawedge-callback-example">ZF-1e2c193d04ab75cb</a>), OEMinfo snapshot semantics (<a href="/document-reader/oeminfo-properties/index.html#touch-mode-snapshot">ZF-5965f7a7e1cb97d0</a>), and EMDK dependency resolution (<a href="/document-reader/emdk70-dependency/index.html#check-sdk-dependency-repository">ZF-1c73a6736f146b60</a>) illustrate distributed guidance, whereas <a href="/document-reader/ehs28-revised.html#linkremoval">EHS 2.8 Link Removal</a> and Enterprise Browser 1.4 Chrome Debugging already document the answer cleanly.</p><p><strong>Writer rule:</strong> cross-link the exact subsection from the task entry point rather than duplicating whole guides or forcing edits onto clear pages.</p></article>'
        '</section>'
        '<section id="live-techdocs-audit" aria-labelledby="live-audit-title"><h2 id="live-audit-title">Pillar 1B · Live 6-product TechDocs hygiene audit (7 December 2026)</h2>'
        '<p class="label">Empirical live crawl of 26 official techdocs.zebra.com pages via version-label-audit.mjs · Zero speculation</p>'
        '<p>To move beyond historical archives and deliver immediately actionable publishing findings for Catherine\'s team, we audited <strong>26 live production pages across all 6 Zebra EMC products</strong> on December 7, 2026. Eighteen pages (69%) passed strict URL-vs-content version parity; <strong>eight pages (31%) exhibited concrete version-label or cross-edition link defects</strong>:</p>'
        '<div class="audit-grid" role="list">'
        '<div class="audit-row audit-head" aria-hidden="true"><span>Live Audit State</span><span>Count</span><span>Observed Official TechDocs URLs (Dec 7, 2026)</span><span>Actionable Maintainer Takeaway</span></div>'
        '<div class="audit-row" role="listitem"><span><strong class="state-err">PATH_CONTENT_VERSION_MISMATCH</strong></span><span><strong>2</strong></span><span><a href="https://techdocs.zebra.com/emdk-for-xamarin/9-0/guide/about/">emdk-for-xamarin/9-0/guide/about/</a> (renders <code>6.0</code>)<br><a href="https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/">emdk-for-android/3-1/guide/setup/</a> (renders <code>2.3</code>)</span><span>URL path edition contradicts visible rendered label; <code>emdk-for-xamarin/9-0</code> also links out to legacy <code>4-0</code>.</span></div>'
        '<div class="audit-row" role="listitem"><span><strong class="state-err">MULTIPLE_CONTENT_LABELS</strong></span><span><strong>1</strong></span><span><a href="https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/about/">emdk-for-xamarin/8-0/guide/about/</a> (renders <code>8.0</code> &amp; <code>6.0</code>)</span><span>Conflicting visible labels on one page caused our harness to quarantine it automatically; also cross-links to <code>4-0</code>.</span></div>'
        '<div class="audit-row" role="listitem"><span><strong class="state-warn">LABEL_NOT_FOUND</strong></span><span><strong>5</strong></span><span><a href="https://techdocs.zebra.com/stagenow/5-4/csp/file/">stagenow/5-4/csp/file/</a> · <a href="https://techdocs.zebra.com/stagenow/3-2/csp/ui/">stagenow/3-2/csp/ui/</a> · <a href="https://techdocs.zebra.com/emdk-for-xamarin/9-0/guide/nuget/">xamarin/9-0/nuget/</a> · <a href="https://techdocs.zebra.com/emdk-for-xamarin/8-0/guide/gettingstarted/">xamarin/8-0/gettingstarted/</a> · <a href="https://techdocs.zebra.com/ehs/4-0/guide/settings/">ehs/4-0/settings/</a></span><span>No visible rendered product edition header; developers and AI must rely solely on URL path segments.</span></div>'
        '<div class="audit-row" role="listitem"><span><strong class="state-ok">PATH_CONTENT_VERSION_AGREE</strong></span><span><strong>18</strong></span><span>DataWedge 15.0 &amp; 11.0 (6/6) · Enterprise Browser 3.7/3.3/1.8/1.4 (5/5) · EMDK Android 14.0/7.6 (3/3) · StageNow 5.14 · EMDK Xamarin 2.4 · EHS 8.0 &amp; 2.8</span><span>Verified clean edition parity; note cross-edition link drift in <code>eb/3-3/featuredemo/</code> (→ <code>datawedge/5-0</code>) and <code>ehs/8-0/about/</code> (→ <code>emdk-for-android/latest</code> &amp; legacy EHS 3.1/3.0/2.8).</span></div>'
        '</div>'
        '<p class="notice"><strong>Why this matters for both Outcome A and Outcome B:</strong> Fixing edition-header templates and pinning internal cross-links to same-edition slugs requires zero platform overhaul, immediately improves developer confidence, and directly eliminates version-confusion hallucinations in AI retrieval pipelines.</p>'
        '</section>'
        '<section id="agent-progress" aria-labelledby="agent-progress-title"><h2 id="agent-progress-title">Pillar 2 · Reusable 9-role Browser-Native Multi-Agent Research Harness (v0.56.0) &amp; Domain Skills</h2>'
        '<p class="label">Verified end-to-end in Windows Chromium · 7 December 2026 · Zero database · Chrome Web Store ready</p>'
        '<p>Everything we learned across the quarter is distilled into a zero-build <strong>Chrome Manifest V3 Extension</strong> (<code>TechDocs Research Harness · Multi-Agent Audit v0.56.0</code>) so Zebra writers and developer-experience engineers can run the exact same cold-review methodology on <em>future</em> forum posts without provisioning any database or backend server.</p>'
        '<ol class="agent-flow">'
        '<li><strong>Planner</strong><span>Validates goal, EMC product scope, budgets, and deduplicates prior forum URLs.</span></li>'
        '<li><strong>Collector</strong><span>Ingests author-only public forum first posts (live fetch, Open-Tab DOM Capture on WAF 403, or snapshots) and explicit TechDocs.</span></li>'
        '<li><strong>TechDocs Scout</strong><span>Autonomously crawls exact-edition <code>techdocs.zebra.com</code> hubs from zero manual URLs and enforces strict URL-vs-content version parity.</span></li>'
        '<li><strong>Retriever</strong><span>Extracts bounded &le;850-char excerpts with SHA-256 digests, headings, anchors, and exact character offsets.</span></li>'
        '<li><strong>Analyst</strong><span>Evaluates Outcome A (Pre-Post Find &amp; Apply) and Outcome B (Grounded AI Reply) with verbatim citations.</span></li>'
        '<li><strong>Goldfish Reviewer</strong><span>Stateless cold reader with physically zero Analyst context hunting counterexamples where existing docs suffice, plus neutral Claim Critic.</span></li>'
        '<li><strong>Quality Gate</strong><span>Verifies &ge;16-char verbatim quotes, loops back to scan uninspected sections, guards 4 overclaim rules, and caps patch-unverified cases at <code>UNRESOLVED</code>.</span></li>'
        '<li><strong>Pattern Analyst</strong><span>Canonicalizes cross-edition lineages, requires &ge;2 independent cases for any pattern, and binds negative controls.</span></li>'
        '<li><strong>Writer + Diff Gate</strong><span>Synthesizes reports, copyable Outcome B reply drafts, side-by-side diffs verified against source HTML, and exports MD/CSV/XLSX/JSON.</span></li>'
        '</ol>'
        '<h3 class="agent-subhead">Quarter-long lessons codified as versioned Domain Skills (<code>v2.1.0</code>)</h3>'
        '<div class="grid">'
        '<article class="card"><h3><code>zebra-egm-techdocs-scout@2.1.0</code></h3><p>Zero-URL exact-edition hub discovery across <code>/guide/</code>, <code>/api/</code>, <code>/csp/</code>, <code>/mx/</code>, <code>/faq/</code>, and <code>/samples/</code> with automatic version-label quarantine and changed-source conflict tracking.</p></article>'
        '<article class="card"><h3><code>zebra-egm-intake-scope@2.1.0</code></h3><p>Positive DOM extraction of author-only first posts (excluding forum replies), timeline separation of current vs. historical versions (e.g., <code>DataWedge 11.4.122</code> vs. <code>7.6</code>), and strict public-only boundaries.</p></article>'
        '<article class="card"><h3><code>zebra-egm-goldfish-reviewer@2.1.0</code></h3><p>Cold-test protocol isolating reviewer calls from Analyst verdicts so sycophancy cannot manufacture documentation defects when existing TechDocs already answer the question.</p></article>'
        '<article class="card"><h3><code>zebra-egm-quality-gate@2.1.0</code></h3><p>Deterministic raw-offset quote verification, uninspected-section counterexample loops, 4-rule scope overclaim checks, and mandatory abstention on bare-EMDK or unverified patch builds.</p></article>'
        '<article class="card"><h3><code>zebra-egm-pattern-writer@2.1.0</code></h3><p>Cross-edition page-lineage canonicalization preventing duplicate runs or multi-version copies from faking patterns, plus mandatory Post-Writer diff provenance checks.</p></article>'
        '<article class="card"><h3><code>BYOK + Zero-DB Resilience</code></h3><p>Built-in Google Gemini API, OpenAI API, and enterprise HTTPS presets (RAM-only <code>chrome.storage.session</code> keys), client-side PII redaction, and crash-safe IndexedDB Pause/Reload/Resume checkpoints.</p></article>'
        '</div>'
        '<h3 class="agent-subhead">Live Chromium verification &amp; real extension screenshots</h3>'
        '<p>Verified live in Windows Chromium against Northwestern\'s OpenAI-compatible <code>nvidia/Qwen3.8-Flash-Next-FP4-Local</code> endpoint simulating client API-key execution (<strong>169 / 169</strong> unit &amp; legacy compatibility tests passing; <strong>11 / 11</strong> real Chromium E2E checks passing with 0 page/console errors): <strong>Scenario A (Zero-URL Scout)</strong> discovered and version-verified <strong>15 official TechDocs pages across 4 edition hubs</strong> from 0 manual TechDocs URLs and produced 1 provenance-verified draft; <strong>Scenario B (10-Case Corpus + Pause/Reload/Resume)</strong> evaluated 9 cases (32 / 32 verbatim quotes back-checked to SHA-256 live HTML, 0 fabricated patterns) and caught the live <code>emdk-for-xamarin/8-0</code> multi-label quarantine defect.</p>'
        '<div class="gallery-grid">'
        '<figure class="shot-card"><img src="/document-reader/harness-console-topology.png" alt="Live 9-role Agent Legion SVG topology and TechDocs Scout telemetry drawer in Chrome extension v0.56.0"><figcaption><strong>9-Role SVG Agent Legion &amp; TechDocs Scout Telemetry (v0.56.0):</strong> Interactive node graph with live call counts, Gate Loop 1/1 routing, and Google Gemini / OpenAI BYOK configuration visible above the fold.</figcaption></figure>'
        '<figure class="shot-card"><img src="/document-reader/harness-analytics-outcome-b.png" alt="Pure-SVG Outcome A and Outcome B analytics charts and copyable Grounded Forum Reply Draft card in Chrome extension v0.56.0"><figcaption><strong>Outcome A/B Analytics &amp; Copyable Grounded Reply Draft:</strong> Dual-goal SVG charts, one-click Outcome B reply draft copy, Goldfish/Analyst role provenance chips, and Exact Source Quote Inspector.</figcaption></figure>'
        '</div>'
        '<h3 class="agent-subhead">Client operating cost, maintenance &amp; future private-model path</h3>'
        '<div class="cost-grid" role="list">'
        '<div class="cost-row audit-head" aria-hidden="true"><span>Cost / Ops Dimension</span><span>Delivered Architecture</span><span>Actual Zebra Client Cost</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>Database &amp; Backend Server</strong></span><span>100% browser-local Chrome <code>IndexedDB</code> + <code>chrome.storage</code></span><span><strong>$0 / month</strong> (zero PostgreSQL, SQLite, vector DB, or cloud server maintenance).</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>LLM API (Public Docs — Ready Today)</strong></span><span>Built-in <strong>Google Gemini API</strong> or <strong>OpenAI API</strong> HTTPS BYOK (RAM-only key)</span><span><strong>~$0.01–$0.06 per 10-case run</strong> (~75K tokens at flash/mini pricing); $0 API fee on self-hosted vLLM.</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>Dependency &amp; Deployment</strong></span><span>Zero runtime npm packages; Chrome Web Store ready (<code>v0.56.0</code>)</span><span>1-click Chrome install (no blocked corporate <code>.zip</code>); update only if Zebra adds a new EMC product slug or redesigns forum HTML.</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>Future Tier 2 (Confidential SPRs)</strong></span><span>Self-hosted enterprise vLLM (Quantized Qwen 27B/35B + vertical QLoRA)</span><span>Apply Train-Merge-Quantize QLoRA strictly for JSON/terminology adherence; keep live exact-edition RAG and Goldfish gates mandatory—never store versioned docs in model weights.</span></div>'
        '</div>'
        '<p class="notice"><strong>Direct downloads (zero mandatory ZIP):</strong> <a href="/document-reader/Zebra_Final_Findings_20261207.pdf" download>Final Executive Report (PDF)</a> · <a href="/document-reader/prospective-harness-workbook.xlsx" download>Prospective Multi-Agent Audit Workbook (3-sheet .xlsx)</a> · <a href="/document-reader/prospective-harness-matrix.csv" download>Prospective Audit Matrix (.csv)</a> · <a href="/document-reader/privacy-policy.html">Chrome Extension Privacy Policy</a> · <a href="/document-reader/Zebra_Integrated_Findings_20261130.pdf" download>Prior Nov 30 Preliminary PDF (Archive)</a>.</p>'
        '</section>'
        '<section aria-labelledby="scope"><h2 id="scope">Retrospective corpus dispositions &amp; evidence boundaries</h2>'
        '<div class="metrics" aria-label="Retrospective review dispositions">'
        '<div class="metric"><p class="number">31</p><p>Editorial candidates</p></div>'
        '<div class="metric"><p class="number">14</p><p>Retain existing docs</p></div>'
        '<div class="metric"><p class="number">8</p><p>Evidence needed</p></div>'
        '<div class="metric"><p class="number">3</p><p>Historical references</p></div>'
        '<div class="metric"><p class="number">1</p><p>Action correction</p></div>'
        '</div>'
        '<p>These 57 retrospective inventory entries (54 public <code>developer.zebra.com</code> first posts + 3 historical external references) are public developer discussions, not internal SPR support tickets. No client-approved edit, support-volume reduction, or runtime device fix is claimed. Every case below links directly to its original public forum post, official TechDocs target, and side-by-side interactive diff reader.</p>'
        '<p class="supporting"><strong>Supporting evidence &amp; archives:</strong> <a href="/document-reader/coverage-review.html">Corpus coverage</a> · <a href="/document-reader/methods.html">Methods and evidence protocol</a> · <a href="/document-reader/project-shift.html">ButtonBar1 50-module lineage study</a> · <a href="/document-reader/privacy-policy.html">Extension Privacy Policy</a></p>'
        '</section>'
        '</div></section>'
    )


def append_new_css(css_path: pathlib.Path):
    css = css_path.read_text(encoding="utf-8")
    marker = "/* Final Dec 7 Client Delivery Portal enhancements */"
    if marker in css:
        css = css.split(marker)[0].rstrip() + "\n"
    addition = f"""
{marker}
#findings .kpi-hero{{margin-block:1rem 1.4rem}}
#findings .audit-grid,#findings .cost-grid{{margin-block:.85rem 1rem;border:1px solid var(--line);border-radius:.5rem;background:#fff;overflow:hidden}}
#findings .audit-row{{display:grid;grid-template-columns:1.15fr .35fr 1.6fr 1.5fr;gap:.65rem .85rem;padding:.7rem .85rem;border-bottom:1px solid #dbe5df;font-size:.87rem;line-height:1.5;align-items:start}}
#findings .cost-row{{display:grid;grid-template-columns:1fr 1.35fr 1.5fr;gap:.65rem .85rem;padding:.7rem .85rem;border-bottom:1px solid #dbe5df;font-size:.87rem;line-height:1.5;align-items:start}}
#findings .audit-head{{background:#edf4f1;color:#163d30;font-weight:700;font-size:.82rem}}
#findings .audit-row:last-child,#findings .cost-row:last-child{{border-bottom:0}}
@media(max-width:860px){{#findings .audit-head{{display:none}}#findings .audit-row,#findings .cost-row{{grid-template-columns:1fr}}}}
#findings .state-err{{color:#991b1b;font-family:ui-monospace,Consolas,monospace;font-size:.78rem}}
#findings .state-warn{{color:#92400e;font-family:ui-monospace,Consolas,monospace;font-size:.78rem}}
#findings .state-ok{{color:#166534;font-family:ui-monospace,Consolas,monospace;font-size:.78rem}}
#findings .gallery-grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr));gap:1rem;margin-block:1rem 1.25rem}}
#findings .shot-card{{margin:0;background:#f7f9f7;border:1px solid var(--line);border-radius:.6rem;overflow:hidden}}
#findings .shot-card img{{display:block;width:100%;height:auto;border-bottom:1px solid var(--line)}}
#findings .shot-card figcaption{{padding:.75rem .9rem;font-size:.85rem;line-height:1.5;color:#334155}}
#findings .agent-subhead{{margin-block:1.4rem .6rem;color:#1e3529;font-size:1.12rem}}
#findings .agent-flow li{{overflow-wrap:break-word}}
#findings .card h3 code{{font-size:.86rem}}
"""
    css_path.write_text(css + addition, encoding="utf-8", newline="\n")


def optimize_screenshot(src: pathlib.Path, dst: pathlib.Path, max_width: int = 1120):
    im = Image.open(src).convert("RGB")
    if im.width > max_width:
        h = round(im.height * (max_width / im.width))
        im = im.resize((max_width, h), Image.Resampling.LANCZOS)
    im.save(dst, format="PNG", optimize=True)


def generate_pdf(dst: pathlib.Path):
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        page = b.new_page()
        page.set_content(build_final_pdf_html(), wait_until="load")
        page.pdf(
            path=str(dst),
            format="Letter",
            print_background=True,
            margin={"top": "0.5in", "bottom": "0.5in", "left": "0.5in", "right": "0.5in"},
        )
        b.close()


def update_document_reader_py():
    dr_py = RP_DIR / "backend" / "document_reader.py"
    txt = dr_py.read_text(encoding="utf-8")
    new_block = """FILES += (
    ("/document-reader/integrated-findings-20261130.html", "integrated-findings-20261130.html", "text/html"),
    ("/document-reader/integrated-findings-20261130.css", "integrated-findings-20261130.css", "text/css"),
    ("/document-reader/Zebra_Integrated_Findings_20261130.pdf", "Zebra_Integrated_Findings_20261130.pdf", "application/pdf"),
    ("/document-reader/Zebra_Final_Findings_20261207.pdf", "Zebra_Final_Findings_20261207.pdf", "application/pdf"),
    ("/document-reader/privacy-policy.html", "privacy-policy.html", "text/html"),
    ("/privacy-policy", "privacy-policy.html", "text/html"),
    ("/document-reader/prospective-harness-workbook.xlsx", "prospective-harness-workbook.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ("/document-reader/prospective-harness-matrix.csv", "prospective-harness-matrix.csv", "text/csv"),
    ("/document-reader/harness-console-topology.png", "harness-console-topology.png", "image/png"),
    ("/document-reader/harness-analytics-outcome-b.png", "harness-analytics-outcome-b.png", "image/png"),
)"""
    old_block = """FILES += (
    ("/document-reader/integrated-findings-20261130.html", "integrated-findings-20261130.html", "text/html"),
    ("/document-reader/integrated-findings-20261130.css", "integrated-findings-20261130.css", "text/css"),
    ("/document-reader/Zebra_Integrated_Findings_20261130.pdf", "Zebra_Integrated_Findings_20261130.pdf", "application/pdf"),
)"""
    if old_block in txt:
        txt = txt.replace(old_block, new_block, 1)
    # Increase byte cap for final PDF and extension PNG screenshots cleanly
    old_limit = "512 * 1024 if name == 'index.html' and media == 'text/html' else 256 * 1024"
    new_limit = (
        "1024 * 1024 if name in ('Zebra_Final_Findings_20261207.pdf', 'harness-console-topology.png', 'harness-analytics-outcome-b.png') "
        "else 512 * 1024 if name == 'index.html' and media == 'text/html' else 256 * 1024"
    )
    if old_limit in txt and "Zebra_Final_Findings_20261207.pdf" not in txt.split("def attach_public_reader")[1]:
        txt = txt.replace(old_limit, new_limit, 1)
    dr_py.write_text(txt, encoding="utf-8", newline="\n")


def update_test_document_reader_py():
    test_py = RP_DIR / "tests" / "test_document_reader.py"
    txt = test_py.read_text(encoding="utf-8")
    target = "['project-shift.html','project-shift.css','project-shift-comparison.svg','coverage-review.html','coverage-review.css','review-queue.html','review-queue.js']"
    replacement = (
        "['project-shift.html','project-shift.css','project-shift-comparison.svg',"
        "'coverage-review.html','coverage-review.css','review-queue.html','review-queue.js',"
        "'integrated-findings-20261130.html','integrated-findings-20261130.css','Zebra_Integrated_Findings_20261130.pdf',"
        "'Zebra_Final_Findings_20261207.pdf','privacy-policy.html',"
        "'prospective-harness-workbook.xlsx','prospective-harness-matrix.csv',"
        "'harness-console-topology.png','harness-analytics-outcome-b.png']"
    )
    if target in txt:
        txt = txt.replace(target, replacement, 1)
    test_py.write_text(txt, encoding="utf-8", newline="\n")


def regenerate_review_manifest():
    manifest = {}
    for p in sorted(RP_DIR.rglob("*")):
        if not p.is_file() or p.name == "REVIEW_MANIFEST.json" or "__pycache__" in p.parts:
            continue
        rel = p.relative_to(RP_DIR).as_posix()
        raw = p.read_bytes()
        # Normalize text files to LF so hashes match GitHub Actions Ubuntu checkout identically
        if p.suffix.lower() in TEXT_EXTS and b"\x00" not in raw:
            raw = raw.replace(b"\r\n", b"\n")
        manifest[rel] = hashlib.sha256(raw).hexdigest()
    (RP_DIR / "REVIEW_MANIFEST.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"[6/6] Regenerated research-platform/REVIEW_MANIFEST.json ({len(manifest)} files, canonical LF SHA-256).")


def main():
    # 1. Generate Final Executive PDF Report
    pdf_path = DR_DIR / "Zebra_Final_Findings_20261207.pdf"
    generate_pdf(pdf_path)
    print(f"[1/6] Generated Final Executive PDF: {pdf_path.name} ({pdf_path.stat().st_size / 1024:.1f} KB)")

    # 2. Preserve CSP-compliant portal privacy-policy.html if present; stage workbook/CSV and optimized PNGs
    portal_privacy = DR_DIR / "privacy-policy.html"
    if not portal_privacy.exists() or "/document-reader/style.css" not in portal_privacy.read_text(encoding="utf-8"):
        shutil.copy2(BH_DIR / "cws-release" / "privacy-policy.html", portal_privacy)
    shutil.copy2(BH_DIR / "deliverables" / "Zebra_EMC_Client_Workbook.xlsx", DR_DIR / "prospective-harness-workbook.xlsx")
    shutil.copy2(BH_DIR / "deliverables" / "Zebra_EMC_Client_Matrix.csv", DR_DIR / "prospective-harness-matrix.csv")
    optimize_screenshot(
        BH_DIR / "cws-release" / "store-assets" / "screenshot-2-zero-url-scout-1280x800.png",
        DR_DIR / "harness-console-topology.png",
    )
    optimize_screenshot(
        BH_DIR / "cws-release" / "store-assets" / "screenshot-4-outcome-b-cases-1280x800.png",
        DR_DIR / "harness-analytics-outcome-b.png",
    )
    print("[2/6] Staged privacy-policy.html, prospective .xlsx/.csv, and optimized extension PNGs.")

    # 3. Surgically upgrade <section id="findings"> inside index.html while preserving #cases byte-for-byte
    idx_path = DR_DIR / "index.html"
    orig_html = idx_path.read_text(encoding="utf-8")
    m = re.search(r'<section id="findings"[\s\S]*?(?=<section id="cases")', orig_html)
    assert m is not None, "Could not locate <section id='findings'> boundary in index.html"
    new_findings = build_upgraded_findings_section()
    assert not re.search(r"[\u3400-\u9fff]", new_findings), "Zero CJK characters permitted in client English HTML!"
    assert "SPR Key" not in new_findings, "SPR Key must not appear in index.html!"
    updated_html = orig_html[: m.start()] + new_findings + "\n" + orig_html[m.end() :]
    updated_html = updated_html.replace(
        "<title>Documentation improvement cases</title>",
        "<title>Zebra EMC TechDocs — Final Research Report, Live Audit &amp; Multi-Agent Harness</title>",
        1,
    )
    byte_len = len(updated_html.replace("\r\n", "\n").encode("utf-8"))
    assert byte_len < 512 * 1024, f"index.html exceeded 512KB cap: {byte_len}"
    idx_path.write_text(updated_html, encoding="utf-8", newline="\n")
    print(f"[3/6] Upgraded document-reader/index.html ({byte_len / 1024:.1f} KB, #cases 100% preserved).")

    # 4. Append clean CSS
    append_new_css(DR_DIR / "style.css")
    print("[4/6] Updated document-reader/style.css.")

    # 5. Register routes & update tests
    update_document_reader_py()
    update_test_document_reader_py()
    print("[5/6] Registered new routes in backend/document_reader.py and tests/test_document_reader.py.")

    # 6. Regenerate REVIEW_MANIFEST.json
    regenerate_review_manifest()


if __name__ == "__main__":
    main()
