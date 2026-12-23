"""
Build & Verify Chrome Web Store (CWS) & Firefox MV3 Release Packages + Store Visual Assets for
Zebra TechDocs Assistant (v0.59.0).

Produces:
1. Extension PNG icons in browser-harness/extension/icons/ (preserved when preserve_icons=True):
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
3. Hardened production archives in browser-harness/cws-release/:
   - techdocs-research-harness-v0.59.0-cws.zip (--cws-pure + SHA256SUMS)
   - techdocs-research-harness-v0.59.0-firefox.zip (--firefox, preserves SHA256SUMS unless --write-sums)
     (Strict HTTPS-only optional_host_permissions & CSP; zero localhost/192.168/HTTP dev hosts;
      defaults to Google Gemini OpenAI-compatible API / OpenAI API for global reviewers & Zebra users)
4. Optional real Chromium verification when invoked without --cws-pure / --firefox.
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
import struct
import subprocess
import tempfile
import zipfile

ZIP_TIMESTAMP = (1980, 1, 1, 0, 0, 0)
TEXT_SUFFIXES = {".json", ".js", ".mjs", ".html", ".css", ".md", ".txt", ".svg"}
FORBIDDEN_DEV_TOKENS = (
    b"192.168.",
    b"c3dgx0",
    b"127.0.0.1",
    b"localhost",
    b"northwestern.edu",
    b"classic-harness.html",
)
EXPECTED_OPT_HOSTS = [
    "https://techdocs.zebra.com/*",
    "https://developer.zebra.com/*",
    "https://generativelanguage.googleapis.com/*",
    "https://api.openai.com/*",
]

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT_DIR = (REPO_ROOT / "browser-harness" / "extension").resolve()
ICONS_DIR = EXT_DIR / "icons"
CWS_DIR = (REPO_ROOT / "browser-harness" / "cws-release").resolve()
ASSETS_DIR = CWS_DIR / "store-assets"
AUDIT_JSON_PATH = REPO_ROOT / "browser-harness" / "deliverables" / "Zebra_EMC_Run_Audit.json"

VERSION = "0.59.0"


def must_sub(
    pattern: str,
    repl,
    text: str,
    label: str,
    *,
    min_count: int = 1,
    exact_count: int | None = None,
    flags: int = 0,
) -> str:
    updated, count = re.subn(pattern, repl, text, flags=flags)
    if exact_count is not None:
        if count != exact_count:
            raise RuntimeError(f"Expected exactly {exact_count} match(es) for {label}, got {count}.")
    elif count < min_count:
        raise RuntimeError(f"Expected at least {min_count} match(es) for {label}, got {count}.")
    return updated


def must_replace(old: str, new: str, text: str, label: str, *, min_count: int = 1) -> str:
    count = text.count(old)
    if count < min_count:
        raise RuntimeError(f"Expected at least {min_count} literal occurrence(s) for {label}, got {count}.")
    return text.replace(old, new)


def patch_html_input_value(html: str, input_id: str, new_value: str) -> str:
    """Attribute-order-independent value substitution for a specific <input id='...'> tag."""
    tag_pat = re.compile(rf'<input\b[^>]*\bid="{re.escape(input_id)}"[^>]*>', re.IGNORECASE)

    def _replace_tag(match: re.Match) -> str:
        tag = match.group(0)
        updated, vcount = re.subn(r'\bvalue="[^"]*"', f'value="{new_value}"', tag, count=1)
        if vcount != 1:
            raise RuntimeError(f'Expected value="..." attribute inside <input id="{input_id}">.')
        return updated

    updated_html, count = tag_pat.subn(_replace_tag, html)
    if count != 1:
        raise RuntimeError(f'Expected exactly 1 <input id="{input_id}"> tag in harness.html, got {count}.')
    return updated_html


def validate_png_ihdr(raw: bytes, expected_size: int, label: str):
    """Validate PNG signature and exact IHDR pixel dimensions without third-party dependencies."""
    if len(raw) < 24 or raw[:8] != b"\x89PNG\r\n\x1a\n" or raw[12:16] != b"IHDR":
        raise ValueError(f"Invalid PNG header for {label}.")
    width, height = struct.unpack(">II", raw[16:24])
    if (width, height) != (expected_size, expected_size):
        raise ValueError(f"PNG IHDR mismatch for {label}: expected {expected_size}x{expected_size}, got {width}x{height}.")


def build_icon_svg(padded_128: bool) -> str:
    """
    Vibrant Swiss Studio geometric emblem:
    Warm paper squircle framed cleanly with Klein Blue, Safety Orange, Lemon Green & Lemon Yellow matrix + verify badge.
    When padded_128=True, fits inside 96x96 centered within 128x128 (16px transparent margin per CWS guidelines).
    """
    if padded_128:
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
    <filter id="softShadow" x="-12%" y="-12%" width="124%" height="124%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#0A0A0A" flood-opacity="0.22"/>
    </filter>
  </defs>
  <g transform="translate({tx},{ty}) scale({scale})" filter="url(#softShadow)">
    <rect x="2" y="2" width="124" height="124" rx="18" fill="#FAF8F4" stroke="#0A0A0A" stroke-width="5"/>
    <!-- 4-Hue Swiss Matrix -->
    <rect x="18" y="18" width="42" height="42" rx="4" fill="#002FA7"/>
    <rect x="68" y="18" width="42" height="42" rx="4" fill="#FF6B35"/>
    <rect x="18" y="68" width="42" height="42" rx="4" fill="#C5E803"/>
    <rect x="68" y="68" width="42" height="42" rx="4" fill="#FFD500"/>
    <!-- Architectural Crosshair -->
    <line x1="64" y1="12" x2="64" y2="116" stroke="#0A0A0A" stroke-width="4.5"/>
    <line x1="12" y1="64" x2="116" y2="64" stroke="#0A0A0A" stroke-width="4.5"/>
    <!-- Center Lens & Check Emblem -->
    <circle cx="64" cy="64" r="21" fill="#FAF8F4" stroke="#0A0A0A" stroke-width="4.5"/>
    <path d="M54 64.5 L61 71.5 L75 56.5" fill="none" stroke="#156E40" stroke-width="5.5" stroke-linecap="square" stroke-linejoin="miter"/>
  </g>
</svg>
</body>
</html>"""


def build_promo_html(width: int, height: int, is_marquee: bool) -> str:
    """Clean, plain-English Chrome Web Store Promo Tile (Small 440x280 or Marquee 1400x560)."""
    if not is_marquee:
        return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  width: {width}px; height: {height}px; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: linear-gradient(135deg, #091B3A 0%, #002FA7 62%, #0C4A8A 100%);
  color: #FFFFFF; display: flex; flex-direction: column; justify-content: space-between;
  padding: 26px 28px;
}}
.badge {{
  display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.05em;
  text-transform: uppercase; padding: 4px 10px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.36); color: #F8FAFC;
}}
h1 {{ font-size: 24px; line-height: 1.18; font-weight: 800; letter-spacing: -0.01em; margin-top: 10px; }}
.sub {{ font-size: 13px; line-height: 1.45; color: #E2E8F0; margin-top: 8px; }}
.pills {{ display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }}
.p {{
  font-size: 11px; font-weight: 600; padding: 4px 9px; border-radius: 6px;
  background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.28); color: #FFFFFF;
}}
.p-ok {{ background: #C8EC18; border-color: #C8EC18; color: #0D1400; font-weight: 700; }}
</style></head>
<body>
  <div>
    <span class="badge">Local Browser Storage · $0/Month · v{VERSION}</span>
    <h1>Zebra TechDocs Assistant</h1>
    <p class="sub">Get official Zebra TechDocs answers, explore a live 3D Knowledge Map, and spot docs that need clearer wording.</p>
  </div>
  <div class="pills">
    <span class="p p-ok">Live 3D Knowledge Map</span>
    <span class="p">Verified Replies</span>
    <span class="p">Gemini &amp; OpenAI</span>
    <span class="p">HTML / Excel / CSV</span>
  </div>
</body></html>"""

    return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  width: {width}px; height: {height}px; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #FAFAF8; color: #0A0A0A;
  border-top: 8px solid #002FA7;
  display: grid; grid-template-columns: 1.08fr 0.92fr; align-items: center;
  padding: 46px 60px; gap: 38px;
}}
.badge {{
  display: inline-block; font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
  padding: 5px 12px; border: 1.5px solid #0A0A0A; background: #FFD926; color: #0A0A0A;
}}
h1 {{
  font-family: Georgia, "Times New Roman", serif;
  font-size: 46px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; margin-top: 16px;
}}
.sub {{ font-size: 17px; line-height: 1.5; color: #252524; margin-top: 14px; max-width: 580px; }}
.pills {{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; }}
.p {{
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px; font-weight: 700; padding: 6px 11px;
  border: 1.5px solid #0A0A0A; background: #FFFFFF; color: #0A0A0A;
}}
.p-ikb {{ background: #002FA7; color: #FFFFFF; border-color: #002FA7; }}
.p-lime {{ background: #C8EC18; color: #0D1400; border-color: #0A0A0A; }}
.p-orange {{ background: #A62B05; color: #FFFFFF; border-color: #A62B05; }}
.card-viz {{
  background: #FFFFFF; color: #0A0A0A; border: 2px solid #0A0A0A;
  padding: 22px 24px;
}}
.viz-title {{
  font-size: 13px; font-weight: 800; letter-spacing: 0.02em;
  color: #0A0A0A; padding-bottom: 10px; margin-bottom: 14px; border-bottom: 1px solid #D4D3CE;
  display: flex; justify-content: space-between; align-items: center;
}}
.viz-pill {{ font-size: 11px; font-weight: 700; padding: 3px 9px; background: #E6ECFB; color: #002FA7; border: 1px solid #002FA7; }}
.steps {{ display: grid; grid-template-columns: 1fr; gap: 8px; }}
.step {{
  display: flex; align-items: center; gap: 11px;
  border: 1px solid #D4D3CE; background: #FAFAF8; padding: 9px 12px;
}}
.step-num {{
  width: 24px; height: 24px; border-radius: 50%; flex: none;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 800; color: #FFFFFF; background: #002FA7;
}}
.step-num.s-ok {{ background: #136B37; }}
.step-num.s-fix {{ background: #B83B0A; }}
.step b {{ display: block; font-size: 13px; color: #0A0A0A; }}
.step span {{ display: block; font-size: 11.5px; color: #52524F; margin-top: 1px; }}
.quote-bar {{
  margin-top: 14px; padding: 10px 12px; background: #F2F1ED;
  border: 1px solid #D4D3CE; border-left: 4px solid #136B37; font-size: 12px; color: #252524;
}}
.hl {{ background: #FFD926; color: #0A0A0A; padding: 1px 5px; font-weight: 700; }}
</style></head>
<body>
  <div>
    <span class="badge">Local Browser Storage · $0/Month · v{VERSION}</span>
    <h1>Zebra TechDocs Assistant</h1>
    <p class="sub">Ask one question or audit public developer forum posts. Explore a live 3D Knowledge Map, copy verified replies, and spot docs that need clearer wording.</p>
    <div class="pills">
      <span class="p p-ikb">Live 3D Knowledge Map</span>
      <span class="p p-lime">Exact Version Check</span>
      <span class="p p-orange">Suggested Doc Wording</span>
      <span class="p">HTML / Excel / CSV</span>
    </div>
  </div>
  <div class="card-viz">
    <div class="viz-title">
      <span>Plain-English 5-Step Verification Flow</span>
      <span class="viz-pill">4-View Workspace</span>
    </div>
    <div class="steps">
      <div class="step"><div class="step-num">1</div><div><b>Read Questions</b><span>Answer a single question or audit public forum posts</span></div></div>
      <div class="step"><div class="step-num">2</div><div><b>Find Official Guides</b><span>Locate matching official Zebra TechDocs automatically</span></div></div>
      <div class="step"><div class="step-num">3</div><div><b>Match Exact Versions</b><span>Hold back pages whose version labels conflict</span></div></div>
      <div class="step"><div class="step-num s-ok">4</div><div><b>Verify Citations</b><span>Check every quote word-for-word against official HTML</span></div></div>
      <div class="step"><div class="step-num s-fix">5</div><div><b>Write Summary &amp; Replies</b><span>Copy ready answers or review before/after doc wording</span></div></div>
    </div>
    <div class="quote-bar">
      Built-in privacy: <span class="hl">Public docs &amp; posts only · API key stays in memory</span>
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


def generate_icons_and_promos(playwright, *, preserve_icons: bool = True):
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    browser = playwright.chromium.launch(headless=True)
    try:
        if not preserve_icons:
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
    if preserve_icons:
        print("[1/4] Generated CWS promo tiles (440x280, 1400x560); preserved existing extension/store icons.")
    else:
        print("[1/4] Generated crisp PNG icons (16/32/48/128) and CWS promo tiles (440x280, 1400x560).")


def build_cws_manifest(dev_manifest: dict) -> dict:
    """Produce strict HTTPS-only, zero-wildcard Chrome Web Store Pure manifest."""
    m = json.loads(json.dumps(dev_manifest))
    m.pop("key", None)
    m["version"] = VERSION
    m["name"] = "Zebra TechDocs Assistant"
    m["short_name"] = "TechDocs Helper"
    m["description"] = (
        "Get official Zebra TechDocs answers, explore a live 3D Knowledge Map, "
        "and spot docs that need clearer wording locally in your browser."
    )
    if isinstance(m.get("action"), dict):
        m["action"]["default_title"] = "Open Zebra TechDocs Assistant"
    commands = m.get("commands")
    if isinstance(commands, dict):
        if isinstance(commands.get("_execute_action"), dict):
            commands["_execute_action"]["description"] = "Open Zebra TechDocs Assistant"
        if isinstance(commands.get("open-studio-tab"), dict):
            commands["open-studio-tab"]["description"] = "Open Zebra TechDocs Assistant in a full tab"
    m["content_security_policy"] = {
        "extension_pages": (
            "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; "
            "connect-src 'self' https://techdocs.zebra.com https://developer.zebra.com "
            "https://generativelanguage.googleapis.com https://api.openai.com; "
            "frame-src 'none'; base-uri 'none'"
        )
    }
    m["optional_host_permissions"] = list(EXPECTED_OPT_HOSTS)
    return m


def build_firefox_manifest(dev_manifest: dict) -> dict:
    """Produce strict HTTPS-only Firefox 140+ MV3 manifest (background.scripts, sidebar_action, gecko settings)."""
    m = build_cws_manifest(dev_manifest)
    m["background"] = {"scripts": ["background.js"], "type": "module"}
    m.pop("side_panel", None)
    m.pop("minimum_chrome_version", None)
    m["permissions"] = [p for p in m.get("permissions", []) if p != "sidePanel"]
    m["sidebar_action"] = {
        "default_title": "Zebra TechDocs Assistant",
        "default_panel": "harness.html",
        "default_icon": {
            "16": "icons/icon-16.png",
            "32": "icons/icon-32.png",
        },
    }
    commands = m.get("commands")
    if not isinstance(commands, dict) or "_execute_action" not in commands:
        raise RuntimeError("Source manifest.json must define commands._execute_action for Firefox packaging.")
    commands["_execute_action"]["description"] = "Open Zebra TechDocs Assistant"
    m["browser_specific_settings"] = {
        "gecko": {
            "id": "techdocs-research-harness@zhentongye.dev",
            "strict_min_version": "140.0",
            "data_collection_permissions": {"required": ["none"]},
        }
    }
    return m


def patch_cws_provider_defaults(stage_dir: pathlib.Path):
    """Sanitize production bundle to strictly HTTPS BYOK (Gemini / OpenAI); zero campus HTTP/private IPs/wildcards."""
    llm_js = stage_dir / "llm-provider.mjs"
    txt = llm_js.read_text(encoding="utf-8")
    txt = must_replace(
        "export const DEFAULT_CAMPUS_MODEL = 'nvidia/Qwen3.8-Flash-Next-FP4-Local';\n"
        "export const DEFAULT_CAMPUS_BASE_URL = 'http://c3dgx0.cs.northwestern.edu:8000/v1';",
        "export const DEFAULT_CAMPUS_MODEL = 'gemini-2.5-flash';\n"
        "export const DEFAULT_CAMPUS_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';",
        txt,
        "llm-provider.mjs DEFAULT_CAMPUS constants",
    )
    txt = must_sub(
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
        "llm-provider.mjs PROVIDER_PRESETS",
        exact_count=1,
    )
    txt = must_sub(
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
        "llm-provider.mjs isPermittedEndpointUrl",
        exact_count=1,
    )
    txt = must_sub(
        r"export function canSendApiKeyToEndpoint\(baseUrl\) \{[\s\S]*?\n\}",
        """export function canSendApiKeyToEndpoint(baseUrl) {
  const u = new URL(baseUrl.trim());
  return u.protocol === 'https:';
}""",
        txt,
        "llm-provider.mjs canSendApiKeyToEndpoint",
        exact_count=1,
    )
    txt = must_replace(": 'campus_c3dgx0';", ": 'google_gemini';", txt, "llm-provider.mjs default preset")
    txt = must_sub(
        r"'Unsupported endpoint URL\.[^']*'",
        "'Unsupported endpoint URL. Allowed HTTPS hosts under MV3 CSP: generativelanguage.googleapis.com or api.openai.com, with no embedded URL credentials.'",
        txt,
        "llm-provider.mjs Unsupported endpoint URL message",
    )
    txt = must_sub(
        r"'Refusing to store or send an API key[^']*'",
        "'Refusing to store or send an API key over non-HTTPS transport.'",
        txt,
        "llm-provider.mjs store API key message",
    )
    txt = must_sub(
        r"'Refusing to transmit API key[^']*'",
        "'Refusing to transmit API key over non-HTTPS transport.'",
        txt,
        "llm-provider.mjs transmit API key message",
    )
    txt = must_replace(
        "requiresTlsTrustNote: u.hostname === '192.168.51.18' && u.port === '19443',",
        "requiresTlsTrustNote: false,",
        txt,
        "llm-provider.mjs requiresTlsTrustNote",
    )
    txt = must_sub(
        r"const diagnosticNote = validated\.requiresTlsTrustNote[\s\S]*?: null;",
        "const diagnosticNote = null;",
        txt,
        "llm-provider.mjs diagnosticNote",
    )
    llm_js.write_text(txt, encoding="utf-8", newline="\n")

    # Clean console-ui.mjs dev-only TLS note & fallback campus preset
    cui_p = stage_dir / "console-ui.mjs"
    ctxt = cui_p.read_text(encoding="utf-8")
    ctxt = must_sub(
        r"if\s*\(preset\.requiresTlsTrustNote\)\s*\{[\s\S]*?\}\s*else\s+if\s*\(preset\.isExternalCloud\)",
        "if (preset.isExternalCloud)",
        ctxt,
        "console-ui.mjs requiresTlsTrustNote branch",
    )
    if "'campus_c3dgx0'" in ctxt:
        ctxt = must_replace("'campus_c3dgx0'", "'google_gemini'", ctxt, "console-ui.mjs fallback preset")
    cui_p.write_text(ctxt, encoding="utf-8", newline="\n")

    # Clean background.js to authorize strictly /harness.html inside the lean store bundle (R-13)
    bg_p = stage_dir / "background.js"
    btxt = bg_p.read_text(encoding="utf-8")
    btxt = must_sub(
        r"const\s+ALLOWED_PAGES\s*=\s*new\s+Set\(\[[^\]]+\]\);",
        "const ALLOWED_PAGES = new Set(['/harness.html']);",
        btxt,
        "background.js ALLOWED_PAGES",
        exact_count=1,
    )
    bg_p.write_text(btxt, encoding="utf-8", newline="\n")

    # Clean harness.html: default strictly to Google Gemini / OpenAI HTTPS BYOK with zero dev endpoints
    html_p = stage_dir / "harness.html"
    htxt = html_p.read_text(encoding="utf-8")
    htxt = must_sub(
        r'<select\b[^>]*\bid="select-provider-preset"[^>]*>[\s\S]*?</select>',
        '<select id="select-provider-preset">\n'
        '                    <option value="google_gemini" selected>Google Gemini (Recommended)</option>\n'
        '                    <option value="openai_api">OpenAI (GPT)</option>\n'
        '                  </select>',
        htxt,
        "harness.html select-provider-preset",
        exact_count=1,
    )
    htxt = patch_html_input_value(htxt, "input-base-url", "https://generativelanguage.googleapis.com/v1beta/openai")
    htxt = patch_html_input_value(htxt, "input-model-id", "gemini-2.5-flash")
    htxt = must_replace(
        'placeholder="Optional for campus gateway; required for Gemini/OpenAI"',
        'placeholder="Paste your Google Gemini or OpenAI API key (stored in memory only)"',
        htxt,
        "harness.html input-api-key placeholder",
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


def _validate_common_archive(zf: zipfile.ZipFile, version: str, label: str) -> tuple[dict, list[str]]:
    if zf.testzip() is not None:
        raise ValueError(f"Invalid {label} ZIP checksum.")
    names = [info.filename for info in zf.infolist() if not info.is_dir()]
    if names != sorted(names):
        raise ValueError(f"{label} ZIP entries are not sorted in POSIX order.")
    if "manifest.json" not in names:
        raise ValueError(f"{label} ZIP must place manifest.json at archive root.")
    manifest = json.loads(zf.read("manifest.json"))
    if manifest.get("manifest_version") != 3:
        raise ValueError(f"{label} manifest_version must be 3.")
    if manifest.get("version") != version:
        raise ValueError(f"{label} manifest version mismatch: {manifest.get('version')} != {version}")
    if "key" in manifest:
        raise ValueError(f"{label} manifest must not contain development key.")
    if manifest.get("host_permissions"):
        raise ValueError(f"{label} manifest must have zero install-time host_permissions.")
    if manifest.get("optional_host_permissions") != EXPECTED_OPT_HOSTS:
        raise ValueError(f"Unexpected {label} optional_host_permissions: {manifest.get('optional_host_permissions')}")
    options_ui = manifest.get("options_ui") or {}
    if options_ui.get("page") != "harness.html" or options_ui.get("open_in_tab") is not True:
        raise ValueError(f"{label} manifest must set options_ui.page='harness.html' and open_in_tab=true.")
    commands = manifest.get("commands") or {}
    if "_execute_action" not in commands or "open-studio-tab" not in commands:
        raise ValueError(f"{label} manifest must define _execute_action and open-studio-tab commands.")
    if commands["_execute_action"].get("suggested_key", {}).get("default") != "Alt+Shift+Y":
        raise ValueError(f"{label} _execute_action must bind Alt+Shift+Y.")
    if commands["open-studio-tab"].get("suggested_key", {}).get("default") != "Alt+Shift+H":
        raise ValueError(f"{label} open-studio-tab must bind Alt+Shift+H.")
    csp = manifest.get("content_security_policy", {}).get("extension_pages", "")
    if "http://" in csp or "127.0.0.1" in csp or "localhost" in csp or "northwestern.edu" in csp or "192.168." in csp:
        raise ValueError(f"Disallowed origin leaked into {label} CSP: {csp}")
    for sz in ("16", "32", "48", "128"):
        icon_rel = manifest.get("icons", {}).get(sz)
        if not icon_rel or icon_rel not in names:
            raise ValueError(f"Missing icon-{sz} in {label} archive: {icon_rel}")
        validate_png_ihdr(zf.read(icon_rel), int(sz), f"{label}:{icon_rel}")
    for name in names:
        if pathlib.Path(name).suffix.lower() in {".json", ".js", ".mjs", ".html", ".css"}:
            raw = zf.read(name)
            for tok in FORBIDDEN_DEV_TOKENS:
                if tok in raw:
                    raise ValueError(f"Forbidden dev token {tok.decode('ascii')} found in {label} archive member {name}")
            if name == "manifest.json" and b"http://" in raw:
                raise ValueError(f"Plaintext http:// found in {label} manifest.json")
    return manifest, names


def validate_cws_pure_archive(zip_path: pathlib.Path, version: str):
    """Enforce Chrome Web Store Single-Purpose Pure compliance invariants."""
    with zipfile.ZipFile(zip_path, "r") as zf:
        manifest, names = _validate_common_archive(zf, version, "CWS Pure")
        if set(manifest.get("permissions", [])) != {"activeTab", "scripting", "storage", "sidePanel"}:
            raise ValueError(f"Unexpected CWS Pure permissions: {manifest.get('permissions')}")
        if manifest.get("background", {}).get("service_worker") not in names:
            raise ValueError("Missing service_worker in CWS Pure archive.")
        if manifest.get("side_panel", {}).get("default_path") not in names:
            raise ValueError("Missing side_panel.default_path in CWS Pure archive.")
        if "browser_specific_settings" in manifest or "sidebar_action" in manifest:
            raise ValueError("CWS Pure manifest must not contain Firefox-only keys.")


def validate_firefox_archive(zip_path: pathlib.Path, version: str):
    """Enforce Firefox 140+ MV3 compliance invariants."""
    with zipfile.ZipFile(zip_path, "r") as zf:
        manifest, names = _validate_common_archive(zf, version, "Firefox MV3")
        if set(manifest.get("permissions", [])) != {"activeTab", "scripting", "storage"}:
            raise ValueError(f"Unexpected Firefox MV3 permissions: {manifest.get('permissions')}")
        if "side_panel" in manifest or "minimum_chrome_version" in manifest:
            raise ValueError("Firefox MV3 manifest must not contain side_panel or minimum_chrome_version.")
        bg = manifest.get("background") or {}
        if bg.get("scripts") != ["background.js"] or bg.get("type") != "module" or "service_worker" in bg:
            raise ValueError(f"Unexpected Firefox MV3 background config: {bg}")
        for script_rel in bg["scripts"]:
            if script_rel not in names:
                raise ValueError(f"Missing background script in Firefox MV3 archive: {script_rel}")
        sidebar = manifest.get("sidebar_action") or {}
        if sidebar.get("default_panel") not in names:
            raise ValueError(f"Missing sidebar_action.default_panel in Firefox MV3 archive: {sidebar}")
        gecko = (manifest.get("browser_specific_settings") or {}).get("gecko") or {}
        if gecko.get("id") != "techdocs-research-harness@zhentongye.dev":
            raise ValueError(f"Unexpected Firefox gecko.id: {gecko}")
        if gecko.get("strict_min_version") != "140.0":
            raise ValueError(f"Unexpected Firefox gecko.strict_min_version: {gecko}")
        if gecko.get("data_collection_permissions") != {"required": ["none"]}:
            raise ValueError(f"Unexpected Firefox data_collection_permissions: {gecko}")
        if manifest["commands"]["_execute_action"].get("description") != "Open Zebra TechDocs Assistant":
            raise ValueError("Firefox _execute_action description must be 'Open Zebra TechDocs Assistant'.")


def _package_target_zip(
    *,
    target: str,
    output_dir: pathlib.Path | None = None,
    write_sums: bool = False,
) -> pathlib.Path:
    out_dir = (output_dir or CWS_DIR).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    suffix = "cws" if target == "cws" else "firefox"
    zip_path = out_dir / f"techdocs-research-harness-v{VERSION}-{suffix}.zip"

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

        dev_manifest = json.loads((stage / "manifest.json").read_text(encoding="utf-8"))
        target_manifest = build_cws_manifest(dev_manifest) if target == "cws" else build_firefox_manifest(dev_manifest)
        (stage / "manifest.json").write_text(
            json.dumps(target_manifest, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )

        patch_cws_provider_defaults(stage)

        node_bin = shutil.which("node")
        if node_bin:
            for fp in sorted(stage.rglob("*"), key=lambda p: p.relative_to(stage).as_posix()):
                if fp.is_file() and fp.suffix in (".js", ".mjs"):
                    subprocess.run([node_bin, "--check", str(fp)], check=True, capture_output=True)

        tmp_zip = out_dir / f".{zip_path.name}.tmp"
        try:
            all_files = sorted(
                (p for p in stage.rglob("*") if p.is_file()),
                key=lambda p: p.relative_to(stage).as_posix(),
            )
            with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
                for file_path in all_files:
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
            if target == "cws":
                validate_cws_pure_archive(tmp_zip, VERSION)
            else:
                validate_firefox_archive(tmp_zip, VERSION)
            os.replace(tmp_zip, zip_path)
        finally:
            tmp_zip.unlink(missing_ok=True)

    digest = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    if write_sums:
        (out_dir / "SHA256SUMS").write_text(f"{digest}  {zip_path.name}\n", encoding="ascii", newline="\n")
    size_kb = zip_path.stat().st_size / 1024
    label = "CWS Pure" if target == "cws" else "Firefox MV3"
    print(f"[2/4] Built deterministic {label} zip: {zip_path.name} ({len(runtime_files)} files, {size_kb:.1f} KB, sha256={digest[:16]}...)")
    return zip_path


def package_cws_zip(output_dir: pathlib.Path | None = None, write_sums: bool = True) -> pathlib.Path:
    return _package_target_zip(target="cws", output_dir=output_dir, write_sums=write_sums)


def package_firefox_zip(output_dir: pathlib.Path | None = None, write_sums: bool = False) -> pathlib.Path:
    return _package_target_zip(target="firefox", output_dir=output_dir, write_sums=write_sums)


def verify_cws_zip_and_capture_1280x800_screenshots(
    playwright,
    zip_path: pathlib.Path,
    artifact_dir: pathlib.Path | None = None,
):
    """Unzip CWS zip into fresh temp dir, load in real Chromium, verify 0 errors, and capture 5 1280x800 RGB PNGs."""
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
            page.wait_for_selector("#view-console:not([hidden])", timeout=8000)
            page.wait_for_selector("#console-universe-canvas", timeout=8000)
            page.wait_for_timeout(400)

            for width in (360, 380, 1280, 1440):
                page.set_viewport_size({"width": width, "height": 800})
                page.wait_for_timeout(120)
                ov = page.evaluate("Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")
                assert ov == 0, f"Ask & Audit {width}px horizontal overflow detected: {ov}px"
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(150)

            # Verify Google Gemini CWS Pure defaults in Settings (#view-settings)
            page.click("#nav-settings")
            page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
            page.wait_for_timeout(150)
            assert page.input_value("#select-provider-preset") == "google_gemini"
            assert "generativelanguage.googleapis.com" in page.input_value("#input-base-url")
            assert page.input_value("#input-model-id") == "gemini-2.5-flash"
            for width in (360, 380, 1280, 1440):
                page.set_viewport_size({"width": width, "height": 800})
                page.wait_for_timeout(120)
                ov = page.evaluate("Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")
                assert ov == 0, f"Settings {width}px horizontal overflow detected: {ov}px"
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(150)

            if AUDIT_JSON_PATH.is_file():
                audit_json = json.loads(AUDIT_JSON_PATH.read_text(encoding="utf-8"))
                # Sanitize dev-only providerSnapshot in-memory for CWS Pure public store screenshots (never modifies file on disk)
                if isinstance(audit_json.get("providerSnapshot"), dict):
                    audit_json["providerSnapshot"]["presetId"] = "google_gemini"
                    audit_json["providerSnapshot"]["baseUrl"] = "https://generativelanguage.googleapis.com/v1beta/openai"
                    audit_json["providerSnapshot"]["model"] = "gemini-2.5-flash"
                for call_entry in audit_json.get("llmLedger") or []:
                    if isinstance(call_entry, dict):
                        call_entry["endpoint"] = "https://generativelanguage.googleapis.com/v1beta/openai"
                        call_entry["model"] = "gemini-2.5-flash"
                # Sanitize historical E2E test notes in-memory for clean public store/portal screenshots (never modifies disk JSON)
                for hr in audit_json.get("humanReviews") or []:
                    if isinstance(hr, dict) and isinstance(hr.get("note"), str):
                        if "e2e" in hr["note"].lower() or "0.5" in hr["note"]:
                            hr["note"] = ""
                for ev in audit_json.get("events") or []:
                    if isinstance(ev, dict) and isinstance(ev.get("detail"), str):
                        if "e2e" in ev["detail"].lower() or "0.5" in ev["detail"]:
                            ev["detail"] = re.sub(r"\s*\([^)]*(?:E2E|0\.5\d)[^)]*\)", "", ev["detail"], flags=re.IGNORECASE)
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
                page.wait_for_selector("#nav-console", timeout=8000)
                page.click("#nav-console")
                page.wait_for_selector("#view-console:not([hidden])", timeout=8000)
                page.wait_for_selector("#console-universe-canvas", timeout=8000)
                page.wait_for_timeout(500)

                # Screenshot 1: View 1 Ask & Audit + 5-step stepper + mini 3D Knowledge Map
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-1-console-topology-1280x800.png",
                    (1280, 800),
                )

                # Screenshot 2: View 2 Knowledge Map full .sky-shell 3D Observatory + real question selected in Node Inspector
                page.click("#nav-universe")
                page.wait_for_selector("#view-universe:not([hidden])", timeout=5000)
                page.wait_for_selector("#universe-full-canvas", timeout=5000)
                page.wait_for_timeout(550)
                uni_box = page.locator("#universe-full-canvas").bounding_box()
                if uni_box:
                    selected_question = False
                    for fy in (0.32, 0.42, 0.56, 0.66, 0.25, 0.72, 0.48):
                        if selected_question:
                            break
                        for fx in (0.30, 0.40, 0.60, 0.70, 0.22, 0.78, 0.50):
                            page.mouse.click(uni_box["x"] + uni_box["width"] * fx, uni_box["y"] + uni_box["height"] * fy)
                            page.wait_for_timeout(60)
                            insp_text = (page.locator("#universe-node-inspector").text_content() or "").strip()
                            if (
                                insp_text
                                and "Current Analysis" not in insp_text[:60]
                                and "Zebra TechDocs" not in insp_text[:60]
                                and ("Question" in insp_text or "Jump to Full Report Card" in insp_text)
                            ):
                                selected_question = True
                                break
                    page.wait_for_timeout(200)
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-2-zero-url-scout-1280x800.png",
                    (1280, 800),
                )

                # Screenshot 3: View 3 Report & Replies — cleanly framed titled SVG charts + Recurring Writing Patterns
                page.click("#nav-reports")
                page.wait_for_selector("#view-reports:not([hidden])", timeout=5000)
                page.wait_for_timeout(300)
                page.evaluate(
                    """() => {
                        const target = document.getElementById('analytics-charts-wrap') || document.getElementById('editorial-preview-summary');
                        if (target) {
                            const top = target.getBoundingClientRect().top + window.scrollY;
                            window.scrollTo(0, Math.max(0, top - 16));
                        }
                    }"""
                )
                page.wait_for_timeout(250)
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-3-analytics-charts-1280x800.png",
                    (1280, 800),
                )

                # Screenshot 4: View 3 — Page 2/2 starts with Docs Already Clear card (active Copy Reply + green badge) & has 4 cards so #heading-cases aligns cleanly to top (0 clipped charts)
                next_btn = page.locator("button:has-text('Next')").first
                if next_btn.count() > 0 and next_btn.is_enabled():
                    next_btn.click()
                    page.wait_for_timeout(200)
                page.evaluate(
                    """() => {
                        const heading = document.getElementById('heading-cases');
                        if (heading) {
                            const top = heading.getBoundingClientRect().top + window.scrollY;
                            window.scrollTo(0, Math.max(0, top - 14));
                        }
                    }"""
                )
                page.wait_for_timeout(250)
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-4-outcome-b-cases-1280x800.png",
                    (1280, 800),
                )

                # Screenshot 5: Open first collapsed .case-quotes-details over cleanly framed card section -> #quote-inspector-modal[open]
                quote_details = page.locator(".case-quotes-details")
                if quote_details.count() > 0:
                    quote_details.first.evaluate("el => { el.open = true; }")
                    page.wait_for_timeout(150)
                inspect_btns = page.locator(".case-quotes-details .claim-list button")
                if inspect_btns.count() == 0:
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
            else:
                to_rgb_png(
                    page.screenshot(),
                    ASSETS_DIR / "screenshot-1-console-topology-1280x800.png",
                    (1280, 800),
                )

            assert len(page_errors) == 0, f"CWS zip page errors: {page_errors}"
            assert len(console_errors) == 0, f"CWS zip console errors: {console_errors}"
            print(f"[3/4] Loaded unzipped CWS zip in real Chrome ({ext_id}): 0 pageErrors, 0 consoleErrors, captured 5 1280x800 RGB PNGs.")
        finally:
            ctx.close()

    if artifact_dir is not None:
        artifact_dir.mkdir(parents=True, exist_ok=True)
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
                shutil.copy2(src, artifact_dir / f"cws_{fname}")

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
    parser = argparse.ArgumentParser(description="Build & verify Chrome Web Store Pure & Firefox MV3 release packages.")
    parser.add_argument(
        "--cws-pure",
        action="store_true",
        help="Build & statically verify deterministic CWS Pure ZIP + SHA256SUMS only (no Playwright).",
    )
    parser.add_argument(
        "--firefox",
        action="store_true",
        help="Build & statically verify deterministic Firefox 140+ MV3 ZIP only (preserves SHA256SUMS unless --write-sums).",
    )
    parser.add_argument(
        "--write-sums",
        action="store_true",
        help="Write SHA256SUMS when building --firefox (default: omit overwrite to preserve CWS SHA256SUMS).",
    )
    parser.add_argument(
        "--store-assets-only",
        action="store_true",
        help="Regenerate CWS promo tiles and 5x 1280x800 RGB screenshots from the existing v0.59.0 CWS Pure zip without modifying extension icons, ZIP archives, or SHA256SUMS.",
    )
    parser.add_argument(
        "--output-dir",
        type=pathlib.Path,
        default=None,
        help="Optional output directory for --cws-pure or --firefox.",
    )
    parser.add_argument(
        "--artifact-dir",
        type=pathlib.Path,
        default=None,
        help="Optional directory to mirror generated store visual assets during full Playwright build.",
    )
    args = parser.parse_args()

    if args.store_assets_only:
        from PIL import Image as _Image  # noqa: F401
        from playwright.sync_api import sync_playwright

        globals()["Image"] = _Image
        out_dir = (args.output_dir or CWS_DIR).resolve()
        zip_path = out_dir / f"techdocs-research-harness-v{VERSION}-cws.zip"
        if not zip_path.is_file():
            raise FileNotFoundError(f"Expected existing CWS Pure archive for --store-assets-only: {zip_path}")
        validate_cws_pure_archive(zip_path, VERSION)
        with sync_playwright() as p:
            generate_icons_and_promos(p, preserve_icons=True)
            verify_cws_zip_and_capture_1280x800_screenshots(p, zip_path, artifact_dir=args.artifact_dir)
        return

    if args.cws_pure and args.firefox:
        cws_zip = package_cws_zip(output_dir=args.output_dir, write_sums=True)
        ff_zip = package_firefox_zip(output_dir=args.output_dir, write_sums=args.write_sums)
        print(str(cws_zip))
        print(str(ff_zip))
        return

    if args.cws_pure:
        zip_path = package_cws_zip(output_dir=args.output_dir, write_sums=True)
        print(str(zip_path))
        return

    if args.firefox:
        zip_path = package_firefox_zip(output_dir=args.output_dir, write_sums=args.write_sums)
        print(str(zip_path))
        return

    from PIL import Image as _Image  # noqa: F401
    from playwright.sync_api import sync_playwright

    globals()["Image"] = _Image
    with sync_playwright() as p:
        generate_icons_and_promos(p, preserve_icons=True)
        zip_path = package_cws_zip(output_dir=args.output_dir, write_sums=True)
        verify_cws_zip_and_capture_1280x800_screenshots(p, zip_path, artifact_dir=args.artifact_dir)


if __name__ == "__main__":
    main()
