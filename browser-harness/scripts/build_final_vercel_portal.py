"""
Build & Package the Redesigned Plain-English Customer Report Portal & Executive PDF
on research-platform (deployed live to https://zebra-techdocs-practicum.vercel.app via origin/main).

Reconciled against all 3 Zero-Context Goldfish Reviews (Doc Manager, Engineering Director, Hostile Fact/Link Critic):
1. Plain, effortless human English — zero unexplained AI jargon, zero casual first names, zero sci-fi screenshot banners.
2. 100% workbook-traceable numbers (54 public forum cases = 31 editorial candidates [3 priority + 28 additional] +
   14 existing docs already clear + 8 need runtime/engineering facts + 1 internal draft-action note correction,
   plus 3 excluded historical Stack Overflow refs = 57 rows in workbook).
3. Concrete Outcome 2 proof (two real forum post -> doc-cited reply / triage reply cards) alongside Outcome 1's 4 checks.
4. Nine live techdocs.zebra.com quick-win findings ordered by active-release impact (StageNow 5.4-5.14 & MX FileMgr,
   Enterprise Browser 3.3-Latest Feature Demo, Enterprise Browser Latest ButtonBar1-50 across 50 live pages,
   DataWedge 15.0 API return contracts, and active EHS 8.0 cross-link + search-indexed legacy banner hygiene).
5. Exact 4-page balanced Executive Report PDF + 4-Tab Workspace UI + canonical LF REVIEW_MANIFEST.json.
"""

import argparse
import hashlib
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
<title>Zebra Mobile Computing TechDocs — Executive Findings &amp; Writer Recommendations (December 7, 2026)</title>
<style>
  @page { size: letter; margin: 0.43in 0.5in; }
  * { box-sizing: border-box; }
  body {
    font-family: Georgia, "Source Serif 4", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    color: #1A2B23; font-size: 9.15pt; line-height: 1.4; margin: 0;
  }
  .sans, h1, h2, h3, th, .eyebrow, .meta-row, .kpi, .pill {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  a { color: #134E3B; text-decoration: underline; }
  .masthead { border-bottom: 2.5px solid #164C3B; padding-bottom: 8px; margin-bottom: 9px; }
  .eyebrow {
    font-size: 7.4pt; letter-spacing: 0.08em; text-transform: uppercase;
    color: #164C3B; font-weight: 700; margin: 0 0 3px 0;
  }
  h1 { font-size: 16.8pt; line-height: 1.15; margin: 0 0 4px 0; color: #10241B; letter-spacing: -0.02em; }
  .subtitle { font-size: 9pt; color: #3D5247; margin: 0; line-height: 1.36; }
  .meta-row {
    display: flex; flex-wrap: wrap; gap: 16px; font-size: 7.9pt; color: #4A5E54;
    margin-top: 6px; padding-top: 5px; border-top: 1px solid #D6E2DC;
  }
  h2 {
    font-size: 11.2pt; color: #144535; border-bottom: 1px solid #C8D8D0;
    padding-bottom: 2px; margin: 9px 0 5px 0; page-break-after: avoid;
  }
  h3 { font-size: 9.4pt; color: #10241B; margin: 5px 0 3px 0; page-break-after: avoid; }
  p { margin: 0 0 4.5px 0; }
  ul, ol { margin: 2.5px 0 5.5px 0; padding-left: 17px; }
  li { margin-bottom: 2px; }
  .kpi-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; margin: 7px 0 8px 0; }
  .kpi {
    background: #F4F8F6; border: 1px solid #CBDAD2; border-top: 3px solid #164C3B;
    border-radius: 4px; padding: 5.5px 8px;
  }
  .kpi strong { display: block; font-size: 12.2pt; color: #144535; line-height: 1.12; }
  .kpi span { font-size: 7.5pt; color: #475B50; line-height: 1.26; display: block; margin-top: 2px; }
  .bottom-line {
    background: #EDF5F1; border-left: 4px solid #164C3B; padding: 6.5px 10px;
    border-radius: 3px; margin: 5px 0 8px 0;
  }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 5px 0 7px 0; }
  .box {
    background: #F9FBFA; border: 1px solid #D0DDD6; border-radius: 5px; padding: 6.5px 8.5px;
    break-inside: avoid;
  }
  .check-block {
    border: 1px solid #D0DDD6; border-radius: 5px; padding: 7px 9px; margin-bottom: 7px;
    background: #FFFFFF; break-inside: avoid;
  }
  .check-grid { display: grid; grid-template-columns: 1.25fr 0.95fr; gap: 8px; margin-top: 4px; }
  .ex-problem { background: #FFF9F5; border-left: 3px solid #C25E00; padding: 4.5px 7px; font-size: 8.35pt; }
  .ex-keep { background: #F3FAF6; border-left: 3px solid #1E7A56; padding: 4.5px 7px; font-size: 8.35pt; }
  table { width: 100%; border-collapse: collapse; font-size: 8pt; margin: 4.5px 0 6.5px 0; }
  tr { break-inside: avoid; }
  th, td { border: 1px solid #CBD8D0; padding: 3.6px 5.5px; text-align: left; vertical-align: top; }
  th { background: #EAF2EE; color: #123C2E; font-weight: 700; }
  code {
    font-family: ui-monospace, Consolas, monospace; font-size: 7.7pt;
    background: #EEF3F0; padding: 0.5px 3px; border-radius: 3px; color: #0F2920;
  }
  .nowrap { white-space: nowrap; }
  .pill {
    display: inline-block; font-size: 7pt; font-weight: 700; padding: 1px 5.5px;
    border-radius: 99px; text-transform: uppercase; letter-spacing: 0.03em; margin-bottom: 2px;
  }
  .pill-warn { background: #FEF3C7; color: #92400E; }
  .pill-err { background: #FEE2E2; color: #991B1B; }
  .pill-info { background: #E0F2FE; color: #075985; }
  .page-break { page-break-before: always; }
  .footer-note {
    margin-top: 7px; padding-top: 5.5px; border-top: 1px solid #CBD8D0;
    font-size: 7.4pt; color: #586B61; line-height: 1.35;
  }
</style>
</head>
<body>
  <!-- PAGE 1: EXECUTIVE SUMMARY & VERIFIABLE 54-CASE BREAKDOWN -->
  <div class="masthead">
    <p class="eyebrow">Independent Academic Documentation Study · Prepared for Zebra Mobile Computing Teams</p>
    <h1>How to Reduce Developer Confusion Without Rewriting Every Page</h1>
    <p class="subtitle">Plain-English findings and writer recommendations from analyzing 54 public developer forum questions and inspecting live Zebra TechDocs across DataWedge, StageNow, Enterprise Browser, EMDK, and Enterprise Home Screen.</p>
    <div class="meta-row">
      <span><strong>Audience:</strong> Zebra Mobile Computing Documentation &amp; Developer Experience Teams</span>
      <span><strong>Date:</strong> December 7, 2026</span>
      <span><strong>Interactive Report:</strong> <a href="https://zebra-techdocs-practicum.vercel.app">zebra-techdocs-practicum.vercel.app</a></span>
    </div>
  </div>

  <div class="bottom-line">
    <strong>The Bottom Line:</strong> Do <strong>not</strong> rewrite a documentation page every time a developer posts a forum question—by then it is too late for that developer, and reactive edits clutter pages that are already clear. Instead:
    <strong>(1)</strong> apply <strong>four quick pre-release writer checks</strong> to catch recurring copy-paste, unlinked-setup, and version-scope confusion once per template, and
    <strong>(2)</strong> keep clear pages unchanged (<strong>14 of 54</strong> reviewed cases needed no edit) and use a doc-cited AI helper to draft forum or L1 support replies directly from existing TechDocs.
  </div>

  <div class="kpi-strip">
    <div class="kpi"><strong>54 Cases</strong><span>Public Mobile Computing forum posts deep-reviewed (screened from 2,852 opening posts)</span></div>
    <div class="kpi"><strong>4 Checks</strong><span>Reusable pre-release habits for writers across all Mobile Computing guides</span></div>
    <div class="kpi"><strong>9 Live Findings</strong><span>Verified on live <code>techdocs.zebra.com</code> today (spanning 50+ active &amp; indexed pages)</span></div>
    <div class="kpi"><strong>14 / 54 Retain</strong><span>Questions where existing TechDocs already answer clearly—leave pages unchanged</span></div>
  </div>

  <h2>1. Two Complementary Ways to Help Developers Get Unstuck</h2>
  <div class="two-col">
    <div class="box">
      <h3>Outcome 1 · Help Developers Before They Post (Better Docs)</h3>
      <p>When multiple developers hit the same kind of obstacle—such as a code sample reading a different return key than the table above it, or required receiver setup living on a separate overview page—a general writing check prevents an entire family of future questions without chasing isolated one-off threads.</p>
    </div>
    <div class="box">
      <h3>Outcome 2 · Help Developers After They Post (Doc-Cited Replies)</h3>
      <p>In <strong>14 of 54</strong> forum cases, TechDocs already answered the question clearly; in another <strong>8 of 54</strong>, answering or editing responsibly first required missing runtime facts, device logs, or engineering verification. A doc-cited AI helper can draft an immediate reply (or ask for missing logs/details) without editing clear docs.</p>
    </div>
  </div>

  <h2>2. How All 54 Reviewed Public Forum Questions Broke Down (100% Traceable to Workbook)</h2>
  <table>
    <thead>
      <tr><th style="width:31%">Review Outcome Bucket</th><th style="width:16%">Case Count</th><th style="width:53%">What Writers &amp; Support Responders Should Do</th></tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Editorial Candidates</strong><br>(3 priority quick wins + 28 candidates)</td>
        <td><strong>31 / 54</strong> (57%)</td>
        <td>Apply the <strong>4 Pre-Release Writer Checks</strong> (Page 2) during scheduled release updates—focusing first on pages where tables, descriptions, and code samples disagree.</td>
      </tr>
      <tr>
        <td><strong>Existing Docs Already Clear</strong><br>(Negative controls)</td>
        <td><strong>14 / 54</strong> (26%)</td>
        <td><strong>Keep current TechDocs unchanged.</strong> Answer forum/L1 questions by linking the exact existing subsection (see real Outcome 2 example on Page 4).</td>
      </tr>
      <tr>
        <td><strong>Need Runtime or Log Facts First</strong><br>(Hold before editing)</td>
        <td><strong>8 / 54</strong> (15%)</td>
        <td><strong>Do not guess doc edits.</strong> Ask the poster for missing query/log details or confirm runtime behavior with engineering first (see real triage example on Page 4).</td>
      </tr>
      <tr>
        <td><strong>Internal Draft-Action Correction</strong><br>(<code>ZF-87cd0654309e19d4</code>)</td>
        <td><strong>1 / 54</strong> (2%)</td>
        <td>Audit-transparency record where an earlier student draft mixed unrelated action text on Enterprise Browser 5.6 <code>RhoFile</code>; flagged so only verified scoped notes survive.</td>
      </tr>
    </tbody>
  </table>
  <p style="font-size:8pt;color:#475B50;"><em>Workbook alignment note:</em> The downloadable Excel/CSV catalogue contains all <strong>54</strong> public <code>developer.zebra.com</code> cases above plus <strong>3</strong> clearly marked historical Stack Overflow references (<strong>57 rows total</strong>, excluded from Zebra forum totals). Counts reflect editorial triage of our reviewed sample—not overall TechDocs defect rates or guaranteed support-ticket reduction.</p>

  <!-- PAGE 2: THE 4 REUSABLE WRITER CHECKS WITH REAL EXAMPLES & NEGATIVE CONTROLS -->
  <h2 class="page-break">3. Four Reusable Pre-Release Checks for Technical Writers</h2>
  <p>Each check pairs a <strong>real Zebra confusion example</strong> with a <strong>"Leave Unchanged" counterexample</strong> so writers know both when to edit and when existing documentation is already doing its job.</p>

  <div class="check-block">
    <h3>Check 1 · Verify Descriptions, Parameter Tables, and Code Samples Agree on the Same Page</h3>
    <div class="check-grid">
      <div class="ex-problem">
        <strong>Real Confusion Today:</strong> On <code>DataWedge 15.0 · Get Config</code>, the Return Values table tells developers to read extra <code>GET_CONFIG_RESULT</code>, while the Java sample code right below checks <code>RESULT_GET_CONFIG</code>. On <code>StageNow 5.4–5.14 · File Manager</code>, <code>Target URI</code> (remote upload destination) says <em>"String containing the URI of the source file"</em>.
      </div>
      <div class="ex-keep">
        <strong>Counterexample, limited to the return key:</strong> On <code>DataWedge 15.0 · Get Active Profile</code>, the return key and String type agree with the sample. Keep the key guidance, but review the sample: it checks the received intent and obtains extras through the Activity intent. Confirm the corrected example with engineering.
      </div>
    </div>
    <p style="margin-top:4px;font-size:8.4pt;"><strong>Writer Habit:</strong> Before publishing any API or StageNow CSP page, compare every key name, option description, and data type in the table against the sample code—and confirm actual product behavior with engineering whenever they disagree.</p>
  </div>

  <div class="check-block">
    <h3>Check 2 · Place Mandatory Setup Links Immediately Beside Copy-Paste Code</h3>
    <div class="check-grid">
      <div class="ex-problem">
        <strong>Real Confusion Today:</strong> Developers land directly on <code>DataWedge 15.0 · Get Profiles List</code> via search, copy <code>onReceive()</code>, and receive no callback—because registering the BroadcastReceiver for <code>RESULT_ACTION</code> + <code>CATEGORY_DEFAULT</code> lives on the separate <code>APIs Overview</code> page. Similarly, <code>EMDK 11.0 · Basic Scanning</code> lacks a direct link beside its tutorial-only note to scanner release/re-acquire lifecycle rules.
      </div>
      <div class="ex-keep">
        <strong>When NOT to Edit:</strong> When a forum user asked how to remove the default web link icon in Enterprise Home Screen, <code>EHS 2.8 Advanced Settings (#linkremoval)</code> already gave the complete XML steps in one self-contained section. Leave untouched.
      </div>
    </div>
    <p style="margin-top:4px;font-size:8.4pt;"><strong>Writer Habit:</strong> Add one short <em>"Before running this code"</em> line directly above copy-paste snippets linking required receiver registration, permissions, or lifecycle steps in the <strong>same</strong> doc version.</p>
  </div>

  <div class="check-block">
    <h3>Check 3 · State Doc Edition, Package Version, Patch Minimum, and Hardware Scope at Point of Use</h3>
    <div class="check-grid">
      <div class="ex-problem">
        <strong>Real Confusion Today:</strong> On <code>EMDK for Xamarin 9.0 · NuGet Setup</code>, a .NET/MAUI developer searched for a <code>9.x</code> NuGet package because the guide edition is <code>9.0</code> (while the valid package is <code>8.0.0.9</code>). In <code>DataWedge 15.0</code>, <code>Export Config</code> was restored in patch <code>15.0.14</code>. And on <code>DataWedge Notify</code>, a TC21 developer tried playing programmatic <strong>beeps</strong> on the handheld itself, missing that <code>Notify</code> drives connected Bluetooth scanners (<code>DS3678</code>/<code>RS5100</code>/<code>RS6000</code>/<code>RS6100</code>).
      </div>
      <div class="ex-keep">
        <strong>When NOT to Edit:</strong> <code>DataWedge 8.1 · Licensing</code> already states clearly which Professional-series device features require a Mobility DNA Enterprise license. Leave untouched.
      </div>
    </div>
    <p style="margin-top:4px;font-size:8.4pt;"><strong>Writer Habit:</strong> Add a compact <em>"Applies to"</em> note whenever doc edition, NuGet/SDK package version, patch build, or supported scanner hardware differ—and verify the page's top version banner matches its URL.</p>
  </div>

  <div class="check-block">
    <h3>Check 4 · Separate "Command Sent" From "Change Took Effect" (Show One Way to Verify)</h3>
    <div class="check-grid">
      <div class="ex-problem">
        <strong>Real Confusion Today:</strong> Calling <code>sendBroadcast(i)</code> without an Android error only proves the broadcast was sent—not that DataWedge applied it. The <code>Notify</code> sample omits <code>SEND_RESULT</code> result-request extras (confirm supported mode with engineering), so rejected calls fail silently. And on <code>StageNow 5.11 · Wi-Fi</code>, staging success does not show where on-device to verify proxy scope took effect.
      </div>
      <div class="ex-keep">
        <strong>When NOT to Edit:</strong> <code>DataWedge 7.3 · Scanner Input Plug-in</code> already documents both command result codes and <code>SCANNER_STATUS</code> callbacks for <code>SUSPEND_PLUGIN</code> / <code>RESUME_PLUGIN</code>. Leave untouched.
      </div>
    </div>
    <p style="margin-top:4px;font-size:8.4pt;"><strong>Writer Habit:</strong> Include one concrete verification step per task (e.g., check <code>RESULT_INFO</code> via <code>SEND_RESULT</code>, read back via <code>GET_CONFIG</code>, or inspect the target Android/device status screen).</p>
  </div>

  <!-- PAGE 3: 9 QUICK-WIN LIVE FINDINGS VERIFIED ON TECHDOCS.ZEBRA.COM -->
  <h2 class="page-break">4. Nine Live TechDocs Findings Ready for Quick Review Today</h2>
  <p>Every quote below was verified directly on live <code>techdocs.zebra.com</code> on December 7, 2026. Items <strong>1–8</strong> are confirmed live in <strong>current latest releases</strong> today; Item <strong>9</strong> covers active cross-link pinning and search-indexed legacy banner hygiene:</p>
  <table>
    <thead>
      <tr><th style="width:26%">Live TechDocs Guide (Clickable)</th><th style="width:44%">What the Live Page Says Today (Verbatim)</th><th style="width:30%">Recommended Action</th></tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="pill pill-err">1 · Active Latest</span><br><a href="https://techdocs.zebra.com/stagenow/5-14/csp/file/"><strong>StageNow 5.4–5.14 &amp; MX FileMgr</strong></a><br><span class="nowrap"><code>Target URI</code> parameter</span></td>
        <td>Still live in current <code>StageNow 5.14</code> and <code>mx/filemgr/</code>: under <strong>Target URI</strong> (remote upload destination), the input rule says <code>"String containing the URI of the source file"</code>.</td>
        <td>Confirm accepted remote upload URI syntax with engineering and replace <em>"source file"</em> with remote destination URI.</td>
      </tr>
      <tr>
        <td><span class="pill pill-err">2 · Active Latest</span><br><a href="https://techdocs.zebra.com/enterprise-browser/latest/guide/featuredemo/#barcodescanning"><strong>Enterprise Browser 3.3–Latest · Feature Demo</strong></a></td>
        <td>Still live in <code>enterprise-browser/latest/</code>: controls separate <code>Enable</code> (hardware button) vs. <code>Start</code> (soft trigger), yet Step 4 says <em>"click Enable. This will start the chosen scanner"</em> before Step 5 <em>"Press start"</em>. (<code>3.3</code> also links to <code>datawedge/5-0</code>.)</td>
        <td>Clarify Step 4 (hardware trigger ready) vs. Step 5 (soft trigger) and pin updated DataWedge link on maintained branches.</td>
      </tr>
      <tr>
        <td><span class="pill pill-err">3 · 50 Live Pages</span><br><a href="https://techdocs.zebra.com/enterprise-browser/latest/api/re2x/buttonbar/buttonbar1/"><strong>Enterprise Browser Latest · ButtonBar1–50</strong></a></td>
        <td>Still live across all 50 generated module pages (<code>buttonbar1</code> through <code>buttonbar50</code>): syntax lines show uppercase <code>ButtonBar1.method()</code> while the JavaScript DOM object requires lowercase <code>buttonBar1</code>.</td>
        <td>Fix casing once in the shared ButtonBar generator template to resolve all 50 pages together.</td>
      </tr>
      <tr>
        <td><span class="pill pill-warn">4 · Table vs. Code</span><br><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/"><strong>DataWedge 15.0 · Get Config</strong></a><br><span class="nowrap">(also in 7.3–15.0)</span></td>
        <td>Return Values specifies extra name <code>"com.symbol.datawedge.api.GET_CONFIG_RESULT"</code>, while the receiver sample code on the same page checks <code>"com.symbol.datawedge.api.RESULT_GET_CONFIG"</code>.</td>
        <td>Confirm actual runtime extra key with engineering and align Return Values + sample across shared template editions.</td>
      </tr>
      <tr>
        <td><span class="pill pill-warn">5 · Copied Text</span><br><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/#returnvalues"><strong>DataWedge 15.0 · Get Scanner Status</strong></a></td>
        <td>Overview describes default scanner status, but Return Values opens with: <code>"Returns a String of the name of the active DataWedge Profile"</code> right above <code>RESULT_SCANNER_STATUS</code> (<code>WAITING</code>, <code>SCANNING</code>...).</td>
        <td>Replace copied active-profile sentence under Return Values with scanner-status wording.</td>
      </tr>
      <tr>
        <td><span class="pill pill-warn">6 · Return Type</span><br><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getdatawedgestatus/"><strong>DataWedge 15.0 · Get DataWedge Status</strong></a> <span class="nowrap">(8.0–15.0)</span></td>
        <td>Prose says <em>"as 'enabled' or 'disabled' as a string extra"</em> and code calls <code>getStringExtra(...)</code>, yet the specification line between them says <code>EXTRA TYPE: Bundle</code>.</td>
        <td>Confirm runtime type (<code>String</code>) with engineering and update <code>EXTRA TYPE</code> across 8.0–15.0.</td>
      </tr>
      <tr>
        <td><span class="pill pill-warn">7 · Container Type</span><br><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/"><strong>DataWedge 15.0 · Enumerate Scanners</strong></a> <span class="nowrap">(8.0–15.0)</span></td>
        <td>Prose says <em>"returned as a string array"</em> and lists <code>SCANNER_INDEX [String]</code> / <code>SCANNER_CONNECTION_STATE [String]</code>, while sample code reads <code>ArrayList&lt;Bundle&gt;</code> via <code>getInt("SCANNER_INDEX")</code> and <code>getBoolean("SCANNER_CONNECTION_STATE")</code>.</td>
        <td>Confirm runtime bundle property types with engineering and reconcile Return Values prose.</td>
      </tr>
      <tr>
        <td><span class="pill pill-warn">8 · Omitted Fields</span><br><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/registerfornotification/"><strong>DataWedge 15.0 · Register Notification</strong></a> &amp; <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getversioninfo/"><strong>Get Version</strong></a></td>
        <td><code>Register for Notification</code> sample reads <code>b.getBoolean("PROFILE_ENABLED")</code> on <code>PROFILE_SWITCH</code>, and <code>Get Version Info</code> sample reads <code>SCANNER_FIRMWARE</code>—both omitted from the Return Values lists above the code.</td>
        <td>Confirm conditional return rules with engineering and list all fields read by official samples.</td>
      </tr>
      <tr>
        <td><span class="pill pill-info">9 · Link &amp; Banner</span><br><a href="https://techdocs.zebra.com/ehs/8-0/guide/about/"><strong>EHS 8.0 About</strong></a> + Indexed Legacy (<a href="https://techdocs.zebra.com/stagenow/3-2/csp/ui/#virtual-keyboard-showhide"><strong>SN 3.2</strong></a>, <a href="https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/"><strong>EMDK 3.1</strong></a>)</td>
        <td>Active <code>ehs/8-0/guide/about/</code> links to unpinned <code>emdk-for-android/latest</code>. In older search-indexed docs, <code>stagenow/3-2/csp/ui/</code> shows copied Gear-icon text (fixed in <code>5.14</code>), and <code>emdk-for-android/3-1/</code> renders a <code>2.3</code> top banner.</td>
        <td>Pin active cross-links to explicit editions; add archive notices (rather than full rewrites) on retired search-indexed releases.</td>
      </tr>
    </tbody>
  </table>

  <!-- PAGE 4: CONCRETE OUTCOME 2 EXAMPLES, OPTIONAL BROWSER TOOL COST & NEXT STEPS -->
  <h2 class="page-break">5. How Outcome 2 (Doc-Cited Forum Replies) Works on Real Questions — Zero Doc Edits</h2>
  <div class="two-col">
    <div class="box" style="background:#F3FAF6;border-color:#B8DEC9;">
      <h3>Example A · Docs Already Answer Clearly (14 / 54 Bucket)</h3>
      <p><strong>Public Forum Question:</strong> <em>"How can I remove the default Zebra web link icon from Enterprise Home Screen User Mode?"</em></p>
      <p><strong>Doc-Cited Draft Reply:</strong> Points directly to <a href="https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval">EHS 2.8 Advanced Settings (#linkremoval)</a>, pointing to the selected link tag within the <code>&lt;applications&gt;</code> node in <code>enterprisehomescreen.xml</code> used to remove default User Mode shortcuts.</p>
      <p style="margin:0;color:#14532D;"><strong>Editorial Decision:</strong> <strong>Retain pending version confirmation.</strong> The 2.8 guide gives the procedure.</p>
    </div>
    <div class="box" style="background:#FFF9F5;border-color:#EED4B7;">
      <h3>Example B · Missing Runtime Facts — Triage Instead of Guessing (8 / 54 Bucket)</h3>
      <p><strong>Public Forum Question:</strong> <em>"TC21 Android 10 OEMinfo returns serial/build, why can't my app read Wi-Fi MAC?"</em></p>
      <p><strong>Triage Draft Reply:</strong> Notes that the poster's snippet grants both service URIs in StageNow (<a href="https://techdocs.zebra.com/oeminfo/consume/">OEMinfo Consume Data</a>), and asks for the missing query helper code, cursor error result, and installed OEMinfo/LifeGuard build.</p>
      <p style="margin:0;color:#7C3D00;"><strong>Editorial Decision:</strong> <strong>Hold — do not edit docs</strong> without runtime query evidence.</p>
    </div>
  </div>

  <h2>6. Optional Reusable Chrome Extension — Cost, Privacy &amp; Upkeep</h2>
  <p>You do <strong>not</strong> need to install anything to use this report, the 40+ side-by-side diffs, or the Excel workbooks. If Zebra wants to check <em>new</em> public forum posts—or draft doc-cited replies like Section 5—we packaged our workflow into an optional Chrome &amp; Firefox extension (<code>Zebra TechDocs Assistant v0.65.0</code>).</p>
  <table>
    <thead>
      <tr><th style="width:27%">Operational Question</th><th style="width:37%">How It Works</th><th style="width:36%">Cost, Privacy &amp; Upkeep for Zebra</th></tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Do we need a database or server?</strong></td>
        <td><strong>No database and no backend server.</strong> Captured public posts, TechDocs pages, and drafts stay locally inside Chrome's built-in storage.</td>
        <td><strong>$0 / month</strong> infrastructure cost. Zero databases, cloud servers, or IT deployments to maintain.</td>
      </tr>
      <tr>
        <td><strong>What AI model &amp; data does it use?</strong></td>
        <td>Connects over HTTPS to Zebra's own <strong>Google Gemini</strong> or <strong>OpenAI</strong> API key (held in temporary memory only and cleared when Chrome closes).</td>
        <td><strong>~$0.01–$0.05 per 10 forum questions</strong>. Sends <strong>strictly public</strong> forum &amp; TechDocs text—zero internal Zebra data or internal support tickets.</td>
      </tr>
      <tr>
        <td><strong>How does it avoid bad doc edits?</strong></td>
        <td>Checks every quote word-for-word against the exact matching version of TechDocs and runs an independent second check for existing answers.</td>
        <td>Holds back pages with version-banner mismatches and asks clarifying questions when runtime/log details are missing.</td>
      </tr>
      <tr>
        <td><strong>What maintenance is required?</strong></td>
        <td>Plain browser-standard JavaScript with <strong>zero third-party runtime packages</strong>; exports directly to Excel (<code>.xlsx</code>), CSV, and Markdown.</td>
        <td><strong>Near-zero upkeep.</strong> Only needs a page-layout update if Zebra redesigns site HTML. Can be loaded locally as an unpacked folder today while Chrome Web Store review is pending.</td>
      </tr>
    </tbody>
  </table>

  <h2>7. Recommended Next Steps</h2>
  <ol>
    <li><strong>Quick Wins (1–2 Hours):</strong> Share Page 3's active findings (<code>StageNow 5.14 FileMgr</code>, <code>Enterprise Browser Feature Demo &amp; ButtonBar</code>, <code>DataWedge 15.0</code> return tables, and <code>EHS 8.0</code> cross-links) with the respective writers/engineers.</li>
    <li><strong>Pre-Release Habit (Ongoing):</strong> Add Page 2's four quick checks to the pre-publication checklist for new or updated task/API guides.</li>
    <li><strong>Pilot Doc-Cited Forum Replies (Optional):</strong> Test Section 5's reply workflow on 10–20 fresh unanswered <code>developer.zebra.com</code> posts (via the unpacked Chrome extension or Zebra's internal AI workspace) to measure how many threads resolve without editing clear docs.</li>
  </ol>

  <div class="footer-note">
    <strong>Scope &amp; Evidence Honesty:</strong> Independent Northwestern University MSCS student practicum deliverable. Uses strictly public <code>developer.zebra.com</code> author opening posts and public <code>techdocs.zebra.com</code> pages for Zebra Mobile Computing software. Public forum IDs are not internal Zebra SPR support tickets. Proposed edits and reply drafts are unapproved candidates for Zebra review; no device-tested runtime fix, production deployment, Chrome Web Store approval (submitted Dec 7, pending Google review), or measured support-ticket reduction is claimed. Interactive report &amp; side-by-side diffs: <a href="https://zebra-techdocs-practicum.vercel.app">https://zebra-techdocs-practicum.vercel.app</a>.
  </div>
</body>
</html>"""


def build_upgraded_findings_section() -> str:
    return (
        '<section id="findings" aria-labelledby="findings-title">'
        '<header class="findings-header">'
        '<p class="eyebrow-tag">Independent Documentation Study · Zebra Mobile Computing Software · December 7, 2026</p>'
        '<h1 id="findings-title">Make the docs clearer. Answer from what already exists.</h1>'
        '<p class="hero-lead">A decision brief for documentation and developer support. Fix contradictions in existing guides; answer questions from reliable, version-specific sources when the answer is already available.</p>'
        '<div class="hero-actions">'
        '<a class="btn-primary download" href="https://github.com/1235357/zebra-public-site-archive/blob/main/Zebra_Client_Decision_Brief.pdf">Read customer decision brief (2-page PDF)</a><details class="archive-downloads"><summary>Research files &amp; data</summary><div class="archive-links"><a class="btn-secondary" href="/document-reader/Zebra_Final_Findings_20261207.pdf" download>Dec 7 report snapshot</a>'
        '<a class="btn-secondary" href="/document-reader/zebra-cases.xlsx" download="public-table-20261120-r62.xlsx">Case Review Workbook (.xlsx)</a>'
        '<a class="btn-secondary" href="/document-reader/zebra-cases.csv" download="public-table-20261120-r62.csv">Case Review Table (.csv)</a></div></details>'
        '</div>'
        '<nav id="portal-tabs" class="portal-tabs" aria-label="Report sections">'
        '<a class="portal-tab is-active" data-portal-tab="findings" href="#findings" aria-current="page"><span class="tab-num">1</span>Customer Findings</a>'
        '<a class="portal-tab" data-portal-tab="fixes" href="#live-techdocs-audit"><span class="tab-num">2</span>Document Review </a>'
        '<a class="portal-tab" data-portal-tab="cases" href="#cases"><span class="tab-num">3</span>Case Evidence (54 + 3)</a>'
        '<a class="portal-tab" data-portal-tab="tool" href="#agent-progress"><span class="tab-num">4</span>Guided Example &amp; Extension</a>'
        '</nav>'
        '</header>'

        # ================= TAB 1: EXECUTIVE REPORT & WRITER PLAYBOOK =================
        '<div id="tab-panel-findings" class="portal-panel">'
        '<div class="bottom-line-box" id="decision">'
        '<p class="box-kicker">What Zebra can do next</p>'
        '<p><strong>Start with documentation consistency, then pilot cited support replies.</strong> These are two different goals, with different measures of success.</p>'
        '<ol class="clean-steps">'
        '<li><strong>Fix the words.</strong> Start with StageNow Target URI and DataWedge Scanner Status. Their current text contradicts the purpose of the field. <a href="#live-techdocs-audit">Inspect the sources.</a></li><li><strong>Check the examples.</strong> Ask engineering to reconcile conflicting return keys and types, then reuse the check on related templates.</li>'
        '<li><strong>Trial cited support replies.</strong> When existing version-specific documentation is enough, draft a reply. When facts are missing, ask for them. Review every draft before use.</li>'
        '</ol>'
        '</div>'

        '<details class="research-detail"><summary>Review scope and numbers</summary><div class="metrics kpi-hero" aria-label="Study summary numbers">'
        '<div class="metric"><p class="number">54 Cases</p><p>Public Zebra forum review cases; not a representative defect-rate sample</p></div>'
        '<div class="metric"><p class="number">4 Writer Checks</p><p>Candidate pre-publication checks; effectiveness not measured</p></div>'
        '<div class="metric"><p class="number">9 Live Findings</p><p>Nine candidate audit entries from the earlier review; representative live checks documented in the brief</p></div>'
        '<div class="metric"><p class="number">14 / 54 Retain</p><p>Provisional keep-existing-guidance decisions; recheck version applicability</p></div>'
        '</div></details>'

        '<section aria-labelledby="outcomes-heading" class="report-block">'
        '<h2 id="outcomes-heading">Two complementary ways to help developers get unstuck</h2>'
        '<div class="grid two-up">'
        '<article class="card outcome-card">'
        '<p class="card-tag">Outcome 1 · Improve Docs Before Questions Arise</p>'
        '<h3>Focus writer time on recurring template patterns, not isolated one-off threads</h3>'
        '<p>The 54-case register contains 31 candidate editorial actions, not 31 proven recurring defects. Inspect related templates and confirm product behavior before applying changes.</p>'
        '</article>'
        '<article class="card outcome-card">'
        '<p class="card-tag">Outcome 2 · Answer Questions Faster From Today\'s Docs</p>'
        '<h3>Use doc-cited AI replies when the answer is already in TechDocs</h3>'
        '<p>The register records <strong>14 provisional retain</strong> and <strong>8 more-evidence</strong> decisions. A cited support draft may help; the answer still needs version and runtime checks.</p>'
        '</article>'
        '</div>'
        '</section>'

        '<details class="research-detail"><summary>How we reached these recommendations</summary><p><strong>What we compared:</strong> Editing one page per forum question is straightforward, but it can turn one-off requests into unnecessary documentation changes. A cited answer can help when information already exists, but cannot fill an evidence gap. Our review therefore separates these decisions and looks for repeated documentation conditions across cases.</p><ol class="clean-steps"><li>Start with public developer questions and identify the relevant product and version.</li><li>Compare the question with the official guide. Check whether the answer is available, the wording conflicts, or needed facts are missing.</li><li>Compare cases and counterexamples before suggesting a writer check. Preserve the source and edition so a reviewer can verify the result.</li></ol><p>This is a qualitative review, not a controlled comparison of model accuracy or support-volume reduction. <a href="/document-reader/methods.html">Read the evidence methodology</a> or <a href="#cases">inspect the case register</a>.</p></details>'
        '<section aria-labelledby="playbook-heading" class="report-block"><details id="patterns" class="research-detail"><summary>Four candidate writer checks with evidence and counterexamples</summary>'
        '<h2 id="playbook-heading">Four reusable pre-release checks for technical writers</h2>'
        '<p class="section-intro">These four candidate checks combine document observations and case review examples. Review edition applicability and confirm outcomes before adopting them across templates.</p>'

        # CHECK 1
        '<article class="playbook-card">'
        '<div class="playbook-head"><span class="check-pill">Writer Check 1 · Highest Impact</span><h3>Make descriptions, parameter tables, and code samples agree on the same page</h3></div>'
        '<p>Developers (and AI coding tools) copy key names and data types straight from parameter tables or code blocks. When a table and code sample disagree, developers may choose the wrong key or type. Confirm the actual behavior before stating a runtime effect.</p>'
        '<div class="example-pair">'
        '<div class="example-box is-problem">'
        '<p class="ex-label">Evidence to review</p>'
        '<p><strong>DataWedge 15.0 · Get Config:</strong> On the <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/">live Get Config page</a>, the Return Values spec tells developers to read extra <code>"com.symbol.datawedge.api.GET_CONFIG_RESULT"</code>, while the Java receiver code right below checks <code>"com.symbol.datawedge.api.RESULT_GET_CONFIG"</code> (words reversed). The same prose/example disagreement is visible in <a href="https://techdocs.zebra.com/datawedge/7-2/guide/api/getconfig/">7.2</a> and <a href="https://techdocs.zebra.com/datawedge/8-0/guide/api/getconfig/">8.0</a>. This suggests a lasting template issue, not three independent developer failures; engineering must verify the actual return key for each supported release.</p>'
        '<p><strong>StageNow 5.4–5.14 · File Manager:</strong> Even in current <a href="https://techdocs.zebra.com/stagenow/5-14/csp/file/">StageNow 5.14 File Manager</a> (<a href="/document-reader/stagenow-filemgr54/index.html#target-uri">side-by-side edit preview</a>), <code>Target URI</code> (remote upload destination) states verbatim: <em>"String containing the URI of the source file"</em>.</p>'
        '</div>'
        '<div class="example-box is-keep">'
        '<p class="ex-label">When NOT to Edit (Already Clear)</p>'
        '<p><strong>DataWedge 15.0 · Get Active Profile:</strong> The <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getactiveprofile/">live page</a> agrees on the result key and String type. <strong>Keep the key guidance, not necessarily the entire example.</strong> The example checks the received intent but reads extras through the Activity intent; <a href="https://developer.android.com/reference/android/app/Activity#getIntent()">Android distinguishes the Activity intent</a> from the broadcast. Ask engineering to verify the example; no device test is claimed.</p>'
        '<p class="writer-do"><strong>10-Second Release Check:</strong> Compare every parameter key, option description, and return type in the table against the runnable code sample—and confirm actual product behavior with engineering whenever they disagree.</p>'
        '</div>'
        '</div>'
        '</article>'

        # CHECK 2
        '<article class="playbook-card">'
        '<div class="playbook-head"><span class="check-pill">Writer Check 2 · Navigation &amp; Setup</span><h3>Link mandatory setup steps right next to the code snippet developers copy</h3></div>'
        '<p>A developer may arrive directly at a method or tutorial rather than starting with the setup guide. Put the relevant prerequisite or troubleshooting link where the decision is made.</p>'
        '<div class="example-pair">'
        '<div class="example-box is-problem">'
        '<p class="ex-label">Evidence to review</p>'
        '<p><strong>DataWedge 15.0 · Get Profiles List:</strong> A forum developer reported receiving zero response from <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getprofileslist/">Get Profiles List</a> (<a href="/document-reader/dw15-profiles-list/index.html#profiles-list-result-receiver">side-by-side edit preview</a>). The page shows <code>onReceive()</code>, while registering the receiver for <code>RESULT_ACTION</code> + <code>CATEGORY_DEFAULT</code> is only explained on the separate <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/overview/">APIs Overview page</a>.</p>'
        '<p><strong>Historical EMDK 4.0 / 4.2 setup:</strong> Two distinct forum topics report build trouble when <a href="https://developer.zebra.com/thread/31553">importing a tutorial</a> and <a href="https://developer.zebra.com/content/emdk-integration-android-studio-212">creating a project</a>. The <a href="https://techdocs.zebra.com/emdk-for-android/4-0/tutorial/tutmxclock/#creating-the-project">4.0 tutorial</a> links creation instructions, while the <a href="https://techdocs.zebra.com/emdk-for-android/4-2/tutorial/tutcreateprojectandroidstudio/#enable-the-emdk-for-android-in-your-project">4.2 creation guide</a> explicitly documents the dependency method. Distinguish creating from importing; cross-link the appropriate edition setup at the build step. This is a historical writer-check candidate, not a reproduced current defect.</p>'
        '</div>'
        '<div class="example-box is-keep">'
        '<p class="ex-label">When NOT to Edit (Already Clear)</p>'
        '<p><strong>Enterprise Home Screen 2.8 · Removing a Web Link:</strong> For the EHS 2.8 edition (the forum opening post does not establish the installed edition), <a href="https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval">EHS 2.8 Advanced Settings</a> (<a href="/document-reader/ehs28-revised.html#linkremoval">case review</a>) describes the XML procedure in one section. <strong>Provisionally retain the guidance if the installed edition matches.</strong></p>'
        '<p class="writer-do"><strong>10-Second Release Check:</strong> Add one short <em>"Before running this code"</em> line at the relevant step. Link the same-version setup, and distinguish new projects from imported samples.</p>'
        '</div>'
        '</div>'
        '</article>'

        # CHECK 3
        '<article class="playbook-card">'
        '<div class="playbook-head"><span class="check-pill">Writer Check 3 · Scope &amp; Versions</span><h3>State version, patch build, package number, and hardware limits at the point of use</h3></div>'
        '<p>Zebra software documentation spans doc editions (<code>9.0</code>), independent NuGet/SDK package numbers (<code>8.0.0.9</code>), minor maintenance patches (<code>15.0.14</code>), and hardware-specific capabilities.</p>'
        '<div class="example-pair">'
        '<div class="example-box is-problem">'
        '<p class="ex-label">Evidence to review</p>'
        '<p><strong>EMDK for Xamarin 9.0 · NuGet Setup:</strong> A .NET/MAUI developer reading <a href="https://techdocs.zebra.com/emdk-for-xamarin/9-0/guide/nuget/">EMDK for Xamarin 9.0 Setup</a> (<a href="/document-reader/emdk-setup9/index.html#package-version">side-by-side edit preview</a>) looked for a <code>9.x</code> NuGet package when the valid package version was <code>8.0.0.9</code>.</p>'
        '<p><strong>DataWedge 15.0.14 &amp; TC21 Notify:</strong> <code>Export Config</code> was absent in initial <code>15.0</code> and restored in <code>15.0.14</code>. On <a href="/#doc=notify-latest">DataWedge Notify</a>, a TC21 developer reported difficulty using the sample and asked about handheld beeps. The documented <code>Notify</code> scope is connected Bluetooth scanners (<code>DS3678</code>, <code>RS5100</code>, <code>RS6000</code>, <code>RS6100</code>), not the host mobile computer.</p>'
        '</div>'
        '<div class="example-box is-keep">'
        '<p class="ex-label">When NOT to Edit (Already Clear)</p>'
        '<p><strong>DataWedge 8.1 · Licensing:</strong> <a href="/document-reader/dw81-licensing/index.html#license-and-build-specific-menu">DataWedge Licensing</a> already states clearly which Professional-series features require a Mobility DNA Enterprise license. <strong>Keep unchanged.</strong></p>'
        '<p class="writer-do"><strong>10-Second Release Check:</strong> State doc edition, NuGet/package version, minimum patch build, and hardware limits in an explicit <em>"Applies to"</em> note—and check that the page\'s top version banner matches its URL.</p>'
        '</div>'
        '</div>'
        '</article>'

        # CHECK 4
        '<article class="playbook-card">'
        '<div class="playbook-head"><span class="check-pill">Writer Check 4 · State &amp; Diagnostics</span><h3>Separate "command sent" from "change actually took effect" (show one way to verify)</h3></div>'
        '<p>A call to <code>sendBroadcast()</code> without an immediate exception does not establish that DataWedge applied a command. A completed StageNow operation likewise does not establish the intended device state without an appropriate verification step.</p>'
        '<div class="example-pair">'
        '<div class="example-box is-problem">'
        '<p class="ex-label">Evidence to review</p>'
        '<p><strong>DataWedge 15.0 · Notify:</strong> The <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/notify/#resultcodes">Result Codes</a> section specifies <code>SEND_RESULT</code> and <code>COMMAND_IDENTIFIER</code>, but its own example does not request them. The <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/resultinfo/#generateandreceiveresultcodes">general result-code guide</a> explains the receiver and default. Cross-link it and confirm the applicable Notify mode with engineering. The sample alone does not demonstrate a result callback or actual device failure. <a href="/#doc=notify-latest&amp;section=examplecode">Review the proposed wording.</a></p>'
        '<p><strong>StageNow 5.11 · Wi-Fi Proxy Scope:</strong> Staging completion alone does not tell developers where on-device to verify whether proxy settings applied to the intended network scope (<a href="/document-reader/stagenow-wifi511/index.html#proxy-scope-verification">side-by-side edit preview</a>).</p>'
        '</div>'
        '<div class="example-box is-keep">'
        '<p class="ex-label">When NOT to Edit (Already Clear)</p>'
        '<p><strong>DataWedge 7.3 · Scanner Input Plug-in:</strong> <a href="https://techdocs.zebra.com/datawedge/7-3/guide/api/scannerinputplugin/">Scanner Input Plug-in</a> (<a href="/document-reader/dw73-suspend/index.html#suspend-result-vs-status">case review</a>) already explains both command result codes and <code>SCANNER_STATUS</code> notifications for <code>SUSPEND_PLUGIN</code> / <code>RESUME_PLUGIN</code>. <strong>Keep unchanged.</strong></p>'
        '<p class="writer-do"><strong>10-Second Release Check:</strong> Include one concrete verification signal per task (such as reading <code>RESULT_INFO</code>, checking <code>GET_CONFIG</code>, or inspecting the target device status screen).</p>'
        '</div>'
        '</div>'
        '</article>'
        '</details></section>'

        '<section aria-labelledby="outcome2-proof-heading" class="report-block"><details class="research-detail"><summary>Two worked support examples: answer or ask for facts</summary>'
        '<h2 id="outcome2-proof-heading">How Outcome 2 (doc-cited forum replies) works on real posts—zero doc edits</h2>'
        '<p class="section-intro">The register records 14 provisional retain decisions and 8 cases needing additional facts. First check applicability; avoid speculative edits. Here is how doc-cited reply drafting handles two real forum questions from our study:</p>'
        '<div class="example-pair">'
        '<div class="example-box is-keep">'
        '<p class="ex-label">Real Example A · Answer Already in TechDocs (14 / 54 Bucket)</p>'
        '<p><strong>Developer Forum Question:</strong> <em>"How do I remove the default Zebra web link icon from Enterprise Home Screen User Mode?"</em> (<a href="/document-reader/ehs28-revised.html#linkremoval">case review</a>)</p>'
        '<p><strong>Doc-Cited Draft Reply:</strong> Links directly to <a href="https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval">EHS 2.8 Advanced Settings (#linkremoval)</a> and cites the selected link tag within the <code>&lt;applications&gt;</code> node in <code>enterprisehomescreen.xml</code> that removes default User Mode shortcuts.</p>'
        '<p class="writer-do"><strong>Editorial Decision:</strong> <strong>Leave TechDocs unchanged</strong> — the EHS 2.8 guide provides the procedure; confirm the installed edition.</p>'
        '</div>'
        '<div class="example-box is-problem">'
        '<p class="ex-label">Real Example B · Missing Runtime Facts — Triage First (8 / 54 Bucket)</p>'
        '<p><strong>Developer Forum Question:</strong> <em>"TC21 Android 10 OEMinfo returns serial/build, why can\'t my app read Wi-Fi MAC?"</em> (<a href="/#doc=oeminfo-complete">case review</a>)</p>'
        '<p><strong>Triage Draft Reply:</strong> Confirms from <a href="https://techdocs.zebra.com/oeminfo/consume/">OEMinfo Consume Data</a> that the poster\'s snippet grants both service URIs, and asks for the missing retrieval helper code, cursor query result, and installed OEMinfo/LifeGuard build instead of guessing.</p>'
        '<p class="writer-do"><strong>Editorial Decision:</strong> <strong>Hold — do not edit TechDocs</strong> without runtime query evidence.</p>'
        '</div>'
        '</div>'
        '</details></section>'

        '<section aria-labelledby="breakdown-heading" class="report-block"><details id="scope" class="research-detail"><summary>Full editorial decision breakdown (54 forum cases)</summary>'
        '<h2 id="breakdown-heading">How all 54 reviewed public forum questions broke down</h2>'
        '<div class="metrics" aria-label="54-case review breakdown">'
        '<div class="metric"><p class="number">31</p><p>Editorial candidates (3 priority quick wins + 28 candidates)</p></div>'
        '<div class="metric"><p class="number">14</p><p>Provisional retain — confirm applicable edition</p></div>'
        '<div class="metric"><p class="number">8</p><p>Need runtime facts, logs, or engineering check first</p></div>'
        '<div class="metric"><p class="number">1</p><p>Internal draft-action note correction (<code>ZF-87cd0654309e19d4</code>)</p></div>'
        '</div>'
        '<p class="muted-note"><strong>How to read the 57-row Case Catalogue (Tab 3 &amp; Excel/CSV):</strong> The catalogue contains all <strong>54</strong> public <code>developer.zebra.com</code> opening posts above plus <strong>3</strong> clearly labeled historical Stack Overflow references (excluded from Zebra forum counts). On the 14 <em>"Retain existing guidance; defer edit"</em> rows, earlier student prototype drafts remain viewable under <em>"Historical draft"</em> strictly for audit transparency—our recommendation for those 14 pages is <strong>no documentation edit</strong>. Public forum IDs are not internal Zebra SPR tickets, and no measured ticket reduction or device-tested fix is claimed.</p>'
        '</details>'
        '<div class="next-tab-bar">'
        '<a class="btn-primary" href="#live-techdocs-audit">Review document evidence →</a>'
        '<a class="btn-secondary" href="#cases">Browse Case Catalogue &amp; Side-by-Side Diffs (54 + 3)</a>'
        '</div>'
        '</section>'
        '</div>'

        # ================= TAB 2: 9 QUICK-WIN LIVE FINDINGS =================
        '<div id="tab-panel-fixes" class="portal-panel" hidden>'
        '<section id="live-techdocs-audit" aria-labelledby="live-audit-title" class="report-block">'
        '<p class="eyebrow-tag">Verified Directly on Live techdocs.zebra.com · December 7, 2026</p>'
        '<h2 id="live-audit-title">Nine live TechDocs findings ready for quick review today</h2>'
        '<p class="section-intro">Every item below quotes the <strong>exact text currently live on <code>techdocs.zebra.com</code></strong>. Items <strong>1–8</strong> are confirmed live in <strong>current latest releases</strong> today; Item <strong>9</strong> covers active cross-link pinning and search-indexed legacy banner hygiene. Where a table disagrees with sample code, confirm actual product behavior with engineering once—fixing the shared page template updates inherited versions together.</p>'

        '<div class="fix-list" role="list">'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-wording">1 · Active Latest Release</span><h3>StageNow 5.4–5.14 &amp; MX File Manager (<code>Target URI</code>)</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/stagenow/5-14/csp/file/">Live StageNow 5.14 ↗</a> · <a href="https://techdocs.zebra.com/mx/filemgr/">Live MX FileMgr ↗</a> · <a href="/document-reader/stagenow-filemgr54/index.html#target-uri">Side-by-side edit preview</a></p></div>'
        '<div class="fix-body"><p><strong>What the live pages say today:</strong> Confirmed still live in current <code>StageNow 5.14</code> and <code>mx/filemgr/</code> (as well as <code>5.4</code>): for uploading a file to a remote server, the parameter is named <code>Target URI</code>, yet its input rule states verbatim: <code>"String containing the URI of the source file"</code>.</p>'
        '<p><strong>Recommended action:</strong> Confirm accepted remote upload URI syntax with engineering and update the rule text so <code>Target URI</code> describes the remote destination.</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-wording">2 · Active Latest Release</span><h3>Enterprise Browser 3.3–Latest · Feature Demo (<code>Barcode Scanning</code>)</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/enterprise-browser/latest/guide/featuredemo/#barcodescanning">Live EB Latest ↗</a> · <a href="https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/#barcodescanning">Live EB 3.3 ↗</a> · <a href="/document-reader/eb33-featuredemo/index.html#enable-versus-start">Side-by-side edit preview</a></p></div>'
        '<div class="fix-body"><p><strong>What the live pages say today:</strong> Confirmed still live in <code>enterprise-browser/latest/</code>: the controls list says <code>Enable</code> enables the hardware scan button and <code>Start</code> activates soft-trigger scanning—yet Test Step 4 says: <em>"After selecting a scanner, click Enable. This will start the chosen scanner on the device"</em> right before Step 5: <em>"Press start and try scanning"</em>. (The <code>3.3</code> page also links out to legacy <code>datawedge/5-0</code>.)</p>'
        '<p><strong>Recommended action:</strong> Clarify Step 4 (hardware trigger ready) vs. Step 5 (soft trigger) on active branches, and pin the DataWedge link to a supported edition.</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-wording">3 · 50 Active Live Pages</span><h3>Enterprise Browser Latest · ButtonBar1–ButtonBar50 Syntax</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/enterprise-browser/latest/api/re2x/buttonbar/buttonbar1/#syntax">Live ButtonBar1 ↗</a> · <a href="/document-reader/project-shift.html">50-Module Template Study</a> · <a href="/document-reader/eb17-buttonbar/index.html#buttonbar1-javascript-case">Side-by-side edit preview</a></p></div>'
        '<div class="fix-body"><p><strong>What the live pages say today:</strong> Confirmed still live across all 50 numbered module pages (<code>buttonbar1</code> through <code>buttonbar50</code> on <code>enterprise-browser/latest/</code>): every syntax block displays uppercase <code>ButtonBar1.method()</code> while JavaScript requires lowercase <code>buttonBar1</code>.</p>'
        '<p><strong>Recommended action:</strong> Update casing once in the shared ButtonBar generator template so all 50 generated API pages are corrected together.</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-contract">4 · Table vs. Code Key</span><h3>DataWedge 15.0 (and 7.3–15.0) · Get Config</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/">Open live TechDocs page ↗</a></p></div>'
        '<div class="fix-body"><p><strong>What the live page says today:</strong> Under Return Values, the spec defines <code>EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"</code>, whereas the BroadcastReceiver sample code on the very same page checks <code>intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")</code>.</p>'
        '<p><strong>Recommended action:</strong> Confirm the actual runtime extra string with DataWedge engineering and align Return Values + sample code across the shared page template (7.3–15.0).</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-contract">5 · Copied Return Sentence</span><h3>DataWedge 15.0 · Get Scanner Status</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/#returnvalues">Open live TechDocs page ↗</a></p></div>'
        '<div class="fix-body"><p><strong>What the live page says today:</strong> The overview describes returning default scanner status, yet Return Values opens with: <code>"Returns a String of the name of the active DataWedge Profile"</code> right above <code>EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"</code> (<code>WAITING</code>, <code>SCANNING</code>, etc.). (See also <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/setignoredisabledprofiles/#returnvalues">Set Ignore Disabled Profiles</a> for a related active-profile return phrasing check.)</p>'
        '<p><strong>Recommended action:</strong> Replace the copied active-profile sentence under Return Values with scanner-status wording.</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-contract">6 · Conflicting Return Type</span><h3>DataWedge 15.0 (and 8.0–15.0) · Get DataWedge Status</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getdatawedgestatus/">Open live TechDocs page ↗</a></p></div>'
        '<div class="fix-body"><p><strong>What the live page says today:</strong> Return Values prose states <em>"Returns the status of DataWedge as \'enabled\' or \'disabled\' as a string extra"</em> and the sample calls <code>intent.getStringExtra(...)</code>, yet the specification line right between them states <code>EXTRA TYPE: Bundle</code>.</p>'
        '<p><strong>Recommended action:</strong> Confirm runtime extra type (<code>String</code>) with engineering and update <code>EXTRA TYPE</code> across 8.0–15.0.</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-contract">7 · Container Type Mismatch</span><h3>DataWedge 15.0 (and 8.0–15.0) · Enumerate Scanners</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/">Open live TechDocs page ↗</a></p></div>'
        '<div class="fix-body"><p><strong>What the live page says today:</strong> Return Values prose says <em>"The list of scanners is returned as a string array"</em> and labels <code>SCANNER_INDEX [String]</code> and <code>SCANNER_CONNECTION_STATE [String]</code>, while the sample code reads an <code>ArrayList&lt;Bundle&gt;</code> calling <code>bunb.getInt("SCANNER_INDEX")</code> and <code>bunb.getBoolean("SCANNER_CONNECTION_STATE")</code>.</p>'
        '<p><strong>Recommended action:</strong> Confirm runtime container and bundle property types with engineering and reconcile Return Values prose.</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-contract">8 · Fields Omitted From Spec</span><h3>DataWedge 15.0 · Register for Notification &amp; Get Version Info</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/registerfornotification/">Register for Notification ↗</a> · <a href="https://techdocs.zebra.com/datawedge/15-0/guide/api/getversioninfo/">Get Version Info ↗</a></p></div>'
        '<div class="fix-body"><p><strong>What the live pages say today:</strong> In <code>Register for Notification</code> (6.7–15.0), the <code>PROFILE_SWITCH</code> code sample reads <code>b.getBoolean("PROFILE_ENABLED")</code>, which is absent from the Return Values list above it. In <code>Get Version Info</code>, the sample reads a conditional <code>SCANNER_FIRMWARE</code> array omitted from Return Values.</p>'
        '<p><strong>Recommended action:</strong> Confirm conditional return rules with engineering and list all fields read in official sample code.</p></div>'
        '</article>'

        '<article class="fix-item" role="listitem">'
        '<div class="fix-meta"><span class="badge-fix is-version">9 · Cross-Link &amp; Banner Hygiene</span><h3>Active EHS 8.0 Unpinned Link &amp; Search-Indexed Legacy Pages</h3>'
        '<p class="fix-links"><a href="https://techdocs.zebra.com/ehs/8-0/guide/about/">Live EHS 8.0 About ↗</a> · <a href="/document-reader/stagenow32-lki/index.html#keyboard-visibility-vs-picker">SN 3.2 UI Manager preview</a> · <a href="https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/">Archived EMDK 3.1 ↗</a></p></div>'
        '<div class="fix-body"><p><strong>What the live pages show today:</strong> Active <code>ehs/8-0/guide/about/</code> links to unpinned <code>emdk-for-android/latest</code>. Meanwhile, two retired pages that still surface in developer search carry copy/template leftovers: <a href="https://techdocs.zebra.com/stagenow/3-2/csp/ui/#virtual-keyboard-showhide">StageNow 3.2 UI Manager</a> (<code>Virtual Keyboard Show/Hide</code> says <em>"Shows/Hides the Gear icon in the Notifications panel"</em>—already fixed in <code>StageNow 5.14</code>) and <a href="https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/">EMDK for Android 3.1 Setup &amp; Tutorial</a> (top banner displays <code>EMDK For Android 2.3</code>).</p>'
        '<p><strong>Recommended action:</strong> Pin cross-product links on active guides to explicit versions; for retired releases still indexed by search engines, add a lightweight archive/superseded banner (and check header banners when cloning new release templates) rather than rewriting legacy docs.</p></div>'
        '</article>'

        '</div>'
        '<div class="next-tab-bar">'
        '<a class="btn-primary" href="#cases">Explore Case Catalogue &amp; Side-by-Side Diffs (54 + 3) →</a>'
        '<a class="btn-secondary" href="#findings">← Back to Executive Report &amp; 4 Writer Checks</a>'
        '</div>'
        '</section>'
        '</div>'

        # ================= TAB 4: OPTIONAL BROWSER TOOL, COST & DEMO =================
        '<div id="tab-panel-tool" class="portal-panel" hidden>'
        '<section id="agent-progress" aria-labelledby="agent-progress-title" class="report-block">'
        '<p class="eyebrow-tag">Optional pilot · Chrome Web Store review pending</p>'
        '<h2 id="agent-progress-title">Optional Chrome extension for future forum reviews &amp; draft replies</h2>'
        '<p class="section-intro"><strong>Try three real public Zebra cases interactively below — no install or live AI key required.</strong> Step through each case, compare quotes, and copy ready-to-use drafts, or <a href="#case-review-title">browse the 57 reviewed entries</a>.</p>'
        '<div class="bottom-line-box">'
        '<p class="box-kicker">Try the review in three steps</p>'
        '<ol class="clean-steps">'
        '<li><strong>Read the question.</strong> A developer wants to upload a log file from a device to a computer. Is an IP address enough for Target URI? Where does the destination folder go? <a href="https://developer.zebra.com/content/using-stagenow-filemgr-copytransfer-device-computer">Open the original forum question.</a> <small class="zux-inline-caveat"><strong>Before copying the example:</strong> The reply shows a download address. The author did not test it for uploads.</small></li>'
        '<li><strong>Check the document.</strong> For uploads, the Target URI rule calls the destination a source.<span role="img" aria-label="Upload from the device file to the remote server. Target URI identifies the destination." class="zux-direction-box"><span>Device file<br><strong>Source</strong></span><span aria-hidden="true" class="zux-direction-arrow">→</span><span>Remote server<br><strong>Target URI</strong></span></span> <a href="/document-reader/stagenow-filemgr54/index.html#target-uri">Inspect the proposed edit (StageNow 5.4).</a> This edit clarifies the upload direction. It leaves the address format and folder placement unresolved.</li>'
        '<li><strong>Review the decision.</strong> StageNow File Manager: priority documentation correction candidate, approval pending. The current <a href="https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri">5.14 Target URI section</a> describes an upload destination but calls it a source-file URI. <a href="/document-reader/stagenow-filemgr54/index.html#target-uri">Compare the original and proposed wording for StageNow 5.4</a>. Confirm the upload syntax for your version with engineering. No device behavior is verified. <a href="/document-reader/zebra-cases.xlsx" download>Optional: download all case evidence (.xlsx)</a>.</li>'
        '</ol>'
        '<p><strong>Try a new review locally in Chrome or Firefox:</strong> <code>Zebra TechDocs Assistant v0.65.0</code> runs completely in your browser with no server or database. Styled in calm editorial paper (<strong>Sunlit Paper 2.0</strong>, <strong>Forest Ink</strong>, and optional <strong>Midnight Ink</strong>), it opens from the toolbar popup to explore a built-in 6-case Zebra example, run a zero-key Quick Guide Check on any open TechDocs page, or preview a recorded multi-agent team audit with an interactive Knowledge Map. It groups recurring cross-case patterns across independent questions, surfaces developer-vs-official vocabulary mismatches, tags suggested diffs by edit priority (Blocking / Clarity / No Change) with a consolidated Markdown patch bundle export, separates timed-out retries from missing device info, and prints a real 2-page PDF Executive Brief. Connect a personal Google Gemini or OpenAI API key in Settings only when analyzing new public forum posts; every draft reply and suggested edit requires human review before use. Chrome Web Store review is pending and external customer deployment is not yet verified.</p>'
        '</div>'

        '<h3 class="subhead-clean">Answers to Zebra\'s practical cost, privacy &amp; maintenance questions</h3>'
        '<div class="cost-grid" role="list">'
        '<div class="cost-row audit-head" aria-hidden="true"><span>Practical Question</span><span>How It Is Built</span><span>What It Means for Zebra</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>Do we need a database or server?</strong></span><span>Local browser storage for the review workspace</span><span>No dedicated database or application server is designed for the pilot. Distribution, support, model usage and review still have costs.</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>What AI model &amp; data does it use, and what does it cost?</strong></span><span>Connects over HTTPS with Zebra\'s own <strong>Google Gemini</strong> or <strong>OpenAI</strong> API key (optional, customer-authorized)</span><span>Model charges depend on provider, token usage and configuration; the earlier estimate is not measured production cost. Pilot only on approved public forum and TechDocs content.</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>How does it avoid inventing unnecessary doc edits?</strong></span><span>Designed to retrieve version-specific TechDocs, check cited excerpts, and flag missing facts</span><span>Review the cited page and version before using a reply or accepting a proposed edit.</span></div>'
        '<div class="cost-row" role="listitem"><span><strong>How much maintenance is involved, and how can we pilot it?</strong></span><span>Plain browser-standard JavaScript with <strong>zero third-party runtime packages</strong>; exports <strong>HTML</strong>, Excel (<code>.xlsx</code>), CSV, Markdown, and <strong>JSON</strong> directly</span><span>Maintenance includes site changes, provider changes, version coverage and review quality. Store publication and end-to-end acceptance are pending; the historical demo below is not an installation link.</span></div>'
        '</div>'

        '<details class="research-detail">'
        '<summary>Extension workspace previews (Zebra TechDocs Assistant v0.65.0)</summary>'
        '<div class="gallery-grid">'
        '<figure class="shot-card"><a href="/document-reader/harness-console-topology.png" target="_blank" rel="noopener" class="zux-shot-link"><img src="/document-reader/harness-console-topology.png" alt="Zebra TechDocs Assistant v0.65.0 Knowledge Map with Quick-Jump selector and inline before/after wording diff"><span class="zux-shot-cta">Open full-size Knowledge Map screenshot (new tab)</span></a><figcaption><strong>Knowledge Map &amp; inline wording diffs in Chrome &amp; Firefox:</strong> Opens straight into 6 verified Zebra examples on calm Sunlit Paper 2.0 (with Forest Ink &amp; Midnight Ink display options), Quick-Jump navigation, and side-by-side before/after wording comparisons directly inside the inspector.</figcaption></figure>'
        '<figure class="shot-card"><a href="/document-reader/harness-analytics-outcome-b.png" target="_blank" rel="noopener" class="zux-shot-link"><img src="/document-reader/harness-analytics-outcome-b.png" alt="Zebra TechDocs Assistant v0.65.0 Report and Replies view showing recurring writing rules, vocabulary mismatches, Blocking/Clarity diffs, and exports"><span class="zux-shot-cta">Open full-size Report &amp; Replies screenshot (new tab)</span></a><figcaption><strong>Scannable Report &amp; Replies with real patterns, diffs &amp; 2-page PDF Brief:</strong> Review recurring writing rules, developer-vs-official vocabulary checks, Blocking/Clarity wording diffs, and cited replies side by side, then export a consolidated Markdown patch bundle, 14-column CSV/Excel, HTML, or a real 2-page print/PDF Executive Brief.</figcaption></figure>'
        '</div>'
        '</details>'

        '<section id="forge-demo" aria-labelledby="forge-demo-title" class="demo-box">'
        '<h3 id="forge-demo-title">56-second silent browser walkthrough &amp; project archives</h3>'
        '<p>Recorded on December 6 from an earlier browser prototype (56 seconds, silent). Walks through a real public forum post, the official TechDocs guide, a draft review, cross-case comparison, and an opened Excel workbook export (no live model call or client-approved edit is implied). The archived workbook records one provisional keep and eight unresolved cases, not nine verified fixes. Its historical campus-run fee statements do not estimate Zebra production cost.</p>'
        '<p class="demo-links">'
        '<a class="btn-secondary" href="https://github.com/1235357/zebra-public-site-archive/raw/refs/heads/main/FORGE_Actual_Browser_Demo_56s.mp4">Watch or download 56-second MP4</a>'
        '<a class="btn-secondary" href="/document-reader/prospective-harness-workbook.xlsx" download>Historical nine-case run (.xlsx)</a>'
        '<a class="btn-secondary" href="/document-reader/prospective-harness-matrix.csv" download>Historical nine-case matrix (.csv)</a>'
        '<a class="btn-secondary" href="/document-reader/privacy-policy.html">Extension Privacy Policy</a>'
        '</p>'
        '<p class="supporting"><strong>Additional reference archives:</strong> '
        '<a href="/document-reader/coverage-review.html">Forum post screening coverage</a> · '
        '<a href="/document-reader/methods.html">Evidence methodology</a> · '
        '<a href="/document-reader/project-shift.html">ButtonBar1 50-module template study</a> · '
        '<a href="https://github.com/1235357/zebra-public-site-archive">Public GitHub archive</a> · '
        '<a href="https://github.com/1235357/zebra-public-site-archive/blob/main/Zebra_TechDocs_Guide_FINAL_POSTER.pdf">Dec 4 academic poster (PDF)</a> · '
        '<a href="https://github.com/1235357/zebra-public-site-archive/blob/main/FORGE_Final_Slides_Preview.pdf">Dec 6 overview slides (PDF)</a> · '
        '<a href="/document-reader/Zebra_Integrated_Findings_20261130.pdf" download>Archived Nov 30 preliminary draft (PDF)</a>'
        '</p>'
        '</section>'
        '</section>'
        '</div>'
        '</section>'
    )


def append_new_css(css_path: pathlib.Path):
    css = css_path.read_text(encoding="utf-8")
    marker = "/* Final Dec 7 Client Delivery Portal enhancements */"
    if marker in css:
        css = css.split(marker)[0].rstrip() + "\n"
    addition = f"""
{marker}
:root{{background:#f8faf8;color:#1b2a22}}
.topbar{{background:#fff;border-bottom:1px solid #d5e0da;padding:10px clamp(16px,4vw,40px)}}
#case-table{{max-width:78rem;margin:0 auto;padding:clamp(.85rem,2vw,1.4rem) clamp(1rem,3vw,2.25rem) 3.5rem}}
#findings{{max-inline-size:none;padding:0;border-block-end:0}}
#findings .findings-header{{background:#fff;border:1px solid #d2dfd8;border-radius:.85rem;padding:clamp(1rem,2.2vw,1.55rem) clamp(1.15rem,2.6vw,1.85rem);box-shadow:0 2px 10px rgba(18,45,34,.04);border-block-end:1px solid #d2dfd8}}
#findings .eyebrow-tag{{font-size:.76rem;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#175943;margin:0 0 .4rem}}
#findings h1{{font-family:Georgia,"Source Serif 4",serif;font-size:clamp(1.7rem,3vw,2.35rem);line-height:1.14;letter-spacing:-.02em;max-inline-size:30ch;margin:0 0 .6rem;color:#10241b}}
#findings .hero-lead{{font-size:1rem;line-height:1.58;color:#33473d;max-inline-size:76ch;margin:0 0 .9rem}}
#findings .hero-actions,.next-tab-bar,.demo-links{{display:flex;flex-wrap:wrap;gap:.55rem;align-items:center}}
#findings .btn-primary{{display:inline-flex;align-items:center;justify-content:center;min-block-size:2.45rem;padding:.45rem 1.05rem;background:#164c3b;color:#fff;border:1px solid #164c3b;border-radius:.45rem;font-weight:650;font-size:.9rem;text-decoration:none}}
#findings .btn-primary:hover{{background:#0f382b}}
#findings .btn-secondary{{display:inline-flex;align-items:center;justify-content:center;min-block-size:2.45rem;padding:.45rem .9rem;background:#f4f8f5;color:#164c3b;border:1px solid #bfd0c7;border-radius:.45rem;font-weight:600;font-size:.88rem;text-decoration:none}}
#findings .btn-secondary:hover{{background:#e6f0eb}}
@media(max-width:640px){{#findings .hero-actions{{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}}#findings .hero-actions .btn-primary{{grid-column:1/-1}}#findings .hero-actions a{{width:100%;text-align:center}}}}
#findings .portal-tabs{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr));gap:.5rem;margin-top:1rem;padding-top:.9rem;border-top:1px solid #dce7e1;flex-direction:initial}}
#findings .portal-tab{{display:flex;align-items:center;gap:.5rem;padding:.6rem .85rem;background:#f6f9f7;border:1px solid #cddbd3;border-radius:.5rem;color:#2c4237;font-size:.88rem;font-weight:600;text-decoration:none;transition:background .15s,border-color .15s}}
#findings .portal-tab:hover{{background:#eaf2ee;border-color:#9ab5a7}}
#findings .portal-tab.is-active{{background:#164c3b;color:#fff;border-color:#164c3b;box-shadow:0 2px 6px rgba(22,76,59,.18)}}
#findings .tab-num{{display:inline-flex;align-items:center;justify-content:center;width:1.4rem;height:1.4rem;border-radius:99px;background:rgba(22,76,59,.12);color:#164c3b;font-size:.76rem;font-weight:700;flex:none}}
#findings .portal-tab.is-active .tab-num{{background:rgba(255,255,255,.22);color:#fff}}
#findings .tab-badge{{margin-left:auto;font-size:.68rem;padding:.1rem .42rem;border-radius:99px;background:#fef3c7;color:#92400e;font-weight:700}}
#findings .portal-tab.is-active .tab-badge{{background:#fde68a;color:#78350f}}
#findings .portal-panel{{padding-top:1.1rem}}
#findings .bottom-line-box{{background:#fff;border:1px solid #c7d9cf;border-left:5px solid #164c3b;border-radius:.6rem;padding:1.05rem 1.3rem;margin-bottom:1.1rem}}
#findings .box-kicker{{font-size:.76rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#164c3b;margin:0 0 .35rem}}
#findings .clean-steps{{margin:.5rem 0 0;padding-left:1.25rem}}
#findings .clean-steps li{{margin-bottom:.38rem;max-inline-size:78ch}}
#findings .kpi-hero{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr));gap:.85rem;margin-block:.9rem 1.5rem}}
#findings .metric{{background:#fff;border:1px solid #d2dfd8;border-top:3.5px solid #164c3b;border-radius:.55rem;padding:.95rem 1.05rem}}
#findings .metric .number{{font-size:1.6rem;font-weight:750;color:#123f30;line-height:1.2;margin-bottom:.22rem}}
#findings .metric p:last-child{{font-size:.87rem;line-height:1.44;color:#465a50}}
#findings .report-block{{margin-block:1.65rem}}
#findings .report-block h2,#case-table #cases .table-toolbar h2{{font-family:Georgia,"Source Serif 4",serif;font-size:clamp(1.38rem,2.3vw,1.8rem);color:#10241b;margin:0 0 .5rem}}
#findings .section-intro{{color:#3b4f45;font-size:.97rem;margin:0 0 1.05rem;max-inline-size:76ch}}
#findings .two-up{{grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:1rem}}
#findings .outcome-card{{background:#fff;border:1px solid #d2dfd8;border-radius:.65rem;padding:1.15rem 1.25rem}}
#findings .card-tag{{font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#175943;margin:0 0 .35rem}}
#findings .playbook-card{{background:#fff;border:1px solid #d2dfd8;border-radius:.7rem;padding:1.2rem 1.3rem;margin-bottom:1.05rem}}
#findings .playbook-head{{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem .75rem;margin-bottom:.5rem}}
#findings .playbook-head h3{{margin:0;font-size:1.12rem;color:#10241b}}
#findings .check-pill{{font-size:.74rem;font-weight:700;padding:.18rem .58rem;border-radius:99px;background:#e5f2ec;color:#134e3b}}
#findings .example-pair{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:.9rem;margin-top:.8rem}}
#findings .example-box{{border-radius:.5rem;padding:.88rem 1rem;font-size:.91rem;line-height:1.54}}
#findings .example-box p{{margin:0 0 .52rem;font-size:.91rem;line-height:1.54}}
#findings .example-box p:last-child{{margin-bottom:0}}
#findings .example-box.is-problem{{background:#fffaf5;border:1px solid #f0d8be;border-left:4px solid #c25e00}}
#findings .example-box.is-keep{{background:#f3faf6;border:1px solid #c6e2d2;border-left:4px solid #1b7a56}}
#findings .ex-label{{font-size:.74rem!important;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#7c3d00}}
#findings .example-box.is-keep .ex-label{{color:#135c40}}
#findings .writer-do{{padding-top:.48rem;border-top:1px dashed #b7d7c5;color:#153d2e}}
#findings .muted-note{{font-size:.89rem;color:#44574d;background:#fff;border:1px solid #d5e2db;border-radius:.5rem;padding:.8rem 1rem;margin-block:.85rem 1.15rem;max-inline-size:none}}
#findings .fix-list{{display:flex;flex-direction:column;gap:.85rem;margin-block:1rem 1.35rem}}
#findings .fix-item{{display:grid;grid-template-columns:minmax(14rem,1fr) 1.75fr;gap:1rem 1.35rem;background:#fff;border:1px solid #d2dfd8;border-radius:.65rem;padding:1.05rem 1.2rem;align-items:start}}
@media(max-width:820px){{#findings .fix-item{{grid-template-columns:1fr}}}}
#findings .fix-meta h3{{margin:.38rem 0 .32rem;font-size:1.02rem;color:#10241b}}
#findings .fix-links{{font-size:.83rem!important;margin:0}}
#findings .fix-body p{{margin:0 0 .5rem;font-size:.92rem;line-height:1.56;max-inline-size:none}}
#findings .fix-body p:last-child{{margin-bottom:0}}
#findings .badge-fix{{display:inline-block;font-size:.72rem;font-weight:700;padding:.16rem .52rem;border-radius:99px;text-transform:uppercase;letter-spacing:.04em}}
#findings .badge-fix.is-wording{{background:#fee2e2;color:#991b1b}}
#findings .badge-fix.is-contract{{background:#fef3c7;color:#92400e}}
#findings .badge-fix.is-version{{background:#e0f2fe;color:#075985}}
#findings .subhead-clean{{font-size:1.1rem;color:#143d2f;margin:1.3rem 0 .6rem}}
#findings .cost-grid{{margin-block:.7rem 1.2rem;border:1px solid #d2dfd8;border-radius:.6rem;background:#fff;overflow:hidden}}
#findings .cost-row{{display:grid;grid-template-columns:1.05fr 1.25fr 1.45fr;gap:.75rem 1rem;padding:.78rem 1rem;border-bottom:1px solid #e1ebe5;font-size:.89rem;line-height:1.5;align-items:start}}
#findings .audit-head{{background:#eaf3ee;color:#143d2f;font-weight:700;font-size:.82rem}}
#findings .cost-row:last-child{{border-bottom:0}}
@media(max-width:820px){{#findings .audit-head{{display:none}}#findings .cost-row{{grid-template-columns:1fr}}}}
#findings .gallery-grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:1rem;margin-block:.8rem 1.35rem}}
#findings .shot-card{{margin:0;background:#fff;border:1px solid #d2dfd8;border-radius:.65rem;overflow:hidden}}
#findings .shot-card img{{display:block;width:100%;height:auto;border-bottom:1px solid #d2dfd8}}
#findings .shot-card figcaption{{padding:.78rem 1rem;font-size:.87rem;line-height:1.5;color:#33473d}}
#findings .demo-box{{background:#fff;border:1px solid #d2dfd8;border-radius:.65rem;padding:1.15rem 1.3rem;margin-top:1.2rem}}
#findings .demo-box h3{{margin-top:0;font-size:1.08rem;color:#10241b}}
#cases{{background:#fff;border:1px solid #d2dfd8;border-radius:.8rem;padding:1.25rem 1.35rem;margin-top:1.15rem}}
#case-table #cases .table-scroll table{{min-inline-size:62rem;min-width:62rem;width:100%;font-size:.86rem}}
#case-table #cases .table-scroll th,#case-table #cases .table-scroll td{{padding:.58rem .65rem;min-width:0}}
@media print{{#findings .portal-tabs,.review-controls,.exports,.next-tab-bar{{display:none!important}}#findings .portal-panel,#cases{{display:block!important}}}}
"""
    addition += '\n\n/* Client-first editorial layout: original Swiss-inspired rules. */\n#findings{--paper:#faf9f7;--ink:#202324;--soft:#ecece9;--muted:#515759;--accent:#164ea4;color:var(--ink);font-family:Arial,Helvetica,sans-serif}\n#findings .findings-header{background:var(--paper);border:0;border-radius:0;box-shadow:none;padding:.95rem 0 .6rem;border-top:4px solid var(--ink)}\n#findings .eyebrow-tag,#findings .box-kicker,#findings .card-tag{color:var(--muted);font-size:.75rem;letter-spacing:.055em}\n#findings h1{font-family:Arial,Helvetica,sans-serif;font-weight:400;font-size:clamp(1.95rem,3.6vw,3.25rem);line-height:1.08;letter-spacing:-.03em;max-inline-size:24ch;color:var(--ink);margin-block:.35rem .55rem}\n#findings .hero-lead{color:var(--muted);max-inline-size:68ch;font-size:1rem;margin:0 0 .65rem}\n#findings .hero-actions{display:flex;gap:.9rem;align-items:baseline}\n#findings .btn-primary,#findings .portal-tab.is-active{background:var(--accent);border:1px solid var(--accent);color:#f9f9f7;border-radius:0;box-shadow:none}\n#findings .btn-secondary,#findings .portal-tab{background:transparent;border:0;border-radius:0;color:var(--accent);box-shadow:none}\n#findings .btn-primary:hover{background:#123b7c}\n#findings .portal-tab:not(.is-active):hover,#findings .btn-secondary:hover{background:var(--soft)}\n#findings .tab-num{background:transparent;border-radius:0;color:inherit}\n#findings .portal-tabs{grid-template-columns:repeat(4,minmax(0,1fr));gap:.3rem;border-top:1px solid #c7c9c6}\n#findings .portal-tab{font-size:.9rem;justify-content:flex-start;padding:.8rem .4rem}\n#findings .bottom-line-box{border:0;border-left:4px solid var(--accent);border-radius:0;background:var(--soft);padding:1rem 1.25rem;margin-block:.25rem 1.4rem}\n#findings .clean-steps li{margin:.32rem 0;line-height:1.55}\n#findings .report-block{margin-block:1.8rem}\n#findings .report-block h2{font-family:Arial,Helvetica,sans-serif;font-weight:400;color:var(--ink);font-size:clamp(1.5rem,2.4vw,2.25rem)}\n#findings .metric,#findings .outcome-card,#findings .playbook-card,#findings .example-box,#findings .fix-item,#findings .muted-note,#findings .cost-grid,#findings .demo-box,#findings .shot-card{background:var(--soft);border:0;border-radius:0;box-shadow:none}\n#findings .metric .number,#findings .playbook-head h3,#findings .fix-meta h3,#findings .writer-do{color:var(--ink)}\n#findings .check-pill,#findings .badge-fix,#findings .ex-label{border-radius:0;background:transparent;color:var(--accent)}\n#findings .example-box.is-problem,#findings .example-box.is-keep{background:var(--paper);border:0;border-left:3px solid #bfc4c7}\n#findings .example-box.is-keep .ex-label{color:var(--accent)}\n#findings .archive-downloads summary,#findings .research-detail summary{cursor:pointer;color:var(--accent);font-weight:600;line-height:1.45;padding:.65rem 0}\n#findings .archive-links{display:flex;flex-wrap:wrap;gap:.4rem}\n#findings .research-detail{border-bottom:1px solid #d4d6d3;padding-bottom:.4rem}\n#findings .research-detail[open]{padding-bottom:1rem}\n#findings a:focus-visible,#findings summary:focus-visible{outline:3px solid var(--accent);outline-offset:3px}\n@media(max-width:640px){#findings .portal-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}#findings .hero-actions{display:block}#findings .hero-actions .btn-primary{width:100%}#findings .archive-links{display:block}#findings .archive-links a{display:block}#findings .bottom-line-box{padding:1rem}#findings .portal-tab{min-height:44px}}\n'
    addition += (
        "\n/* Client positive-feedback interactive workbench & triage controls (CSP-safe) */\n"
        "@media(max-width:650px){#case-table #cases .table-scroll tr>th:first-child{inset-inline-start:auto!important;left:auto!important}}\n"
        ".zux-toast{position:fixed;top:4.1rem;right:1.25rem;z-index:90;max-width:min(24rem,calc(100vw - 2rem));padding:.58rem .95rem;background:#10241b;color:#f8faf8;border-left:4px solid #28a368;font:600 .84rem/1.38 Arial,Helvetica,sans-serif;box-shadow:0 8px 22px rgba(16,36,27,.22);opacity:0;transform:translateY(-6px);pointer-events:none;transition:opacity .16s ease,transform .16s ease}\n"
        ".zux-toast.is-visible{opacity:1;transform:translateY(0)}\n"
        "#findings .portal-tabs{position:sticky;top:0;z-index:20;background:var(--paper);padding-block:.55rem;border-bottom:1px solid #d4d8d5;margin-top:.85rem}\n"
        "#findings .portal-tab{padding:.62rem .65rem;line-height:1.25;white-space:nowrap}\n"
        "@media(max-width:960px){#findings .portal-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}#findings .portal-tab{white-space:normal}}\n"
        ".zux-tab-progress{margin-left:auto;padding:.12rem .42rem;font-size:.72rem;font-weight:700;background:rgba(22,78,164,.12);color:#164ea4}\n"
        "#findings .portal-tab.is-active .zux-tab-progress{background:rgba(255,255,255,.22);color:#fff}\n"
        ".zux-tab-progress.is-complete{background:#e7f5ee;color:#146c43}\n"
        "#findings .portal-tab.is-active .zux-tab-progress.is-complete{background:#d7f3e4;color:#0e5333}\n"
        ".zux-card-status-pill{display:inline-flex;align-items:center;margin-top:.55rem;padding:.18rem .55rem;font-size:.74rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase}\n"
        ".zux-card-status-pill.is-writer{background:#e7f5ee;color:#146c43;border:1px solid #8dc5a9}\n"
        ".zux-card-status-pill.is-eng{background:#fff4e5;color:#8a4b00;border:1px solid #e6b566}\n"
        ".zux-card-status-pill.is-defer{background:#eef1f4;color:#3d4952;border:1px solid #b8c2ca}\n"
        ".zux-cases-toolbar{background:#f7f9f8;border:1px solid #d2ddd7;padding:.75rem .95rem;margin:.75rem 0 .5rem}\n"
        ".zux-controls-compact{margin-block:.4rem .7rem}\n"
        ".zux-controls-slim{margin-block:.35rem .65rem}\n"
        ".zux-controls-slim label[for=\"review-group\"],.zux-controls-slim select#review-group{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}\n"
        ".zux-inline-tools{display:flex;flex-wrap:wrap;gap:.5rem;margin:.2rem 0 1rem;align-items:center}\n"
        "#cases tbody tr:hover td,#cases tbody tr:hover th{background:#edf4f0}\n"
        ".zux-draft-card{border:1px solid #ccd5d0;background:#fff;margin-bottom:.9rem}\n"
        ".zux-draft-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.5rem .8rem;background:#f3f5f4;border-bottom:1px solid #dce2de}\n"
        ".zux-draft-head .zux-wb-label{margin:0}\n"
        ".zux-draft-card .zux-draft-pre{margin:0;border:0}\n"
        "@keyframes zuxFadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}\n"
        ".zux-wb-panel{animation:zuxFadeIn .18s ease}\n"
        ".zux-role-lens{background:#fff;border:1px solid #cbd4cf;border-top:3px solid #202324;padding:1rem 1.25rem;margin-bottom:1.1rem}\n"
        ".zux-role-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem 1rem;padding-bottom:.7rem;margin-bottom:.75rem;border-bottom:1px solid #e2e6e3}\n"
        ".zux-role-kicker{font-size:.76rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#515759}\n"
        ".zux-role-pills{display:flex;flex-wrap:wrap;gap:.35rem}\n"
        ".zux-role-pill{min-height:2.2rem;padding:.3rem .8rem;background:#f4f5f3;color:#202324;border:1px solid #cbd2ce;border-radius:0;font-size:.84rem;font-weight:650;cursor:pointer}\n"
        ".zux-role-pill:hover{background:#e9eeec}\n"
        ".zux-role-pill.is-active{background:#202324;color:#fff;border-color:#202324}\n"
        ".zux-role-headline{display:block;font-size:1.05rem;color:#202324;margin-bottom:.3rem}\n"
        ".zux-role-summary{margin:0 0 .8rem;font-size:.92rem;line-height:1.55;color:#45524c;max-inline-size:74ch}\n"
        ".zux-role-actions{display:flex;flex-wrap:wrap;gap:.55rem;align-items:center}\n"
        ".zux-filter-eyebrow{font-size:.76rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#515759;align-self:center;margin-right:.2rem}\n"
        ".zux-product-row{padding-bottom:.35rem;border-bottom:1px dashed #d4dcd8}\n"
        ".zux-note-row{margin-top:.55rem}\n"
        ".zux-note-input{width:100%;max-width:100%;box-sizing:border-box;font:inherit;font-size:.84rem;padding:.42rem .6rem;border:1px solid #cfd8d3;background:#fff;color:#202324}\n"
        ".zux-note-input:focus{outline:2px solid #164ea4;outline-offset:1px;border-color:#164ea4}\n"
        ".zux-mode-switch{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45rem;margin-bottom:1.05rem;padding-bottom:.85rem;border-bottom:2px solid #e1e5e2}\n"
        "@media(max-width:700px){.zux-mode-switch{grid-template-columns:1fr}}\n"
        ".zux-mode-btn{min-height:2.75rem;padding:.55rem .9rem;text-align:left;background:#f4f5f3;color:#202324;border:1px solid #cbd2ce;border-radius:0;font-size:.9rem;font-weight:700;cursor:pointer}\n"
        ".zux-mode-btn:hover{background:#e9eeec}\n"
        ".zux-mode-btn.is-active{background:#164ea4;color:#fff;border-color:#164ea4}\n"
        ".zux-subtool-tabs{display:flex;flex-wrap:wrap;gap:.45rem;margin-bottom:.95rem}\n"
        ".zux-tool-intro{margin-bottom:.85rem}\n"
        ".zux-checker-grid,.zux-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.85rem;margin:.7rem 0 .85rem}\n"
        "@media(max-width:740px){.zux-checker-grid,.zux-form-grid{grid-template-columns:1fr}}\n"
        ".zux-field{display:flex;flex-direction:column;gap:.3rem;min-width:0}\n"
        ".zux-input,.zux-textarea{width:100%;max-width:100%;box-sizing:border-box;font:inherit;font-size:.88rem;padding:.5rem .65rem;border:1px solid #96a49d;border-radius:0;background:#fff;color:#202324}\n"
        ".zux-textarea{line-height:1.48;resize:vertical}\n"
        ".zux-textarea-code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.82rem}\n"
        ".zux-checker-results{margin-top:1rem;display:flex;flex-direction:column;gap:.55rem}\n"
        ".zux-check-summary{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem;padding:.7rem .9rem;border-left:4px solid #146c43;background:#eff8f3;font-size:.9rem;color:#145235}\n"
        ".zux-check-summary.has-flags{border-left-color:#b42318;background:#fff5f5;color:#7a1912}\n"
        ".zux-check-summary.has-warns{border-left-color:#d97706;background:#fffaf0;color:#7c4100}\n"
        ".zux-check-item{padding:.7rem .9rem;background:#faf9f7;border:1px solid #dce1de;border-left:4px solid #146c43}\n"
        ".zux-check-item.is-flag{border-left-color:#b42318;background:#fffafa}\n"
        ".zux-check-item.is-warn{border-left-color:#d97706;background:#fffdf7}\n"
        ".zux-check-item-head{display:flex;flex-wrap:wrap;align-items:center;gap:.45rem;margin-bottom:.25rem;font-size:.88rem;color:#202324}\n"
        ".zux-check-item p{margin:0;font-size:.86rem;line-height:1.5;color:#3d4a44}\n"
        ".zux-status-dot{display:inline-flex;align-items:center;padding:.12rem .42rem;font-size:.7rem;font-weight:800;letter-spacing:.05em}\n"
        ".zux-status-dot.is-flag{background:#fee2e2;color:#991b1b}\n"
        ".zux-status-dot.is-warn{background:#fef3c7;color:#92400e}\n"
        ".zux-status-dot.is-pass{background:#dcfce7;color:#166534}\n"
        ".zux-guardrail-row{display:flex;flex-wrap:wrap;gap:.4rem;margin:.75rem 0}\n"
        ".zux-guard-pill{display:inline-flex;align-items:center;padding:.22rem .6rem;font-size:.78rem;font-weight:650}\n"
        ".zux-guard-pill.is-ok{background:#e7f5ee;color:#146c43;border:1px solid #8dc5a9}\n"
        ".zux-guard-pill.is-warn{background:#fff4e5;color:#8a4b00;border:1px solid #e6b566}\n"
        ".zux-wb-top-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.45rem;margin-bottom:.95rem;padding-bottom:.8rem;border-bottom:2px solid #e1e5e2}\n"
        "@media(max-width:740px){.zux-wb-top-tabs{grid-template-columns:1fr}}\n"
        ".zux-util-btns{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center}\n"
        ".zux-mini-util,.zux-audio-btn{display:inline-flex;align-items:center;justify-content:center;min-height:2.1rem;padding:.28rem .68rem;background:#fff;color:#24313a;border:1px solid #b5c2bb;border-radius:0;font-size:.8rem;font-weight:600;cursor:pointer}\n"
        ".zux-mini-util:hover,.zux-audio-btn:hover{background:#eef3f1}\n"
        ".zux-mini-util.is-active{background:#ebf2fc;color:#164ea4;border-color:#164ea4}\n"
        ".zux-audio-btn{min-height:2.4rem;padding:.4rem .82rem;font-size:.85rem}\n"
        ".zux-mini-util.is-speaking,.zux-audio-btn.is-speaking{background:#10241b;color:#fff;border-color:#10241b}\n"
        ".zux-meta-audio{margin-left:auto}\n"
        ".zux-diagram-drawer{margin-top:.75rem;padding:.65rem;background:#fff;border:1px solid #cfd8d3}\n"
        ".zux-diagram-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:.5rem}\n"
        ".zux-diagram-head .zux-wb-label{margin:0}\n"
        ".zux-live-svg{display:block;width:100%;height:auto;max-width:100%}\n"
        ".zux-reader-media{display:flex;flex-wrap:wrap;gap:.55rem;align-items:center;margin:0 0 1rem}\n"
        "#document:focus,#case-table:focus{outline:none}\n"
        "#findings .bottom-line-box.zux-decision-quiet{margin-block:.2rem 1.4rem;padding:1rem 1.25rem}\n"
        ".zux-expand-all-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin:.4rem 0 .25rem;padding:.45rem 0;border-bottom:1px solid #d8deda}\n"
        ".zux-mini-read{display:inline-flex;align-items:center;justify-content:center;min-height:2.1rem;padding:.28rem .72rem;background:#fff;color:#164ea4;border:1px solid #96b4d9;border-radius:0;font-size:.8rem;font-weight:650;cursor:pointer;transition:background .12s,color .12s,border-color .12s}\n"
        ".zux-mini-read:hover,#cases tbody tr.is-spotlight-active .zux-mini-read{background:#164ea4;color:#fff;border-color:#164ea4}\n"
        "#cases tbody tr.is-spotlight-active td,#cases tbody tr.is-spotlight-active th{background:#e7f0fc}\n"
        ".zux-spotlight{background:#fff;border:1px solid #b9c9dd;border-top:4px solid #164ea4;padding:1rem 1.2rem;margin:.6rem 0 .85rem;box-shadow:0 6px 20px rgba(22,78,164,.08);animation:zuxFadeIn .16s ease}\n"
        ".zux-spot-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.55rem 1rem;padding-bottom:.7rem;margin-bottom:.85rem;border-bottom:1px solid #dde4e0}\n"
        ".zux-spot-title-wrap{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;min-width:0}\n"
        ".zux-spot-title{font-size:1rem;color:#202324}\n"
        ".zux-spot-pos{font-size:.78rem;font-weight:700;color:#515759;background:#ecece9;padding:.15rem .45rem}\n"
        ".zux-spot-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:1rem 1.25rem;align-items:start;margin-bottom:.85rem}\n"
        "@media(max-width:860px){.zux-spot-grid{grid-template-columns:1fr}}\n"
        ".zux-spot-text{margin:0 0 .65rem;font-size:.9rem;line-height:1.52;color:#2c3933}\n"
        ".zux-spot-text.is-strong{font-weight:650;color:#144535}\n"
        ".zux-spot-visual{background:#faf9f7;border:1px solid #d4dcd8;padding:.4rem}\n"
        ".zux-spot-actions{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;padding-top:.75rem;border-top:1px solid #e1e6e3}\n"
        "@media(prefers-reduced-motion:reduce){.zux-wb-panel,.zux-toast,.zux-spotlight{animation:none;transition:none}}\n"
        ".zux-quick-actions{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem;padding-top:.85rem;border-top:1px solid #d2d6d3;align-items:center}\n"
        "#findings .zux-action-cta,.zux-action-cta{display:inline-flex;align-items:center;justify-content:center;min-height:2.4rem;padding:.45rem .95rem;background:#164ea4;color:#fff;border:1px solid #164ea4;font-size:.88rem;font-weight:650;text-decoration:none}\n"
        "#findings .zux-action-cta:hover,.zux-action-cta:hover{background:#123b7c}\n"
        "#findings .zux-action-link,.zux-action-link{display:inline-flex;align-items:center;min-height:2.4rem;padding:.45rem .8rem;background:#fff;color:#164ea4;border:1px solid #b8c6d8;font-size:.88rem;font-weight:600;text-decoration:none}\n"
        "#findings .zux-action-link:hover,.zux-action-link:hover{background:#ebf2fc}\n"
        ".zux-btn-primary-sm{display:inline-flex;align-items:center;justify-content:center;min-height:2.35rem;padding:.4rem .9rem;background:#164ea4;color:#fff;border:1px solid #164ea4;border-radius:0;font-size:.86rem;font-weight:650;cursor:pointer;text-decoration:none}\n"
        ".zux-btn-primary-sm:hover{background:#123b7c}\n"
        ".zux-btn-subtle{display:inline-flex;align-items:center;justify-content:center;min-height:2.35rem;padding:.4rem .8rem;background:#fff;color:#1b2a22;border:1px solid #9aa8a1;border-radius:0;font-size:.85rem;font-weight:600;cursor:pointer;text-decoration:none}\n"
        ".zux-btn-subtle:hover{background:#eef3f1}\n"
        ".zux-btn-subtle:disabled{opacity:.45;cursor:not-allowed}\n"
        ".zux-btn-ghost{display:inline-flex;align-items:center;justify-content:center;min-height:2.35rem;padding:.4rem .7rem;background:transparent;color:#164ea4;border:1px solid transparent;border-radius:0;font-size:.84rem;font-weight:600;cursor:pointer;text-decoration:underline}\n"
        ".zux-btn-ghost:hover{background:#ecece9}\n"
        ".zux-mini-copy,.zux-btn-copy-reply,.zux-check-toggle{display:inline-flex;align-items:center;justify-content:center;min-height:2.1rem;padding:.3rem .72rem;background:#fff;color:#164ea4;border:1px solid #a9bcd4;border-radius:0;font-size:.82rem;font-weight:600;cursor:pointer}\n"
        ".zux-mini-copy:hover,.zux-btn-copy-reply:hover,.zux-check-toggle:hover{background:#ebf2fc}\n"
        ".is-copied,.zux-check-toggle.is-active{background:#e7f5ee!important;color:#146c43!important;border-color:#238756!important}\n"
        ".zux-box-actions,.zux-row-actions{margin-top:.65rem;display:flex;flex-wrap:wrap;gap:.5rem}\n"
        ".zux-checklist-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.65rem;padding:.75rem 1rem;margin:0 0 1rem;background:#fff;border:1px solid #cdd6d1;border-left:4px solid #164ea4}\n"
        ".zux-checklist-bar.is-complete{border-left-color:#146c43;background:#eff8f3}\n"
        ".zux-checklist-progress{font-size:.88rem;font-weight:650;color:#202324}\n"
        "#findings .playbook-card.is-checked{border-left:4px solid #146c43;background:#f2f8f4}\n"
        "#findings .playbook-head .zux-check-toggle{margin-left:auto}\n"
        ".zux-triage-bar{background:#fff;border:1px solid #cbd4cf;border-top:3px solid #164ea4;padding:1rem 1.15rem;margin:0 0 1rem}\n"
        ".zux-triage-bar.is-complete{border-top-color:#146c43;background:#f3faf6}\n"
        ".zux-triage-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem 1rem;margin-bottom:.8rem}\n"
        ".zux-progress-wrap{flex:1 1 18rem;min-width:0}\n"
        ".zux-progress-title{margin:0 0 .4rem;font-size:.9rem;font-weight:650;color:#202324}\n"
        ".zux-progress-track{height:8px;background:#e4e8e5;overflow:hidden}\n"
        ".zux-progress-fill{height:100%;width:0;background:#146c43;transition:width .25s ease}\n"
        ".zux-progress-native{display:block;width:100%;height:9px;border:0;background:#e4e8e5;accent-color:#146c43;appearance:none}\n"
        ".zux-progress-native::-webkit-progress-bar{background:#e4e8e5}\n"
        ".zux-progress-native::-webkit-progress-value{background:#146c43;transition:width .25s ease}\n"
        ".zux-progress-native::-moz-progress-bar{background:#146c43}\n"
        ".zux-offscreen{position:fixed;left:-9999px;top:0}\n"
        ".zux-inline-caveat{display:block;margin-top:6px;color:#384c48;font-size:.95em}\n"
        ".zux-direction-box{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;text-align:center;max-width:29rem;background:#fff;border:1px solid #b5ccc5;padding:10px 4px;margin:10px 0;font-size:14px;line-height:1.4;color:#214b40}\n"
        ".zux-direction-arrow{font-size:24px}\n"
        ".zux-shot-link{display:block;color:#17594d}\n"
        ".zux-shot-cta{display:block;padding:12px 8px;text-decoration:underline}\n"
        ".zux-export-group{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}\n"
        ".zux-chip-row{display:flex;flex-wrap:wrap;gap:.4rem;margin:.55rem 0}\n"
        ".zux-chip{display:inline-flex;align-items:center;min-height:2.2rem;padding:.3rem .75rem;background:#fff;color:#24313a;border:1px solid #b5c2bb;border-radius:0;font-size:.83rem;font-weight:600;cursor:pointer}\n"
        ".zux-chip:hover{background:#eef3f1}\n"
        ".zux-chip.is-active{background:#164ea4;color:#fff;border-color:#164ea4}\n"
        ".zux-diff-strip{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:.55rem;align-items:center;background:#fff;border:1px solid #d5dcd8;padding:.65rem .75rem;margin-bottom:.75rem}\n"
        ".zux-diff-cell{min-width:0}\n"
        ".zux-diff-kicker{display:block;font-size:.71rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#515759;margin-bottom:.18rem}\n"
        ".zux-diff-cell.is-before code{display:block;font-size:.8rem;color:#8a2c0f;background:#fff4ee;padding:.2rem .35rem;overflow-wrap:anywhere}\n"
        ".zux-diff-val{display:block;font-size:.84rem;font-weight:600;color:#145235;overflow-wrap:anywhere}\n"
        ".zux-diff-arrow{font-size:1.1rem;font-weight:700;color:#515759}\n"
        "@media(max-width:680px){.zux-diff-strip{grid-template-columns:1fr}.zux-diff-arrow{display:none}}\n"
        ".zux-card-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.55rem;margin-top:.8rem;padding-top:.7rem;border-top:1px solid #d4dad6}\n"
        ".zux-triage-btns{display:flex;flex-wrap:wrap;gap:.35rem}\n"
        ".zux-triage-btn{min-height:2.15rem;padding:.28rem .65rem;background:#fff;color:#24313a;border:1px solid #b5c2bb;border-radius:0;font-size:.8rem;font-weight:600;cursor:pointer}\n"
        ".zux-triage-btn:hover{background:#f1f5f3}\n"
        ".zux-triage-btn.is-writer.is-selected{background:#e7f5ee;color:#146c43;border-color:#238756}\n"
        ".zux-triage-btn.is-eng.is-selected{background:#fff4e5;color:#8a4b00;border-color:#d97706}\n"
        ".zux-triage-btn.is-defer.is-selected{background:#eef1f4;color:#3d4952;border-color:#74828c}\n"
        "#findings .fix-item[data-triage-status=\"writer\"]{border-left:4px solid #146c43;background:#f3faf6}\n"
        "#findings .fix-item[data-triage-status=\"eng\"]{border-left:4px solid #d97706;background:#fffaf2}\n"
        "#findings .fix-item[data-triage-status=\"defer\"]{border-left:4px solid #74828c;opacity:.88}\n"
        ".zux-search-bar{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap;margin:.6rem 0 .4rem}\n"
        ".zux-search-label{font-size:.88rem;font-weight:650;color:#202324}\n"
        ".zux-search-input{font:inherit;font-size:1rem;padding:.5rem .65rem;flex:1 1 22rem;min-width:16rem;max-width:34rem;box-sizing:border-box;border:1px solid #80948c;border-radius:0;background:#fff}\n"
        ".zux-col-scroll-bar{display:flex;gap:.5rem;margin:0 0 .6rem;flex-wrap:wrap}\n"
        ".zux-workbench{background:#fff;border:1px solid #c9d2cd;border-top:4px solid #164ea4;padding:1.2rem 1.35rem;margin:0 0 1.35rem}\n"
        ".zux-wb-header{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:.75rem 1rem;margin-bottom:.95rem}\n"
        ".zux-wb-kicker{margin:0 0 .25rem;font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#164ea4}\n"
        ".zux-wb-title{margin:0 0 .3rem;font-size:1.25rem;color:#202324}\n"
        ".zux-wb-sub{margin:0;font-size:.9rem;color:#515759}\n"
        ".zux-wb-progress{display:inline-flex;align-items:center;padding:.35rem .75rem;background:#ecece9;color:#202324;font-size:.82rem;font-weight:700;white-space:nowrap}\n"
        ".zux-wb-progress.is-complete{background:#e7f5ee;color:#146c43;border:1px solid #238756}\n"
        ".zux-wb-scenarios{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.45rem;margin-bottom:.85rem}\n"
        "@media(max-width:720px){.zux-wb-scenarios{grid-template-columns:1fr}}\n"
        ".zux-wb-tab{min-height:2.45rem;padding:.45rem .75rem;text-align:left;background:#fff;color:#3d4952;border:1px solid #d4dad6;border-bottom:2px solid #d4dad6;border-radius:0;font-size:.84rem;font-weight:600;cursor:pointer}\n"
        ".zux-wb-tab:hover{background:#f3f6fa;color:#164ea4}\n"
        ".zux-wb-tab.is-active{background:#eef4fc;color:#164ea4;border-color:#b4cbe8;border-bottom:3px solid #164ea4;font-weight:700}\n"
        ".zux-wb-tab.is-done:not(.is-active){border-left:4px solid #146c43}\n"
        ".zux-wb-stepper{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:.9rem;padding-bottom:.75rem;border-bottom:1px solid #e1e5e2}\n"
        ".zux-step-pill{min-height:2.2rem;padding:.3rem .75rem;background:#faf9f7;color:#515759;border:1px solid #d3d8d5;border-radius:0;font-size:.82rem;font-weight:600;cursor:pointer}\n"
        ".zux-step-pill.is-current{background:#202324;color:#fff;border-color:#202324}\n"
        ".zux-step-pill.is-done{background:#e7f5ee;color:#146c43;border-color:#8dc5a9}\n"
        ".zux-wb-meta{display:flex;flex-wrap:wrap;align-items:center;gap:.55rem;margin-bottom:.7rem}\n"
        ".zux-wb-tag{font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:.2rem .55rem}\n"
        ".zux-wb-tag.is-edit{background:#fee2e2;color:#991b1b}\n"
        ".zux-wb-tag.is-keep{background:#e7f5ee;color:#146c43}\n"
        ".zux-wb-tag.is-hold{background:#fff4e5;color:#8a4b00}\n"
        ".zux-wb-panel{background:#faf9f7;border:1px solid #dce1de;padding:1rem 1.1rem}\n"
        ".zux-wb-label{margin:0 0 .35rem;font-size:.76rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#515759}\n"
        ".zux-wb-quote{margin:0 0 .65rem;font-size:.96rem;line-height:1.58;color:#202324}\n"
        ".zux-wb-note{margin:0 0 .85rem;font-size:.87rem;line-height:1.52;color:#44514b}\n"
        ".zux-toggle-pair{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:.8rem}\n"
        ".zux-toggle-btn{min-height:2.25rem;padding:.35rem .8rem;background:#fff;color:#202324;border:1px solid #b5c2bb;border-radius:0;font-size:.83rem;font-weight:600;cursor:pointer}\n"
        ".zux-toggle-btn.is-active{background:#164ea4;color:#fff;border-color:#164ea4}\n"
        ".zux-hl{padding:.1rem .28rem;font-weight:650}\n"
        ".zux-hl.is-conflict{background:#ffe5e5;color:#8a1c1c}\n"
        ".zux-hl.is-fix{background:#dff4e8;color:#115734}\n"
        ".zux-verdict-banner{padding:.8rem .95rem;margin-bottom:.85rem;border-left:4px solid #164ea4;background:#fff}\n"
        ".zux-verdict-banner.is-edit{border-left-color:#b42318;background:#fff8f7}\n"
        ".zux-verdict-banner.is-keep{border-left-color:#146c43;background:#eff8f3}\n"
        ".zux-verdict-banner.is-hold{border-left-color:#d97706;background:#fffaf2}\n"
        ".zux-verdict-banner strong{display:block;font-size:.94rem;margin-bottom:.25rem;color:#202324}\n"
        ".zux-verdict-banner p{margin:0;font-size:.88rem;line-height:1.5;color:#3d4a44}\n"
        ".zux-draft-pre{margin:0 0 .9rem;padding:.85rem .95rem;background:#fff;border:1px solid #ccd5d0;white-space:pre-wrap;font-size:.83rem;line-height:1.52;color:#1b2a22}\n"
        ".zux-wb-actions{display:flex;flex-wrap:wrap;gap:.55rem;align-items:center}\n"
        ".zux-wb-complete{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem;margin-top:.95rem;padding:.85rem 1rem;background:#e7f5ee;border:1px solid #238756;color:#145235;font-size:.9rem}\n"
        ".zux-fallback-details{margin-bottom:1.25rem}\n"
        "@media(max-width:640px){.zux-workbench{padding:.9rem}.zux-triage-bar{padding:.85rem}}\n"
        "@media print{.zux-toast,.zux-quick-actions,.zux-checklist-bar,.zux-triage-bar,.zux-card-toolbar,.zux-search-bar,.zux-chip-row,.zux-col-scroll-bar,.zux-box-actions,.zux-row-actions,.zux-workbench{display:none!important}}\n"
        "\n/* Wave-12 Sunlit Paper 2.0 typography (self-hosted OFL) & CSP-safe extracted quote styles */\n"
        "/* Newsreader: Copyright 2020 The Newsreader Project Authors (SIL OFL 1.1) */\n"
        "/* Atkinson Hyperlegible Next/Mono: Copyright 2020-2024 The Atkinson Hyperlegible Project Authors (SIL OFL 1.1) */\n"
        '@font-face{font-family:"Newsreader";font-style:normal;font-weight:400 700;font-display:swap;src:url("/document-reader/newsreader-normal.woff2") format("woff2")}\n'
        '@font-face{font-family:"Atkinson Hyperlegible Next";font-style:normal;font-weight:200 800;font-display:swap;src:url("/document-reader/AtkinsonHyperlegibleNext-Variable.woff2") format("woff2")}\n'
        '@font-face{font-family:"Atkinson Hyperlegible Mono";font-style:normal;font-weight:200 800;font-display:swap;src:url("/document-reader/AtkinsonHyperlegibleMono-Variable.woff2") format("woff2")}\n'
        ':root{--paper:#fbfaf8;--ink:#181715;--body:#2b2926;--soft:#f5f4f1;--muted:#585653;--accent:#002fa7;--line-strong:#aba9a4;font-family:"Atkinson Hyperlegible Next",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:var(--paper);color:var(--body)}\n'
        '#findings{--paper:#fbfaf8;--ink:#181715;--soft:#f5f4f1;--muted:#585653;--accent:#002fa7;color:var(--body);font-family:"Atkinson Hyperlegible Next",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}\n'
        '#findings h1,#findings .report-block h2,#case-table #cases .table-toolbar h2{font-family:"Newsreader",Georgia,"Source Serif 4",serif;color:var(--ink)}\n'
        'code,pre{font-family:"Atkinson Hyperlegible Mono",ui-monospace,SFMono-Regular,Consolas,monospace}\n'
        '.zdoc-c-green{color:#27AE60}\n'
        '.zdoc-c-orange{color:#FFA500}\n'
        '.zdoc-c-cyan{color:#45AED6}\n'
        '.zdoc-c-red{color:#FF0000}\n'
        '.zdoc-c-ink{color:#030201}\n'
        '.zdoc-img-h350{height:350px}\n'
        '.zdoc-w40{width:40%}\n'
    )
    css_path.write_text(css + addition, encoding="utf-8", newline="\n")


def optimize_screenshot(src: pathlib.Path, dst: pathlib.Path, max_width: int = 1120, crop_top: int = 44):
    im = Image.open(src).convert("RGB")
    if crop_top > 0 and im.height > crop_top + 200:
        im = im.crop((0, crop_top, im.width, im.height))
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
            margin={"top": "0.43in", "bottom": "0.43in", "left": "0.5in", "right": "0.5in"},
        )
        b.close()


def regenerate_review_manifest():
    manifest = {}
    for p in sorted(RP_DIR.rglob("*")):
        if not p.is_file() or p.name == "REVIEW_MANIFEST.json" or "__pycache__" in p.parts:
            continue
        rel = p.relative_to(RP_DIR).as_posix()
        raw = p.read_bytes()
        if p.suffix.lower() in TEXT_EXTS and b"\x00" not in raw:
            raw = raw.replace(b"\r\n", b"\n")
        manifest[rel] = hashlib.sha256(raw).hexdigest()
    (RP_DIR / "REVIEW_MANIFEST.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"[5/5] Regenerated research-platform/REVIEW_MANIFEST.json ({len(manifest)} files, canonical LF SHA-256).")


def update_tab4_only():
    """Update ONLY Tab 4 (#tab-panel-tool) in index.html and harness-console-topology.png (crop_top=0).
    Preserves the distinct unexpanded Split Diff preview in harness-analytics-outcome-b.png if already present
    (CWS Slot 5 expands verified source quotes so the two images stay distinct)."""
    optimize_screenshot(
        BH_DIR / "cws-release" / "store-assets" / "screenshot-2-zero-url-scout-1280x800.png",
        DR_DIR / "harness-console-topology.png",
        crop_top=0,
    )
    outcome_b_path = DR_DIR / "harness-analytics-outcome-b.png"
    if not outcome_b_path.is_file():
        optimize_screenshot(
            BH_DIR / "cws-release" / "store-assets" / "screenshot-5-quote-provenance-1280x800.png",
            outcome_b_path,
            crop_top=0,
        )

    new_findings = build_upgraded_findings_section()
    m_new_tab4 = re.search(r'<div id="tab-panel-tool"[\s\S]*$', new_findings)
    assert m_new_tab4 is not None, "Could not extract Tab 4 markup from build_upgraded_findings_section()"
    new_tab4_html = m_new_tab4.group(0)
    assert not re.search(r"[\u3400-\u9fff]", new_tab4_html), "Zero CJK characters permitted in client English HTML!"
    assert "SPR Key" not in new_tab4_html, "SPR Key must not appear in index.html!"
    assert "Methods and evidence" not in new_tab4_html, "Test invariant: avoid 'Methods and evidence' substring!"

    idx_path = DR_DIR / "index.html"
    orig_html = idx_path.read_text(encoding="utf-8")
    m_old_tab4 = re.search(r'<div id="tab-panel-tool"[\s\S]*?(?=<section id="cases")', orig_html)
    assert m_old_tab4 is not None, "Could not locate <div id='tab-panel-tool'> boundary in index.html"
    updated_html = orig_html[: m_old_tab4.start()] + new_tab4_html + "\n" + orig_html[m_old_tab4.end() :]
    byte_len = len(updated_html.replace("\r\n", "\n").encode("utf-8"))
    assert byte_len < 512 * 1024, f"index.html exceeded 512KB cap: {byte_len}"
    idx_path.write_text(updated_html, encoding="utf-8", newline="\n")
    print(f"[tab4-only] Updated index.html Tab 4 ({byte_len / 1024:.1f} KB) + harness-*.png (crop_top=0); PDF/CSV/XLSX/style.css/REVIEW_MANIFEST untouched.")


def main():
    parser = argparse.ArgumentParser(description="Build & package the Vercel client report portal.")
    parser.add_argument(
        "--tab4-only",
        action="store_true",
        help="Update only document-reader/index.html Tab 4 and the two harness-*.png previews (crop_top=0), leaving PDF/CSV/XLSX/style.css/manifest untouched.",
    )
    args = parser.parse_args()
    if args.tab4_only:
        update_tab4_only()
        return

    # 1. Generate 4-Page Plain-English Executive PDF Report
    pdf_path = DR_DIR / "Zebra_Final_Findings_20261207.pdf"
    generate_pdf(pdf_path)
    pdf_pages = len(re.findall(rb"/Type\s*/Page\b(?!s)", pdf_path.read_bytes()))
    assert pdf_pages == 4, f"Expected exact 4-page Executive PDF, got {pdf_pages} pages!"
    print(f"[1/5] Generated 4-Page Plain-English Executive PDF: {pdf_path.name} ({pdf_path.stat().st_size / 1024:.1f} KB, {pdf_pages} pages)")

    # 2. Preserve CSP-compliant portal privacy-policy.html; stage sanitized workbook/CSV and cropped PNGs
    portal_privacy = DR_DIR / "privacy-policy.html"
    if not portal_privacy.exists() or "/document-reader/style.css" not in portal_privacy.read_text(encoding="utf-8"):
        shutil.copy2(BH_DIR / "cws-release" / "privacy-policy.html", portal_privacy)
    shutil.copy2(BH_DIR / "deliverables" / "Zebra_EMC_Client_Workbook.xlsx", DR_DIR / "prospective-harness-workbook.xlsx")
    shutil.copy2(BH_DIR / "deliverables" / "Zebra_EMC_Client_Matrix.csv", DR_DIR / "prospective-harness-matrix.csv")
    optimize_screenshot(
        BH_DIR / "cws-release" / "store-assets" / "screenshot-2-zero-url-scout-1280x800.png",
        DR_DIR / "harness-console-topology.png",
        crop_top=44,
    )
    optimize_screenshot(
        BH_DIR / "cws-release" / "store-assets" / "screenshot-5-quote-provenance-1280x800.png",
        DR_DIR / "harness-analytics-outcome-b.png",
        crop_top=44,
    )
    print("[2/5] Staged privacy-policy.html, sanitized prospective .xlsx/.csv, and cropped extension PNGs.")

    # 3. Upgrade <section id="findings"> inside index.html while preserving #cases byte-for-byte
    idx_path = DR_DIR / "index.html"
    orig_html = idx_path.read_text(encoding="utf-8")
    m = re.search(r'<section id="findings"[\s\S]*?(?=<section id="cases")', orig_html)
    assert m is not None, "Could not locate <section id='findings'> boundary in index.html"
    new_findings = build_upgraded_findings_section()
    assert not re.search(r"[\u3400-\u9fff]", new_findings), "Zero CJK characters permitted in client English HTML!"
    assert "SPR Key" not in new_findings, "SPR Key must not appear in index.html!"
    assert "Methods and evidence" not in new_findings, "Test invariant: avoid 'Methods and evidence' substring!"
    assert 'href="/document-reader/methods.html"' in new_findings, "Must link /document-reader/methods.html!"
    assert 'href="/document-reader/project-shift.html"' in new_findings, "Must link /document-reader/project-shift.html!"
    updated_html = orig_html[: m.start()] + new_findings + "\n" + orig_html[m.end() :]
    updated_html = re.sub(r"<title>[^<]+</title>", "<title>Documentation improvement cases</title>", updated_html, count=1)
    byte_len = len(updated_html.replace("\r\n", "\n").encode("utf-8"))
    assert byte_len < 512 * 1024, f"index.html exceeded 512KB cap: {byte_len}"
    idx_path.write_text(updated_html, encoding="utf-8", newline="\n")
    print(f"[3/5] Upgraded document-reader/index.html ({byte_len / 1024:.1f} KB, #cases 100% preserved).")

    # 4. Append clean editorial CSS
    append_new_css(DR_DIR / "style.css")
    print("[4/5] Updated document-reader/style.css.")

    # 5. Regenerate REVIEW_MANIFEST.json
    regenerate_review_manifest()


if __name__ == "__main__":
    main()
