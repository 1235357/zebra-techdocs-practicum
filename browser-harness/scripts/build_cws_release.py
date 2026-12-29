"""
Build & Verify Chrome Web Store (CWS) & Firefox MV3 Release Packages + Store Visual Assets for
Zebra TechDocs Assistant (v1.2.2).

Produces:
1. Extension PNG icons in browser-harness/extension/icons/ (regenerated in Variant A Qingzhi 2.0 palette when preserve_icons=False):
   - icon-16.png, icon-32.png, icon-48.png, icon-128.png (96x96 artwork + 16px transparent padding per CWS spec)
2. Chrome Web Store visual assets in browser-harness/cws-release/store-assets/:
   - icon-128.png (32-bit RGBA with transparent padding)
   - promo-small-440x280.png (24-bit RGB, zero alpha)
   - promo-marquee-1400x560.png (24-bit RGB, zero alpha)
   - screenshot-1-console-topology-1280x800.png (24-bit RGB, zero alpha — View 1 Ask & Audit)
   - screenshot-2-zero-url-scout-1280x800.png (24-bit RGB, zero alpha — View 2 Knowledge Map)
   - screenshot-3-analytics-charts-1280x800.png (24-bit RGB, zero alpha — View 3 Swarm 4-Tab Overview)
   - screenshot-4-outcome-b-cases-1280x800.png (24-bit RGB, zero alpha — View 4 Summary & Charts)
   - screenshot-5-quote-provenance-1280x800.png (24-bit RGB, zero alpha — View 5 Split Diff Cases)
3. Hardened production archives in browser-harness/cws-release/:
   - techdocs-research-harness-v1.2.2-cws.zip (--cws-pure + SHA256SUMS, exact 61 entries)
   - techdocs-research-harness-v1.2.2-firefox.zip (--firefox, exact 61 entries, dual-entry SHA256SUMS when built together)
     (Strict HTTPS-only optional_host_permissions & CSP with font-src 'self', default_locale 'en',
      zero localhost/192.168/HTTP dev hosts; defaults cleanly to No AI Key / Google Gemini / OpenAI)
4. Optional real Chromium verification when invoked without --cws-pure / --firefox.
"""

import argparse
import hashlib
import io
import json
import os
import pathlib
import posixpath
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
    "https://zebra-step5-relay.vercel.app/*",
    "https://co.air-outer.com/*",
    "https://generativelanguage.googleapis.com/*",
    "https://api.openai.com/*",
]

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT_DIR = (REPO_ROOT / "browser-harness" / "extension").resolve()
ICONS_DIR = EXT_DIR / "icons"
CWS_DIR = (REPO_ROOT / "browser-harness" / "cws-release").resolve()
ASSETS_DIR = CWS_DIR / "store-assets"
AUDIT_JSON_PATH = REPO_ROOT / "browser-harness" / "deliverables" / "Zebra_EMC_Run_Audit.json"

BANNED_NEON_HEXES = (
    b"#ff6b35",
    b"#c5e803",
    b"#ffd500",
    b"#2563eb",
    b"#60a5fa",
    b"#eff6ff",
    b"#172554",
)
VERSION = "1.2.2"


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
    Variant A Qingzhi 2.0 (Sunlit Paper 2.0) mineral geometric emblem:
    Warm cotton-paper squircle (#FBFAF8) framed in warm ink (#181715) with IKB (#002FA7),
    Mineral Terracotta (#9E3B28), Celadon Pine (#155E4A), and Mineral Ochre (#7D5612) tiles + check lens.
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
      <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" flood-color="#181715" flood-opacity="0.18"/>
    </filter>
  </defs>
  <g transform="translate({tx},{ty}) scale({scale})" filter="url(#softShadow)">
    <rect x="2" y="2" width="124" height="124" rx="18" fill="#FBFAF8" stroke="#181715" stroke-width="5"/>
    <!-- 4-Hue Variant A Mineral Matrix -->
    <rect x="18" y="18" width="42" height="42" rx="4" fill="#002FA7"/>
    <rect x="68" y="18" width="42" height="42" rx="4" fill="#9E3B28"/>
    <rect x="18" y="68" width="42" height="42" rx="4" fill="#155E4A"/>
    <rect x="68" y="68" width="42" height="42" rx="4" fill="#7D5612"/>
    <!-- Architectural Crosshair -->
    <line x1="64" y1="12" x2="64" y2="116" stroke="#181715" stroke-width="4" stroke-opacity="0.32"/>
    <line x1="12" y1="64" x2="116" y2="64" stroke="#181715" stroke-width="4" stroke-opacity="0.32"/>
    <!-- Center Lens & Check Emblem -->
    <circle cx="64" cy="64" r="21" fill="#FFFEFA" stroke="#181715" stroke-width="4.5"/>
    <path d="M54 64.5 L61 71.5 L75 56.5" fill="none" stroke="#155E4A" stroke-width="5.5" stroke-linecap="square" stroke-linejoin="miter"/>
  </g>
</svg>
</body>
</html>"""


def build_promo_html(width: int, height: int, is_marquee: bool) -> str:
    """Clean, plain-English Chrome Web Store Promo Tile in Variant A Qingzhi 2.0 palette (440x280 or 1400x560)."""
    if not is_marquee:
        return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  width: {width}px; height: {height}px; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #FBFAF8; color: #181715;
  border-top: 6px solid #002FA7;
  display: flex; flex-direction: column; justify-content: space-between;
  padding: 20px 24px 22px;
}}
.badge {{
  display: inline-block; font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 9.5px; font-weight: 700; letter-spacing: 0.04em;
  text-transform: uppercase; padding: 3px 8px;
  background: #F8F3E7; border: 1.5px solid #7D5612; color: #7D5612;
}}
h1 {{
  font-family: Georgia, "Times New Roman", serif;
  font-size: 25px; line-height: 1.14; font-weight: 700; letter-spacing: -0.02em; margin-top: 11px; color: #181715;
}}
.sub {{ font-size: 12.5px; line-height: 1.44; color: #2B2926; margin-top: 8px; }}
.pills {{ display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-top: 14px; }}
.p {{
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px; font-weight: 700; padding: 6px 8px; text-align: center;
  border: 1.5px solid #85827C; background: #FFFEFA; color: #181715;
}}
.p-ikb {{ background: #002FA7; color: #FFFEFA; border-color: #002FA7; }}
.p-ok {{ background: #155E4A; color: #FFFEFA; border-color: #155E4A; }}
.p-terracotta {{ background: #9E3B28; color: #FFFEFA; border-color: #9E3B28; }}
</style></head>
<body>
  <div>
    <span class="badge">Universal Docs Audit · Zebra Preset Built In</span>
    <h1>TechDocs Audit Assistant</h1>
    <p class="sub">Audit any docs or forum page with 10 offline rules, built-in Step-5 AI (or own key), and a 3D Knowledge Map.</p>
  </div>
  <div class="pills">
    <span class="p p-ikb">Any Docs + Zebra</span>
    <span class="p p-ok">10 Offline Rules</span>
    <span class="p p-terracotta">Built-in Step-5 AI</span>
    <span class="p">Excel / CSV / PDF</span>
  </div>
</body></html>"""

    return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  width: {width}px; height: {height}px; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #FBFAF8; color: #181715;
  border-top: 8px solid #002FA7;
  display: grid; grid-template-columns: 1.08fr 0.92fr; align-items: center;
  padding: 46px 60px; gap: 38px;
}}
.badge {{
  display: inline-block; font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
  padding: 5px 12px; border: 1.5px solid #7D5612; background: #F8F3E7; color: #7D5612;
}}
h1 {{
  font-family: Georgia, "Times New Roman", serif;
  font-size: 46px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; margin-top: 16px; color: #181715;
}}
.sub {{ font-size: 17px; line-height: 1.5; color: #2B2926; margin-top: 14px; max-width: 580px; }}
.nowrap {{ white-space: nowrap; }}
.pills {{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; }}
.p {{
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px; font-weight: 700; padding: 6px 11px;
  border: 1.5px solid #85827C; background: #FFFEFA; color: #181715;
}}
.p-ikb {{ background: #002FA7; color: #FFFEFA; border-color: #002FA7; }}
.p-celadon {{ background: #155E4A; color: #FFFEFA; border-color: #155E4A; }}
.p-terracotta {{ background: #9E3B28; color: #FFFEFA; border-color: #9E3B28; }}
.card-viz {{
  background: #FFFEFA; color: #181715; border: 1.5px solid #85827C;
  padding: 22px 24px;
}}
.viz-title {{
  font-size: 13px; font-weight: 800; letter-spacing: 0.02em;
  color: #181715; padding-bottom: 10px; margin-bottom: 14px; border-bottom: 1px solid #C7C4C0;
  display: flex; justify-content: space-between; align-items: center;
}}
.viz-pill {{ font-size: 11px; font-weight: 700; padding: 3px 9px; background: #EBF0FC; color: #002FA7; border: 1px solid #002FA7; }}
.steps {{ display: grid; grid-template-columns: 1fr; gap: 8px; }}
.step {{
  display: flex; align-items: center; gap: 11px;
  border: 1px solid #D8D6D2; background: #F5F4F1; padding: 9px 12px;
}}
.step-num {{
  width: 24px; height: 24px; border-radius: 50%; flex: none;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 800; color: #FFFEFA; background: #002FA7;
}}
.step-num.s-ok {{ background: #155E4A; }}
.step-num.s-fix {{ background: #9E3B28; }}
.step b {{ display: block; font-size: 13px; color: #181715; }}
.step span {{ display: block; font-size: 11.5px; color: #585653; margin-top: 1px; }}
.quote-bar {{
  margin-top: 14px; padding: 10px 12px; background: #F5F4F1;
  border: 1px solid #D8D6D2; border-left: 4px solid #155E4A; font-size: 12px; color: #2B2926;
}}
.hl {{ background: #F8F3E7; color: #7D5612; padding: 1px 5px; font-weight: 700; }}
</style></head>
<body>
  <div>
    <span class="badge">Universal Docs &amp; Forum Audit · Zebra Preset Built In</span>
    <h1>TechDocs Audit Assistant</h1>
    <p class="sub">Audit any public docs or forum page with 10 offline rules, built-in Step-5 AI <span class="nowrap">(or own key for max speed),</span> and an interactive 3D Knowledge Map.</p>
    <div class="pills">
      <span class="p p-ikb">Any Docs + Zebra</span>
      <span class="p p-celadon">10 Offline Rules ($0)</span>
      <span class="p p-terracotta">Before / After Diffs</span>
      <span class="p">Excel / CSV / PDF</span>
    </div>
  </div>
  <div class="card-viz">
    <div class="viz-title">
      <span>Plain-English 5-Step Verification Flow</span>
      <span class="viz-pill">5-View Workspace</span>
    </div>
    <div class="steps">
      <div class="step"><div class="step-num">1</div><div><b>Open Any Docs Page</b><span>Inspect any open HTTPS docs tab or built-in Zebra TechDocs presets</span></div></div>
      <div class="step"><div class="step-num">2</div><div><b>Run 10 Offline Rules</b><span>Catch merge markers, JS crashes, dead #anchors &amp; API drift at $0</span></div></div>
      <div class="step"><div class="step-num">3</div><div><b>Match Exact Versions</b><span>Hold back pages whose version labels conflict before answering</span></div></div>
      <div class="step"><div class="step-num s-ok">4</div><div><b>Verify Citations</b><span>Check every quote word-for-word with an independent verifier role</span></div></div>
      <div class="step"><div class="step-num s-fix">5</div><div><b>Export Patterns &amp; Diffs</b><span>3-column rules, side-by-side diffs, ready replies &amp; 2-page PDF brief</span></div></div>
    </div>
    <div class="quote-bar">
      Built-in Step-5 AI: <span class="hl">Ready out of the box · Add your own API key in Settings for max speed</span>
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
    """Produce strict HTTPS-only, zero-wildcard Chrome Web Store Pure manifest with MV3 i18n and self-hosted font CSP."""
    m = json.loads(json.dumps(dev_manifest))
    m.pop("key", None)
    m["default_locale"] = "en"
    m["version"] = VERSION
    m["name"] = "__MSG_extensionName__"
    m["short_name"] = "TechDocs Helper"
    m["description"] = "__MSG_extensionDescription__"
    m["author"] = "Zhentong Ye"
    m["homepage_url"] = "https://1235357.github.io/"
    if isinstance(m.get("action"), dict):
        m["action"]["default_title"] = "__MSG_actionTitle__"
    commands = m.get("commands")
    if isinstance(commands, dict):
        if isinstance(commands.get("_execute_action"), dict):
            commands["_execute_action"]["description"] = "__MSG_actionTitle__"
        if isinstance(commands.get("open-studio-tab"), dict):
            commands["open-studio-tab"]["description"] = "__MSG_openStudioTabDescription__"
    m["content_security_policy"] = {
        "extension_pages": (
            "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; object-src 'none'; "
            "connect-src 'self' https://techdocs.zebra.com https://developer.zebra.com "
            "https://zebra-step5-relay.vercel.app https://co.air-outer.com "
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
        "default_title": "__MSG_extensionName__",
        "default_panel": "harness.html",
        "default_icon": {
            "16": "icons/icon-16.png",
            "32": "icons/icon-32.png",
        },
    }
    commands = m.get("commands")
    if not isinstance(commands, dict) or "_execute_action" not in commands:
        raise RuntimeError("Source manifest.json must define commands._execute_action for Firefox packaging.")
    commands["_execute_action"]["description"] = "__MSG_actionTitle__"
    m["browser_specific_settings"] = {
        "gecko": {
            "id": "techdocs-research-harness@zhentongye.dev",
            "strict_min_version": "140.0",
            "data_collection_permissions": {"required": ["none"]},
        }
    }
    return m


def patch_cws_provider_defaults(stage_dir: pathlib.Path):
    """Sanitize production bundle to neutral No AI Key + strictly HTTPS BYOK (Gemini / OpenAI); zero dev/campus hosts."""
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
        r"export const ACADEMIC_CUSTOM_PRESET_IDS = Object\.freeze\(\[[\s\S]*?\]\);",
        "export const ACADEMIC_CUSTOM_PRESET_IDS = Object.freeze([]);",
        txt,
        "llm-provider.mjs ACADEMIC_CUSTOM_PRESET_IDS",
        exact_count=1,
    )
    txt = must_sub(
        r"export const ACADEMIC_PRESET_ALIASES = Object\.freeze\(\{[\s\S]*?\}\);",
        "export const ACADEMIC_PRESET_ALIASES = Object.freeze({});",
        txt,
        "llm-provider.mjs ACADEMIC_PRESET_ALIASES",
        exact_count=1,
    )
    txt = must_sub(
        r"export const PROVIDER_PRESETS = Object\.freeze\(\{[\s\S]*?\n\}\);",
        """export const PROVIDER_PRESETS = Object.freeze({
  no_ai_key: Object.freeze({
    id: 'no_ai_key',
    label: 'No AI Key (Quick Guide Check · $0/mo Local)',
    baseUrl: '',
    defaultModel: 'local-guide-check',
    requiresTlsTrustNote: false,
    isExternalCloud: false,
    isOfflineMode: true,
    isBuiltInRelay: false,
  }),
  step5_relay: Object.freeze({
    id: 'step5_relay',
    label: 'Built-in Step-5 Demo (No Key Needed · Relay)',
    baseUrl: 'https://zebra-step5-relay.vercel.app/v1',
    defaultModel: 'step-5',
    defaultMaxTokens: 6144,
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
    isBuiltInRelay: true,
  }),
  stepfun_step5: Object.freeze({
    id: 'stepfun_step5',
    label: 'StepFun Step-5 (Personal API Key)',
    baseUrl: 'https://co.air-outer.com/v1',
    defaultModel: 'step-5',
    defaultMaxTokens: 6144,
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
    isBuiltInRelay: false,
  }),
  google_gemini: Object.freeze({
    id: 'google_gemini',
    label: 'Google Gemini (Recommended · Personal API Key)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
    isBuiltInRelay: false,
  }),
  openai_api: Object.freeze({
    id: 'openai_api',
    label: 'OpenAI (GPT · Personal API Key)',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    requiresTlsTrustNote: false,
    isExternalCloud: true,
    isOfflineMode: false,
    isBuiltInRelay: false,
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
    if (u.hostname === 'zebra-step5-relay.vercel.app' && (!u.port || u.port === '443')) return true;
    if (u.hostname === 'co.air-outer.com' && (!u.port || u.port === '443')) return true;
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
        "'Unsupported endpoint URL. Allowed HTTPS hosts under MV3 CSP: zebra-step5-relay.vercel.app, co.air-outer.com, generativelanguage.googleapis.com, or api.openai.com, with no embedded URL credentials.'",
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

    # Clean console-ui.mjs fallback campus references if any
    cui_p = stage_dir / "console-ui.mjs"
    ctxt = cui_p.read_text(encoding="utf-8")
    if "'campus_c3dgx0'" in ctxt:
        ctxt = must_replace("'campus_c3dgx0'", "'google_gemini'", ctxt, "console-ui.mjs fallback preset")
    cui_p.write_text(ctxt, encoding="utf-8", newline="\n")

    # Clean background.js to authorize strictly /harness.html and /popup.html inside the lean store bundle (R-13)
    bg_p = stage_dir / "background.js"
    btxt = bg_p.read_text(encoding="utf-8")
    btxt = must_sub(
        r"const\s+ALLOWED_PAGES\s*=\s*new\s+Set\(\[[^\]]+\]\);",
        "const ALLOWED_PAGES = new Set(['/harness.html', '/popup.html']);",
        btxt,
        "background.js ALLOWED_PAGES",
        exact_count=1,
    )
    bg_p.write_text(btxt, encoding="utf-8", newline="\n")

    # Clean harness.html: preserve neutral No AI Key + Google Gemini / OpenAI HTTPS BYOK, scrub academic/custom HTTP options
    html_p = stage_dir / "harness.html"
    htxt = html_p.read_text(encoding="utf-8")
    htxt = must_sub(
        r'<select\b[^>]*\bid="select-provider-preset"[^>]*>[\s\S]*?</select>',
        '<select id="select-provider-preset">\n'
        '                  <option value="step5_relay" selected>Built-in Step-5 AI (Ready Out of the Box · No Key)</option>\n'
        '                  <option value="no_ai_key">Offline Only (10-Rule Quick Guide Check)</option>\n'
        '                  <option value="stepfun_step5">StepFun Step-5 (Personal Key)</option>\n'
        '                  <option value="google_gemini">Google Gemini (Personal Key)</option>\n'
        '                  <option value="openai_api">OpenAI (GPT · Personal Key)</option>\n'
        '                </select>',
        htxt,
        "harness.html select-provider-preset",
        exact_count=1,
    )
    htxt = must_sub(
        r'<select\b[^>]*\bid="select-academic-preset"[^>]*>[\s\S]*?</select>',
        '<select id="select-academic-preset">\n'
        '                      <option value="" selected>Choose an HTTPS provider preset…</option>\n'
        '                      <option value="step5_relay">Built-in Step-5 Demo (Vercel Relay)</option>\n'
        '                      <option value="stepfun_step5">StepFun Step-5 (HTTPS)</option>\n'
        '                      <option value="google_gemini">Google Gemini (HTTPS)</option>\n'
        '                      <option value="openai_api">OpenAI (HTTPS)</option>\n'
        '                    </select>',
        htxt,
        "harness.html select-academic-preset",
        exact_count=1,
    )
    htxt = must_replace(
        "<summary>Academic / Custom Server URL</summary>",
        "<summary>Custom HTTPS Model Settings</summary>",
        htxt,
        "harness.html custom endpoint summary",
    )
    htxt = must_replace(
        "<summary>Academic / Custom Verifier Endpoint</summary>",
        "<summary>Custom Verifier Model Settings</summary>",
        htxt,
        "harness.html custom verifier summary",
    )
    htxt = must_sub(
        r'<select\b[^>]*\bid="select-verifier-preset"[^>]*>[\s\S]*?</select>',
        '<select id="select-verifier-preset">\n'
        '                  <option value="same_as_primary" selected>Same as Primary Model</option>\n'
        '                  <option value="google_gemini">Google Gemini (Cross-Model Check)</option>\n'
        '                  <option value="openai_api">OpenAI (GPT)</option>\n'
        '                </select>',
        htxt,
        "harness.html select-verifier-preset",
        exact_count=1,
    )
    htxt = must_sub(
        r'<input\b[^>]*\bid="input-verifier-base-url"[^>]*>',
        '<input id="input-verifier-base-url" type="url" aria-describedby="err-verifier-base-url" placeholder="https://generativelanguage.googleapis.com/v1beta/openai">',
        htxt,
        "harness.html input-verifier-base-url",
        exact_count=1,
    )
    htxt = must_sub(
        r'<input\b[^>]*\bid="input-verifier-model-id"[^>]*>',
        '<input id="input-verifier-model-id" type="text" aria-describedby="err-verifier-model-id" placeholder="e.g. gemini-2.5-flash">',
        htxt,
        "harness.html input-verifier-model-id",
        exact_count=1,
    )
    html_p.write_text(htxt, encoding="utf-8", newline="\n")


def trace_minimal_js_closure(ext_dir: pathlib.Path) -> list[str]:
    ext_root = ext_dir.resolve()
    seen = set()
    queue = ["background.js", "console-ui.mjs", "popup.js"]
    imp_re = re.compile(r"""(?:from\s+['"]|import\s*\(\s*['"]|import\s+['"])(\.{1,2}/[^'"]+)['"]""")
    while queue:
        rel = queue.pop(0)
        if rel in seen:
            continue
        seen.add(rel)
        p = (ext_root / rel).resolve()
        if not p.is_relative_to(ext_root):
            raise ValueError(f"Runtime import escapes extension root: {rel}")
        if not p.is_file():
            raise FileNotFoundError(f"Missing imported runtime module: {rel}")
        base_dir = posixpath.dirname(rel)
        txt = p.read_text(encoding="utf-8")
        for m in imp_re.finditer(txt):
            raw_imp = m.group(1)
            resolved = posixpath.normpath(posixpath.join(base_dir, raw_imp)) if base_dir else posixpath.normpath(raw_imp)
            if resolved.startswith("..") or resolved.startswith("/"):
                raise ValueError(f"Disallowed traversal import {raw_imp!r} from {rel!r}")
            target_path = (ext_root / resolved).resolve()
            if not target_path.is_relative_to(ext_root):
                raise ValueError(f"Resolved import {raw_imp!r} from {rel!r} escapes extension root.")
            if resolved not in seen:
                queue.append(resolved)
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
    if manifest.get("default_locale") != "en":
        raise ValueError(f"{label} manifest must set default_locale='en', got {manifest.get('default_locale')!r}.")
    if manifest.get("name") != "__MSG_extensionName__":
        raise ValueError(f"{label} manifest name must be '__MSG_extensionName__', got {manifest.get('name')!r}.")
    if manifest.get("description") != "__MSG_extensionDescription__":
        raise ValueError(f"{label} manifest description must be '__MSG_extensionDescription__'.")
    if manifest.get("options_ui") != {"page": "harness.html", "open_in_tab": True}:
        raise ValueError(f"{label} manifest must set options_ui.page='harness.html' and open_in_tab=true.")
    action = manifest.get("action") or {}
    if action.get("default_popup") != "popup.html":
        raise ValueError(f"{label} manifest must set action.default_popup='popup.html', got {action!r}.")
    if action.get("default_title") != "__MSG_actionTitle__":
        raise ValueError(f"{label} manifest must set action.default_title='__MSG_actionTitle__', got {action!r}.")
    for required_member in (
        "_locales/en/messages.json",
        "tokens/sunlit-paper.json",
        "fonts/newsreader-normal.woff2",
        "fonts/Newsreader-OFL.txt",
        "fonts/AtkinsonHyperlegibleNext-Variable.woff2",
        "fonts/AtkinsonHyperlegibleNext-OFL.txt",
        "fonts/AtkinsonHyperlegibleMono-Variable.woff2",
        "fonts/AtkinsonHyperlegibleMono-OFL.txt",
        "popup.html",
        "popup.css",
        "popup.js",
        "archive-detect.mjs",
        "word-diff.mjs",
        "swarm/swarm-board.mjs",
        "swarm/swarm-wake.mjs",
        "swarm/swarm-tools.mjs",
        "swarm/swarm-runtime.mjs",
        "swarm/swarm-ui.mjs",
        "swarm/swarm-recorded-run.mjs",
        "swarm/swarm.css",
    ):
        if required_member not in names:
            raise ValueError(f"Missing required v{version} member {required_member} in {label} archive.")
    if len(names) != 61:
        raise ValueError(f"Expected exact 61 entries in {label} archive, got {len(names)}.")
    commands = manifest.get("commands") or {}
    if "_execute_action" not in commands or "open-studio-tab" not in commands:
        raise ValueError(f"{label} manifest must define _execute_action and open-studio-tab commands.")
    if commands["_execute_action"].get("suggested_key", {}).get("default") != "Alt+Shift+Y":
        raise ValueError(f"{label} _execute_action must bind Alt+Shift+Y.")
    if commands["_execute_action"].get("description") != "__MSG_actionTitle__":
        raise ValueError(f"{label} _execute_action description must be '__MSG_actionTitle__'.")
    if commands["open-studio-tab"].get("suggested_key", {}).get("default") != "Alt+Shift+H":
        raise ValueError(f"{label} open-studio-tab must bind Alt+Shift+H.")
    if commands["open-studio-tab"].get("description") != "__MSG_openStudioTabDescription__":
        raise ValueError(f"{label} open-studio-tab description must be '__MSG_openStudioTabDescription__'.")
    csp = manifest.get("content_security_policy", {}).get("extension_pages", "")
    if "font-src 'self'" not in csp:
        raise ValueError(f"{label} CSP must include font-src 'self': {csp}")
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
            low = raw.lower()
            for tok in FORBIDDEN_DEV_TOKENS:
                if tok in raw:
                    raise ValueError(f"Forbidden dev token {tok.decode('ascii')} found in {label} archive member {name}")
            for hx in BANNED_NEON_HEXES:
                if hx in low:
                    raise ValueError(f"Banned neon/Tailwind hex {hx.decode('ascii')} found in {label} archive member {name}")
            if name == "manifest.json" and b"http://" in raw:
                raise ValueError(f"Plaintext http:// found in {label} manifest.json")
    return manifest, names


def validate_cws_pure_archive(zip_path: pathlib.Path, version: str):
    """Enforce Chrome Web Store Single-Purpose Pure compliance invariants."""
    with zipfile.ZipFile(zip_path, "r") as zf:
        manifest, names = _validate_common_archive(zf, version, "CWS Pure")
        if set(manifest.get("permissions", [])) != {"activeTab", "scripting", "storage", "sidePanel", "alarms"}:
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
        if set(manifest.get("permissions", [])) != {"activeTab", "scripting", "storage", "alarms"}:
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
        if manifest["commands"]["_execute_action"].get("description") != "__MSG_actionTitle__":
            raise ValueError("Firefox _execute_action description must be '__MSG_actionTitle__'.")


def _write_sha256sums(out_dir: pathlib.Path, zip_paths: list[pathlib.Path]) -> None:
    lines = []
    for zp in sorted((p for p in zip_paths if p and p.is_file()), key=lambda p: p.name):
        digest = hashlib.sha256(zp.read_bytes()).hexdigest()
        lines.append(f"{digest}  {zp.name}")
    if lines:
        (out_dir / "SHA256SUMS").write_text("\n".join(lines) + "\n", encoding="ascii", newline="\n")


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
        "_locales/en/messages.json",
        "tokens/sunlit-paper.json",
        "fonts/newsreader-normal.woff2",
        "fonts/Newsreader-OFL.txt",
        "fonts/AtkinsonHyperlegibleNext-Variable.woff2",
        "fonts/AtkinsonHyperlegibleNext-OFL.txt",
        "fonts/AtkinsonHyperlegibleMono-Variable.woff2",
        "fonts/AtkinsonHyperlegibleMono-OFL.txt",
        "harness.html",
        "console.css",
        "swarm/swarm.css",
        "popup.html",
        "popup.css",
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
        ff_sibling = out_dir / f"techdocs-research-harness-v{VERSION}-firefox.zip"
        cws_sibling = out_dir / f"techdocs-research-harness-v{VERSION}-cws.zip"
        targets_for_sums = [p for p in (cws_sibling, ff_sibling) if p.is_file()]
        if zip_path not in targets_for_sums:
            targets_for_sums.append(zip_path)
        _write_sha256sums(out_dir, targets_for_sums)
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

            # Verify neutral No AI Key default + Google Gemini HTTPS BYOK in Settings (#view-settings)
            page.click("#nav-settings")
            page.wait_for_selector("#view-settings:not([hidden])", timeout=5000)
            page.wait_for_timeout(150)
            assert page.input_value("#select-provider-preset") == "no_ai_key"
            page.select_option("#select-provider-preset", "google_gemini")
            page.wait_for_timeout(100)
            assert "generativelanguage.googleapis.com" in page.input_value("#input-base-url")
            assert page.input_value("#input-model-id") == "gemini-2.5-flash"
            page.select_option("#select-provider-preset", "no_ai_key")
            page.wait_for_timeout(100)
            # Ensure Clear Paper light mode for deterministic store screenshots
            page.click("#btn-scheme-light")
            page.wait_for_timeout(120)
            for width in (360, 380, 1280, 1440):
                page.set_viewport_size({"width": width, "height": 800})
                page.wait_for_timeout(120)
                ov = page.evaluate("Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")
                assert ov == 0, f"Settings {width}px horizontal overflow detected: {ov}px"
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(150)

            # Return to Ask & Audit (#view-console) for fresh-boot built-in 6-case Zebra showcase (zero IDB seeding!)
            page.click("#nav-console")
            page.wait_for_selector("#view-console:not([hidden])", timeout=5000)
            page.wait_for_selector("#console-universe-canvas", timeout=5000)
            page.wait_for_timeout(200)
            assert (page.locator("#run-status-pill").text_content() or "").strip() == "Preview · Sample Study", (
                f"Expected 'Preview · Sample Study' pill on built-in showcase boot, got {page.locator('#run-status-pill').text_content()!r}"
            )
            assert page.locator("#run-transport-row").is_hidden(), "#run-transport-row must be hidden when idle"
            consent_box = page.locator("#consent-callout-box").bounding_box()
            submit_box = page.locator("#btn-run-quick-triage").bounding_box()
            assert consent_box and submit_box and consent_box["y"] + consent_box["height"] <= submit_box["y"] + 2, (
                f"Consent banner must sit above submit button: consent={consent_box}, submit={submit_box}"
            )

            # Screenshot 1: View 1 Ask & Audit (fresh-boot 6-case showcase, consent above submit, Quick Guide Check open with StageNow 5.4 findings + mini 3D Knowledge Map)
            page.click("#btn-instant-lint")
            page.wait_for_selector("#instant-lint-card:not([hidden])", timeout=5000)
            page.click("#lint-mode-samples")
            page.wait_for_selector("#instant-lint-samples:not([hidden]) button", timeout=5000)
            lint_samples = page.locator("#instant-lint-samples button")
            if lint_samples.count() > 0:
                lint_samples.first.click()
                page.wait_for_timeout(180)
            page.evaluate("() => window.scrollTo(0, 0)")
            page.wait_for_timeout(450)
            to_rgb_png(
                page.screenshot(),
                ASSETS_DIR / "screenshot-1-console-topology-1280x800.png",
                (1280, 800),
            )
            page.click("#btn-close-instant-lint")
            page.wait_for_timeout(120)

            # Screenshot 2: View 2 Knowledge Map full 3D Observatory with curved arcs + Keplerian comet + Quick-Jump SHOW-SN-FILEMGR + inline Before/After diff
            page.click("#nav-universe")
            page.wait_for_selector("#view-universe:not([hidden])", timeout=5000)
            page.wait_for_selector("#universe-full-canvas", timeout=5000)
            page.wait_for_selector("#select-uni-jump", timeout=5000)
            page.wait_for_timeout(350)
            jump_val = page.evaluate(
                """() => {
                    const sel = document.getElementById('select-uni-jump');
                    if (!sel) return '';
                    const opt = [...sel.options].find(o => o.value.includes('SHOW-SN-FILEMGR') || o.textContent.includes('StageNow 5.4 File Manager'));
                    return opt ? opt.value : '';
                }"""
            )
            assert jump_val, "Expected SHOW-SN-FILEMGR option inside #select-uni-jump"
            page.select_option("#select-uni-jump", jump_val)
            page.wait_for_selector("#uni-node-diff:not([hidden])", timeout=5000)
            page.wait_for_timeout(550)
            to_rgb_png(
                page.screenshot(),
                ASSETS_DIR / "screenshot-2-zero-url-scout-1280x800.png",
                (1280, 800),
            )

            # Screenshot 3: View 4 Report & Replies — 60-Second Executive Summary, 4 Scannable Cards & Visual Breakdown Analytics Charts
            page.click("#nav-reports")
            page.wait_for_selector("#view-reports:not([hidden])", timeout=5000)
            page.wait_for_selector("#editorial-preview-summary .exec-brief-card", timeout=5000)
            page.wait_for_selector("#analytics-charts-wrap > *", timeout=5000)
            page.evaluate("() => window.scrollTo(0, 0)")
            page.wait_for_timeout(350)
            to_rgb_png(
                page.screenshot(),
                ASSETS_DIR / "screenshot-3-analytics-charts-1280x800.png",
                (1280, 800),
            )

            # Verify populated real sanitized r4 Swarm replay (16 of 16, 4 semantic threads, The team),
            # then jump to the linked 9-case Report & Replies for Slot 4 (Outcome Cards + Split Diffs) & Slot 5 (Quotes)!
            page.click("#nav-swarm")
            page.wait_for_selector("#view-swarm:not([hidden])", timeout=5000)
            page.click("#swarm-btn-overflow-menu")
            page.wait_for_selector("#swarm-btn-preview-recorded:not([disabled])", timeout=5000)
            page.click("#swarm-btn-preview-recorded")
            page.wait_for_selector("#swarm-panel-overview .swarm-team-strip", timeout=5000)
            ov_text = page.locator("#swarm-panel-overview").text_content() or ""
            assert "16 of 16" in ov_text, f"Expected populated Swarm Overview '16 of 16', got: {ov_text[:240]!r}"
            for thread_label in ("Intake & Linting", "Case Audits", "Blind Verification", "Synthesis & Drafts"):
                assert thread_label in ov_text, f"Expected semantic thread {thread_label!r} in Swarm Overview"
            assert "The team" in ov_text, "Expected 'The team' strip in Swarm Overview"

            # Screenshot 4: Linked 9-Case Report & Replies — individual human-titled question cards & Before/After Split Diffs
            page.click("#swarm-overview-open-report")
            page.wait_for_selector("#view-reports:not([hidden])", timeout=5000)
            page.wait_for_selector("#cases-container .case-card", timeout=5000)
            page.evaluate(
                """() => {
                    const heading = document.getElementById('heading-cases');
                    if (heading) {
                        const top = heading.getBoundingClientRect().top + window.scrollY;
                        window.scrollTo(0, Math.max(0, top - 14));
                    }
                }"""
            )
            page.wait_for_timeout(300)
            shot4_bytes = page.screenshot()
            to_rgb_png(
                shot4_bytes,
                ASSETS_DIR / "screenshot-4-outcome-b-cases-1280x800.png",
                (1280, 800),
            )

            # Mirror distinct unexpanded Split Diff card view for Portal Tab 4 (harness-analytics-outcome-b.png)
            # before expanding the first card's verified source quotes for CWS Slot 5.
            portal_outcome_b = REPO_ROOT / "research-platform" / "frontend" / "document-reader" / "harness-analytics-outcome-b.png"
            to_rgb_png(
                shot4_bytes,
                portal_outcome_b,
                (1280, 800),
            )

            # Screenshot 5: View 4 — Split Diff card + EXPANDED verified source quotes provenance
            first_quotes = page.locator(".case-quotes-details").first
            first_quotes.locator("summary").first.click()
            page.wait_for_timeout(220)
            assert first_quotes.evaluate("el => Boolean(el.open)"), "Expected first .case-quotes-details to be expanded for Slot 5"
            page.evaluate(
                """() => {
                    const card = document.querySelector('.case-card');
                    if (card) {
                        const top = card.getBoundingClientRect().top + window.scrollY;
                        window.scrollTo(0, Math.max(0, top - 10));
                    }
                }"""
            )
            page.wait_for_timeout(220)
            to_rgb_png(
                page.screenshot(),
                ASSETS_DIR / "screenshot-5-quote-provenance-1280x800.png",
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
            "screenshot-3-analytics-charts-1280x800.png",
            "screenshot-5-quote-provenance-1280x800.png",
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
        help="Regenerate Variant A icons, CWS promo tiles and 5x 1280x800 RGB screenshots from the existing v1.2.2 CWS Pure zip.",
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
            generate_icons_and_promos(p, preserve_icons=False)
            verify_cws_zip_and_capture_1280x800_screenshots(p, zip_path, artifact_dir=args.artifact_dir)
        return

    if args.cws_pure and args.firefox:
        out_dir = (args.output_dir or CWS_DIR).resolve()
        cws_zip = package_cws_zip(output_dir=out_dir, write_sums=False)
        ff_zip = package_firefox_zip(output_dir=out_dir, write_sums=False)
        _write_sha256sums(out_dir, [cws_zip, ff_zip])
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
        generate_icons_and_promos(p, preserve_icons=False)
        zip_path = package_cws_zip(output_dir=args.output_dir, write_sums=True)
        verify_cws_zip_and_capture_1280x800_screenshots(p, zip_path, artifact_dir=args.artifact_dir)


if __name__ == "__main__":
    main()
