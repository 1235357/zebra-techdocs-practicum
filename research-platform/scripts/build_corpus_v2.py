#!/usr/bin/env python3
"""Deterministic stdlib builder for Deliverable 1 unified corpus-v2.json.

Joins five verified local Zebra research layers (plus separated historical SO
references) without double-counting canonical developer.zebra.com URLs,
emitting pure UTF-8 LF JSON with zero external runtime dependencies.

Usage:
    python research-platform/scripts/build_corpus_v2.py
"""

from __future__ import annotations

import collections
import csv
import html
import json
import pathlib
import re
from html.parser import HTMLParser
from typing import Any

# Fixed metadata dates for deterministic byte-for-byte rebuilds.
GENERATED_DATE_UTC = "2026-12-25"
GENERATED_DATE_CST = "2026-12-24"
SNAPSHOT_DATE = "2026-10-26"
LINK_CHECK_DATE = "2026-12-11"
ARCHIVE_BASE_URL = "https://1235357.github.io/zebra-public-site-archive"

FORBIDDEN_DEV_TOKENS = (
    "192.168.",
    "c3dgx0",
    "127.0.0.1",
    "localhost",
    "northwestern.edu",
    "classic-harness.html",
)

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
RP_ROOT = SCRIPT_DIR.parent
HANDOFF_ROOT = RP_ROOT.parent
PROJECTS_ROOT = HANDOFF_ROOT.parent

DR_ROOT = RP_ROOT / "frontend" / "document-reader"
ARCHIVE_DOCS = PROJECTS_ROOT / "zebra-public-site-archive" / "docs"
HARNESS_AUDIT_PATH = HANDOFF_ROOT / "browser-harness" / "deliverables" / "Zebra_EMC_Run_Audit.json"
LIVE_CHECK_20261225_PATH = DR_ROOT / "live-techdocs-check-20261225.json"

OUT_CORPUS = DR_ROOT / "corpus-v2.json"
OUT_SUMMARY = DR_ROOT / "corpus-v2-summary.json"

PRIORITY_IDS = {
    "ZF-1307bb38010b04a6",
    "ZF-9e956c2e5922f219",
    "ZF-d3fe7791128cec41",
}

PATTERN_META = {
    "verification": {
        "name": "Missing verification step",
        "shortName": "Verification Gap",
        "colorToken": "--ok",
        "colorHex": "#155e4a",
        "softBg": "#eaf4f0",
        "writerCheck": (
            "Add one concrete verification signal per task (such as reading RESULT_INFO, "
            "querying GET_CONFIG, or inspecting the target device status screen)."
        ),
        "leaveAloneExample": {
            "title": "DataWedge 7.3 · Scanner Input Plug-in",
            "caseId": "ZF-a23c848aff75ced3",
            "url": "https://techdocs.zebra.com/datawedge/7-3/guide/api/scannerinputplugin/",
            "why": (
                "Already separates command result codes from SCANNER_STATUS notifications "
                "for SUSPEND_PLUGIN and RESUME_PLUGIN. Keep unchanged."
            ),
        },
        "cmsChecklist": [
            "Separate 'command sent' or 'profile saved' from confirmed device state.",
            "Show one concrete read-back check (RESULT_INFO, GET_CONFIG, XML response, or status screen).",
            "Note any asynchronous delay or prerequisite listener before telling readers a step failed.",
        ],
    },
    "scope": {
        "name": "Applicability unclear",
        "shortName": "Scope & Version",
        "colorToken": "--warn",
        "colorHex": "#8c5a18",
        "softBg": "#fbf4e4",
        "writerCheck": (
            "State doc edition, NuGet/package version, minimum patch build, and hardware limits "
            "in an explicit 'Applies to' note, and confirm the page banner matches its URL."
        ),
        "leaveAloneExample": {
            "title": "DataWedge 8.1 · MultiBarcode Licensing",
            "caseId": "ZF-1b034c8f202807a0",
            "url": "https://techdocs.zebra.com/datawedge/8-1/guide/licensing/#overview",
            "why": (
                "Already states which Professional-series features require a Mobility DNA "
                "Enterprise license. Keep the licensing guidance unchanged."
            ),
        },
        "cmsChecklist": [
            "Add an explicit 'Applies to' line with doc edition, OS/MX minimum, and hardware scope.",
            "Distinguish doc edition numbers (e.g. 9.0) from SDK/NuGet package numbers (e.g. 8.0.0.9).",
            "Pin cross-product links to explicit supported editions and match top banner version to URL.",
        ],
    },
    "findability": {
        "name": "Scattered instructions",
        "shortName": "Scattered Steps",
        "colorToken": "--violet",
        "colorHex": "#4e4480",
        "softBg": "#efedf7",
        "writerCheck": (
            "Add one short 'Before running this code' line right next to the copied snippet, "
            "linking the same-version setup guide and separating new projects from imported samples."
        ),
        "leaveAloneExample": {
            "title": "Enterprise Home Screen 2.8 · Removing a Web Link",
            "caseId": "ZF-00924fd080651624",
            "url": "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
            "why": (
                "Documents the XML link-removal procedure inside one section for EHS 2.8. "
                "Retain unchanged when the installed edition matches."
            ),
        },
        "cmsChecklist": [
            "Place a one-line 'Before running this code' prerequisite link next to the snippet.",
            "Link receiver registration, lifecycle, and troubleshooting inside the same edition.",
            "Distinguish creating a new project from importing an existing sample.",
        ],
    },
    "clarity": {
        "name": "Wording conflicts",
        "shortName": "Wording Conflict",
        "colorToken": "--accent",
        "colorHex": "#002fa7",
        "softBg": "#ebf0fc",
        "writerCheck": (
            "Compare every parameter key, option description, casing, and return type in the table "
            "against the runnable sample code—and confirm actual behavior with engineering when they disagree."
        ),
        "leaveAloneExample": {
            "title": "DataWedge 15.0 · Get Active Profile",
            "caseId": "DW-LIVE-GETACTIVE",
            "url": "https://techdocs.zebra.com/datawedge/15-0/guide/api/getactiveprofile/",
            "why": (
                "Key name and String type agree on the live page (re-verified in v0.65.0 replay "
                "cd293c1d after correcting sibling-page bleed). Only the sample's Activity-intent "
                "read warrants a separate engineering check."
            ),
        },
        "cmsChecklist": [
            "Match parameter names, extra keys, and casing verbatim between prose, table, and code.",
            "Verify container and primitive return types match what sample code actually reads.",
            "Check source/destination direction words and copied descriptions across shared templates.",
        ],
    },
}

CORE_DISPOSITION_MAP = {
    "Candidate edit": "candidate_edit",
    "Keep the guide": "keep_guide",
    "Need more evidence": "needs_evidence",
    "Draft-note correction": "draft_note_fix",
}

PILOT_DECISION_MAP = {
    "Direct, scoped": "direct_scoped",
    "Conditional": "conditional",
    "Hold": "hold",
}

TITLE_DECISION_MAP = {
    "Direct, scoped": "direct_scoped",
    "Conditional": "conditional",
    "Hold": "hold",
    "Excluded": "excluded",
    "Eligibility unknown": "eligibility_unknown",
}

TARGETED_DECISION_MAP = {
    "Scoped": "direct_scoped",
    "Clarify": "clarify",
    "Hold": "hold",
    "Excluded": "excluded",
}


def norm_url(url: str | None) -> str:
    if not url:
        return ""
    u = url.strip().lower()
    u = re.sub(r"^http://", "https://", u)
    u = u.split("#", 1)[0].split("?", 1)[0].rstrip("/")
    return u


def clean_ws(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def clip(text: str, limit: int = 240) -> str:
    s = clean_ws(text)
    if len(s) <= limit:
        return s
    cut = s[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:-")
    return f"{cut}…"


def read_csv(path: pathlib.Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def canonical_product(raw: str) -> str:
    low = (raw or "").lower()
    if "oemconfig" in low:
        return "OEMConfig"
    if "oeminfo" in low:
        return "OEMinfo"
    if "stage" in low or "stagenow" in low:
        return "StageNow"
    if "enterprise browser" in low or re.search(r"\beb\b", low):
        return "Enterprise Browser"
    if "enterprise home screen" in low or "ehs" in low:
        return "EHS"
    if "datawedge" in low or re.search(r"\bdw\b", low):
        return "DataWedge"
    if "xamarin" in low or "maui" in low:
        return "EMDK (Xamarin/MAUI)"
    if "emdk" in low:
        return "EMDK"
    if "rfid" in low or "rfd" in low:
        return "RFID"
    if re.search(r"\bmx\b", low) or "filemgr" in low:
        return "MX"
    first = (raw or "General").split(",")[0].split(";")[0].split("·")[0].strip()
    return first or "General"


def infer_edition(docs_url: str, raw_edition: str = "", fallback_text: str = "") -> str:
    raw = clean_ws(raw_edition)
    if (
        raw
        and raw.lower() not in ("none", "n/a", "null", "-", "unknown")
        and len(raw) <= 32
        and "not established" not in raw.lower()
        and "not reported" not in raw.lower()
        and "unspecified" not in raw.lower()
    ):
        return raw
    if docs_url:
        m = re.search(
            r"techdocs\.zebra\.com/(?:dcs/rfid/)?([a-z0-9-]+)/([0-9]+(?:-[0-9]+)*|latest)/",
            docs_url.lower(),
        )
        if m:
            slug, ver = m.group(1), m.group(2).replace("-", ".")
            names = {
                "datawedge": "DataWedge",
                "stagenow": "StageNow",
                "enterprise-browser": "EB",
                "ehs": "EHS",
                "emdk-for-android": "EMDK Android",
                "emdk-for-xamarin": "EMDK Xamarin",
                "oemconfig": "OEMConfig",
                "android": "RFID Android",
                "xamarin": "RFID Xamarin",
            }
            label = names.get(slug, slug.replace("-", " ").title())
            return f"{label} {ver}"
        if "techdocs.zebra.com/oeminfo/" in docs_url.lower():
            return "OEMinfo 9.0.1.894" if "9.0.1.894" in raw else "OEMinfo"
        if "techdocs.zebra.com/mx/filemgr" in docs_url.lower():
            return "MX FileMgr"
    m2 = re.search(
        r"\b(DataWedge|StageNow|EHS|Enterprise Browser|EB|EMDK(?: for (?:Android|Xamarin|MAUI))?|MX|OEMConfig)\s+v?(\d+(?:\.\d+){0,2})\b",
        f"{raw} {fallback_text}",
        re.I,
    )
    if m2:
        return f"{m2.group(1)} {m2.group(2)}"
    return "Unspecified"


def short_title_from_slug(url: str, fallback: str, support_hint: str = "") -> str:
    fb = clean_ws(fallback)
    generic_names = {
        "enterprise browser", "eb", "ehs", "enterprise home screen",
        "datawedge", "stagenow", "emdk", "emdk (xamarin/maui)", "rfid", "mx",
        "general", "oeminfo", "oemconfig",
    }
    if fb and fb.lower() not in generic_names and len(fb) <= 90 and not fb.startswith("A developer "):
        return fb.rstrip("?")
    if url:
        m = re.search(r"/content/([^/?#]+)", url)
        if m:
            slug = m.group(1).replace("-", " ").strip()
            return clip(slug[:1].upper() + slug[1:], 84)
        m2 = re.search(r"/(thread|forum)/(\d+)", url)
        if m2 and support_hint:
            sent = re.split(r"(?<=[.!?])\s+", clean_ws(support_hint), maxsplit=1)[0].rstrip(".")
            prefix = f"{fb} · " if fb and fb.lower() in generic_names else ""
            return clip(f"{prefix}{sent}", 82)
        if m2:
            label = f"Forum {m2.group(1)} {m2.group(2)}"
            return f"{fb} ({label})" if fb and len(fb) <= 58 else label
    return clip(fb or support_hint, 84)


def clean_core_title(feature_comp: str, forum_url: str, question: str) -> str:
    fc = clean_ws(feature_comp)
    fc = re.sub(r"\s*·\s*Complete(?: archived)? page\s*$", "", fc, flags=re.I)
    fc = re.sub(r"\s+configuration$", " config", fc, flags=re.I)
    if fc.lower() in ("set_config", "scanner input plug-in", "notify", "import config"):
        slug_title = short_title_from_slug(forum_url, "")
        if slug_title and not slug_title.startswith("Forum "):
            return f"{fc} — {clip(slug_title, 56)}"
    return clip(fc or short_title_from_slug(forum_url, question), 78)


def extract_anchor_label(docs_url: str) -> str:
    if not docs_url:
        return "the cited official TechDocs guide"
    if "#" in docs_url:
        frag = docs_url.split("#", 1)[1].strip()
        if frag and len(frag) <= 42 and "iclass" not in frag.lower():
            return f"#{frag}"
    m = re.search(r"techdocs\.zebra\.com/(.+?)/?$", docs_url)
    if m:
        parts = [p for p in m.group(1).split("/") if p]
        return "/" + "/".join(parts[-2:]) if len(parts) >= 2 else "/" + parts[-1]
    return docs_url


def needs_version_prompt(edition: str, raw_edition: str, text_hint: str) -> bool:
    combined = f"{edition} {raw_edition} {text_hint}".lower()
    if any(
        tok in combined
        for tok in (
            "unspecified",
            "unknown",
            "not reported",
            "not stated",
            "missing",
            "not established",
            "not given",
            "latest",
            "earlier cross-reference",
        )
    ):
        return True
    return edition == "Unspecified"


def build_reply_draft(
    *,
    title: str,
    edition: str,
    raw_edition: str,
    docs_url: str,
    support_text: str,
    next_text: str,
    link_health: dict[str, Any],
) -> tuple[str, dict[str, Any]]:
    anchor = extract_anchor_label(docs_url)
    ask_ver = needs_version_prompt(edition, raw_edition, f"{support_text} {next_text}")
    docs_http = link_health.get("docsHttp")
    anchor_status = link_health.get("anchorStatus")
    forum_http = link_health.get("forumHttp")

    caveats: list[str] = []
    if docs_http == 404:
        caveats.append("live TechDocs URL returned HTTP 404 on Dec 11 — verify current redirect before posting")
    elif anchor_status == "not_found":
        caveats.append(f"page returned HTTP 200 on Dec 11, but section anchor {anchor} was not found — re-check heading before posting")
    elif docs_http is None and link_health.get("archiveFallback"):
        caveats.append("live URL was not re-checked in the Dec 11 automated pass; verify against the current archived or live page")
    if forum_http == 403:
        caveats.append("live forum URL returned HTTP 403 to automated checks on Dec 11 — reference the Oct 26 archived post context")

    has_archive_caveat = bool(caveats)
    lead_edition = edition if edition != "Unspecified" else "the matching official edition"
    summary = clip(support_text, 230).rstrip(".,;:")
    step_hint = clip(next_text, 190).rstrip(".,;:")
    title_clean = title.rstrip(".,;:")

    lines = [
        f"Hi — for {title_clean} ({lead_edition}), the existing Zebra guide covers this scope: {summary}.",
        "",
        f"Reference: {docs_url or 'Official TechDocs (verify exact edition URL)'}"
        + (f" (section {anchor})" if docs_url and anchor.startswith("#") else "")
        + ".",
    ]
    if step_hint:
        lines.append(f"Suggested next check: {step_hint}.")
    if ask_ver:
        lines.append(
            "Before applying these steps, please confirm your exact Zebra device model, Android/OS build, "
            "and installed product version (this post did not establish the exact runtime build)."
        )
    if caveats:
        lines.append(f"[Review note: {'; '.join(caveats)}.]")
    lines.append("(Draft reply — requires human verification against the live release before posting; no device run performed.)")

    meta = {
        "needsVersionPrompt": ask_ver,
        "hasArchiveCaveat": has_archive_caveat,
        "caveatReasons": caveats,
        "targetAnchor": anchor if docs_url and anchor.startswith("#") else None,
    }
    return "\n".join(lines), meta


class LiveFindingsParser(HTMLParser):
    """Extract the 9 <article class='fix-item'> entries from document-reader/index.html."""

    def __init__(self) -> None:
        super().__init__()
        self.in_fixes = False
        self.fixes_depth = 0
        self.in_item = False
        self.item_depth = 0
        self.current: dict[str, Any] | None = None
        self.capture_tag: str | None = None
        self.capture_class = ""
        self.buf: list[str] = []
        self.links: list[dict[str, str]] = []
        self.cur_href: str | None = None
        self.cur_link_text: list[str] = []
        self.items: list[dict[str, Any]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        cls = attr.get("class") or ""
        if tag == "div" and attr.get("id") == "tab-panel-fixes":
            self.in_fixes = True
            self.fixes_depth = 1
            return
        if self.in_fixes:
            if tag == "div":
                self.fixes_depth += 1
            if tag == "article" and "fix-item" in cls.split():
                self.in_item = True
                self.item_depth = 1
                self.current = {"badge": "", "title": "", "links": [], "paragraphs": []}
                return
        if not self.in_item or self.current is None:
            return
        if tag == "article":
            self.item_depth += 1
        if tag in ("span", "h3", "p") and self.capture_tag is None:
            if tag == "span" and "badge-fix" in cls:
                self.capture_tag = "badge"
                self.buf = []
            elif tag == "h3":
                self.capture_tag = "title"
                self.buf = []
            elif tag == "p" and "fix-links" not in cls:
                self.capture_tag = "paragraph"
                self.buf = []
        if tag == "a" and attr.get("href"):
            self.cur_href = attr["href"]
            self.cur_link_text = []

    def handle_data(self, data: str) -> None:
        if self.capture_tag is not None:
            self.buf.append(data)
        if self.cur_href is not None:
            self.cur_link_text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self.cur_href is not None and self.current is not None:
            label = clean_ws("".join(self.cur_link_text)).replace("↗", "").strip()
            href = self.cur_href.strip()
            if self.capture_tag != "paragraph":
                self.current["links"].append({"label": label, "url": href})
            self.cur_href = None
            self.cur_link_text = []
        if self.capture_tag == "badge" and tag == "span" and self.current is not None:
            self.current["badge"] = clean_ws("".join(self.buf))
            self.capture_tag = None
        elif self.capture_tag == "title" and tag == "h3" and self.current is not None:
            self.current["title"] = clean_ws("".join(self.buf))
            self.capture_tag = None
        elif self.capture_tag == "paragraph" and tag == "p" and self.current is not None:
            text = clean_ws("".join(self.buf))
            if text:
                self.current["paragraphs"].append(text)
            self.capture_tag = None
        if self.in_item and tag == "article":
            self.item_depth -= 1
            if self.item_depth == 0 and self.current is not None:
                self.items.append(self.current)
                self.current = None
                self.in_item = False
        if self.in_fixes and tag == "div":
            self.fixes_depth -= 1
            if self.fixes_depth == 0:
                self.in_fixes = False


LIVE_FINDING_DIFFS: dict[int, dict[str, Any]] = {
    1: {
        "id": "live-finding-1",
        "patternKey": "clarity",
        "product": "StageNow",
        "editions": "StageNow 5.4–5.14 · MX FileMgr",
        "affectedCount": 3,
        "engConfirmNeeded": True,
        "relatedCaseIds": ["ZF-1307bb38010b04a6", "ZF-658907fdc73f4d4b"],
        "previewUrl": "/document-reader/stagenow-filemgr54/index.html#target-uri",
        "diff": {
            "section": "File Manager · Upload File(s) · Target URI",
            "original": 'Target URI: "String containing the URI of the source file"',
            "marked": 'Target URI: "String containing the [-URI of the source file-]{+remote destination URI for the upload+}."',
            "clean": 'Target URI: "String containing the remote destination URI for the upload."',
            "note": "Confirm exact remote upload URI syntax and file-name pattern behavior with StageNow/MX engineering.",
        },
    },
    2: {
        "id": "live-finding-2",
        "patternKey": "clarity",
        "product": "Enterprise Browser",
        "editions": "EB 3.3–Latest",
        "affectedCount": 2,
        "engConfirmNeeded": False,
        "relatedCaseIds": ["ZF-d3fe7791128cec41"],
        "previewUrl": "/document-reader/eb33-featuredemo/index.html#enable-versus-start",
        "diff": {
            "section": "Feature Demo · Barcode Scanning · Step 4",
            "original": "After selecting a scanner, click Enable. This will start the chosen scanner on the device.",
            "marked": "After selecting a scanner, click Enable. [-This will start the chosen scanner on the device.-]{+Press the hardware scan trigger to test scanning, or continue to step 5 to test the soft trigger.+}",
            "clean": "After selecting a scanner, click Enable. Press the hardware scan trigger to test scanning, or continue to step 5 to test the soft trigger.",
            "note": "Also re-pin the EB 3.3 cross-link from legacy datawedge/5-0 to a supported edition.",
        },
    },
    3: {
        "id": "live-finding-3",
        "patternKey": "clarity",
        "product": "Enterprise Browser",
        "editions": "EB 1.7–Latest (50 active pages)",
        "affectedCount": 50,
        "engConfirmNeeded": False,
        "relatedCaseIds": ["ZF-b10b34b76b4276b9"],
        "previewUrl": "/document-reader/eb17-buttonbar/index.html#buttonbar1-javascript-case",
        "diff": {
            "section": "ButtonBar1–ButtonBar50 · JavaScript Object Syntax",
            "original": "ButtonBar1.method() ; e.g. buttonBar1.show();",
            "marked": "[-ButtonBar1-]{+buttonBar1+}.method() ; e.g. buttonBar1.show();",
            "clean": "buttonBar1.method() ; e.g. buttonBar1.show();",
            "note": "Template multiplier: 1 edit in the shared ButtonBar generator updates all 50 active module pages.",
        },
    },
    4: {
        "id": "live-finding-4",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 7.3–15.0",
        "affectedCount": 1,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Get Config · Return Values vs. Sample Code",
            "original": 'Spec EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"  |  Sample: intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")',
            "marked": 'Spec: "[-GET_CONFIG_RESULT-]{+[confirm runtime extra key]+}"  |  Sample: intent.hasExtra("[confirm runtime extra key]")',
            "clean": "Align Return Values EXTRA NAME and BroadcastReceiver sample code to the single runtime extra string confirmed by DataWedge engineering.",
            "note": "Do not publish a guessed key name — engineering must confirm which string ships in 7.3–15.0.",
        },
    },
    5: {
        "id": "live-finding-5",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 15.0",
        "affectedCount": 2,
        "engConfirmNeeded": False,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Get Scanner Status · Return Values",
            "original": '"Returns a String of the name of the active DataWedge Profile" (above EXTRA NAME: RESULT_SCANNER_STATUS)',
            "marked": 'Returns a String [-of the name of the active DataWedge Profile-]{+indicating the status of the default scanner (e.g. WAITING, SCANNING, IDLE, DISABLED)+}.',
            "clean": "Returns a String indicating the status of the default scanner (e.g. WAITING, SCANNING, IDLE, DISABLED).",
            "note": "Copied active-profile sentence also appears on Set Ignore Disabled Profiles (#returnvalues).",
        },
    },
    6: {
        "id": "live-finding-6",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 8.0–15.0",
        "affectedCount": 1,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Get DataWedge Status · Return Values",
            "original": 'Prose: "as a string extra"  |  Spec: EXTRA TYPE: Bundle  |  Sample: intent.getStringExtra(...)',
            "marked": 'Prose: "as a string extra"  |  Spec: EXTRA TYPE: [-Bundle-]{+String+}  |  Sample: intent.getStringExtra(...)',
            "clean": 'EXTRA TYPE: String  (confirm runtime type with DataWedge engineering before editing 8.0–15.0).',
            "note": "Engineering confirmation required across inherited 8.0–15.0 editions.",
        },
    },
    7: {
        "id": "live-finding-7",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 8.0–15.0",
        "affectedCount": 1,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Enumerate Scanners · Return Values",
            "original": 'Prose: "string array", SCANNER_INDEX [String], SCANNER_CONNECTION_STATE [String]  |  Sample: ArrayList<Bundle>, getInt(), getBoolean()',
            "marked": 'Prose: "[-string array-]{+ArrayList<Bundle>+}", SCANNER_INDEX [[-String-]{+int+}], SCANNER_CONNECTION_STATE [[-String-]{+boolean+}]',
            "clean": "Confirm runtime container and property types with engineering, then align Return Values prose with the ArrayList<Bundle> sample.",
            "note": "Matches independent cross-case type-declaration-mismatch finding in v0.65.0 replay cd293c1d.",
        },
    },
    8: {
        "id": "live-finding-8",
        "patternKey": "verification",
        "product": "DataWedge",
        "editions": "DataWedge 6.7–15.0",
        "affectedCount": 2,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Register for Notification & Get Version Info · Return Values",
            "original": 'Samples read PROFILE_ENABLED (boolean) and conditional SCANNER_FIRMWARE (array), both omitted from Return Values lists.',
            "marked": 'Return Values: {+Document PROFILE_ENABLED [boolean] for PROFILE_SWITCH and conditional SCANNER_FIRMWARE [array] (after engineering check).+}',
            "clean": "List every conditional field read by official sample code alongside its exact type and version applicability.",
            "note": "Verify conditional emission rules with DataWedge engineering before editing.",
        },
    },
    9: {
        "id": "live-finding-9",
        "patternKey": "scope",
        "product": "EHS / StageNow / EMDK",
        "editions": "EHS 8.0 · SN 3.2 · EMDK 3.1",
        "affectedCount": 3,
        "engConfirmNeeded": False,
        "relatedCaseIds": ["ZF-9e956c2e5922f219", "ZF-679c2e28308240c6"],
        "previewUrl": "/document-reader/stagenow32-lki/index.html#keyboard-visibility-vs-picker",
        "diff": {
            "section": "Cross-Link Pinning & Retired Search-Indexed Banners",
            "original": 'ehs/8-0/guide/about/ → emdk-for-android/latest | SN 3.2 Virtual Keyboard: "Shows/Hides the Gear icon in the Notifications panel" | EMDK 3.1 banner: "EMDK For Android 2.3"',
            "marked": 'Pin EHS 8.0 → [-latest-]{+explicit supported EMDK edition+} | Add {+archive/superseded banner+} on retired SN 3.2 & EMDK 3.1 pages.',
            "clean": "Pin active cross-product links to explicit supported editions and place lightweight archive banners on search-indexed retired docs.",
            "note": "StageNow 5.14 and 5.23 already describe Virtual Keyboard Show/Hide correctly; do not rewrite retired releases.",
        },
    },
}


def build_vocab_glossary() -> list[dict[str, Any]]:
    """Return strictly grounded Developer -> Official terminology entries."""
    return [
        {
            "devTerm": "upload destination / Target URI for upload",
            "officialTerm": 'Target URI (rule says "source file")',
            "product": "StageNow / MX",
            "edition": "StageNow 5.4–5.14 · MX FileMgr",
            "issueType": "Direction wording conflict",
            "caseIds": ["ZF-1307bb38010b04a6", "ZF-658907fdc73f4d4b"],
        },
        {
            "devTerm": "Get Config result extra key",
            "officialTerm": "GET_CONFIG_RESULT vs RESULT_GET_CONFIG",
            "product": "DataWedge",
            "edition": "DataWedge 7.3–15.0",
            "issueType": "Table vs code key mismatch",
            "caseIds": ["live-finding-4"],
        },
        {
            "devTerm": "Enable button starts scanning",
            "officialTerm": "Enable (hardware trigger) vs Start (soft trigger)",
            "product": "Enterprise Browser",
            "edition": "EB 3.3–Latest",
            "issueType": "Conflated control actions",
            "caseIds": ["ZF-d3fe7791128cec41"],
        },
        {
            "devTerm": "ButtonBar1.method() JavaScript call",
            "officialTerm": "buttonBar1.method() (lowercase JS object)",
            "product": "Enterprise Browser",
            "edition": "EB 1.7–Latest (50 pages)",
            "issueType": "Identifier casing mismatch",
            "caseIds": ["ZF-b10b34b76b4276b9", "live-finding-3"],
        },
        {
            "devTerm": "Get Scanner Status return value",
            "officialTerm": "RESULT_SCANNER_STATUS (not active profile name)",
            "product": "DataWedge",
            "edition": "DataWedge 15.0",
            "issueType": "Copied return description",
            "caseIds": ["live-finding-5"],
        },
        {
            "devTerm": "DataWedge status extra type",
            "officialTerm": "String extra (spec erroneously says Bundle)",
            "product": "DataWedge",
            "edition": "DataWedge 8.0–15.0",
            "issueType": "Type declaration mismatch",
            "caseIds": ["live-finding-6"],
        },
        {
            "devTerm": "Enumerated scanner list payload",
            "officialTerm": "ArrayList<Bundle> w/ int & boolean (prose says String[])",
            "product": "DataWedge",
            "edition": "DataWedge 8.0–15.0",
            "issueType": "Container & field type mismatch",
            "caseIds": ["live-finding-7"],
        },
        {
            "devTerm": "PROFILE_ENABLED / SCANNER_FIRMWARE fields",
            "officialTerm": "Fields read in sample code, omitted from Return Values",
            "product": "DataWedge",
            "edition": "DataWedge 6.7–15.0",
            "issueType": "Undocumented sample fields",
            "caseIds": ["live-finding-8"],
        },
        {
            "devTerm": "hide keyboard picker icon (nav bar)",
            "officialTerm": "Virtual Keyboard Show/Hide (soft KB; SN 3.2 said Gear icon)",
            "product": "StageNow",
            "edition": "StageNow 3.2 (fixed in 5.14)",
            "issueType": "Wrong control described",
            "caseIds": ["ZF-9e956c2e5922f219", "ZF-679c2e28308240c6"],
        },
        {
            "devTerm": "EMDK 9.0 NuGet package",
            "officialTerm": "Symbol.XamarinEMDK 8.0.0.9 (doc edition ≠ NuGet version)",
            "product": "EMDK (Xamarin/MAUI)",
            "edition": "EMDK for MAUI/Xamarin 9.0",
            "issueType": "Edition vs package numbering",
            "caseIds": ["ZF-87952b19266547c4"],
        },
        {
            "devTerm": "RFID Memory bank (TID read)",
            "officialTerm": "Read Memory bank vs Pre-filter Memory bank",
            "product": "DataWedge",
            "edition": "DataWedge 14.0",
            "issueType": "Duplicate UI label",
            "caseIds": ["ZF-24c525b3af05b146"],
        },
        {
            "devTerm": "RSSI Tag Reporting toggle",
            "officialTerm": "Profile editor toggle vs numeric RSSI post-filter API",
            "product": "DataWedge",
            "edition": "DataWedge 15.0",
            "issueType": "UI vs API naming gap",
            "caseIds": ["ZF-45f9e198389d8613"],
        },
        {
            "devTerm": "Free-Form OCR in DataWedge 11.2",
            "officialTerm": "Free-Form Image Capture (11.2) vs Free-Form OCR (11.4)",
            "product": "DataWedge",
            "edition": "DataWedge 11.2 / 11.4",
            "issueType": "Feature name boundary",
            "caseIds": ["ZF-1abf2c254e87a197"],
        },
        {
            "devTerm": "Caller Signature returns serial number",
            "officialTerm": "Caller Signature credential vs build_serial query",
            "product": "OEMinfo",
            "edition": "OEMinfo 9.0.1.894",
            "issueType": "Credential vs data query",
            "caseIds": ["ZF-5197f094a8e9da62"],
        },
        {
            "devTerm": "RS6100 named scanner enum",
            "officialTerm": "ScannerInfo enumeration workflow (not a named enum)",
            "product": "EMDK",
            "edition": "EMDK for Android 11.0",
            "issueType": "Missing workflow link",
            "caseIds": ["ZF-9fe30e9f30f923e6"],
        },
        {
            "devTerm": "Notify API beep on handheld TC21",
            "officialTerm": "Bluetooth scanner Notify (DS3678/RS5100/RS6000/RS6100)",
            "product": "DataWedge",
            "edition": "DataWedge 15.0",
            "issueType": "Hardware scope mismatch",
            "caseIds": ["ZF-d19627eb162c4aee"],
        },
        {
            "devTerm": "profile update vs plugin reset",
            "officialTerm": "CONFIG_MODE vs RESET_CONFIG",
            "product": "DataWedge",
            "edition": "DataWedge 13.0",
            "issueType": "Update semantics confusion",
            "caseIds": ["ZF-152088f63120d0f2"],
        },
        {
            "devTerm": "useNativeFonts value 1",
            "officialTerm": "Device font engine (prose) vs FreeType font library (list)",
            "product": "Enterprise Browser",
            "edition": "EB 1.4–5.6 (10 editions)",
            "issueType": "Cross-edition contradiction",
            "caseIds": ["eb-font-matrix"],
        },
        {
            "devTerm": "remove Wi-Fi proxy for one network",
            "officialTerm": "Use Proxy (per-network) vs global proxy & MX query limit",
            "product": "StageNow",
            "edition": "StageNow 5.11",
            "issueType": "Scope ambiguity",
            "caseIds": ["ZF-f88b249a64e3860e"],
        },
        {
            "devTerm": "Get Active Profile receiver read",
            "officialTerm": "Broadcast intent vs Activity getIntent() (key/type agree)",
            "product": "DataWedge",
            "edition": "DataWedge 15.0 (cd293c1d)",
            "issueType": "Sample intent source check",
            "caseIds": ["DW-LIVE-GETACTIVE"],
        },
        {
            "devTerm": "Locking SmartCradle removal event",
            "officialTerm": "Callback command status ≠ physical removal / power event",
            "product": "EMDK",
            "edition": "EMDK for Android 7.4",
            "issueType": "Event scope boundary",
            "caseIds": ["ZF-fe677d51f1b66bab"],
        },
        {
            "devTerm": "connect EB Database API to SQL Server",
            "officialTerm": "EB Database API is local SQLite only",
            "product": "Enterprise Browser",
            "edition": "EB 1.5",
            "issueType": "Local vs remote scope",
            "caseIds": ["NEW-5a0338928a"],
        },
        {
            "devTerm": "CheckXml failed/succeeded verdict",
            "officialTerm": "CheckXml XML response (check parameter/characteristic errors)",
            "product": "EMDK (Xamarin/MAUI)",
            "edition": "EMDK for Xamarin 2.1",
            "issueType": "Response semantics",
            "caseIds": ["NEW-34f54055d6"],
        },
        {
            "devTerm": "turn off USB power via USB Mgr",
            "officialTerm": "Host-peripheral communication block (power may remain on)",
            "product": "EMDK",
            "edition": "EMDK for Android 14.0",
            "issueType": "Control vs power boundary",
            "caseIds": ["BODY-04be2cdb9a"],
        },
    ]


def build_storylines() -> list[dict[str, Any]]:
    return [
        {
            "id": "writer-fix",
            "title": "Writer Fix",
            "subtitle": "Trace one wording conflict from forum question to engineering-ready edit.",
            "steps": [
                {"label": "Forum Question", "nodeId": "ZF-1307bb38010b04a6", "caption": "Developer asks how to upload logs from device to computer via StageNow FileMgr."},
                {"label": "MX Counterpart", "nodeId": "ZF-658907fdc73f4d4b", "caption": "Related MX FileMgr docs link returned HTTP 404 on Dec 11 — archive context required."},
                {"label": "Pattern Star", "nodeId": "pattern:clarity", "caption": "Grouped under Wording conflicts (10 core cases), not treated as a one-off ticket."},
                {"label": "3-Way Diff", "nodeId": "live-finding-1", "caption": "Target URI rule text says 'source file'; proposed edit clarifies 'remote destination URI'."},
                {"label": "Eng Check", "nodeId": "live-finding-4", "caption": "Same writer check catches DataWedge Get Config key reversal awaiting engineering sign-off."},
            ],
        },
        {
            "id": "template-multiplier",
            "title": "Template Multiplier",
            "subtitle": "Fix one shared template to repair 50 generated Enterprise Browser pages together.",
            "steps": [
                {"label": "EB 1.7 Case", "nodeId": "ZF-b10b34b76b4276b9", "caption": "ButtonBar1 syntax displays uppercase ButtonBar1.method() while JS requires lowercase."},
                {"label": "50 Active Pages", "nodeId": "live-finding-3", "caption": "The same casing mismatch repeats across all 50 numbered ButtonBar1–ButtonBar50 pages."},
                {"label": "Pattern Star", "nodeId": "pattern:scope", "caption": "Shared templates propagate wording & scope drift across every release branch."},
                {"label": "Font 1.4–5.6", "nodeId": "eb-font-matrix", "caption": "useNativeFonts value 1 conflicts across 10 EB editions (Device font engine vs FreeType)."},
                {"label": "Verify Release", "nodeId": "live-finding-9", "caption": "Pin active cross-links and add archive banners on retired search-indexed releases."},
            ],
        },
        {
            "id": "answer-without-editing",
            "title": "Answer Without Editing",
            "subtitle": "Use cited replies when existing docs already cover the scoped question.",
            "steps": [
                {"label": "EHS 2.8 Link", "nodeId": "ZF-00924fd080651624", "caption": "Developer asks how to remove a default User Mode web link in Enterprise Home Screen."},
                {"label": "Existing Guide", "nodeId": "pattern:findability", "caption": "EHS 2.8 Advanced Settings (#linkremoval) already answers the question in one section."},
                {"label": "Version Ask", "nodeId": "ZF-2197faef96fad785", "caption": "When runtime facts or editions are missing (OEMinfo Wi-Fi MAC), ask instead of guessing."},
                {"label": "Ready Reply", "nodeId": "NEW-074b6c4b13", "caption": "39 scoped reply candidates (14 core + 5 pilot + 20 title audit) ship ready to review."},
                {"label": "Hold If Unknown", "nodeId": "NEW-343cc2bf88", "caption": "Keep uncertain crash or device-specific threads on Hold — hardware tests remain NOT_RUN."},
            ],
        },
        {
            "id": "blind-spot-audit",
            "title": "Blind-Spot Title Audit",
            "subtitle": "Look past obvious keywords to find real developer gaps across 225 unique URLs.",
            "steps": [
                {"label": "Core 54", "nodeId": "pattern:verification", "caption": "Start from the 54 core reviewed threads grouped into 4 recurring writer checks."},
                {"label": "Pilot +50", "nodeId": "NEW-0261a9941d", "caption": "Original-docs pilot adds 50 net-new URLs (24 Hold, 21 Conditional, 5 Direct scoped)."},
                {"label": "Title Audit +107", "nodeId": "BODY-070d581b67", "caption": "110 audited rows (of 260 flagged) add 107 net-new URLs + 3 redacted no-URL rows."},
                {"label": "20 Direct Replies", "nodeId": "BODY-09bd0331c1", "caption": "20 title-audit threads have direct, scoped doc answers without rewriting TechDocs."},
                {"label": "Harness Cross-Ref", "nodeId": "ZF-309748b7f64d03ca", "caption": "2 of 9 harness audit threads re-tested core/pilot URLs — deduplicated, never double-counted."},
            ],
        },
    ]


def check_no_dev_tokens(serialized: str, label: str) -> None:
    low = serialized.lower()
    for tok in FORBIDDEN_DEV_TOKENS:
        if tok in low:
            raise AssertionError(f"Forbidden dev token '{tok}' leaked into {label}")


def write_utf8_lf(path: pathlib.Path, data: Any, *, indent: int | None = None) -> int:
    text = json.dumps(data, ensure_ascii=False, indent=indent, separators=(",", ":") if indent is None else None) + "\n"
    check_no_dev_tokens(text, path.name)
    encoded = text.encode("utf-8")
    with path.open("wb") as fh:
        fh.write(encoded)
    return len(encoded)


def main() -> None:
    # Load authoritative inputs.
    table_data = json.loads((DR_ROOT / "table-data.json").read_text(encoding="utf-8"))
    zpc_rows = read_csv(ARCHIVE_DOCS / "zebra-public-cases.csv")
    pattern_index = json.loads((ARCHIVE_DOCS / "pattern-index.json").read_text(encoding="utf-8"))
    evidence_sources = json.loads((ARCHIVE_DOCS / "evidence-sources.json").read_text(encoding="utf-8"))
    csc_rows = read_csv(ARCHIVE_DOCS / "case-source-check.csv")
    pilot_rows = read_csv(ARCHIVE_DOCS / "original-docs-pilot.csv")
    title_rows = read_csv(ARCHIVE_DOCS / "title-coverage-audit.csv")
    targeted_rows = read_csv(ARCHIVE_DOCS / "targeted-eb-ehs.csv")
    font_rows = read_csv(ARCHIVE_DOCS / "font-edition-check.csv")
    emc_audit = json.loads(HARNESS_AUDIT_PATH.read_text(encoding="utf-8"))
    live_check_25 = json.loads(LIVE_CHECK_20261225_PATH.read_text(encoding="utf-8")) if LIVE_CHECK_20261225_PATH.exists() else None

    # Parse 9 live findings from index.html, or reuse existing corpus-v2.json when portal-v2 renders dynamically.
    index_html = (DR_ROOT / "index.html").read_text(encoding="utf-8")
    lf_parser = LiveFindingsParser()
    lf_parser.feed(index_html)
    fallback_live_items: list[dict[str, Any]] = []
    if len(lf_parser.items) != 9:
        if OUT_CORPUS.exists():
            prev_corpus = json.loads(OUT_CORPUS.read_text(encoding="utf-8"))
            prev_lf = prev_corpus.get("liveFindings") or []
            if len(prev_lf) == 9:
                fallback_live_items = [
                    {
                        "badge": x["badge"],
                        "title": x["title"],
                        "links": x["links"],
                        "paragraphs": [x["observed"], x["recommendedAction"]],
                    }
                    for x in prev_lf
                ]
        if len(fallback_live_items) != 9:
            raise RuntimeError(f"Expected 9 live findings in index.html or existing corpus-v2.json, got {len(lf_parser.items)}")
    parsed_live_items = lf_parser.items if len(lf_parser.items) == 9 else fallback_live_items

    # Lookup tables for Layer A enrichment.
    zpc_by_id = {r["Case ID"].strip(): r for r in zpc_rows}
    pattern_by_case: dict[str, str] = {}
    for pkey, pval in pattern_index["patterns"].items():
        for cid in pval["case_ids"]:
            pattern_by_case[cid] = pkey

    csc_by_case: dict[str, dict[str, dict[str, str]]] = collections.defaultdict(dict)
    for r in csc_rows:
        csc_by_case[r["Case ID"].strip()][r["Source type"].strip()] = r

    vocab_glossary = build_vocab_glossary()
    vocab_by_case: dict[str, list[str]] = collections.defaultdict(list)
    for entry in vocab_glossary:
        for cid in entry["caseIds"]:
            vocab_by_case[cid].append(entry["devTerm"])

    cases: list[dict[str, Any]] = []
    seen_url_to_idx: dict[str, int] = {}

    # ------------------------------------------------------------------
    # Layer A: core54 + separated historicalSO (3 Stack Overflow refs)
    # ------------------------------------------------------------------
    fields = table_data["fields"]
    idx_map = {name: i for i, name in enumerate(fields)}
    core_count = 0
    hist_count = 0

    for row in table_data["rows"]:
        cid = row[idx_map["Case ID"]].strip()
        source_type = row[idx_map["Source type"]].strip()
        forum_url = row[idx_map["Source URL"]].strip()
        docs_url = row[idx_map["Target TechDocs Page / Section"]].strip()
        rev_url = row[idx_map["Revision URL"]].strip()
        if rev_url.startswith("https://zebra-techdocs-practicum.vercel.app"):
            rev_url = rev_url.replace("https://zebra-techdocs-practicum.vercel.app", "")
        feature_comp = row[idx_map["Feature / Component"]].strip()
        finding = row[idx_map["Documentation Finding"]].strip()
        evidence = row[idx_map["Evidence & Missing Content"]].strip()
        action = row[idx_map["Recommended TechDocs Action"]].strip()
        question = row[idx_map["Question"]].strip()
        raw_ed = row[idx_map["Documentation version"]].strip()

        is_hist = "Historical" in source_type or "developer.zebra.com" not in forum_url
        if is_hist:
            hist_count += 1
            cases.append({
                "id": cid,
                "cohort": "historicalSO",
                "title": clean_core_title(feature_comp, forum_url, question),
                "product": canonical_product(feature_comp),
                "edition": infer_edition(docs_url, raw_ed, feature_comp),
                "patternKey": None,
                "outcome": "historical",
                "priority": False,
                "plainCause": clip(evidence, 220),
                "suggestedAction": clip(action, 200),
                "questionSummary": clip(question, 220),
                "forumUrl": forum_url,
                "docsUrl": docs_url,
                "revisionUrl": rev_url or None,
                "linkHealth": {
                    "docsHttp": None,
                    "anchorStatus": "not_checked",
                    "forumHttp": None,
                    "archiveFallback": False,
                    "checkedDate": None,
                },
                "screenshots": None,
                "deviceValidation": "NOT_RUN",
                "vocabTerms": vocab_by_case.get(cid, []),
                "replyDraft": None,
                "replyMeta": None,
                "redactedNoUrl": False,
                "harnessCrossRef": [],
                "alsoInCohort": [],
            })
            continue

        zpc = zpc_by_id[cid]
        disp_raw = zpc["Disposition"].strip()
        outcome = CORE_DISPOSITION_MAP[disp_raw]
        pkey = pattern_by_case[cid]
        core_docs_url = zpc["Official TechDocs URL"].strip() or docs_url
        core_ed_raw = zpc["TechDocs edition"].strip() or raw_ed
        edition = infer_edition(core_docs_url, core_ed_raw, feature_comp)

        d_chk = csc_by_case[cid].get("docs", {})
        f_chk = csc_by_case[cid].get("forum", {})
        docs_http = int(d_chk["HTTP status"]) if (d_chk.get("HTTP status") or "").isdigit() else None
        forum_http = int(f_chk["HTTP status"]) if (f_chk.get("HTTP status") or "").isdigit() else None
        anc_raw = (d_chk.get("Section anchor") or "").strip().lower()
        anchor_status = {
            "found": "found",
            "not found": "not_found",
            "not requested": "not_requested",
        }.get(anc_raw, "not_checked")

        link_health = {
            "docsHttp": docs_http,
            "anchorStatus": anchor_status,
            "forumHttp": forum_http,
            "archiveFallback": bool(forum_http == 403 or docs_http == 404 or docs_http is None),
            "checkedDate": LINK_CHECK_DATE,
        }

        ev = evidence_sources[cid]
        screenshots = {
            "forum": f"{ARCHIVE_BASE_URL}/{ev['forum']['asset']}",
            "docs": f"{ARCHIVE_BASE_URL}/{ev['docs']['asset']}",
            "forumReading": f"{ARCHIVE_BASE_URL}/{ev['forum']['reading_view']['asset']}",
            "docsReading": f"{ARCHIVE_BASE_URL}/{ev['docs']['reading_view']['asset']}",
            "forumHighlighted": bool(ev["forum"]["reading_view"]["highlighted"]),
            "docsHighlighted": bool(ev["docs"]["reading_view"]["highlighted"]),
        }

        title = clean_core_title(feature_comp, forum_url, question)
        reply_draft = None
        reply_meta = None
        if outcome == "keep_guide":
            reply_draft, reply_meta = build_reply_draft(
                title=title,
                edition=edition,
                raw_edition=core_ed_raw,
                docs_url=core_docs_url,
                support_text=evidence or finding,
                next_text=action,
                link_health=link_health,
            )

        rec = {
            "id": cid,
            "cohort": "core54",
            "title": title,
            "product": canonical_product(feature_comp),
            "edition": edition,
            "patternKey": pkey,
            "outcome": outcome,
            "priority": cid in PRIORITY_IDS,
            "plainCause": clip(evidence or finding, 220),
            "suggestedAction": clip(action, 200),
            "questionSummary": clip(question, 210),
            "forumUrl": forum_url,
            "docsUrl": core_docs_url,
            "revisionUrl": rev_url or None,
            "linkHealth": link_health,
            "screenshots": screenshots,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": reply_draft,
            "replyMeta": reply_meta,
            "redactedNoUrl": False,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        }
        seen_url_to_idx[norm_url(forum_url)] = len(cases)
        cases.append(rec)
        core_count += 1

    # ------------------------------------------------------------------
    # Layer B: pilot50 (50 net-new unique Zebra URLs)
    # ------------------------------------------------------------------
    pilot_added = 0
    for r in pilot_rows:
        cid = r["Case ID"].strip()
        furl = r["Public opening post"].strip()
        nf = norm_url(furl)
        if nf in seen_url_to_idx:
            cases[seen_url_to_idx[nf]]["alsoInCohort"].append("pilot50")
            continue
        durl = r["Official guide checked"].strip()
        dec = PILOT_DECISION_MAP[r["Existing-doc decision"].strip()]
        sig = r["Review signal"].strip()
        support = r["What the guide supports"].strip()
        nxt = r["What to do next"].strip()
        prod = canonical_product(r["Product title group"])
        ed = infer_edition(durl, "", f"{sig} {support}")
        title = short_title_from_slug(furl, f"{prod}: {sig}" if sig and sig != "None" else prod, support)
        lh = {
            "docsHttp": None,
            "anchorStatus": "not_checked",
            "forumHttp": None,
            "archiveFallback": True,
            "checkedDate": None,
        }
        reply_draft = None
        reply_meta = None
        if dec == "direct_scoped":
            reply_draft, reply_meta = build_reply_draft(
                title=title,
                edition=ed,
                raw_edition=sig,
                docs_url=durl,
                support_text=support,
                next_text=nxt,
                link_health=lh,
            )
        seen_url_to_idx[nf] = len(cases)
        cases.append({
            "id": cid,
            "cohort": "pilot50",
            "title": title,
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": dec,
            "priority": False,
            "plainCause": clip(support, 220),
            "suggestedAction": clip(nxt, 200),
            "questionSummary": clip(f"{prod} · {r['Sample']} sample · Signal: {sig}", 180),
            "forumUrl": furl,
            "docsUrl": durl or None,
            "revisionUrl": None,
            "linkHealth": lh,
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": reply_draft,
            "replyMeta": reply_meta,
            "redactedNoUrl": False,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        })
        pilot_added += 1

    # ------------------------------------------------------------------
    # Layer C: title107 (110 rows -> 107 unique URLs + 3 redacted no-URL)
    # ------------------------------------------------------------------
    title_url_added = 0
    title_redacted_added = 0
    for r in title_rows:
        cid = r["Case ID"].strip()
        furl = r["Forum URL"].strip()
        nf = norm_url(furl)
        redacted = not bool(nf)
        if not redacted and nf in seen_url_to_idx:
            cases[seen_url_to_idx[nf]]["alsoInCohort"].append("title107")
            continue
        durl = r["Official guide checked"].strip()
        dec = TITLE_DECISION_MAP[r["Eligibility or reply decision"].strip()]
        sig = r["Review signal"].strip()
        support = r["What the guide supports"].strip()
        nxt = r["Next action"].strip()
        prod = canonical_product(r["Product named in opening post"])
        ed = infer_edition(durl, "", f"{sig} {support}")
        title = short_title_from_slug(furl, f"{prod}: {sig}" if sig else prod, support)
        lh = {
            "docsHttp": None,
            "anchorStatus": "not_checked",
            "forumHttp": None,
            "archiveFallback": True,
            "checkedDate": None,
        }
        reply_draft = None
        reply_meta = None
        if dec == "direct_scoped":
            reply_draft, reply_meta = build_reply_draft(
                title=title,
                edition=ed,
                raw_edition=sig,
                docs_url=durl,
                support_text=support,
                next_text=nxt,
                link_health=lh,
            )
        rec = {
            "id": cid,
            "cohort": "title107",
            "title": title,
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": dec,
            "priority": False,
            "plainCause": clip(support, 220),
            "suggestedAction": clip(nxt, 200),
            "questionSummary": clip(sig or support, 180),
            "forumUrl": furl or None,
            "docsUrl": durl or None,
            "revisionUrl": None,
            "linkHealth": lh,
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": reply_draft,
            "replyMeta": reply_meta,
            "redactedNoUrl": redacted,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        }
        if not redacted:
            seen_url_to_idx[nf] = len(cases)
            title_url_added += 1
        else:
            title_redacted_added += 1
        cases.append(rec)

    # ------------------------------------------------------------------
    # Layer D: targeted7 (10 rows -> 7 net-new, 3 overlap w/ Layer C)
    # ------------------------------------------------------------------
    targeted_added = 0
    targeted_overlaps: list[dict[str, str]] = []
    for r in targeted_rows:
        cid = r["Case ID"].strip()
        furl = r["Forum source"].strip()
        nf = norm_url(furl)
        if nf in seen_url_to_idx:
            existing = cases[seen_url_to_idx[nf]]
            if "targeted7" not in existing["alsoInCohort"]:
                existing["alsoInCohort"].append("targeted7")
            if r["Question"].strip() and existing["title"].startswith(("Enterprise Browser:", "EHS:", "Forum ")):
                existing["title"] = clip(r["Question"].strip(), 84)
            targeted_overlaps.append({"targetedId": cid, "canonicalId": existing["id"], "forumUrl": furl})
            continue
        durl = r["TechDocs source"].strip()
        dec = TARGETED_DECISION_MAP[r["Decision"].strip()]
        q = r["Question"].strip()
        support = r["What unchanged docs support"].strip()
        nxt = r["What to check next"].strip()
        prod = canonical_product(r["Product mentions"])
        ed = infer_edition(durl, "", f"{q} {support}")
        lh = {
            "docsHttp": None,
            "anchorStatus": "not_checked",
            "forumHttp": None,
            "archiveFallback": True,
            "checkedDate": None,
        }
        seen_url_to_idx[nf] = len(cases)
        cases.append({
            "id": cid,
            "cohort": "targeted7",
            "title": clip(q, 84),
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": dec,
            "priority": False,
            "plainCause": clip(support, 220),
            "suggestedAction": clip(nxt, 200),
            "questionSummary": clip(q, 190),
            "forumUrl": furl,
            "docsUrl": durl or None,
            "revisionUrl": None,
            "linkHealth": lh,
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": None,
            "replyMeta": None,
            "redactedNoUrl": False,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        })
        targeted_added += 1

    # ------------------------------------------------------------------
    # Layer E: harness9 (9 audited rows -> 7 net-new, 2 overlap w/ A & B)
    # ------------------------------------------------------------------
    analyst_out = emc_audit.get("stages", {}).get("ANALYST", {}).get("outputs", {})
    harness_added = 0
    harness_overlaps: list[dict[str, str]] = []
    for c in emc_audit["caseLedger"]:
        cid = c["id"].strip()
        furl = c["forum_url"].strip()
        nf = norm_url(furl)
        ao = analyst_out.get(cid, {})
        primary_theme = (ao.get("primaryTheme") or c.get("primaryTheme") or "").strip()
        outcome = "no_change" if "NO_DOCUMENTATION_CHANGE" in primary_theme else "unresolved"
        if nf in seen_url_to_idx:
            existing = cases[seen_url_to_idx[nf]]
            if "harness9" not in existing["alsoInCohort"]:
                existing["alsoInCohort"].append("harness9")
            existing["harnessCrossRef"].append(cid)
            harness_overlaps.append({
                "harnessId": cid,
                "canonicalId": existing["id"],
                "canonicalCohort": existing["cohort"],
                "forumUrl": furl,
            })
            continue
        docs_url = ""
        ev_list = c.get("evidence") or []
        if ev_list and isinstance(ev_list[0], dict):
            docs_url = (ev_list[0].get("url") or "").strip()
        prod = canonical_product(c.get("reportedProduct") or c.get("title") or "")
        ed = infer_edition(docs_url, c.get("edition") or "", c.get("title") or "")
        cautious = clean_ws(ao.get("cautiousAnswer") or "")
        missing = clean_ws(ao.get("missingContext") or "")
        title = clip(c.get("title") or short_title_from_slug(furl, ""), 84)
        q_raw = clean_ws((c.get("question") or "").replace("[SIGNATURE OMITTED]", ""))
        seen_url_to_idx[nf] = len(cases)
        cases.append({
            "id": cid,
            "cohort": "harness9",
            "title": title,
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": outcome,
            "priority": False,
            "plainCause": clip(cautious or missing or "Unresolved in Dec 7 multi-agent audit run.", 220),
            "suggestedAction": clip(missing or "Collect exact runtime logs/edition before drafting doc changes.", 200),
            "questionSummary": clip(q_raw, 190),
            "forumUrl": furl,
            "docsUrl": docs_url or None,
            "revisionUrl": None,
            "linkHealth": {
                "docsHttp": None,
                "anchorStatus": "not_checked",
                "forumHttp": None,
                "archiveFallback": True,
                "checkedDate": "2026-12-07",
            },
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": None,
            "replyMeta": None,
            "redactedNoUrl": False,
            "harnessCrossRef": [cid],
            "alsoInCohort": [],
        })
        harness_added += 1

    # Sanity-assert exact counts.
    unique_zebra_urls = len({norm_url(c["forumUrl"]) for c in cases if c["cohort"] != "historicalSO" and c["forumUrl"]})
    reply_candidates = [c for c in cases if c["replyDraft"]]
    assert core_count == 54, f"core54 expected 54, got {core_count}"
    assert hist_count == 3, f"historicalSO expected 3, got {hist_count}"
    assert pilot_added == 50, f"pilot50 expected 50, got {pilot_added}"
    assert title_url_added == 107, f"title107 URL rows expected 107, got {title_url_added}"
    assert title_redacted_added == 3, f"title107 redacted rows expected 3, got {title_redacted_added}"
    assert targeted_added == 7, f"targeted7 net-new expected 7, got {targeted_added}"
    assert harness_added == 7, f"harness9 net-new expected 7, got {harness_added}"
    assert len(harness_overlaps) == 2, f"harness9 overlaps expected 2, got {len(harness_overlaps)}"
    assert unique_zebra_urls == 225, f"unique zebra URLs expected 225, got {unique_zebra_urls}"
    assert len(reply_candidates) == 39, f"reply candidates expected 39, got {len(reply_candidates)}"

    # Build 4 pattern cards with live disposition counts.
    patterns: list[dict[str, Any]] = []
    for pkey in ("verification", "scope", "findability", "clarity"):
        p_raw = pattern_index["patterns"][pkey]
        p_meta = PATTERN_META[pkey]
        p_cases = [c for c in cases if c["cohort"] == "core54" and c["patternKey"] == pkey]
        counts = collections.Counter(c["outcome"] for c in p_cases)
        patterns.append({
            "key": pkey,
            "name": p_raw["name"],
            "shortName": p_meta["shortName"],
            "definition": p_raw["definition"],
            "colorToken": p_meta["colorToken"],
            "colorHex": p_meta["colorHex"],
            "softBg": p_meta["softBg"],
            "total": len(p_cases),
            "outcomes": {
                "candidate_edit": counts["candidate_edit"],
                "keep_guide": counts["keep_guide"],
                "needs_evidence": counts["needs_evidence"],
                "draft_note_fix": counts["draft_note_fix"],
            },
            "writerCheck": p_meta["writerCheck"],
            "leaveAloneExample": p_meta["leaveAloneExample"],
            "cmsChecklist": p_meta["cmsChecklist"],
            "caseIds": list(p_raw["case_ids"]),
        })

    # Merge live Dec 25, 2026 verification onto probed cases, liveFindings, and ebFontMatrix.
    live_case_map: dict[str, dict[str, Any]] = {}
    live_finding_map: dict[str, dict[str, Any]] = {}
    live_font_map: dict[str, dict[str, Any]] = {}
    if live_check_25:
        for grp in ("uncheckedDec11", "broken404Dec11", "brokenAnchorsDec11", "samplePilot50Title107"):
            for entry in live_check_25.get(grp, []):
                live_case_map[entry["id"]] = entry
        for entry in live_check_25.get("liveFindings", []):
            live_finding_map[entry["id"]] = entry
        for entry in live_check_25.get("ebFontMatrix", []):
            live_font_map[str(entry.get("edition"))] = entry

    for c in cases:
        lc = live_case_map.get(c["id"])
        if lc:
            c["liveCheckedAt"] = live_check_25["checkedDate"]
            c["liveState20261225"] = lc.get("liveState")
            c["liveHttp20261225"] = lc.get("httpStatus")
            c["liveAnchorFound20261225"] = (lc.get("anchor") or {}).get("found")
            c["liveArchiveRedirectTarget20261225"] = lc.get("archiveRedirectTarget")
            c["liveIsArchiveStub20261225"] = bool(lc.get("isArchiveStub"))
            if lc.get("successorProbes"):
                c["liveSuccessorUrls20261225"] = [
                    sp["url"] for sp in lc["successorProbes"] if sp.get("httpStatus") == 200 and not sp.get("isArchiveStub")
                ]

    # Build 9 liveFindings.
    live_findings: list[dict[str, Any]] = []
    for idx, raw_item in enumerate(parsed_live_items, start=1):
        meta = LIVE_FINDING_DIFFS[idx]
        paras = raw_item["paragraphs"]
        observed = paras[0].replace("What the live pages say today:", "").replace("What the live page says today:", "").replace("What the live pages show today:", "").strip() if paras else ""
        rec_action = paras[1].replace("Recommended action:", "").strip() if len(paras) > 1 else ""
        lf_live = live_finding_map.get(meta["id"], {})
        live_findings.append({
            "number": idx,
            "id": meta["id"],
            "badge": raw_item["badge"],
            "title": raw_item["title"],
            "product": meta["product"],
            "editions": meta["editions"],
            "patternKey": meta["patternKey"],
            "affectedCount": meta["affectedCount"],
            "engConfirmNeeded": meta["engConfirmNeeded"],
            "observed": observed,
            "recommendedAction": rec_action,
            "links": raw_item["links"],
            "previewUrl": meta["previewUrl"],
            "relatedCaseIds": meta["relatedCaseIds"],
            "diff": meta["diff"],
            "liveCheckedAt": live_check_25["checkedDate"] if lf_live else None,
            "liveFindingStatus": lf_live.get("liveFindingStatus") if lf_live else None,
        })

    # Build 10-edition EB font matrix.
    eb_font_matrix = []
    for r in font_rows:
        ed = r["Enterprise Browser edition"].strip()
        ef_live = live_font_map.get(ed, {})
        eb_font_matrix.append({
            "edition": ed,
            "docsUrl": r["Versioned Zebra TechDocs"].strip(),
            "scope": r["Documented scope"].strip(),
            "descriptionValue1": r["Value 1 in description"].strip(),
            "allowedListValue1": r["Value 1 in allowed-values list"].strip(),
            "status": r["Status"].strip(),
            "liveCheckedAt": live_check_25["checkedDate"] if ef_live else None,
            "liveState20261225": ef_live.get("liveState") if ef_live else None,
            "fontConflictStatus": ef_live.get("fontConflictStatus") if ef_live else None,
            "archiveRedirectTarget": ef_live.get("archiveRedirectTarget") if ef_live else None,
        })

    # Exact Dec 11 link-health summary across core54.
    core_cases = [c for c in cases if c["cohort"] == "core54"]
    broken_404 = [
        {"id": c["id"], "title": c["title"], "docsUrl": c["docsUrl"]}
        for c in core_cases
        if c["linkHealth"]["docsHttp"] == 404
    ]
    broken_anchors = [
        {"id": c["id"], "title": c["title"], "docsUrl": c["docsUrl"]}
        for c in core_cases
        if c["linkHealth"]["anchorStatus"] == "not_found"
    ]
    unchecked_dec11 = [
        {"id": c["id"], "title": c["title"], "docsUrl": c["docsUrl"]}
        for c in core_cases
        if c["linkHealth"]["docsHttp"] is None
    ]

    link_health_summary = {
        "docsHttp200": sum(1 for c in core_cases if c["linkHealth"]["docsHttp"] == 200),
        "docsHttp404": len(broken_404),
        "docsUnchecked": len(unchecked_dec11),
        "docsAnchorFound": sum(1 for c in core_cases if c["linkHealth"]["anchorStatus"] == "found"),
        "docsAnchorNotFound": len(broken_anchors),
        "docsAnchorNotRequested": sum(1 for c in core_cases if c["linkHealth"]["anchorStatus"] == "not_requested"),
        "docsAnchorBlank": sum(1 for c in core_cases if c["linkHealth"]["anchorStatus"] == "not_checked"),
        "forumHttp403": sum(1 for c in core_cases if c["linkHealth"]["forumHttp"] == 403),
        "forumUnchecked": sum(1 for c in core_cases if c["linkHealth"]["forumHttp"] is None),
        "docsScreenshotsHighlighted": sum(1 for c in core_cases if c["screenshots"]["docsHighlighted"]),
        "forumScreenshotsHighlighted": sum(1 for c in core_cases if c["screenshots"]["forumHighlighted"]),
    }

    corpus = {
        "schema": "zebra-techdocs-corpus/v2",
        "generatedDateUtc": GENERATED_DATE_UTC,
        "generatedDateLocal": GENERATED_DATE_CST,
        "snapshotDate": SNAPSHOT_DATE,
        "linkCheckDate": LINK_CHECK_DATE,
        "archiveBaseUrl": ARCHIVE_BASE_URL,
        "totals": {
            "uniqueZebraUrls": unique_zebra_urls,
            "redactedNoUrlRows": title_redacted_added,
            "historicalSO": hist_count,
            "totalDistinctCases": len(cases),
            "replyCandidates": len(reply_candidates),
            "replyBreakdown": {
                "core54_keep_guide": sum(1 for c in reply_candidates if c["cohort"] == "core54"),
                "pilot50_direct_scoped": sum(1 for c in reply_candidates if c["cohort"] == "pilot50"),
                "title107_direct_scoped": sum(1 for c in reply_candidates if c["cohort"] == "title107"),
            },
            "rawLayerRows": {
                "core54": len(zpc_rows),
                "pilot50": len(pilot_rows),
                "title107": len(title_rows),
                "targeted7": len(targeted_rows),
                "harness9": len(emc_audit["caseLedger"]),
                "historicalSO": hist_count,
            },
            "netNewCounts": {
                "core54": core_count,
                "pilot50": pilot_added,
                "title107_urls": title_url_added,
                "title107_redacted": title_redacted_added,
                "targeted7": targeted_added,
                "harness9": harness_added,
                "historicalSO": hist_count,
            },
            "overlapsDeduplicated": {
                "targetedInTitle107": targeted_overlaps,
                "harnessInPriorLayers": harness_overlaps,
            },
            "deduplicationNote": (
                "Raw layers contain 233 Zebra rows + 3 historical Stack Overflow refs. "
                "Deduplicating by canonical developer.zebra.com URL yields 225 strictly unique public Zebra URLs "
                "(54 core + 50 pilot + 107 title-audit + 7 targeted + 7 net-new harness), plus 3 redacted/omitted-URL "
                "title-audit rows (BODY-25920a0f27, BODY-5ff25e09ad, BODY-695116814a), 3 separated historical Stack Overflow "
                "references, and 2 cross-layer harness re-runs linked onto ZF-309748b7f64d03ca and NEW-343cc2bf88. "
                "Zero URLs are double-counted; no public ID is an internal Zebra SPR ticket."
            ),
            "liveFindings": len(live_findings),
            "ebFontEditions": len(eb_font_matrix),
            "vocabGlossary": len(vocab_glossary),
            "storylines": 4,
            "coreDispositions": dict(collections.Counter(c["outcome"] for c in core_cases)),
            "pilotDispositions": dict(collections.Counter(c["outcome"] for c in cases if c["cohort"] == "pilot50")),
            "titleDispositions": dict(collections.Counter(c["outcome"] for c in cases if c["cohort"] == "title107")),
        },
        "cohorts": [
            {
                "key": "core54",
                "label": "Core 54",
                "count": 54,
                "defaultVisible": True,
                "description": "Reviewed public Zebra forum posts mapped to 4 recurring patterns and 54 paired archived screenshots.",
            },
            {
                "key": "pilot50",
                "label": "+50 Pilot",
                "count": 50,
                "defaultVisible": False,
                "description": "Original-docs pilot across 6 product families (24 Hold, 21 Conditional, 5 Direct scoped).",
            },
            {
                "key": "title107",
                "label": "+107 Title Audit",
                "count": 107,
                "extraRedacted": 3,
                "defaultVisible": False,
                "description": "Blind-spot title-screen audit (110 rows of 260 flagged: 107 unique URLs + 3 redacted no-URL rows).",
            },
            {
                "key": "targeted7",
                "label": "+7 Targeted EB/EHS",
                "count": 7,
                "overlapCount": 3,
                "defaultVisible": False,
                "description": "Targeted Enterprise Browser & EHS sample (10 rows; 3 shared with Title Audit linked, not doubled).",
            },
            {
                "key": "harness9",
                "label": "+7 Harness Audit",
                "count": 7,
                "overlapCount": 2,
                "rawCount": 9,
                "defaultVisible": False,
                "description": "Dec 7 multi-agent audit run (9 rows: 7 net-new URLs + 2 cross-layer re-runs linked to core/pilot).",
            },
            {
                "key": "historicalSO",
                "label": "3 Historical SO",
                "count": 3,
                "defaultVisible": False,
                "description": "Separated Stack Overflow references; never mixed into Zebra forum counts.",
            },
        ],
        "liveSwarmHighlight": {
            "sourceRunId": "swarm-run-507a69d5-v100-5waves",
            "extensionVersion": "v1.0.0",
            "sourceRunExtensionVersion": "v1.0.0",
            "note": (
                "Separate sanitized live autonomous Swarm replay (5 clean waves on a single-model local "
                "endpoint, nvidia/Qwen3.8-Flash-Next-FP4-Local, in Zebra TechDocs Assistant v1.0.0 — "
                "NOT summed into the 225 unique Zebra URL totals)."
            ),
            "curatedCases": 20,
            "breakdown": "12 offline forum archive threads + 8 Direct TechDocs Audits across 5 waves (waveA 5, waveB1 3, waveB2 2, waveC 5, waveD 5)",
            "evaluatedCases": 20,
            "skippedCases": 0,
            "skippedReason": "None (0 skipped; 2 worker checks ended honestly as TIMED_OUT_RETRY: F-cc5fb3b6b44f, F-ebbdfb4fe37e)",
            "verifiedDrafts": 9,
            "quarantinedDrafts": 0,
            "noChangeControls": 5,
            "needsDeviceInfo": 3,
            "timedOutRetry": 2,
            "executionSpans": 696,
            "boardPosts": 320,
            "totalTokens": 7493652,
            "wireCalls": 696,
            "httpErrors": 0,
            "independentCrossCasePatterns": 3,
            "templateLineagePatterns": 2,
            "templateLineageInflation": 0,
            "patternFindings": [
                {"pattern": "copy-pasted-return-mismatch", "kind": "INDEPENDENT_CROSS_CASE", "cases": 2, "drafted": 2, "caseIds": ["ADHOC-DW15-GETSCANSTAT", "ADHOC-DW15-ENUMSCAN"]},
                {"pattern": "type-declaration-mismatch", "kind": "INDEPENDENT_CROSS_CASE", "cases": 2, "drafted": 2, "caseIds": ["F-4793bb1b8c64", "ADHOC-DW15-GETPROFILES"]},
                {"pattern": "version-edition-mismatch", "kind": "INDEPENDENT_CROSS_CASE", "scope": "CROSS_PRODUCT", "cases": 2, "drafted": 1, "caseIds": ["F-6625afe56a9d", "F-a08f4d88f813"]},
                {"pattern": "symbol-name-mismatch", "kind": "TEMPLATE_LINEAGE_SPREAD", "cases": 2, "drafted": 2, "caseIds": ["F-816cbd787dd6", "ADHOC-DW15-GETCONFIG"]},
                {"pattern": "direction-field-conflict", "kind": "TEMPLATE_LINEAGE_SPREAD", "cases": 2, "drafted": 2, "caseIds": ["F-2f8448b6c8e2", "F-5664d4a06369"]},
            ],
            "honestCorrection": (
                "5 genuine NO_CHANGE controls (F-d3757e96cb4c, F-1eeb6f405bc6, ADHOC-DW15-GETACTIVE, "
                "ADHOC-DW15-GETVER, and honestly reclassified ADHOC-DW15-SOFTSCAN: softscantrigger/ verified "
                "clean; raw waveD attached sibling getprofileslist/#returnvalues DOC-07ebc3-0, reclassified "
                "to NO_CHANGE_CANDIDATE/cross-page-sibling-bleed with draft cleared)."
            ),
        },
        "honestLimits": {
            "snapshotDate": SNAPSHOT_DATE,
            "techDocsCaptured": 691,
            "techDocsQueued": 3603,
            "techDocsPending": 2871,
            "techDocsFailed": 39,
            "techDocsPolicyRefused": 2,
            "forumUrlsCaptured": 2886,
            "forumArticlesOk": 2870,
            "forumScreened": 2852,
            "deviceValidation": "NOT_RUN",
            "hardwareTestedLabel": "0 / 57 hardware-tested",
            "outcomeA": "NOT_RUN",
            "outcomeB": "NOT_RUN",
            "linkCheckDate": LINK_CHECK_DATE,
            "dec11LinkCheck": {
                "checkedDate": LINK_CHECK_DATE,
                "summary": link_health_summary,
                "brokenDocs404Count": len(broken_404),
                "brokenAnchorsCount": len(broken_anchors),
                "uncheckedCount": len(unchecked_dec11),
            },
            "dec25LiveCheck": (
                {
                    "checkedDate": live_check_25["checkedDate"],
                    "checkedAtUtc": live_check_25["checkedAtUtc"],
                    "uniqueBasePagesFetched": live_check_25["uniqueBasePagesFetched"],
                    "sourceFile": "/document-reader/live-techdocs-check-20261225.json",
                    "summary": live_check_25["summary"],
                    "recovered404Ids": [
                        x["id"] for x in live_check_25.get("broken404Dec11", []) if x.get("liveState") == "LIVE_200"
                    ],
                    "persistent404Ids": [
                        x["id"] for x in live_check_25.get("broken404Dec11", []) if x.get("httpStatus") == 404
                    ],
                    "emdk73Successors": [
                        sp["url"]
                        for x in live_check_25.get("broken404Dec11", [])
                        if x["id"] == "ZF-2dd3a3d61dccff00"
                        for sp in x.get("successorProbes", [])
                        if sp.get("httpStatus") == 200 and not sp.get("isArchiveStub")
                    ],
                    "archiveStubNote": (
                        "Older TechDocs URLs returning HTTP 200 on techdocs.zebra.com now emit a JavaScript "
                        "redirect stub to zebra-techdocs-archive.netlify.app (detected and probed separately)."
                    ),
                }
                if live_check_25
                else None
            ),
            "linkHealthSummary": link_health_summary,
            "brokenDocs404": broken_404,
            "brokenAnchors": broken_anchors,
            "uncheckedDec11": unchecked_dec11,
            "notOfficialZebra": True,
            "notSprTickets": True,
            "clientApprovedEdits": 0,
        },
        "patterns": patterns,
        "liveFindings": live_findings,
        "ebFontMatrix": eb_font_matrix,
        "vocabGlossary": vocab_glossary,
        "storylines": build_storylines(),
        "cases": cases,
    }

    summary = {
        "schema": "zebra-techdocs-corpus-summary/v2",
        "generatedDateUtc": GENERATED_DATE_UTC,
        "snapshotDate": SNAPSHOT_DATE,
        "linkCheckDate": LINK_CHECK_DATE,
        "totals": corpus["totals"],
        "cohorts": corpus["cohorts"],
        "liveSwarmHighlight": corpus["liveSwarmHighlight"],
        "honestLimits": corpus["honestLimits"],
        "patterns": [
            {k: p[k] for k in ("key", "name", "shortName", "colorHex", "total", "outcomes")}
            for p in patterns
        ],
    }

    corpus_bytes = write_utf8_lf(OUT_CORPUS, corpus, indent=None)
    summary_bytes = write_utf8_lf(OUT_SUMMARY, summary, indent=2)

    print(f"WROTE {OUT_CORPUS} ({corpus_bytes:,} bytes, {corpus_bytes / 1024:.1f} KB)")
    print(f"WROTE {OUT_SUMMARY} ({summary_bytes:,} bytes, {summary_bytes / 1024:.1f} KB)")
    print(f"COUNTS uniqueZebraUrls={unique_zebra_urls} redactedNoUrl={title_redacted_added} historicalSO={hist_count} totalDistinct={len(cases)}")
    print(f"COHORTS core={core_count} pilot={pilot_added} titleUrls={title_url_added} titleRedacted={title_redacted_added} targeted={targeted_added} harnessNetNew={harness_added} harnessOverlaps={len(harness_overlaps)}")
    print(f"PATTERNS { {p['key']: p['total'] for p in patterns} }")
    print(f"REPLIES total={len(reply_candidates)} breakdown={corpus['totals']['replyBreakdown']}")
    print(f"LIVE_FINDINGS={len(live_findings)} EB_FONTS={len(eb_font_matrix)} GLOSSARY={len(vocab_glossary)}")
    print(f"LINK_HEALTH={link_health_summary}")


if __name__ == "__main__":
    main()
