"""
Build & Verify Chrome Web Store (CWS) Release Package + Store Visual Assets for
TechDocs Research Harness · Multi-Agent Audit (v0.56.0).

Produces:
1. Extension PNG icons in browser-harness/extension/icons/:
   - icon-16.png, icon-32.png, icon-48.png, icon-128.png (96x96 artwork + 16px transparent padding per CWS spec)
2. Chrome Web Store visual assets in browser-harness/cws-release/store-assets/:
   - icon-128.png (32-bit RGBA with transparent padding)
   - promo-small-440x280.png (24-bit RGB, zero alpha)
   - promo-marquee-1400x560.png (24-bit RGB, zero alpha)
   - screenshot-1-console-topology-1280x800.png (24-bit RGB, zero alpha)
   - screenshot-2-zero-url-scout-1280x800.png (24-bit RGB, zero alpha)
   - screenshot-3-analytics-charts-1280x800.png (24-bit RGB, zero alpha)
   - screenshot-4-outcome-b-cases-1280x800.png (24-bit RGB, zero alpha)
   - screenshot-5-quote-provenance-1280x800.png (24-bit RGB, zero alpha)
3. CWS-hardened production zip in browser-harness/cws-release/:
   - techdocs-research-harness-v0.56.0-cws.zip
     (Strict HTTPS-only optional_host_permissions & CSP; zero localhost/192.168/HTTP dev hosts;
      defaults to Google Gemini OpenAI-compatible API / OpenAI API for global CWS reviewers & Zebra users)
4. Verifies the unzipped CWS zip in real Windows Chromium (0 page errors, 0 console errors).
"""

import argparse
import hashlib
import io
import json
import os
import pathlib
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import zipfile

ZIP_TIMESTAMP = (1980, 1, 1, 0, 0, 0)
TEXT_SUFFIXES = {".json", ".js", ".mjs", ".html", ".css", ".md", ".txt", ".svg"}

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT_DIR = (REPO_ROOT / "browser-harness" / "extension").resolve()
ICONS_DIR = EXT_DIR / "icons"
CWS_DIR = (REPO_ROOT / "browser-harness" / "cws-release").resolve()
ASSETS_DIR = CWS_DIR / "store-assets"
ARTIFACT_DIR = pathlib.Path(
    r"C:\Users\zye12\.gemini\antigravity\brain\7ad863ba-7544-470f-b123-985a2f36aa04"
)
AUDIT_JSON_PATH = REPO_ROOT / "browser-harness" / "deliverables" / "Zebra_EMC_Run_Audit.json"

VERSION = "0.56.0"


def build_icon_svg(padded_128: bool) -> str:
    """
    Crisp original geometric vector emblem:
    Deep navy squircle with stylized technical doc + 3-node multi-agent circuit + emerald check badge.
    When padded_128=True, fits inside 96x96 centered within 128x128 (16px transparent margin per CWS guidelines).
    """
    if padded_128:
        # 96x96 inner box at (16, 16)
        tx, ty, scale = 16, 16, 0.75
    else:
        tx, ty, scale = 4, 4, 0.9375

    return f"""<!doctype html>
<html>
<head><meta charset="utf-8"><style>
html, body {{ margin: 0; padding: 0; background: transparent; width: 128px; height: 128px; overflow: hidden; }}
</style></head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F2940"/>
      <stop offset="100%" stop-color="#0A5C8A"/>
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#34D399"/>
    </linearGradient>
    <filter id="softShadow" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#071524" flood-opacity="0.32"/>
    </filter>
  </defs>
  <g transform="translate({tx},{ty}) scale({scale})" filter="url(#softShadow)">
    <!-- Base rounded squircle -->
    <rect x="0" y="0" width="128" height="128" rx="28" fill="url(#bgGrad)" stroke="#38BDF8" stroke-opacity="0.35" stroke-width="2.5"/>

    <!-- Stylized Technical Document sheet on left/center -->
    <rect x="22" y="22" width="60" height="78" rx="9" fill="#FFFFFF" fill-opacity="0.96"/>
    <!-- Document text/code bars -->
    <rect x="33" y="36" width="28" height="6" rx="3" fill="#0C4A6E"/>
    <rect x="33" y="49" width="38" height="5" rx="2.5" fill="#94A3B8"/>
    <rect x="33" y="60" width="32" height="5" rx="2.5" fill="#94A3B8"/>
    <rect x="33" y="71" width="22" height="5" rx="2.5" fill="#38BDF8"/>
    <!-- Verbatim quote highlight bar -->
    <rect x="33" y="82" width="36" height="7" rx="3.5" fill="#FDE047"/>

    <!-- Multi-Agent Topology Circuit Overlay on right -->
    <line x1="88" y1="36" x2="102" y2="56" stroke="url(#accentGrad)" stroke-width="4.5" stroke-linecap="round"/>
    <line x1="102" y1="56" x2="88" y2="86" stroke="url(#accentGrad)" stroke-width="4.5" stroke-linecap="round"/>
    <line x1="74" y1="56" x2="102" y2="56" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="4 4"/>

    <!-- Agent Nodes -->
    <circle cx="88" cy="34" r="10.5" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="3"/>
    <circle cx="102" cy="56" r="10.5" fill="#38BDF8" stroke="#FFFFFF" stroke-width="3"/>

    <!-- Verification Check Node (Bottom Right) -->
    <circle cx="88" cy="88" r="19" fill="#10B981" stroke="#FFFFFF" stroke-width="3.5"/>
    <path d="M79.5 88.5 L85.5 94.5 L97.5 81.5" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>
</body>
</html>"""


def build_promo_html(width: int, height: int, is_marquee: bool) -> str:
    """Clean, high-craft Chrome Web Store Promo Tile (Small 440x280 or Marquee 1400x560)."""
    if not is_marquee:
        return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  width: {width}px; height: {height}px; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: linear-gradient(135deg, #0B1F33 0%, #0E3A5C 58%, #0F5278 100%);
  color: #FFFFFF; display: flex; flex-direction: column; justify-content: space-between;
  padding: 26px 28px;
}}
.top {{ display: flex; align-items: center; gap: 14px; }}
.badge {{
  display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.05em;
  text-transform: uppercase; padding: 4px 10px; border-radius: 999px;
  background: rgba(56, 189, 248, 0.22); border: 1px solid rgba(125, 211, 252, 0.5); color: #BAE6FD;
}}
h1 {{ font-size: 24px; line-height: 1.18; font-weight: 800; letter-spacing: -0.01em; margin-top: 10px; }}
.sub {{ font-size: 13px; line-height: 1.45; color: #CBD5E1; margin-top: 8px; }}
.pills {{ display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }}
.p {{
  font-size: 11px; font-weight: 600; padding: 4px 9px; border-radius: 6px;
  background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.18); color: #F1F5F9;
}}
.p-ok {{ background: rgba(16, 185, 129, 0.22); border-color: rgba(52, 211, 153, 0.5); color: #A7F3D0; }}
</style></head>
<body>
  <div>
    <span class="badge">Chrome MV3 · Zero Database</span>
    <h1>TechDocs Research Harness</h1>
    <p class="sub">9-Role Multi-Agent Audit Console for version-verified technical docs, cold review &amp; grounded forum answers.</p>
  </div>
  <div class="pills">
    <span class="p p-ok">Zero-URL Doc Scout</span>
    <span class="p">Cold Provenance Gate</span>
    <span class="p">Gemini &amp; OpenAI API</span>
    <span class="p">CSV / XLSX / MD</span>
  </div>
</body></html>"""

    return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  width: {width}px; height: {height}px; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: linear-gradient(125deg, #091B2D 0%, #0E3656 52%, #0C4F78 100%);
  color: #FFFFFF; display: grid; grid-template-columns: 1.15fr 0.85fr; align-items: center;
  padding: 54px 68px; gap: 42px;
}}
.badge {{
  display: inline-block; font-size: 13px; font-weight: 700; letter-spacing: 0.06em;
  text-transform: uppercase; padding: 6px 14px; border-radius: 999px;
  background: rgba(56, 189, 248, 0.2); border: 1px solid rgba(125, 211, 252, 0.45); color: #BAE6FD;
}}
h1 {{ font-size: 46px; line-height: 1.12; font-weight: 800; letter-spacing: -0.02em; margin-top: 18px; }}
.sub {{ font-size: 18px; line-height: 1.5; color: #CBD5E1; margin-top: 16px; max-width: 600px; }}
.pills {{ display: flex; flex-wrap: wrap; gap: 10px; margin-top: 26px; }}
.p {{
  font-size: 13px; font-weight: 600; padding: 7px 14px; border-radius: 8px;
  background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: #F8FAFC;
}}
.p-ok {{ background: rgba(16, 185, 129, 0.24); border-color: rgba(52, 211, 153, 0.55); color: #A7F3D0; }}
.card-viz {{
  background: rgba(255, 255, 255, 0.97); color: #0F2537; border-radius: 14px;
  padding: 26px 28px; box-shadow: 0 22px 48px rgba(0,0,0,0.35);
}}
.viz-title {{ font-size: 15px; font-weight: 800; color: #0C4A6E; margin-bottom: 14px; display: flex; justify-content: space-between; }}
.viz-pill {{ font-size: 11px; padding: 3px 9px; border-radius: 999px; background: #E6F6EE; color: #0B5D3B; }}
.nodes {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }}
.node {{
  border: 1.5px solid #8AD4B0; background: #ECFDF5; border-radius: 8px; padding: 10px 10px;
}}
.node b {{ display: block; font-size: 12px; color: #064E3B; }}
.node span {{ display: block; font-size: 10.5px; color: #334155; margin-top: 3px; font-family: ui-monospace, monospace; }}
.quote-bar {{
  margin-top: 16px; padding: 11px 14px; border-radius: 8px; background: #F8FAFC;
  border: 1px solid #CBD5E1; font-size: 12px; color: #334155;
}}
.hl {{ background: #FDE047; color: #111827; padding: 1px 4px; border-radius: 3px; font-weight: 700; }}
</style></head>
<body>
  <div>
    <span class="badge">Chrome Manifest V3 · 100% Local IndexedDB · $0 Server Cost</span>
    <h1>TechDocs Research Harness</h1>
    <p class="sub">Autonomous 9-role multi-agent workflow for version-audited technical documentation analysis, stateless cold review, and grounded forum reply drafting.</p>
    <div class="pills">
      <span class="p p-ok">Zero-URL TechDocs Scout</span>
      <span class="p">Stateless Goldfish Review</span>
      <span class="p">Gemini &amp; OpenAI BYOK</span>
      <span class="p">Verbatim Quote Inspector</span>
      <span class="p">Markdown / CSV / 3-Sheet XLSX</span>
    </div>
  </div>
  <div class="card-viz">
    <div class="viz-title">
      <span>9-Role Verified Agent Legion</span>
      <span class="viz-pill">0 Hallucinated Citations</span>
    </div>
    <div class="nodes">
      <div class="node"><b>1. Planner</b><span>Scope &amp; Budget</span></div>
      <div class="node"><b>2. Collector</b><span>Author-Only Intake</span></div>
      <div class="node"><b>3. Doc Scout</b><span>Live Hub Crawl</span></div>
      <div class="node"><b>4. Retriever</b><span>Exact-Edition Map</span></div>
      <div class="node"><b>5. Analyst</b><span>Outcome A &amp; B</span></div>
      <div class="node"><b>6. Goldfish</b><span>Cold Counterexample</span></div>
      <div class="node"><b>7. Quality Gate</b><span>Verbatim Check</span></div>
      <div class="node"><b>8. Patterns</b><span>Cross-Case &gt;=2</span></div>
      <div class="node"><b>9. Writer</b><span>Diffs &amp; XLSX</span></div>
    </div>
    <div class="quote-bar">
      Provenance Check: <span class="hl">If true, form will be captured automatically when detected.</span> · SHA-256 Verified
    </div>
  </div>
</body></html>"""


def to_rgb_png(raw_png_bytes: bytes, dest: pathlib.Path, size: tuple[int, int]):
    """Save as strict 24-bit RGB PNG (no alpha channel) matching CWS screenshot & promo spec."""
    im = Image.open(io.BytesIO(raw_png_bytes))
    if im.size != size:
        im = im.resize(size, Image.Resampling.LANCZOS)
    rgb = Image.new("RGB", size, (255, 255, 255))
    if im.mode in ("RGBA", "LA"):
        rgb.paste(im, mask=im.split()[-1])
    else:
        rgb.paste(im)
    rgb.save(dest, format="PNG", optimize=True)


def generate_icons_and_promos(playwright):
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    browser = playwright.chromium.launch(headless=True)
    try:
        # 1. 128x128 CWS padded store icon (transparent RGBA)
        ctx = browser.new_context(viewport={"width": 128, "height": 128}, device_scale_factor=2)
        p = ctx.new_page()
        p.set_content(build_icon_svg(padded_128=True))
        raw_128 = p.screenshot(omit_background=True)
        im_128 = Image.open(io.BytesIO(raw_128)).resize((128, 128), Image.Resampling.LANCZOS)
        im_128.save(ICONS_DIR / "icon-128.png", format="PNG", optimize=True)
        im_128.save(ASSETS_DIR / "icon-128.png", format="PNG", optimize=True)

        # 2. Tight toolbar icons (48, 32, 16)
        p.set_content(build_icon_svg(padded_128=False))
        raw_tight = p.screenshot(omit_background=True)
        im_tight = Image.open(io.BytesIO(raw_tight))
        for sz in (48, 32, 16):
            im_tight.resize((sz, sz), Image.Resampling.LANCZOS).save(
                ICONS_DIR / f"icon-{sz}.png", format="PNG", optimize=True
            )
        ctx.close()

        # 3. Small Promo Tile (440x280 RGB PNG)
        ctx_s = browser.new_context(viewport={"width": 440, "height": 280}, device_scale_factor=2)
        ps = ctx_s.new_page()
        ps.set_content(build_promo_html(440, 280, is_marquee=False))
        to_rgb_png(ps.screenshot(), ASSETS_DIR / "promo-small-440x280.png", (440, 280))
        ctx_s.close()

        # 4. Marquee Promo Tile (1400x560 RGB PNG)
        ctx_m = browser.new_context(viewport={"width": 1400, "height": 560}, device_scale_factor=2)
        pm = ctx_m.new_page()
        pm.set_content(build_promo_html(1400, 560, is_marquee=True))
        to_rgb_png(pm.screenshot(), ASSETS_DIR / "promo-marquee-1400x560.png", (1400, 560))
        ctx_m.close()
    finally:
        browser.close()
    print("[1/4] Generated crisp PNG icons (16/32/48/128) and CWS promo tiles (440x280, 1400x560).")


def build_cws_manifest(dev_manifest: dict) -> dict:
    """Produce strict HTTPS-only, zero-wildcard Chrome Web Store Pure manifest."""
    m = json.loads(json.dumps(dev_manifest))
    m.pop("key", None)
    m["version"] = VERSION
    m["name"] = "TechDocs Research Harness · Multi-Agent Audit"
    m["short_name"] = "TechDocs Harness"
    m["description"] = (
        "Browser-native 9-role multi-agent research console for version-audited "
        "technical docs and public developer forum analysis."
    )
    m["content_security_policy"] = {
        "extension_pages": (
            "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; "
            "connect-src 'self' https://techdocs.zebra.com https://developer.zebra.com "
            "https://generativelanguage.googleapis.com https://api.openai.com; "
            "frame-src 'none'; base-uri 'none'"
        )
    }
    m["optional_host_permissions"] = [
        "https://techdocs.zebra.com/*",
        "https://developer.zebra.com/*",
        "https://generativelanguage.googleapis.com/*",
        "https://api.openai.com/*",
    ]
    return m


def patch_cws_provider_defaults(stage_dir: pathlib.Path):
    """Sanitize CWS production bundle to strictly HTTPS BYOK (Gemini / OpenAI); zero campus HTTP/private IPs/wildcards."""
    llm_js = stage_dir / "llm-provider.mjs"
    txt = llm_js.read_text(encoding="utf-8")
    txt = txt.replace(
        "export const DEFAULT_CAMPUS_MODEL = 'nvidia/Qwen3.8-Flash-Next-FP4-Local';\n"
        "export const DEFAULT_CAMPUS_BASE_URL = 'http://c3dgx0.cs.northwestern.edu:8000/v1';",
        "export const DEFAULT_CAMPUS_MODEL = 'gemini-2.5-flash';\n"
        "export const DEFAULT_CAMPUS_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';",
    )
    txt = re.sub(
        r"export const PROVIDER_PRESETS = Object\.freeze\(\{[\s\S]*?\n\}\);",
        """export const PROVIDER_PRESETS = Object.freeze({
  google_gemini: Object.freeze({
    id: 'google_gemini',
    label: 'Google Gemini API (OpenAI-Compatible · Client API Key)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
  }),
  openai_api: Object.freeze({
    id: 'openai_api',
    label: 'OpenAI API (HTTPS · Client API Key)',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
  }),
});""",
        txt,
    )
    txt = re.sub(
        r"export function isPermittedEndpointUrl\(rawUrl\) \{[\s\S]*?\n\}",
        """export function isPermittedEndpointUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  let u;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (u.username || u.password || u.search || u.hash) return false;
  if (u.protocol === 'https:') {
    if (u.hostname === 'api.openai.com' && (!u.port || u.port === '443')) return true;
    if (u.hostname === 'generativelanguage.googleapis.com' && (!u.port || u.port === '443')) return true;
    return false;
  }
  return false;
}""",
        txt,
    )
    txt = re.sub(
        r"export function canSendApiKeyToEndpoint\(baseUrl\) \{[\s\S]*?\n\}",
        """export function canSendApiKeyToEndpoint(baseUrl) {
  const u = new URL(baseUrl.trim());
  return u.protocol === 'https:';
}""",
        txt,
    )
    txt = txt.replace(": 'campus_c3dgx0';", ": 'google_gemini';")
    txt = re.sub(
        r"'Unsupported endpoint URL\.[^']*'",
        "'Unsupported endpoint URL. Allowed HTTPS hosts under MV3 CSP: generativelanguage.googleapis.com or api.openai.com, with no embedded URL credentials.'",
        txt,
    )
    txt = re.sub(
        r"'Refusing to store or send an API key[^']*'",
        "'Refusing to store or send an API key over non-HTTPS transport.'",
        txt,
    )
    txt = re.sub(
        r"'Refusing to transmit API key[^']*'",
        "'Refusing to transmit API key over non-HTTPS transport.'",
        txt,
    )
    txt = txt.replace("requiresTlsTrustNote: u.hostname === '192.168.51.18' && u.port === '19443',", "requiresTlsTrustNote: false,")
    txt = re.sub(
        r"const diagnosticNote = validated\.requiresTlsTrustNote[\s\S]*?: null;",
        "const diagnosticNote = null;",
        txt,
    )
    llm_js.write_text(txt, encoding="utf-8", newline="\n")

    # Clean console-ui.mjs dev-only TLS note & remove classic link references
    cui_p = stage_dir / "console-ui.mjs"
    ctxt = cui_p.read_text(encoding="utf-8")
    ctxt = re.sub(
        r"if \(preset\.requiresTlsTrustNote\) \{[\s\S]*?\} else if \(preset\.isExternalCloud\)",
        "if (preset.isExternalCloud)",
        ctxt,
    )
    cui_p.write_text(ctxt, encoding="utf-8", newline="\n")

    # Clean background.js to authorize strictly /harness.html inside the lean CWS bundle
    bg_p = stage_dir / "background.js"
    btxt = bg_p.read_text(encoding="utf-8")
    btxt = re.sub(
        r"const ALLOWED_PAGES=new Set\(\[[^\]]+\]\);",
        "const ALLOWED_PAGES=new Set(['/harness.html']);",
        btxt,
    )
    bg_p.write_text(btxt, encoding="utf-8", newline="\n")

    # Clean harness.html: remove Classic 0.53 dev link and default to Google Gemini / OpenAI HTTPS BYOK
    html_p = stage_dir / "harness.html"
    htxt = html_p.read_text(encoding="utf-8")
    htxt = htxt.replace('\n      <a class="top-link" href="classic-harness.html">Classic 0.53 Workspace</a>', "")
    htxt = htxt.replace(
        '<option value="campus_c3dgx0">Northwestern Campus vLLM (c3dgx0:8000 · Live Simulation)</option>\n'
        '          <option value="google_gemini">Google Gemini API (OpenAI-Compatible · Client API Key)</option>\n'
        '          <option value="openai_api">OpenAI API (HTTPS · Client API Key)</option>\n'
        '          <option value="campus_alt_https">Campus Relay HTTPS (192.168.51.18:19443 · Needs Caddy CA)</option>\n'
        '          <option value="custom_openai">Custom Local / Enterprise Endpoint</option>',
        '<option value="google_gemini" selected>Google Gemini API (OpenAI-Compatible · Client API Key)</option>\n'
        '          <option value="openai_api">OpenAI API (HTTPS · Client API Key)</option>',
    )
    htxt = htxt.replace("2. LLM API Key / Campus Endpoint &amp; Launch", "2. LLM API Key (BYOK) &amp; Launch")
    htxt = htxt.replace("Provider Preset (Campus vLLM / Gemini / OpenAI)", "Provider Preset (Google Gemini / OpenAI HTTPS)")
    htxt = htxt.replace(
        'value="http://c3dgx0.cs.northwestern.edu:8000/v1"',
        'value="https://generativelanguage.googleapis.com/v1beta/openai"',
    )
    htxt = htxt.replace(
        'value="nvidia/Qwen3.8-Flash-Next-FP4-Local"',
        'value="gemini-2.5-flash"',
    )
    htxt = htxt.replace(
        'placeholder="Paste Gemini/OpenAI key, or leave blank for campus c3dgx0"',
        'placeholder="Paste your Google Gemini or OpenAI API key (RAM-only session)"',
    )
    htxt = htxt.replace(
        "Session API Key (RAM-only; required for Gemini/OpenAI, blank for campus c3dgx0)",
        "Session API Key (RAM-only; never saved to disk or exported)",
    )
    htxt = htxt.replace(
        "Ready to probe campus vLLM or connect a Gemini/OpenAI API key.",
        "Paste your Google Gemini or OpenAI API key (RAM-only session) and click Probe /v1/models.",
    )
    html_p.write_text(htxt, encoding="utf-8", newline="\n")


def trace_minimal_js_closure(ext_dir: pathlib.Path) -> list[str]:
    seen = set()
    queue = ["background.js", "console-ui.mjs"]
    imp_re = re.compile(r"""(?:from\s+['"]|import\s*\(\s*['"]|import\s+['"])(\./[^'"]+)['"]""")
    while queue:
        rel = queue.pop(0)
        if rel in seen:
            continue
        seen.add(rel)
        p = ext_dir / rel
        if not p.is_file():
            raise FileNotFoundError(f"Missing imported runtime module: {rel}")
        txt = p.read_text(encoding="utf-8")
        for m in imp_re.finditer(txt):
            target = m.group(1).lstrip("./")
            if target not in seen:
                queue.append(target)
    return sorted(seen)


def validate_cws_pure_archive(zip_path: pathlib.Path, version: str):
    """Enforce Chrome Web Store Single-Purpose Pure compliance invariants (modeled on agent-continue --cws-pure)."""
    with zipfile.ZipFile(zip_path, "r") as zf:
        if zf.testzip() is not None:
            raise ValueError("Invalid CWS Pure ZIP checksum.")
        names = [info.filename for info in zf.infolist() if not info.is_dir()]
        if "manifest.json" not in names:
            raise ValueError("CWS Pure ZIP must place manifest.json at archive root.")
        manifest = json.loads(zf.read("manifest.json"))
        if manifest.get("version") != version:
            raise ValueError(f"CWS Pure manifest version mismatch: {manifest.get('version')} != {version}")
        if "key" in manifest:
            raise ValueError("CWS Pure manifest must not contain development key.")
        if set(manifest.get("permissions", [])) != {"activeTab", "scripting", "storage", "sidePanel"}:
            raise ValueError(f"Unexpected CWS Pure permissions: {manifest.get('permissions')}")
        if manifest.get("host_permissions"):
            raise ValueError("CWS Pure manifest must have zero install-time host_permissions.")
        expected_opt_hosts = [
            "https://techdocs.zebra.com/*",
            "https://developer.zebra.com/*",
            "https://generativelanguage.googleapis.com/*",
            "https://api.openai.com/*",
        ]
        if manifest.get("optional_host_permissions") != expected_opt_hosts:
            raise ValueError(f"Unexpected CWS Pure optional_host_permissions: {manifest.get('optional_host_permissions')}")
        csp = manifest.get("content_security_policy", {}).get("extension_pages", "")
        if "http://" in csp or "127.0.0.1" in csp or "localhost" in csp or "northwestern.edu" in csp or "192.168." in csp:
            raise ValueError(f"Disallowed origin leaked into CWS Pure CSP: {csp}")
        for sz in ("16", "32", "48", "128"):
            icon_rel = manifest.get("icons", {}).get(sz)
            if not icon_rel or icon_rel not in names:
                raise ValueError(f"Missing icon-{sz} in CWS Pure archive: {icon_rel}")
        if manifest.get("background", {}).get("service_worker") not in names:
            raise ValueError("Missing service_worker in CWS Pure archive.")
        if manifest.get("side_panel", {}).get("default_path") not in names:
            raise ValueError("Missing side_panel.default_path in CWS Pure archive.")
        forbidden_tokens = (b"192.168.", b"c3dgx0", b"127.0.0.1", b"localhost", b"classic-harness.html", b"northwestern.edu")
        for name in names:
            if pathlib.Path(name).suffix.lower() in {".json", ".js", ".mjs", ".html", ".css"}:
                raw = zf.read(name)
                for tok in forbidden_tokens:
                    if tok in raw:
                        raise ValueError(f"Forbidden dev token {tok.decode('ascii')} found in CWS archive member {name}")
                if name == "manifest.json" and b"http://" in raw:
                    raise ValueError("Plaintext http:// found in CWS manifest.json")


def package_cws_zip(output_dir: pathlib.Path | None = None) -> pathlib.Path:
    out_dir = (output_dir or CWS_DIR).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = out_dir / f"techdocs-research-harness-v{VERSION}-cws.zip"

    runtime_js = trace_minimal_js_closure(EXT_DIR)
    runtime_files = [
        "manifest.json",
        "harness.html",
        "console.css",
        "icons/icon-16.png",
        "icons/icon-32.png",
        "icons/icon-48.png",
        "icons/icon-128.png",
        *runtime_js,
    ]

    with tempfile.TemporaryDirectory() as tmp:
        stage = pathlib.Path(tmp) / "pkg"
        stage.mkdir(parents=True, exist_ok=True)
        for rel in runtime_files:
            src = EXT_DIR / rel
            dst = stage / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)

        # Write strict CWS HTTPS-only zero-wildcard manifest
        dev_manifest = json.loads((stage / "manifest.json").read_text(encoding="utf-8"))
        cws_manifest = build_cws_manifest(dev_manifest)
        (stage / "manifest.json").write_text(
            json.dumps(cws_manifest, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )

        # Patch CWS default presets to Gemini/OpenAI HTTPS BYOK & strip dev hosts
        patch_cws_provider_defaults(stage)

        # Syntax check every packaged JS/MJS module with node --check (if node available)
        node_bin = shutil.which("node")
        if node_bin:
            for fp in sorted(stage.rglob("*")):
                if fp.is_file() and fp.suffix in (".js", ".mjs"):
                    subprocess.run([node_bin, "--check", str(fp)], check=True, capture_output=True)

        # Write deterministic ZIP (fixed 1980-01-01 timestamp, LF normalized text, atomic replace)
        tmp_zip = out_dir / f".{zip_path.name}.tmp"
        try:
            with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
                for file_path in sorted(stage.rglob("*")):
                    if not file_path.is_file():
                        continue
                    rel = file_path.relative_to(stage).as_posix()
                    raw = file_path.read_bytes()
                    if file_path.suffix.lower() in TEXT_SUFFIXES and b"\x00" not in raw:
                        raw = raw.replace(b"\r\n", b"\n")
                    info = zipfile.ZipInfo(rel, date_time=ZIP_TIMESTAMP)
                    info.create_system = 3
                    info.external_attr = (stat.S_IFREG | 0o644) << 16
                    info.compress_type = zipfile.ZIP_DEFLATED
                    info.extra = b""
                    info.comment = b""
                    zf.writestr(info, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
            validate_cws_pure_archive(tmp_zip, VERSION)
            os.replace(tmp_zip, zip_path)
        finally:
            tmp_zip.unlink(missing_ok=True)

    digest = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    (out_dir / "SHA256SUMS").write_text(f"{digest}  {zip_path.name}\n", encoding="ascii", newline="\n")
    size_kb = zip_path.stat().st_size / 1024
    print(f"[2/4] Built deterministic CWS Pure zip: {zip_path.name} ({len(runtime_files)} files, {size_kb:.1f} KB, sha256={digest[:16]}...)")
    return zip_path


def verify_cws_zip_and_capture_1280x800_screenshots(playwright, zip_path: pathlib.Path):
    """Unzip CWS zip into fresh temp dir, load in real Windows Chromium, verify 0 errors, and capture 5 1280x800 RGB PNGs."""
    with tempfile.TemporaryDirectory() as unpack_dir, tempfile.TemporaryDirectory() as user_dir:
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(unpack_dir)

        ctx = playwright.chromium.launch_persistent_context(
            user_dir,
            headless=False,
            viewport={"width": 1280, "height": 800},
            args=[
                f"--disable-extensions-except={unpack_dir}",
                f"--load-extension={unpack_dir}",
                "--no-first-run",
                "--no-default-browser-check",
            ],
        )
        try:
            sw = (
                ctx.service_workers[0]
                if ctx.service_workers
                else ctx.wait_for_event("serviceworker", timeout=15000)
            )
            ext_id = sw.url.split("/")[2]
            page = ctx.new_page()
            page_errors = []
            console_errors = []
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)

            page.goto(f"chrome-extension://{ext_id}/harness.html")
            page.wait_for_selector("#btn-probe-provider", timeout=8000)
            page.wait_for_timeout(400)

            # Verify CWS defaults: Google Gemini preset selected, 9 SVG topology nodes rendered, zero overflow
            assert page.input_value("#select-provider-preset") == "google_gemini"
            assert "generativelanguage.googleapis.com" in page.input_value("#input-base-url")
            assert page.locator("#legion-topology-svg-wrap svg g.svg-agent-group").count() == 9
            full_overflow = page.evaluate("Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")
            assert full_overflow == 0, f"Full-tab horizontal overflow detected: {full_overflow}px"

            # Verify narrow Chrome Side Panel viewport (380x700) has zero horizontal overflow!
            page.set_viewport_size({"width": 380, "height": 700})
            page.wait_for_timeout(150)
            narrow_overflow = page.evaluate("Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")
            assert narrow_overflow == 0, f"Side Panel (380px) horizontal overflow detected: {narrow_overflow}px"
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(150)

            # Screenshot 1: Clean 1280x800 Welcome & Gemini/OpenAI BYOK Console
            to_rgb_png(
                page.screenshot(),
                ASSETS_DIR / "screenshot-1-console-topology-1280x800.png",
                (1280, 800),
            )

            # Import our verified live Run Audit into the CWS extension's IndexedDB so Screenshots 2-5
            # showcase REAL completed multi-agent outputs inside the exact CWS build!
            if AUDIT_JSON_PATH.is_file():
                audit_json = json.loads(AUDIT_JSON_PATH.read_text(encoding="utf-8"))
                page.evaluate(
                    """async (runObj) => {
                        const mod = await import('./harness-run-store.mjs');
                        const store = await mod.openHarnessRunStore(indexedDB);
                        try {
                            await store.importRun(runObj);
                        } finally {
                            store.close();
                        }
                    }""",
                    audit_json,
                )
                page.reload(wait_until="domcontentloaded")
                page.wait_for_selector("#legion-topology-svg-wrap svg g.svg-agent-group", timeout=8000)
                page.wait_for_timeout(500)

                # Screenshot 2: Completed 9-Role SVG Topology + TECHDOCS_SCOUT Telemetry Drawer
                page.locator('#legion-topology-svg-wrap g.svg-agent-group[data-stage="TECHDOCS_SCOUT"]').click()
                page.wait_for_selector("#stage-telemetry-box:not([hidden])", timeout=5000)
                page.wait_for_timeout(200)
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-2-zero-url-scout-1280x800.png",
                    (1280, 800),
                )

                # Screenshot 3: Pure-SVG Outcome A/B Analytics Charts & Client Exports
                page.locator("#heading-patterns-export").scroll_into_view_if_needed()
                page.wait_for_timeout(250)
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-3-analytics-charts-1280x800.png",
                    (1280, 800),
                )

                # Screenshot 4: Case Explorer with Outcome B Copyable Draft & Goldfish Chips
                page.locator("#heading-cases").scroll_into_view_if_needed()
                page.wait_for_timeout(250)
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-4-outcome-b-cases-1280x800.png",
                    (1280, 800),
                )

                # Screenshot 5: Exact Source Quote Provenance Inspector Modal
                inspect_btns = page.locator(".claim-list button")
                if inspect_btns.count() > 0:
                    inspect_btns.first.click()
                    page.wait_for_selector("#quote-inspector-modal[open]", timeout=5000)
                    page.wait_for_timeout(200)
                    to_rgb_png(
                        page.screenshot(),
                        ASSETS_DIR / "screenshot-5-quote-provenance-1280x800.png",
                        (1280, 800),
                    )
                    page.click("#btn-close-inspector")

            assert len(page_errors) == 0, f"CWS zip page errors: {page_errors}"
            assert len(console_errors) == 0, f"CWS zip console errors: {console_errors}"
            print(f"[3/4] Loaded unzipped CWS zip in real Chrome ({ext_id}): 0 pageErrors, 0 consoleErrors, captured 5 1280x800 RGB PNGs.")
        finally:
            ctx.close()

    # Copy key CWS visual assets into artifacts dir for multimodal inspection & embedding
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    for fname in (
        "icon-128.png",
        "promo-small-440x280.png",
        "promo-marquee-1400x560.png",
        "screenshot-1-console-topology-1280x800.png",
        "screenshot-2-zero-url-scout-1280x800.png",
        "screenshot-4-outcome-b-cases-1280x800.png",
    ):
        src = ASSETS_DIR / fname
        if src.is_file():
            shutil.copy2(src, ARTIFACT_DIR / f"cws_{fname}")

    # Verify exact pixel dimensions and color mode of every CWS asset
    expected_specs = {
        "icon-128.png": ((128, 128), "RGBA"),
        "promo-small-440x280.png": ((440, 280), "RGB"),
        "promo-marquee-1400x560.png": ((1400, 560), "RGB"),
        "screenshot-1-console-topology-1280x800.png": ((1280, 800), "RGB"),
        "screenshot-2-zero-url-scout-1280x800.png": ((1280, 800), "RGB"),
        "screenshot-3-analytics-charts-1280x800.png": ((1280, 800), "RGB"),
        "screenshot-4-outcome-b-cases-1280x800.png": ((1280, 800), "RGB"),
        "screenshot-5-quote-provenance-1280x800.png": ((1280, 800), "RGB"),
    }
    for name, (dims, mode) in expected_specs.items():
        p = ASSETS_DIR / name
        im = Image.open(p)
        assert im.size == dims, f"{name}: expected {dims}, got {im.size}"
        assert im.mode == mode, f"{name}: expected mode {mode}, got {im.mode}"
    print("[4/4] Verified exact Chrome Web Store dimensions & color modes for all 8 visual assets!")


def main():
    parser = argparse.ArgumentParser(description="Build & verify Chrome Web Store Pure release package.")
    parser.add_argument("--cws-pure", action="store_true", help="Build & statically verify deterministic CWS Pure ZIP + SHA256SUMS only (no Playwright).")
    parser.add_argument("--output-dir", type=pathlib.Path, default=None, help="Optional output directory for --cws-pure.")
    args = parser.parse_args()

    if args.cws_pure:
        zip_path = package_cws_zip(output_dir=args.output_dir)
        print(str(zip_path))
        return

    from PIL import Image as _Image  # noqa: F401
    from playwright.sync_api import sync_playwright
    globals()["Image"] = _Image
    with sync_playwright() as p:
        generate_icons_and_promos(p)
        zip_path = package_cws_zip(output_dir=args.output_dir)
        verify_cws_zip_and_capture_1280x800_screenshots(p, zip_path)


if __name__ == "__main__":
    main()
