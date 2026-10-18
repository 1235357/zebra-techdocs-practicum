#!/usr/bin/env python3
"""Offline module intake. Package integrity is never E2E execution or approval."""
from __future__ import annotations

import argparse
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import stat
import struct
from types import MappingProxyType
import unicodedata
import zipfile
import zlib

REPOSITORY = "1235357/zebra-techdocs-practicum"
MODULES = frozenset(f"{i:02d}" for i in range(1, 8))
REQUIRED = MODULES - {"06"}
MAX_ENTRIES = 512
MAX_FILE = 8 * 1024 * 1024
MAX_TOTAL = 32 * 1024 * 1024
MAX_ARCHIVE = 64 * 1024 * 1024
MAX_POLICY = 256 * 1024
MAX_CENTRAL = 2 * 1024 * 1024
MAX_JSON_DEPTH = 128
MAX_PATH_BYTES = 4096
HEX64 = re.compile(r"[0-9a-f]{64}\Z")
HEX40 = re.compile(r"[0-9a-f]{40}\Z")
RUN_STATES = {"PASS", "FAIL", "BLOCKED", "NOT_RUN"}


class BundleError(ValueError):
    """Expected input rejection; the message contains no captured file contents."""


def require(condition, message):
    if not condition:
        raise BundleError(message[:800])


def digest(data):
    return hashlib.sha256(data).hexdigest()


def is_hash(value, pattern=HEX64):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def _pairs(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "Duplicate JSON object key")
        result[key] = value
    return result


def _float(value):
    number = float(value)
    require(math.isfinite(number), "Non-finite JSON number")
    return number


def _constant(_value):
    raise BundleError("Non-finite JSON constant")


def strict_json(data):
    try:
        text = data.decode("utf-8")
        # Bound parser nesting independently of the interpreter's recursion behavior.
        depth, quoted, escaped = 0, False, False
        for char in text:
            if quoted:
                if escaped:
                    escaped = False
                elif char == "\\":
                    escaped = True
                elif char == '"':
                    quoted = False
            elif char == '"':
                quoted = True
            elif char in "[{":
                depth += 1
                require(depth <= MAX_JSON_DEPTH, "JSON nesting exceeds 128 levels")
            elif char in "]}":
                depth -= 1
        return json.loads(text, object_pairs_hook=_pairs,
                          parse_constant=_constant, parse_float=_float)
    except (UnicodeError, ValueError, RecursionError) as exc:
        if isinstance(exc, BundleError):
            raise
        raise BundleError("Invalid UTF-8 JSON or excessive JSON nesting/number") from exc


def canonical_path(name, directory=False):
    require(isinstance(name, str) and bool(name), "Empty or non-string path")
    if directory and name.endswith("/"):
        name = name[:-1]
    require(bool(name) and not name.startswith("/"), "Absolute or empty path")
    require("\\" not in name and ":" not in name, "Non-POSIX or drive path")
    require(not any(unicodedata.category(c) in {"Cc", "Cs"} for c in name),
            "Control or surrogate character in path")
    require(len(name.encode("utf-8")) <= MAX_PATH_BYTES, "Path exceeds 4096 UTF-8 bytes")
    pieces = name.split("/")
    require(len(pieces) <= 32, "Path depth exceeds 32 components")
    require(all(p and p not in {".", ".."} and not p.endswith((" ", "."))
                for p in pieces), "Unsafe path component")
    return name


class PathRegistry:
    """Tracks explicit and implied directory spellings as well as file nodes."""
    def __init__(self):
        self.nodes = {}
        self.explicit = set()

    def add(self, name, directory=False):
        name = canonical_path(name, directory)
        require(name not in self.explicit, "Duplicate path entry")
        pieces = name.split("/")
        children = self.nodes
        # Store components once per branch, not every cumulative prefix string.
        for i, component in enumerate(pieces):
            kind = "directory" if directory or i < len(pieces) - 1 else "file"
            key = component.casefold()
            prior = children.get(key)
            if prior is None:
                prior = {"name": component, "kind": kind, "children": {}}
                children[key] = prior
            else:
                require(prior["name"] == component and prior["kind"] == kind,
                        "Casefold or file/directory ancestor collision")
            children = prior["children"]
        self.explicit.add(name)
        return name


def _stat_identity(value):
    return (value.st_dev, value.st_ino, value.st_mode, value.st_nlink,
            value.st_size, value.st_mtime_ns, value.st_ctime_ns)


def _read_regular(path, limit):
    before = path.lstat()
    require(stat.S_ISREG(before.st_mode) and before.st_nlink == 1,
            "Input must be a regular file with one hard link")
    require(before.st_size <= limit, "Input exceeds byte limit")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    fd = os.open(path, flags)
    with os.fdopen(fd, "rb") as stream:
        require(_stat_identity(before) == _stat_identity(os.fstat(stream.fileno())),
                "Input changed before capture")
        data = stream.read(limit + 1)
        require(len(data) <= limit, "Input exceeds byte limit")
        require(_stat_identity(before) == _stat_identity(os.fstat(stream.fileno())),
                "Input changed during capture")
    require(_stat_identity(before) == _stat_identity(path.lstat()),
            "Input changed after capture")
    require(len(data) == before.st_size, "Input size changed during capture")
    return data


def _directory_files(root):
    files, records, directories = {}, [], {}
    registry = PathRegistry()
    total = 0

    def walk(path, relative):
        nonlocal total
        before = path.lstat()
        require(stat.S_ISDIR(before.st_mode), "Directory changed or is a link")
        directories[path] = _stat_identity(before)
        with os.scandir(path) as entries:
            for entry in entries:
                require(len(records) < MAX_ENTRIES, "Too many bundle entries")
                name = f"{relative}/{entry.name}" if relative else entry.name
                info = entry.stat(follow_symlinks=False)
                is_dir = stat.S_ISDIR(info.st_mode)
                require(is_dir or stat.S_ISREG(info.st_mode), "Link or special bundle file")
                registry.add(name, is_dir)
                records.append((name, is_dir))
                target = path / entry.name
                if is_dir:
                    walk(target, name)
                else:
                    require(info.st_size <= MAX_FILE, "Bundle file exceeds byte limit")
                    require(total + info.st_size <= MAX_TOTAL, "Bundle total exceeds byte limit")
                    data = _read_regular(target, min(MAX_FILE, MAX_TOTAL - total))
                    total += len(data)
                    files[name] = data
        require(_stat_identity(before) == _stat_identity(path.lstat()),
                "Directory changed during capture")

    walk(root, "")
    for path, before in directories.items():
        require(before == _stat_identity(path.lstat()), "Directory changed after capture")
    return files, records


def _zip_preflight(data):
    # Bound member-object allocation BEFORE constructing ZipFile/infolist.
    end = data.rfind(b"PK\x05\x06", max(0, len(data) - 65557))
    require(end >= 0 and end + 22 <= len(data), "Missing conventional ZIP end record")
    disk, cd_disk, disk_count, count, size, offset, comment = struct.unpack_from(
        "<4H2LH", data, end + 4)
    require(end + 22 + comment == len(data), "ZIP end/comment length mismatch")
    require(disk == cd_disk == 0 and disk_count == count, "Multidisk ZIP unsupported")
    require(count != 0xffff and size != 0xffffffff and offset != 0xffffffff,
            "ZIP64 unsupported")
    require(count <= MAX_ENTRIES, "Too many ZIP entries")
    require(size <= MAX_CENTRAL and offset + size == end,
            "ZIP central directory size/layout invalid")
    pos, seen = offset, 0
    while pos < end:
        require(seen < MAX_ENTRIES and pos + 46 <= end and data[pos:pos+4] == b"PK\x01\x02",
                "Malformed or excessive ZIP central records")
        name_len, extra_len, comment_len, start_disk = struct.unpack_from("<4H", data, pos + 28)
        require(start_disk == 0, "Multidisk ZIP member unsupported")
        pos += 46 + name_len + extra_len + comment_len
        seen += 1
    require(pos == end and seen == count, "ZIP entry count/central length mismatch")


def _member_bytes(archive_bytes, member):
    """Validate the whole compressed stream without ZipExtFile's declared-size cap."""
    header = member.header_offset
    require(0 <= header and header + 30 <= len(archive_bytes), "Invalid ZIP local header offset")
    fields = struct.unpack_from("<4s5H3L2H", archive_bytes, header)
    signature, version, flags, method, _, _, crc, compressed, uncompressed, name_len, extra_len = fields
    require(signature == b"PK\x03\x04" and (version & 0xff) < 45, "Invalid or unsupported ZIP local header")
    require(method == member.compress_type and flags == member.flag_bits,
            "ZIP local and central flags/compression disagree")
    if not flags & 8:  # With a data descriptor, sizes/CRC may be absent locally.
        require((crc, compressed, uncompressed) == (member.CRC, member.compress_size, member.file_size),
                "ZIP local and central sizes/CRC disagree")
    start = header + 30 + name_len + extra_len
    end = start + member.compress_size
    require(start <= end <= len(archive_bytes), "ZIP compressed payload lies outside archive")
    raw = memoryview(archive_bytes)[start:end]
    if member.compress_type == zipfile.ZIP_STORED:
        require(member.compress_size == member.file_size, "Stored ZIP sizes disagree")
        decoded = bytes(raw)
    else:
        decoder = zlib.decompressobj(-15)
        decoded = decoder.decompress(raw, member.file_size + 1)
        require(len(decoded) == member.file_size, "Deflated ZIP actual size disagrees with declaration")
        require(decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail,
                "Incomplete DEFLATE stream or extra compressed payload")
    require(len(decoded) == member.file_size and zlib.crc32(decoded) & 0xffffffff == member.CRC,
            "ZIP actual length or CRC mismatch")
    return decoded


def _zip_files(archive_bytes):
    _zip_preflight(archive_bytes)
    files, records = {}, []
    registry, total = PathRegistry(), 0
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        members = archive.infolist()
        require(len(members) <= MAX_ENTRIES, "Too many ZIP entries")
        for member in members:
            require(member.filename == member.orig_filename, "Truncated ZIP member name")
            directory = member.is_dir()
            name = registry.add(member.orig_filename, directory)
            require(member.compress_type in {zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED},
                    "Unsupported ZIP compression")
            require(member.extract_version < 45, "ZIP64 or newer ZIP extraction format unsupported")
            require(not member.flag_bits & 1, "Encrypted ZIP unsupported")
            mode = member.external_attr >> 16
            kind = stat.S_IFMT(mode) if member.create_system == 3 else 0
            require(kind in ({0, stat.S_IFDIR} if directory else {0, stat.S_IFREG}),
                    "ZIP link/special file or mode/name conflict")
            require(not directory or member.file_size == 0, "Directory has ZIP payload")
            require(member.file_size <= MAX_FILE, "ZIP file exceeds byte limit")
            total += member.file_size
            require(total <= MAX_TOTAL, "ZIP total exceeds byte limit")
            records.append((name, directory))
        for member, (name, directory) in zip(members, records):
            # ZipFile checks local names and overlapping member ranges on open.
            # Do not rely on its read(): it can truncate to an understated size.
            with archive.open(member):
                data = _member_bytes(archive_bytes, member)
            if not directory:
                files[name] = data
    return files, records


@dataclass(frozen=True)
class BundleSnapshot:
    files: Mapping[str, bytes]
    identity: Mapping[str, object]


def inspect_bundle(path: str | os.PathLike) -> BundleSnapshot:
    try:
        target = Path(path)
        info = target.lstat()
        if stat.S_ISDIR(info.st_mode):
            files, records = _directory_files(target)
            kind, archive_hash = "directory", None
        else:
            data = _read_regular(target, MAX_ARCHIVE)
            archive_hash = digest(data)
            files, records = _zip_files(data)
            kind = "zip"
        wrapper = None
        if "MANIFEST.json" not in files and records:
            roots = {name.split("/")[0] for name, _ in records}
            if len(roots) == 1:
                candidate = next(iter(roots))
                if f"{candidate}/MANIFEST.json" in files and all(
                        (name == candidate and is_dir) or name.startswith(candidate + "/")
                        for name, is_dir in records):
                    wrapper = candidate
                    files = {name[len(candidate)+1:]: value for name, value in files.items()}
        rows = [{"path": name, "bytes": len(value), "sha256": digest(value)}
                for name, value in sorted(files.items())]
        content_hash = digest(json.dumps(rows, sort_keys=True, ensure_ascii=True,
                                         separators=(",", ":")).encode("utf-8"))
        identity = {"source_kind": kind, "archive_sha256": archive_hash,
                    "content_sha256": content_hash,
                    "manifest_sha256": digest(files["MANIFEST.json"]) if "MANIFEST.json" in files else None,
                    "file_count": len(files), "total_bytes": sum(map(len, files.values())),
                    "wrapper_root": wrapper}
        return BundleSnapshot(MappingProxyType(files), MappingProxyType(identity))
    except BundleError:
        raise
    except (OSError, ValueError, TypeError, UnicodeError, RuntimeError,
            zipfile.BadZipFile, NotImplementedError, EOFError, struct.error, zlib.error) as exc:
        raise BundleError(f"Bundle capture rejected ({type(exc).__name__})") from exc


def _hash_map(value):
    require(isinstance(value, dict) and all(isinstance(k, str) and k and is_hash(v)
                                          for k, v in value.items()), "Invalid input hash map")


def _config(data):
    value = strict_json(data)
    fields = {"schema_version", "repository", "contract_version", "contract_sha256",
              "accepted_base_commits", "case_set_sha256", "modules"}
    require(isinstance(value, dict) and set(value) == fields, "Invalid configuration fields")
    require(value["schema_version"] == "integration-intake-1", "Unsupported configuration version")
    require(value["repository"] == REPOSITORY and value["contract_version"] == "1.0",
            "Wrong repository or contract version")
    require(is_hash(value["contract_sha256"]), "Invalid contract hash")
    bases = value["accepted_base_commits"]
    require(isinstance(bases, list) and bases and all(is_hash(s, HEX40) for s in bases), "Invalid base commits")
    require(len(bases) == len(set(bases)), "Duplicate base commit")
    require(value["case_set_sha256"] is None or is_hash(value["case_set_sha256"]), "Invalid case-set hash")
    modules = value["modules"]
    require(isinstance(modules, dict) and set(modules) == MODULES, "Configuration must include 01 through 07")
    for policy in modules.values():
        require(isinstance(policy, dict) and set(policy) == {
            "allowed_prefixes", "case_set_hash_key", "required_input_hashes"}, "Invalid module policy fields")
        prefixes = policy["allowed_prefixes"]
        if prefixes is not None:
            require(isinstance(prefixes, list) and prefixes, "Invalid ownership prefixes")
            for prefix in prefixes:
                require(isinstance(prefix, str) and prefix.endswith("/"), "Ownership prefix must end in slash")
                canonical_path(prefix, True)
            require(len(prefixes) == len(set(prefixes)), "Duplicate ownership prefix")
        key = policy["case_set_hash_key"]
        require(key is None or (isinstance(key, str) and bool(key)), "Invalid case-set hash key")
        _hash_map(policy["required_input_hashes"])
    return value


def _manifest(files):
    require("MANIFEST.json" in files, "Missing MANIFEST.json")
    doc = strict_json(files["MANIFEST.json"])
    require(isinstance(doc, dict) and "files" in doc, "Invalid manifest object")
    items = doc["files"]
    if isinstance(items, dict):
        entries = [(name, value) for name, value in items.items()]
    else:
        require(isinstance(items, list), "Invalid manifest files field")
        entries = []
        for entry in items:
            require(isinstance(entry, dict) and "path" in entry, "Invalid manifest entry")
            entries.append((entry["path"], entry))
    declared = {}
    for name, entry in entries:
        canonical_path(name)
        require(name not in declared, "Duplicate manifest path")
        require(isinstance(entry, dict) and {"bytes", "sha256"} <= set(entry), "Invalid manifest file fields")
        require(type(entry["bytes"]) is int and entry["bytes"] >= 0 and is_hash(entry["sha256"]),
                "Invalid manifest size or hash")
        declared[name] = entry
    require(set(declared) == set(files) - {"MANIFEST.json"}, "Manifest file membership mismatch")
    for name, entry in declared.items():
        require(len(files[name]) == entry["bytes"] and digest(files[name]) == entry["sha256"],
                "Manifest byte count or SHA-256 mismatch")


def _handoff(files, module_id):
    require({"RESULT.md", "handoff.json", "tests/results.json"} <= set(files), "Missing required transport files")
    strict_json(files["tests/results.json"])
    value = strict_json(files["handoff.json"])
    fields = {"module_id", "contract_version", "base_commit", "input_hashes", "changed_files",
              "run_status", "blockers", "proposed_branch", "commit_sha", "PR_url", "customer_data_included"}
    require(isinstance(value, dict) and fields <= set(value), "Missing required handoff fields")
    require(value["module_id"] == module_id and value["contract_version"] == "1.0", "Handoff module/version mismatch")
    require(is_hash(value["base_commit"], HEX40), "Invalid handoff base commit")
    require(value["commit_sha"] is None or is_hash(value["commit_sha"], HEX40), "Invalid handoff commit")
    _hash_map(value["input_hashes"])
    paths = value["changed_files"]
    require(isinstance(paths, list), "Invalid changed_files array")
    require(len(paths) <= MAX_ENTRIES, "Too many declared changed paths")
    registry = PathRegistry()
    for name in paths:
        registry.add(name)
    require(isinstance(value["run_status"], str) and value["run_status"] in RUN_STATES, "Invalid producer status")
    require(isinstance(value["blockers"], list) and all(isinstance(b, str) for b in value["blockers"]),
            "Invalid producer blockers")
    branch = value["proposed_branch"]
    require(isinstance(branch, str) and bool(branch.strip()) and branch not in {"main", "refs/heads/main"},
            "Invalid or forbidden proposed branch")
    require(value["customer_data_included"] is False, "Customer-data declaration must be false")
    url = value["PR_url"]
    if url is not None:
        require(isinstance(url, str) and re.fullmatch(
            r"https://github\.com/1235357/zebra-techdocs-practicum/pull/[1-9][0-9]*", url) is not None,
            "PR URL must identify the exact repository and a positive pull number")
        require(value["commit_sha"] is not None, "PR claim requires a commit SHA")
    return value


def check(code, stage, status, detail):
    return {"code": code, "stage": stage, "status": status, "detail": str(detail)[:800]}


def _status(checks, empty="NOT_RUN"):
    states = {c["status"] for c in checks}
    for state in ("FAIL", "BLOCKED"):
        if state in states:
            return state
    return "PASS" if states and states == {"PASS"} else empty


def _new_report():
    return {"schema_version": "integration-intake-report-1",
            "observed_at_utc": datetime.now(timezone.utc).isoformat(),
            "config_sha256": None, "contract_sha256": None, "baseline_policy": None,
            "intake_status": "BLOCKED", "exit_code": 3,
            "missing_required_modules": sorted(REQUIRED), "modules": {}, "checks": [],
            "e2e": {"status": "NOT_RUN", "reason": "This command inspects inputs only; it runs no browser, retrieval adapter or model."},
            "dot_review": {"status": "PENDING"}, "customer_acceptance": {"status": "NOT_RUN"},
            "course_acceptance": {"status": "NOT_RUN"}, "deliverable": False,
            "suggested_next_action": "Supply and reconcile missing inputs, then perform manual content review."}


def _invalid_report(report, code, detail, exit_code):
    report["checks"].append(check(code, "policy", "FAIL", detail))
    report["intake_status"], report["exit_code"] = "FAIL", exit_code
    report["suggested_next_action"] = "Correct the reported input or configuration error and run intake again."
    return report


def _module_report(module_id, path, policy, config):
    report = {"packaging_status": "NOT_RUN", "pin_status": "NOT_RUN",
              "reported_run_status": None, "input_identity": None, "changed_files": [],
              "checks": [], "unresolved": []}
    checks = report["checks"]
    try:
        captured = inspect_bundle(path)
        report["input_identity"] = dict(captured.identity)
        _manifest(captured.files)
        handoff = _handoff(captured.files, module_id)
        report["reported_run_status"] = handoff["run_status"]
        report["changed_files"] = handoff["changed_files"]
        checks.append(check("PACKAGE_INTEGRITY", "packaging", "PASS", "Captured files, manifest and handoff metadata validated; producer tests remain reported claims."))
        if not handoff["changed_files"]:
            checks.append(check("NO_CHANGED_FILES", "packaging", "BLOCKED", "No full-file delivery declared; manual handling required."))
        if any(name not in captured.files for name in handoff["changed_files"]):
            checks.append(check("FULL_PAYLOAD_MISSING", "packaging", "BLOCKED", "Manifest is intact but declared changed-file bytes are absent. No deletion/rename intent is inferred."))
        transport = {"MANIFEST.json", "RESULT.md", "handoff.json", "tests/results.json"}
        if any(name not in transport and name not in handoff["changed_files"] and
               not name.startswith(("tests/", "patches/")) for name in captured.files):
            checks.append(check("UNDECLARED_FILE", "packaging", "BLOCKED", "Undeclared nontransport files need manual classification."))
        prefixes = policy["allowed_prefixes"]
        if prefixes is None:
            checks.append(check("OWNERSHIP_UNKNOWN", "pins", "BLOCKED", "Receiver ownership has not been confirmed."))
        else:
            valid = all(any(name.startswith(prefix) for prefix in prefixes) for name in handoff["changed_files"])
            checks.append(check("OWNERSHIP", "pins", "PASS" if valid else "FAIL", "Only declared changed paths are scope checked against receiver prefixes."))
        accepted = handoff["base_commit"] in config["accepted_base_commits"]
        checks.append(check("BASE_COMMIT", "pins", "PASS" if accepted else "BLOCKED", "Declared base compared with receiver policy; remote existence is not verified."))
        expected = dict(policy["required_input_hashes"])
        case_hash, key = config["case_set_sha256"], policy["case_set_hash_key"]
        if case_hash is None or key is None:
            checks.append(check("CASE_SET_UNPINNED", "pins", "BLOCKED", "Frozen case-set hash or module-specific key is unconfirmed."))
        else:
            actual = handoff["input_hashes"].get(key)
            state = "BLOCKED" if actual is None else ("PASS" if actual == case_hash else "FAIL")
            checks.append(check("CASE_SET_HASH", "pins", state, "Declared case-set hash compared with the frozen receiver pin; content validation is separate."))
        for hash_key, hash_value in sorted(expected.items()):
            actual = handoff["input_hashes"].get(hash_key)
            state = "BLOCKED" if actual is None else ("PASS" if actual == hash_value else "FAIL")
            checks.append(check("INPUT_HASH", "pins", state, "Expected input hash key checked: " + hash_key))
        producer_ready = handoff["run_status"] == "PASS" and not handoff["blockers"]
        checks.append(check("PRODUCER_RUN_CLAIM", "producer", "PASS" if producer_ready else "BLOCKED",
                            "Producer reports " + handoff["run_status"] + f" with {len(handoff['blockers'])} blockers. This is not local execution."))
    except BundleError as exc:
        checks.append(check("PACKAGE_INVALID", "packaging", "FAIL", str(exc)))
    report["packaging_status"] = _status([c for c in checks if c["stage"] == "packaging"])
    report["pin_status"] = _status([c for c in checks if c["stage"] == "pins"])
    report["unresolved"] = [c["code"] for c in checks if c["status"] != "PASS"]
    return report


def validate_intake(config_path, contract_path, upstream_paths: Mapping[str, str | os.PathLike]):
    report = _new_report()
    try:
        require(isinstance(upstream_paths, Mapping) and all(key in MODULES for key in upstream_paths),
                "Upstream inputs must be a mapping with keys 01 through 07")
        for value in upstream_paths.values():
            require(isinstance(value, (str, os.PathLike)) and bool(os.fspath(value)), "Empty or invalid upstream path")
            require(isinstance(os.fspath(value), str) and re.match(
                r"^[A-Za-z][A-Za-z0-9+.-]*:", os.fspath(value)) is None,
                "Upstream must be an explicit local path, not a URL")
        report["missing_required_modules"] = sorted(REQUIRED - upstream_paths.keys())
        data = _read_regular(Path(config_path), MAX_POLICY)
        report["config_sha256"] = digest(data)
        config = _config(data)
    except (BundleError, OSError, ValueError, TypeError) as exc:
        detail = str(exc) if isinstance(exc, BundleError) else "Configuration/argument could not be captured"
        return _invalid_report(report, "CONFIG_OR_ARGUMENT_INVALID", detail, 2)
    report["baseline_policy"] = {key: config[key] for key in ("accepted_base_commits", "case_set_sha256")}
    try:
        data = _read_regular(Path(contract_path), MAX_POLICY)
        report["contract_sha256"] = digest(data)
        require(digest(data) == config["contract_sha256"], "Shared contract byte hash mismatch")
        contract = strict_json(data)
        require(isinstance(contract, dict) and contract.get("contract_version") == config["contract_version"],
                "Shared contract version mismatch")
    except (BundleError, OSError, ValueError, TypeError) as exc:
        detail = str(exc) if isinstance(exc, BundleError) else "Contract could not be captured"
        return _invalid_report(report, "CONTRACT_INVALID", detail, 1)
    report["checks"].append(check("CONTRACT", "policy", "PASS", "Exact supplied contract bytes match receiver hash and version."))
    report["checks"].append(check("REQUIRED_MODULES", "policy", "BLOCKED" if report["missing_required_modules"] else "PASS",
                                  "Missing required modules: " + ", ".join(report["missing_required_modules"])))
    if config["case_set_sha256"] is None:
        report["checks"].append(check("CASE_SET_UNPINNED", "pins", "BLOCKED", "Frozen real-case set has not been received and pinned."))
    union = PathRegistry()
    for module_id, path in sorted(upstream_paths.items()):
        item = _module_report(module_id, path, config["modules"][module_id], config)
        report["modules"][module_id] = item
        for name in item["changed_files"]:
            try:
                union.add(name)
            except BundleError:
                report["checks"].append(check("CROSS_MODULE_PATH_CONFLICT", "pins", "FAIL",
                                              "Declared files conflict by equality, casefold or file ancestor across supplied modules."))
                break
    all_checks = report["checks"] + [c for item in report["modules"].values() for c in item["checks"]]
    report["intake_status"] = _status(all_checks, "BLOCKED")
    report["exit_code"] = {"PASS": 0, "FAIL": 1, "BLOCKED": 3}[report["intake_status"]]
    if report["intake_status"] == "PASS":
        report["suggested_next_action"] = "Perform manual content, provenance, blind-baseline and interface review before any real integration run."
    elif report["intake_status"] == "FAIL":
        report["suggested_next_action"] = "Correct invalid supplied inputs, then reconcile unresolved dependencies."
    return report


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        raise BundleError("Invalid command arguments; use --help for syntax")


def main(argv=None):
    parser = _Parser(description=__doc__)
    parser.add_argument("--config", required=True)
    parser.add_argument("--contract", required=True)
    parser.add_argument("--upstream", action="append", default=[], metavar="ID=PATH")
    try:
        args = parser.parse_args(argv)
        upstream = {}
        for spec in args.upstream:
            module_id, separator, path = spec.partition("=")
            require(separator and module_id in MODULES and path and module_id not in upstream,
                    "Each upstream must use one unique ID=PATH with ID 01 through 07")
            upstream[module_id] = path
        report = validate_intake(args.config, args.contract, upstream)
    except BundleError as exc:
        report = _invalid_report(_new_report(), "ARGUMENT_INVALID", str(exc), 2)
    print(json.dumps(report, ensure_ascii=True, indent=2, allow_nan=False))
    return report["exit_code"]


if __name__ == "__main__":
    raise SystemExit(main())
