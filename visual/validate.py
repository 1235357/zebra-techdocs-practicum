#!/usr/bin/env python3
"""Bounded content-integrity checks for the frozen module06 interface.

Run ``python visual/validate.py`` from the module root. ``validate(root)`` accepts
that root or its visual directory and returns the same JSON-ready result.
Expectations below are transcribed from the frozen interface, independently of
the authored JSON/SVG. No network, dependencies, imports with side effects, or
report files are needed. A PASS does not certify path geometry, arbitrary prose
contradictions, device behavior, reader outcomes, or video production.
"""

from pathlib import Path
import json
import math
import re
import sys
import xml.etree.ElementTree as ET

CASE_ID = "DW-DEV-VISUAL-SETCONFIG-001"
OBSERVED = "2026-10-18T18:39:58Z"
ACTION = "com.symbol.datawedge.api.ACTION"
EXTRA = "com.symbol.datawedge.api.SET_CONFIG"
QUESTION = (
    "Where do BARCODE and INTENT parameter Bundles belong in a SET_CONFIG request, "
    "how does the structure differ between DataWedge 6.5 and 6.6+, "
    "and what does an API success result establish?"
)
CLAIM_IDS = [f"C{i}" for i in range(1, 9)]
EDGE_IDS = [f"E{i}" for i in range(1, 7)]
SOURCE_IDS = [f"S{i}" for i in range(1, 6)]
CLAIM_SOURCES = {c: ["S1", "S4"] for c in CLAIM_IDS[:6]}
CLAIM_SOURCES.update(C7=["S2", "S3"], C8=["S5"])
NODES = [
    {"id": "intent", "label": "Request Intent"},
    {"id": "main", "label": "Main Bundle"},
    {"id": "plugin-array", "label": "Plugin Bundle array"},
    {"id": "barcode-plugin", "label": "BARCODE plugin Bundle"},
    {"id": "intent-plugin", "label": "INTENT plugin Bundle"},
    {"id": "barcode-params", "label": "BARCODE parameter Bundle"},
    {"id": "intent-params", "label": "INTENT parameter Bundle"},
]
EDGE_ROWS = [
    ("intent", "main", "extra_contains", EXTRA),
    ("main", "plugin-array", "key_contains", "PLUGIN_CONFIG"),
    ("plugin-array", "barcode-plugin", "array_member", None),
    ("plugin-array", "intent-plugin", "array_member", None),
    ("barcode-plugin", "barcode-params", "key_contains", "PARAM_LIST"),
    ("intent-plugin", "intent-params", "key_contains", "PARAM_LIST"),
]
EDGES = [
    dict(id=f"E{i}", **{"from": a, "to": b}, relation=r, key=k,
         claim_id=f"C{i}", evidence_ids=["S1", "S4"],
         applicability="multi_plugin_diagram_6.6_plus")
    for i, (a, b, r, k) in enumerate(EDGE_ROWS, 1)
]
SOURCE_ROWS = [
    ("6.6", "6-6/guide/api/setconfig/", CLAIM_IDS[:6]),
    ("6.5", "6-5/guide/api/setconfig/", ["C7"]),
    ("6.6", "6-6/guide/about/", ["C7"]),
    ("15.0", "15-0/guide/api/setconfig/", CLAIM_IDS[:6]),
    ("15.0", "15-0/guide/api/resultinfo/", ["C8"]),
]
STRING_ARRAY = object()  # Unique nonempty UTF-8 strings; an empty array is allowed.
MAP_SCHEMA = {
    "schema_version": 1,
    "contract_version": "1.0",
    "case": {
        "case_id": CASE_ID,
        "kind": "official_faq_dev",
        "question": QUESTION,
        "source_url": "https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/",
        "source_observed_at": OBSERVED,
        "question_version_context": {
            "document_versions": ["6.5", "6.6", "15.0"],
            "multi_plugin_min_version": "6.6",
            "legacy_single_bundle_version": "6.5",
            "installed_version": None,
        },
        "verification_status": "VERIFIED",
        "partition": "development",
        "missing_facts": STRING_ARRAY,
    },
    "diagram_semantics": "containment",
    "evidence": [
        dict(evidence_id=f"S{i}", case_id=CASE_ID,
             url="https://techdocs.zebra.com/datawedge/" + suffix,
             document_version=version, observed_at=OBSERVED, content_sha256=None,
             supported_claims=claims, applicability=str, uncertainty=STRING_ARRAY,
             section=str)
        for i, (version, suffix, claims) in enumerate(SOURCE_ROWS, 1)
    ],
    "claims": [
        dict(id=c, text=str, evidence_ids=CLAIM_SOURCES[c], applicability=str,
             visual_locator=f"#claim-{c}", text_locator=f"#{c.lower()}")
        for c in CLAIM_IDS
    ],
    "nodes": NODES,
    "edges": EDGES,
    "empirical_status": {
        key: "NOT_RUN" for key in (
            "model_baseline", "vlm_comparison", "device_validation",
            "human_comprehension", "video_render", "cross_module_e2e",
            "customer_acceptance",
        )
    },
    "dependency_status": {"module02_formal_case": "BLOCKED"},
}
SCENE_ROWS = [
    (0, 10000, 5000, [], []),
    (10000, 24000, 17000, ["C1"], ["S1", "S4"]),
    (24000, 38000, 31000, ["C2", "C3", "C4"], ["S1", "S4"]),
    (38000, 52000, 45000, ["C5", "C6"], ["S1", "S4"]),
    (52000, 65000, 58500, ["C7"], ["S2", "S3"]),
    (65000, 75000, 70000, ["C8"], ["S5"]),
]
SCENES = [
    dict(id=f"scene-{i}", start_ms=start, end_ms=end,
         cue_ids=[2 * i - 1, 2 * i], claim_ids=claims, evidence_ids=sources)
    for i, (start, end, middle, claims, sources) in enumerate(SCENE_ROWS, 1)
]
CUE_TIMES = [span for start, end, middle, _, _ in SCENE_ROWS
             for span in [(start, middle), (middle, end)]]


def nonempty_string(value):
    if type(value) is not str or not value.strip():
        return False
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        return False
    return True


def check_shape(value, expected, where, errors):
    """Check a small literal schema, preserving array order and exact types."""
    if expected is str:
        if not nonempty_string(value):
            errors.append(f"{where}: expected nonempty UTF-8 string")
    elif expected is STRING_ARRAY:
        if type(value) is not list or not all(nonempty_string(v) for v in value):
            errors.append(f"{where}: expected array of nonempty UTF-8 strings")
        elif len(set(value)) != len(value):
            errors.append(f"{where}: duplicate strings are not permitted")
    elif type(expected) is dict:
        if type(value) is not dict:
            errors.append(f"{where}: expected object")
            return
        missing, extra = set(expected) - set(value), set(value) - set(expected)
        if missing:
            errors.append(f"{where}: missing keys {sorted(missing)}")
        if extra:
            errors.append(f"{where}: unexpected keys {sorted(extra)}")
        for key in expected:
            if key not in value:
                continue
            check_shape(value[key], expected[key], f"{where}.{key}", errors)
    elif type(expected) is list:
        if type(value) is not list:
            errors.append(f"{where}: expected array")
            return
        if len(value) != len(expected):
            errors.append(f"{where}: expected {len(expected)} records, got {len(value)}")
        for index, (actual, wanted) in enumerate(zip(value, expected)):
            check_shape(actual, wanted, f"{where}[{index}]", errors)
    elif type(value) is not type(expected) or value != expected:
        errors.append(f"{where}: expected {expected!r} ({type(expected).__name__}), got {value!r}")


def read_text(root, name, errors):
    try:
        return (root / name).read_text(encoding="utf-8")
    except (OSError, UnicodeError) as exc:
        errors.append(f"{name}: cannot read UTF-8 file: {exc}")
        return None


def strict_json(raw, where, errors):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError(f"duplicate JSON key {key!r}")
            result[key] = value
        return result

    def number(raw_number):
        value = float(raw_number)
        if not math.isfinite(value):
            raise ValueError(f"non-finite JSON number {raw_number}")
        return value

    def constant(value):
        raise ValueError(f"non-finite JSON value {value}")

    try:
        return json.loads(raw, object_pairs_hook=pairs, parse_float=number,
                          parse_constant=constant)
    except (ValueError, RecursionError) as exc:
        errors.append(f"{where}: invalid JSON: {exc}")
        return None


def normalize(text):
    return " ".join(text.split())


def anchors(text, patterns, where, errors):
    for description, pattern in patterns:
        if not re.search(pattern, text, re.IGNORECASE):
            errors.append(f"{where}: missing required anchor: {description}")


def claim_anchors(claim, text, where, errors):
    # These are bounded anchors, not a claim of general language understanding.
    keys = {
        "C1": [ACTION, EXTRA], "C2": ["PLUGIN_CONFIG"],
        "C3": ["PLUGIN_NAME", "BARCODE"],
        "C4": ["PLUGIN_NAME", "INTENT"],
        "C5": ["PARAM_LIST", "BARCODE"],
        "C6": ["PARAM_LIST", "INTENT"],
        "C7": ["PLUGIN_CONFIG", ACTION], "C8": ["RESULT"],
    }
    for key in keys[claim]:
        if key not in text:
            errors.append(f"{where}: missing case-sensitive key/name {key!r}")
    if claim == "C1":
        anchors(text, [("main Bundle", r"main Bundle")], where, errors)
    elif claim == "C2":
        anchors(text, [("6.6+ multi-plugin form", r"6\.6\+"),
                       ("plugin Bundle array", r"(?:plugin Bundle array|Bundle\[\])")],
                where, errors)
    elif claim == "C7":
        anchors(text, [
            ("6.5 single-plugin Bundle", r"6\.5.{0,90}PLUGIN_CONFIG.{0,30}(?:holds|uses|is) (?:one|a single|a) plugin Bundle"),
            ("separate legacy requests", r"each plugin.{0,35}(?:own|separate) request"),
            ("same legacy ACTION", r"(?:both.{0,35}(?:same|com\.symbol\.datawedge\.api\.ACTION)|same.{0,60}ACTION)"),
            ("6.6 multiple plugins in one request", r"6\.6\+?.{0,45}multiple plugins in (?:one|a single) request"),
        ], where, errors)
    elif claim == "C8":
        anchors(text, [
            ("operation success/failure", r"operation success\s*/\s*failure"),
            ("success alone does not verify", r"success(?: result)? alone does not verify"),
            ("scanner-input and intent-output limit", r"scanner-input.{0,20}intent-output"),
            ("parameter limit", r"parameters?"),
            ("actual scan/output limit", r"(?:actual|real) (?:scan|scanning)/output"),
            ("target-device behavior check", r"(?:check|validate) behavior on the target device"),
        ], where, errors)
    elif claim in ("C3", "C4"):
        plugin = "BARCODE" if claim == "C3" else "INTENT"
        if not re.search(r"PLUGIN_NAME\s*=\s*" + plugin + r"\b", text):
            errors.append(f"{where}: missing visible PLUGIN_NAME={plugin}")


def check_map(data, errors):
    check_shape(data, MAP_SCHEMA, "source-map.json", errors)
    if type(data) is not dict:
        return
    case = data.get("case")
    if type(case) is dict and type(case.get("missing_facts")) is list:
        missing = " ".join(v for v in case["missing_facts"] if type(v) is str)
        anchors(missing, [(term, re.escape(term)) for term in (
            "installed", "version", "hardware", "Android", "scanner",
            "payload", "behavior", "formal", "module02",
        )], "source-map.json.case.missing_facts", errors)
    section_terms = [
        ["Function Prototype", "MAIN BUNDLE", "PLUGIN_CONFIG BUNDLE", "PARAM_LIST BUNDLE"],
        ["Function Prototype", "MAIN BUNDLE", "Notes"],
        ["New in DataWedge 6.6"],
        ["SET_CONFIG", "Function Prototype", "MAIN BUNDLE", "PLUGIN_CONFIG BUNDLE"],
        ["Parameters", "RESULT", "Comments"],
    ]
    if type(data.get("evidence")) is list:
        for i, record in enumerate(data["evidence"][:5]):
            if type(record) is dict and type(record.get("section")) is str:
                anchors(record["section"], [(s, re.escape(s)) for s in section_terms[i]],
                        f"source-map.json.evidence[{i}].section", errors)
    if type(data.get("claims")) is list:
        for i, record in enumerate(data["claims"][:8]):
            if type(record) is dict and type(record.get("text")) is str:
                claim_anchors(CLAIM_IDS[i], normalize(record["text"]),
                              f"source-map.json.claims[{i}].text", errors)


SVG_NS = "http://www.w3.org/2000/svg"
SVG = "{" + SVG_NS + "}"
SVG_TAGS = set("svg title desc defs marker style g rect text tspan path line polyline polygon circle ellipse".split())
CSS_PROPERTIES = set("font-family font-size font-weight font-style fill stroke stroke-width stroke-linecap stroke-linejoin letter-spacing text-anchor".split())


def indirect_style(value):
    # The authored palette uses direct colors; resolving functions/inheritance
    # here would need a browser and could conceal the required visible labels.
    return "(" in value or value.lower() in {"inherit", "initial", "unset", "revert", "currentcolor"}


def invisible_paint(value):
    value = value.lower()
    return (value in {"none", "transparent"}
            or (value.startswith("#") and len(value) == 5 and value[-1] == "0")
            or (value.startswith("#") and len(value) == 9 and value[-2:] == "00"))


def css_declarations(raw, where, errors):
    """Permit only the simple static styling needed by this native SVG."""
    raw = re.sub(r"/\*.*?\*/", "", raw, flags=re.DOTALL)
    if re.search(r"[\\@{}]|url\s*\(|expression\s*\(|!important", raw, re.I):
        errors.append(f"{where}: forbidden active/external or unsupported CSS syntax")
        return {}
    result = {}
    for declaration in raw.split(";"):
        if not declaration.strip():
            continue
        if ":" not in declaration:
            errors.append(f"{where}: malformed CSS declaration {declaration!r}")
            continue
        key, value = (v.strip() for v in declaration.split(":", 1))
        key = key.lower()
        if key not in CSS_PROPERTIES or not value:
            errors.append(f"{where}: forbidden/unsupported CSS property {key!r}")
        else:
            if key in {"fill", "stroke", "font-size", "stroke-width"} and indirect_style(value):
                errors.append(f"{where}: unsupported indirect CSS value for {key}")
            result[key] = value
    return result


def check_svg(raw, errors):
    if re.search(r"<!DOCTYPE|<!ENTITY|<\?(?!xml(?:\s|\?>))", raw, re.I):
        errors.append("diagram.svg: DTDs, entities and non-XML processing instructions are forbidden")
        return None
    try:
        root = ET.fromstring(raw)
    except (ET.ParseError, ValueError) as exc:
        errors.append(f"diagram.svg: invalid XML: {exc}")
        return None
    if root.tag != SVG + "svg":
        errors.append("diagram.svg: root must be an SVG element in the SVG namespace")
    parents = {child: parent for parent in root.iter() for child in parent}
    ids, rules, inline = {}, [], {}
    for element in root.iter():
        tag = element.tag.removeprefix(SVG)
        label = element.get("id", tag)
        where = f"diagram.svg#{label}"
        if not element.tag.startswith(SVG) or tag not in SVG_TAGS:
            errors.append(f"{where}: forbidden SVG element {element.tag!r}")
        if element.get("id"):
            if label in ids:
                errors.append(f"{where}: duplicate SVG id")
            ids[label] = element
        for attribute, value in element.attrib.items():
            name = attribute.rsplit("}", 1)[-1].lower()
            if name.startswith("on") or name in {"href", "src", "base"}:
                errors.append(f"{where}: forbidden active/external attribute {attribute!r}")
            if name in {"fill", "stroke"} and indirect_style(value):
                errors.append(f"{where}: unsupported indirect paint value for {name}")
            if name in {"display", "visibility", "filter", "mask", "clip-path"}:
                errors.append(f"{where}: unsupported visibility-changing attribute {attribute!r}")
            if name in {"opacity", "fill-opacity", "stroke-opacity", "font-size"}:
                number = re.fullmatch(r"([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:px|pt|em|rem|%)?", value)
                if not number or float(number[1]) <= 0:
                    errors.append(f"{where}: {attribute} must be a positive visible value")
            if re.search(r"url\s*\(", value, re.I) and name not in {"marker-start", "marker-mid", "marker-end"}:
                errors.append(f"{where}: external/indirect SVG resources are forbidden")
            if name.startswith("marker-") and name in {"marker-start", "marker-mid", "marker-end"}:
                if label not in EDGE_IDS or tag != "path" or name != "marker-end":
                    errors.append(f"{where}: untracked arrow/marker {attribute}")
                if not re.fullmatch(r"url\(#[A-Za-z_][\w.-]*\)", value):
                    errors.append(f"{where}: arrow marker must be a local fragment URL")
            if name == "marker":
                errors.append(f"{where}: untracked marker shorthand is forbidden")
        if "style" in element.attrib:
            inline[element] = css_declarations(element.get("style"), where, errors)
        if tag == "style":
            css = re.sub(r"/\*.*?\*/", "", "".join(element.itertext()), flags=re.DOTALL)
            if re.search(r"[\\@]", css):
                errors.append(f"{where}: forbidden active/external CSS syntax")
                continue
            matches = list(re.finditer(r"([^{}]+)\{([^{}]*)\}", css))
            leftover = re.sub(r"[^{}]+\{[^{}]*\}", "", css)
            if leftover.strip():
                errors.append(f"{where}: malformed/unsupported CSS stylesheet")
            for match in matches:
                declarations = css_declarations(match[2], where, errors)
                for selector in match[1].split(","):
                    selector = selector.strip()
                    if not re.fullmatch(r"(?:[.#][A-Za-z_][\w-]*|[A-Za-z][\w-]*)", selector):
                        errors.append(f"{where}: unsupported CSS selector {selector!r}")
                    else:
                        specificity = 100 if selector.startswith("#") else 10 if selector.startswith(".") else 1
                        rules.append((specificity, len(rules), selector, declarations))
    rules.sort(key=lambda rule: rule[:2])

    def style(element):
        values = style(parents[element]) if element in parents else {}
        values.update({k: v for k, v in element.attrib.items() if k in CSS_PROPERTIES})
        for _, _, selector, declarations in rules:
            matches = (element.get("id") == selector[1:] if selector.startswith("#") else
                       selector[1:] in element.get("class", "").split() if selector.startswith(".") else
                       element.tag == SVG + selector)
            if matches:
                values.update(declarations)
        values.update(inline.get(element, {}))
        return values

    def hidden(element, check_fill=True):
        current = element
        while current is not None:
            if current.tag in {SVG + t for t in ("defs", "marker", "title", "desc", "style")}:
                return True
            current = parents.get(current)
        computed = style(element)
        fill = computed.get("fill", "black").lower()
        invisible_fill = invisible_paint(fill)
        size = re.match(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", computed.get("font-size", "16"))
        return (check_fill and invisible_fill) or (size is not None and float(size[0]) <= 0)

    def text_under(element):
        if hidden(element):
            return ""
        chunks = [element.text or ""]
        for child in element:
            chunks.append(text_under(child))
            chunks.append(child.tail or "")
        return " ".join(chunks)

    def visible_strings(element):
        return [normalize(text_under(t)) for t in element.iter(SVG + "text")]

    def visible_text(element):
        return normalize(" ".join(visible_strings(element)))

    for node in NODES:
        element = ids.get(node["id"])
        if element is None or element.tag != SVG + "g":
            errors.append(f"diagram.svg#{node['id']}: required node group is missing")
        else:
            chunks = [chunk for chunk in visible_strings(element) if chunk]
            labels = {" ".join(chunks[start:end]) for start in range(len(chunks))
                      for end in range(start + 1, len(chunks) + 1)}
            if node["label"] not in labels:
                errors.append(f"diagram.svg#{node['id']}: missing visible exact node label {node['label']!r}")
    for claim in CLAIM_IDS:
        element = ids.get(f"claim-{claim}")
        where = f"diagram.svg#claim-{claim}"
        if element is None or element.tag != SVG + "g" or element.get("data-claim") != claim:
            errors.append(f"{where}: required claim group/data-claim is missing or wrong")
            continue
        text = visible_text(element)
        claim_anchors(claim, text, where, errors)
        found_sources = set(re.findall(r"\bS\d+\b", text))
        if found_sources != set(CLAIM_SOURCES[claim]):
            errors.append(f"{where}: visible evidence must be {CLAIM_SOURCES[claim]}, got {sorted(found_sources)}")
    for element in root.iter():
        label = element.get("id")
        if "data-claim" in element.attrib and label != f"claim-{element.get('data-claim')}":
            errors.append(f"diagram.svg#{label}: claim anchor does not match data-claim")
        if "data-claim" in element.attrib and element.get("data-claim") not in CLAIM_IDS:
            errors.append(f"diagram.svg#{label}: unknown claim reference")
        if set(element.attrib) & {"data-from", "data-to", "data-relation", "data-evidence"} and label not in EDGE_IDS:
            errors.append(f"diagram.svg#{label}: untracked relationship metadata")
    for edge in EDGES:
        element = ids.get(edge["id"])
        where = f"diagram.svg#{edge['id']}"
        if element is None or element.tag != SVG + "path":
            errors.append(f"{where}: required arrow path is missing")
            continue
        for attribute, value in {
            "data-from": edge["from"], "data-to": edge["to"],
            "data-relation": edge["relation"], "data-evidence": "S1 S4",
        }.items():
            if element.get(attribute) != value:
                errors.append(f"{where}.{attribute}: expected {value!r}, got {element.get(attribute)!r}")
        marker = re.fullmatch(r"url\(#([A-Za-z_][\w.-]*)\)", element.get("marker-end", ""))
        if not marker or marker[1] not in ids or ids[marker[1]].tag != SVG + "marker":
            errors.append(f"{where}: arrow must reference an existing local marker")
        if invisible_paint(style(element).get("stroke", "none")):
            errors.append(f"{where}: arrow path must have a visible stroke")
        if not nonempty_string(element.get("d")) or hidden(element, check_fill=False):
            errors.append(f"{where}: arrow path must be present outside hidden definitions")
        ancestor = parents.get(element)
        while ancestor is not None and ancestor.get("id") != f"claim-{edge['claim_id']}":
            ancestor = parents.get(ancestor)
        if ancestor is None:
            errors.append(f"{where}: arrow must belong to claim-{edge['claim_id']}")
    return visible_text(root)


def check_text(raw, errors):
    raw = re.sub(r"<!--.*?-->", "", raw, flags=re.DOTALL)
    headings = list(re.finditer(r"^### (C\d+)\b[^\n]*$", raw, re.MULTILINE))
    if [heading[1] for heading in headings] != CLAIM_IDS:
        errors.append("text-equivalent.md: expected exactly the ordered headings ### C1 through ### C8")
    for i, heading in enumerate(headings):
        claim = heading[1]
        if claim not in CLAIM_IDS:
            continue
        end = headings[i + 1].start() if i + 1 < len(headings) else len(raw)
        block = re.split(r"\n## ", raw[heading.end():end], maxsplit=1)[0]
        block = normalize(block.replace("`", "").replace("*", ""))
        where = f"text-equivalent.md#{claim.lower()}"
        claim_anchors(claim, block, where, errors)
        sources = set(re.findall(r"\bS\d+\b", block))
        if sources != set(CLAIM_SOURCES[claim]):
            errors.append(f"{where}: evidence references must be {CLAIM_SOURCES[claim]}, got {sorted(sources)}")
    return normalize(raw.replace("`", "").replace("*", ""))


def check_boundaries(text, where, errors):
    for literal in [QUESTION, CASE_ID, "NOT_RUN"]:
        if literal not in text:
            errors.append(f"{where}: missing required visible/text anchor {literal!r}")
    anchors(text, [
        ("containment semantics", r"containment"),
        ("not execution order", r"(?:not |do not specify )execution order"),
        ("incomplete sketch", r"incomplete"),
        ("not an executable request", r"not an executable request"),
        ("installed version unknown", r"installed version.{0,12}unknown"),
    ], where, errors)


def check_timeline(storyboard, subtitles, errors):
    scenes, cues = None, []
    if storyboard is not None:
        start, end = "<!-- timeline:start -->", "<!-- timeline:end -->"
        if storyboard.count(start) != 1 or storyboard.count(end) != 1:
            errors.append("storyboard.md: expected one timeline:start/end comment pair")
        else:
            match = re.search(re.escape(start) + r"\s*```json\s*\n(.*?)\n```\s*" + re.escape(end), storyboard, re.DOTALL)
            if not match:
                errors.append("storyboard.md: timeline comments must enclose exactly one fenced JSON array")
            else:
                scenes = strict_json(match[1], "storyboard.md timeline", errors)
                check_shape(scenes, SCENES, "storyboard.md timeline", errors)
        if "NOT_RUN" not in storyboard:
            errors.append("storyboard.md: planned production must disclose NOT_RUN")
    if subtitles is None:
        return
    time_pattern = r"(\d{2}):([0-5]\d):([0-5]\d),(\d{3})"
    blocks = re.split(r"\n[ \t]*\n", subtitles.strip())
    if len(blocks) != 12:
        errors.append(f"subtitles.srt: expected 12 nonempty cue blocks, got {len(blocks)}")
    for index, block in enumerate(blocks, 1):
        lines = block.splitlines()
        where = f"subtitles.srt cue {index}"
        if len(lines) < 3 or lines[0] != str(index):
            errors.append(f"{where}: expected sequential index and nonempty draft text")
            continue
        match = re.fullmatch(time_pattern + " --> " + time_pattern, lines[1])
        if not match:
            errors.append(f"{where}: use strict HH:MM:SS,mmm --> HH:MM:SS,mmm timestamps")
            continue
        numbers = [int(n) for n in match.groups()]
        start = ((numbers[0] * 60 + numbers[1]) * 60 + numbers[2]) * 1000 + numbers[3]
        end = ((numbers[4] * 60 + numbers[5]) * 60 + numbers[6]) * 1000 + numbers[7]
        cues.append((index, start, end))
        if not re.search(r"[A-Za-z]", " ".join(lines[2:])):
            errors.append(f"{where}: cue must contain actual nonempty draft text")
        if start >= end:
            errors.append(f"{where}: end must follow start")
        if index <= 12 and (start, end) != CUE_TIMES[index - 1]:
            errors.append(f"{where}: expected exact interval {CUE_TIMES[index - 1]} ms, got {(start, end)}")
    if cues:
        if cues[0][1] != 0 or cues[-1][2] != 75000:
            errors.append("subtitles.srt: cues must cover exactly 0–75000 ms")
        if any(left[2] != right[1] for left, right in zip(cues, cues[1:])):
            errors.append("subtitles.srt: cue intervals must be contiguous without gaps or overlaps")
    if type(scenes) is list:
        by_index = {index: (start, end) for index, start, end in cues}
        for scene in scenes:
            if type(scene) is not dict or type(scene.get("cue_ids")) is not list:
                continue
            cue_ids = scene["cue_ids"]
            if (not cue_ids or not all(type(i) is int and i in by_index for i in cue_ids)
                    or type(scene.get("start_ms")) is not int or type(scene.get("end_ms")) is not int):
                continue
            spans = [by_index[i] for i in cue_ids]
            if (spans[0][0] != scene["start_ms"] or spans[-1][1] != scene["end_ms"]
                    or any(start < scene["start_ms"] or end > scene["end_ms"] for start, end in spans)):
                errors.append(f"storyboard/SRT {scene.get('id')}: assigned cues do not match this scene's boundaries")


def validate(root: Path):
    """Return {status: PASS|FAIL, errors: [...]} without modifying any files."""
    root = Path(root)
    if (root / "visual").is_dir():
        root = root / "visual"
    errors = []
    files = {name: read_text(root, name, errors) for name in (
        "source-map.json", "diagram.svg", "text-equivalent.md", "storyboard.md", "subtitles.srt",
    )}
    if files["source-map.json"] is not None:
        before_parse = len(errors)
        data = strict_json(files["source-map.json"], "source-map.json", errors)
        if len(errors) == before_parse:
            check_map(data, errors)
    if files["diagram.svg"] is not None:
        visible = check_svg(files["diagram.svg"], errors)
        if visible is not None:
            check_boundaries(visible, "diagram.svg", errors)
    if files["text-equivalent.md"] is not None:
        text = check_text(files["text-equivalent.md"], errors)
        check_boundaries(text, "text-equivalent.md", errors)
    check_timeline(files["storyboard.md"], files["subtitles.srt"], errors)
    return {"status": "FAIL" if errors else "PASS", "errors": errors}


def main():
    result = validate(Path(__file__).resolve().parent)
    print(json.dumps(result, indent=2, ensure_ascii=True))
    return 0 if result["status"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
