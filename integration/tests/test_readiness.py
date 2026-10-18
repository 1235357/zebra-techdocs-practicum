"""Synthetic boundary tests for the read-only module intake contract.

No fixture is a real case, model run, upstream delivery, or approval.  Submitted
Python text is deliberately inert; only this locally authored test suite runs.
"""

from __future__ import annotations

import contextlib
import copy
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import struct
import sys
import tempfile
import unittest
import warnings
import zipfile
import zlib
from datetime import datetime, timedelta


INTEGRATION = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(INTEGRATION))
import check_readiness as receiver  # noqa: E402


REQUIRED = ("01", "02", "03", "04", "05", "07")
CASE_HASH = "a" * 64
BASE = "072c98ba01698c0bbbe7d34227e46ef51fded37e"
MIB = 1024 * 1024


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def json_bytes(value: object) -> bytes:
    return (json.dumps(value, ensure_ascii=True, sort_keys=True) + "\n").encode()


def manifested(files: dict[str, bytes], *, array: bool = False) -> dict[str, bytes]:
    """Create an exact transport manifest, independently of receiver helpers."""
    result = {name: data for name, data in files.items() if name != "MANIFEST.json"}
    records = [
        {"path": name, "bytes": len(data), "sha256": digest(data)}
        for name, data in sorted(result.items())
    ]
    entries = records if array else {
        record["path"]: {"bytes": record["bytes"], "sha256": record["sha256"]}
        for record in records
    }
    result["MANIFEST.json"] = json_bytes({"fixture": "synthetic", "files": entries})
    return result


class IntakeContractTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory(prefix="integration-intake-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.sequence = 0
        self.contract_bytes = (INTEGRATION / "contract-v1.reference.json").read_bytes()
        self.contract = self.root / "contract.json"
        self.contract.write_bytes(self.contract_bytes)
        self.config_data = json.loads((INTEGRATION / "module-ownership.json").read_bytes())
        self.config_data["case_set_sha256"] = CASE_HASH
        for module_id, policy in self.config_data["modules"].items():
            policy["allowed_prefixes"] = [f"module{module_id}/"]
            policy["case_set_hash_key"] = "frozen-cases.json"
        self.config = self.root / "config.json"
        self.write_config()
        self.files = {module_id: self.fixture_files(module_id) for module_id in REQUIRED}
        self.upstreams = {
            module_id: self.directory(manifested(files))
            for module_id, files in self.files.items()
        }

    def unique(self, suffix: str = "") -> Path:
        self.sequence += 1
        return self.root / f"input-{self.sequence}{suffix}"

    def write_config(self) -> None:
        self.config.write_bytes(json_bytes(self.config_data))

    def fixture_files(self, module_id: str) -> dict[str, bytes]:
        handoff = {
            "module_id": module_id,
            "contract_version": "1.0",
            "base_commit": BASE,
            "input_hashes": {
                "CONTRACT.json": digest(self.contract_bytes),
                "frozen-cases.json": CASE_HASH,
            },
            "changed_files": [f"module{module_id}/artifact.txt"],
            "run_status": "PASS",
            "blockers": [],
            "proposed_branch": f"collab/{module_id}-synthetic-fixture",
            "commit_sha": None,
            "PR_url": None,
            "customer_data_included": False,
        }
        return {
            "RESULT.md": b"Synthetic intake fixture only; not a real delivery.\n",
            "handoff.json": json_bytes(handoff),
            "tests/results.json": json_bytes({"producer_specific": ["synthetic", 1]}),
            f"module{module_id}/artifact.txt": f"Synthetic module {module_id}.\n".encode(),
        }

    def directory(self, files: dict[str, bytes], *, wrapper: str | None = None) -> Path:
        root = self.unique()
        root.mkdir()
        for name, data in files.items():
            target = root / wrapper / name if wrapper else root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        return root

    def archive(
        self,
        files: dict[str, bytes],
        *,
        wrapper: str | None = None,
        explicit_directories: bool = False,
        extra_entries: list[tuple[str | zipfile.ZipInfo, bytes]] | None = None,
        compression: int = zipfile.ZIP_DEFLATED,
    ) -> Path:
        path = self.unique(".zip")
        prefix = f"{wrapper}/" if wrapper else ""
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            with zipfile.ZipFile(path, "w", compression=compression) as stream:
                if explicit_directories:
                    directories = set()
                    for name in files:
                        parts = (prefix + name).split("/")
                        directories.update("/".join(parts[:n]) + "/" for n in range(1, len(parts)))
                    for name in sorted(directories):
                        stream.writestr(name, b"")
                for name, data in files.items():
                    stream.writestr(prefix + name, data)
                for name, data in extra_entries or []:
                    stream.writestr(name, data)
        return path

    def archive_with_physical_member(
        self,
        files: dict[str, bytes],
        member: str,
        *,
        method: int,
        compressed: bytes,
        declared_size: int,
        declared_crc: int,
    ) -> Path:
        """Make consistent ZIP headers around explicitly controlled member bytes.

        All other entries use ordinary stored data.  Both headers declare the
        same size/CRC; this isolates physical-stream validation from header-
        disagreement or manifest corruption.  Offsets are constructed anew.
        """
        local_parts = []
        central_parts = []
        offset = 0
        for name, content in files.items():
            filename = name.encode("ascii")
            payload = compressed if name == member else content
            compression = method if name == member else zipfile.ZIP_STORED
            size = declared_size if name == member else len(content)
            crc = declared_crc if name == member else zlib.crc32(content)
            local_header = struct.pack(
                "<IHHHHHIIIHH", 0x04034B50, 20, 0, compression, 0, 33,
                crc, len(payload), size, len(filename), 0,
            )
            local_parts.append(local_header + filename + payload)
            central_parts.append(struct.pack(
                "<IHHHHHHIIIHHHHHII", 0x02014B50, 20, 20, 0, compression,
                0, 33, crc, len(payload), size, len(filename), 0, 0, 0, 0, 0,
                offset,
            ) + filename)
            offset += len(local_header) + len(filename) + len(payload)
        central = b"".join(central_parts)
        eocd = struct.pack(
            "<IHHHHIIH", 0x06054B50, 0, 0, len(files), len(files),
            len(central), offset, 0,
        )
        path = self.unique(".zip")
        path.write_bytes(b"".join(local_parts) + central + eocd)
        return path

    @staticmethod
    def raw_deflate(content: bytes) -> bytes:
        encoder = zlib.compressobj(wbits=-zlib.MAX_WBITS)
        return encoder.compress(content) + encoder.flush()

    def replace_handoff(self, fixture_module_id: str = "01", **changes: object) -> None:
        handoff = json.loads(self.files[fixture_module_id]["handoff.json"])
        handoff.update(changes)
        self.files[fixture_module_id]["handoff.json"] = json_bytes(handoff)
        self.publish(fixture_module_id)

    def publish(self, module_id: str = "01") -> None:
        self.upstreams[module_id] = self.directory(manifested(self.files[module_id]))

    def report(self, upstreams: dict[str, Path | str] | None = None) -> dict:
        return receiver.validate_intake(
            self.config, self.contract, self.upstreams if upstreams is None else upstreams
        )

    def assert_invariants(self, report: dict) -> None:
        mandatory = {
            "schema_version", "observed_at_utc", "config_sha256", "contract_sha256",
            "baseline_policy", "intake_status", "exit_code", "missing_required_modules",
            "modules", "checks", "e2e", "dot_review", "customer_acceptance",
            "course_acceptance", "deliverable", "suggested_next_action",
        }
        self.assertTrue(mandatory <= report.keys(), mandatory - report.keys())
        self.assertEqual(report["schema_version"], "integration-intake-report-1")
        observed = datetime.fromisoformat(report["observed_at_utc"].replace("Z", "+00:00"))
        self.assertEqual(observed.utcoffset(), timedelta(0))
        self.assertEqual(report["e2e"]["status"], "NOT_RUN")
        self.assertTrue(report["e2e"]["reason"])
        self.assertEqual(report["dot_review"]["status"], "PENDING")
        self.assertEqual(report["customer_acceptance"]["status"], "NOT_RUN")
        self.assertEqual(report["course_acceptance"]["status"], "NOT_RUN")
        self.assertIs(report["deliverable"], False)
        self.assertTrue(report["suggested_next_action"])
        for field in ("config_sha256", "contract_sha256"):
            if report[field] is not None:
                self.assertRegex(report[field], r"^[0-9a-f]{64}$")
        checks = list(report["checks"])
        for module in report["modules"].values():
            self.assertTrue({
                "packaging_status", "pin_status", "reported_run_status", "input_identity",
                "changed_files", "checks", "unresolved",
            } <= module.keys())
            self.assertIn(module["packaging_status"], ("PASS", "FAIL", "BLOCKED", "NOT_RUN"))
            self.assertIn(module["pin_status"], ("PASS", "FAIL", "BLOCKED", "NOT_RUN"))
            self.assertIsInstance(module["unresolved"], list)
            checks.extend(module["checks"])
        for check in checks:
            self.assertTrue({"code", "stage", "status", "detail"} <= check.keys())
            self.assertIsInstance(check["code"], str)
            self.assertTrue(check["code"])
            self.assertIn(check["stage"], ("packaging", "pins", "producer", "policy"))
            self.assertIn(check["status"], ("PASS", "FAIL", "BLOCKED", "NOT_RUN"))
            self.assertIsInstance(check["detail"], str)
            self.assertLessEqual(len(check["detail"]), 800)

    def assert_status(self, report: dict, status: str, exit_code: int) -> None:
        self.assert_invariants(report)
        self.assertEqual((report["intake_status"], report["exit_code"]), (status, exit_code))

    def assert_capture_rejected(self, path: Path) -> None:
        with self.assertRaises(receiver.BundleError) as raised:
            receiver.inspect_bundle(path)
        self.assertIsInstance(raised.exception, ValueError)
        self.assertLessEqual(len(str(raised.exception)), 800)
        supplied = dict(self.upstreams, **{"01": path})
        report = self.report(supplied)
        self.assert_status(report, "FAIL", 1)
        self.assertIsNone(report["modules"]["01"]["input_identity"])

    def invoke(self, extra: list[str]) -> tuple[int, dict]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = receiver.main([
                "--config", str(self.config), "--contract", str(self.contract), *extra
            ])
        raw = output.getvalue()
        self.assertTrue(raw.endswith("\n"))
        parsed = json.loads(raw)  # Multiple JSON documents or non-JSON chatter fail here.
        self.assertEqual(code, parsed["exit_code"])
        self.assert_invariants(parsed)
        return code, parsed

    def test_current_unpinned_configuration_and_no_upstreams_is_blocked(self) -> None:
        report = receiver.validate_intake(
            INTEGRATION / "module-ownership.json", self.contract, {}
        )
        self.assert_status(report, "BLOCKED", 3)
        self.assertEqual(report["missing_required_modules"], list(REQUIRED))

    def test_fully_pinned_synthetic_directories_pass_intake_only(self) -> None:
        report = self.report()
        self.assert_status(report, "PASS", 0)
        self.assertEqual(report["missing_required_modules"], [])
        self.assertNotIn("06", report["modules"])
        self.assertEqual(report["config_sha256"], digest(self.config.read_bytes()))
        self.assertEqual(report["contract_sha256"], digest(self.contract_bytes))
        self.assertEqual(report["baseline_policy"]["accepted_base_commits"], [BASE])
        for module in report["modules"].values():
            self.assertEqual(module["packaging_status"], "PASS")
            self.assertEqual(module["pin_status"], "PASS")
            self.assertEqual(module["reported_run_status"], "PASS")

    def test_cli_success_and_missing_dependencies_have_distinct_exit_codes(self) -> None:
        self.assertEqual(self.invoke([])[0], 3)
        arguments = []
        for module_id, path in self.upstreams.items():
            arguments.extend(["--upstream", f"{module_id}={path}"])
        self.assertEqual(self.invoke(arguments)[0], 0)

    def test_cli_argument_errors_are_single_json_reports(self) -> None:
        path = self.upstreams["01"]
        examples = [
            ["--upstream", f"01={path}", "--upstream", f"01={path}"],
            ["--upstream", f"08={path}"],
            ["--upstream", "01="],
            ["--upstream", "01"],
            ["--unknown-option"],
            ["--upstream"],
        ]
        for arguments in examples:
            with self.subTest(arguments=arguments):
                code, report = self.invoke(arguments)
                self.assert_status(report, "FAIL", 2)
                self.assertEqual(code, 2)

    def test_api_unknown_ids_and_empty_paths_are_configuration_errors(self) -> None:
        for mapping in ({"08": self.upstreams["01"]}, {"01": ""}, {"01": "https://example.test/a.zip"}):
            with self.subTest(mapping=mapping):
                self.assert_status(self.report(mapping), "FAIL", 2)

    def test_capture_identity_matches_exact_bytes_and_is_read_only(self) -> None:
        files = manifested(self.files["01"])
        path = self.directory(files)
        snapshot = receiver.inspect_bundle(path)
        self.assertEqual(dict(snapshot.files), files)
        records = [
            {"path": name, "bytes": len(data), "sha256": digest(data)}
            for name, data in sorted(files.items())
        ]
        canonical = json.dumps(records, sort_keys=True, ensure_ascii=True, separators=(",", ":")).encode()
        self.assertEqual(snapshot.identity["content_sha256"], digest(canonical))
        self.assertEqual(snapshot.identity["manifest_sha256"], digest(files["MANIFEST.json"]))
        self.assertEqual(snapshot.identity["file_count"], len(files))
        self.assertEqual(snapshot.identity["total_bytes"], sum(map(len, files.values())))
        self.assertEqual(snapshot.identity["source_kind"], "directory")
        self.assertIsNone(snapshot.identity["archive_sha256"])
        self.assertIsNone(snapshot.identity["wrapper_root"])
        with self.assertRaises(TypeError):
            snapshot.files["new.txt"] = b"new"
        with self.assertRaises(TypeError):
            snapshot.identity["file_count"] = 999
        with self.assertRaises(AttributeError):
            snapshot.files = {}
        (path / "RESULT.md").write_bytes(b"changed after capture")
        self.assertEqual(snapshot.files["RESULT.md"], files["RESULT.md"])

    def test_zip_directory_and_single_wrapper_share_logical_identity(self) -> None:
        files = manifested(self.files["01"])
        ordinary = receiver.inspect_bundle(self.directory(files))
        paths = [
            self.archive(files),
            self.archive(files, wrapper="result", explicit_directories=True),
            self.directory(files, wrapper="result"),
        ]
        for path in paths:
            with self.subTest(path=path.name):
                snapshot = receiver.inspect_bundle(path)
                self.assertEqual(dict(snapshot.files), files)
                self.assertEqual(snapshot.identity["content_sha256"], ordinary.identity["content_sha256"])
                self.assertEqual(snapshot.identity["manifest_sha256"], ordinary.identity["manifest_sha256"])
                if path.is_file():
                    self.assertEqual(snapshot.identity["archive_sha256"], digest(path.read_bytes()))
                    self.assertEqual(snapshot.identity["source_kind"], "zip")
                report = self.report(dict(self.upstreams, **{"01": path}))
                self.assert_status(report, "PASS", 0)
        self.assertEqual(receiver.inspect_bundle(paths[1]).identity["wrapper_root"], "result")
        self.assertEqual(receiver.inspect_bundle(paths[2]).identity["wrapper_root"], "result")

    def test_wrapper_selection_does_not_ignore_unrelated_or_nested_roots(self) -> None:
        files = manifested(self.files["01"])
        unrelated = self.archive(files, wrapper="result", extra_entries=[("unrelated/", b"")])
        nested = self.archive(files, wrapper="outer/inner")
        for path in (unrelated, nested):
            with self.subTest(path=path.name):
                report = self.report(dict(self.upstreams, **{"01": path}))
                self.assert_status(report, "FAIL", 1)

    def test_manifest_array_and_producer_specific_test_json_are_supported(self) -> None:
        files = dict(self.files["01"])
        files["tests/results.json"] = json_bytes(["opaque producer format", {"outcome": 123}])
        path = self.directory(manifested(files, array=True))
        self.assert_status(self.report(dict(self.upstreams, **{"01": path})), "PASS", 0)

    def test_manifest_membership_or_byte_changes_fail(self) -> None:
        original = manifested(self.files["01"])
        examples = []
        altered = dict(original)
        altered["module01/artifact.txt"] = b"tampered"
        examples.append(altered)
        missing = dict(original)
        missing.pop("module01/artifact.txt")
        examples.append(missing)
        unlisted = dict(original)
        unlisted["tests/unlisted.txt"] = b"not in manifest"
        examples.append(unlisted)
        for files in examples:
            with self.subTest(files=sorted(files)):
                path = self.directory(files)
                report = self.report(dict(self.upstreams, **{"01": path}))
                self.assert_status(report, "FAIL", 1)
                self.assertEqual(report["modules"]["01"]["packaging_status"], "FAIL")

    def test_manifest_boolean_size_negative_size_and_bad_hash_fail(self) -> None:
        for field, value in (("bytes", True), ("bytes", -1), ("bytes", "25"), ("sha256", "z" * 64)):
            with self.subTest(field=field, value=value):
                files = manifested(self.files["01"])
                manifest = json.loads(files["MANIFEST.json"])
                manifest["files"]["RESULT.md"][field] = value
                files["MANIFEST.json"] = json_bytes(manifest)
                path = self.directory(files)
                self.assert_status(self.report(dict(self.upstreams, **{"01": path})), "FAIL", 1)

    def test_manifest_duplicate_array_paths_fail(self) -> None:
        files = manifested(self.files["01"], array=True)
        manifest = json.loads(files["MANIFEST.json"])
        manifest["files"].append(copy.deepcopy(manifest["files"][0]))
        files["MANIFEST.json"] = json_bytes(manifest)
        self.assert_status(self.report(dict(self.upstreams, **{"01": self.directory(files)})), "FAIL", 1)

    def test_strict_json_rejects_duplicates_nonfinite_utf8_and_excessive_numbers(self) -> None:
        invalid = [
            b'{"same":1,"same":2}', b'{"x":NaN}', b'{"x":Infinity}',
            b'{"x":-Infinity}', b'{"x":1e999}', b'{"x":"\xff"}',
            b'[' * 1500 + b'0' + b']' * 1500,
            b'{"n":' + b'9' * 5000 + b'}',
        ]
        for data in invalid:
            with self.subTest(prefix=data[:32]):
                files = dict(self.files["01"])
                files["tests/results.json"] = data
                path = self.directory(manifested(files))
                self.assert_status(self.report(dict(self.upstreams, **{"01": path})), "FAIL", 1)

    def test_duplicate_json_keys_are_rejected_in_handoff_manifest_and_config(self) -> None:
        for name in ("handoff.json", "MANIFEST.json"):
            with self.subTest(name=name):
                files = manifested(self.files["01"])
                data = files[name].rstrip()
                files[name] = b'{"duplicate":1,"duplicate":2,' + data[1:]
                if name != "MANIFEST.json":
                    files = manifested(files)
                self.assert_status(self.report(dict(self.upstreams, **{"01": self.directory(files)})), "FAIL", 1)
        data = self.config.read_bytes().rstrip()
        self.config.write_bytes(b'{"duplicate":1,"duplicate":2,' + data[1:])
        self.assert_status(self.report(), "FAIL", 2)

    def test_contract_bytes_version_and_strict_json_are_checked(self) -> None:
        self.contract.write_bytes(self.contract_bytes + b" ")
        self.assert_status(self.report(), "FAIL", 1)
        alternate = json.loads(self.contract_bytes)
        alternate["contract_version"] = "2.0"
        self.contract.write_bytes(json_bytes(alternate))
        self.config_data["contract_sha256"] = digest(self.contract.read_bytes())
        self.write_config()
        self.assert_status(self.report(), "FAIL", 1)
        self.contract.write_bytes(b'{"contract_version":"1.0","x":NaN}')
        self.config_data["contract_sha256"] = digest(self.contract.read_bytes())
        self.write_config()
        self.assert_status(self.report(), "FAIL", 1)

    def test_configuration_unknown_fields_invalid_prefixes_and_missing_module_fail(self) -> None:
        original = copy.deepcopy(self.config_data)
        variants = []
        extra = copy.deepcopy(original)
        extra["ignore_required_modules"] = True
        variants.append(extra)
        inner_extra = copy.deepcopy(original)
        inner_extra["modules"]["01"]["run_commands"] = []
        variants.append(inner_extra)
        missing = copy.deepcopy(original)
        missing["modules"].pop("07")
        variants.append(missing)
        for prefix in ("../bad/", "root//bad/", "root", "root./", "/root/", ""):
            altered = copy.deepcopy(original)
            altered["modules"]["01"]["allowed_prefixes"] = [prefix]
            variants.append(altered)
        for config in variants:
            with self.subTest(config=config):
                self.config.write_bytes(json_bytes(config))
                self.assert_status(self.report(), "FAIL", 2)

    def test_config_and_contract_preparse_byte_limits(self) -> None:
        self.config.write_bytes(b" " * (256 * 1024) + json_bytes(self.config_data))
        self.assert_status(self.report(), "FAIL", 2)
        self.write_config()
        large_contract = b" " * (256 * 1024) + self.contract_bytes
        self.contract.write_bytes(large_contract)
        self.config_data["contract_sha256"] = digest(large_contract)
        self.write_config()
        self.assert_status(self.report(), "FAIL", 1)

    def test_config_errors_precede_invalid_bundle_errors(self) -> None:
        self.config.write_bytes(b"{")
        self.assert_status(self.report({"01": self.root / "absent.zip"}), "FAIL", 2)

    def test_unknown_ownership_case_pin_hash_key_and_unaccepted_base_block(self) -> None:
        original = copy.deepcopy(self.config_data)
        variants = []
        no_owner = copy.deepcopy(original)
        no_owner["modules"]["01"]["allowed_prefixes"] = None
        variants.append(no_owner)
        no_case = copy.deepcopy(original)
        no_case["case_set_sha256"] = None
        variants.append(no_case)
        no_key = copy.deepcopy(original)
        no_key["modules"]["01"]["case_set_hash_key"] = None
        variants.append(no_key)
        other_base = copy.deepcopy(original)
        other_base["accepted_base_commits"] = ["b" * 40]
        variants.append(other_base)
        for config in variants:
            with self.subTest(config=config):
                self.config.write_bytes(json_bytes(config))
                report = self.report()
                self.assert_status(report, "BLOCKED", 3)
                self.assertEqual(report["modules"]["01"]["packaging_status"], "PASS")
        self.write_config()

    def test_missing_expected_input_hash_blocks_and_wrong_known_hash_fails(self) -> None:
        original = json.loads(self.files["01"]["handoff.json"])["input_hashes"]
        for key in ("CONTRACT.json", "frozen-cases.json"):
            with self.subTest(key=key, condition="missing"):
                inputs = dict(original)
                inputs.pop(key)
                self.replace_handoff(input_hashes=inputs)
                self.assert_status(self.report(), "BLOCKED", 3)
            with self.subTest(key=key, condition="mismatch"):
                inputs = dict(original)
                inputs[key] = "b" * 64
                self.replace_handoff(input_hashes=inputs)
                self.assert_status(self.report(), "FAIL", 1)

    def test_failure_precedes_missing_required_modules(self) -> None:
        path = self.directory({"MANIFEST.json": b"not JSON"})
        report = self.report({"01": path})
        self.assert_status(report, "FAIL", 1)
        self.assertEqual(report["missing_required_modules"], ["02", "03", "04", "05", "07"])

    def test_optional_module_is_accepted_if_valid_and_rejected_if_invalid(self) -> None:
        optional = self.fixture_files("06")
        supplied = dict(self.upstreams, **{"06": self.directory(manifested(optional))})
        self.assert_status(self.report(supplied), "PASS", 0)
        supplied["06"] = self.directory({"MANIFEST.json": b"invalid"})
        self.assert_status(self.report(supplied), "FAIL", 1)

    def test_required_transport_files_cannot_be_omitted(self) -> None:
        for name in ("RESULT.md", "handoff.json", "tests/results.json"):
            with self.subTest(name=name):
                files = dict(self.files["01"])
                files.pop(name)
                supplied = dict(self.upstreams, **{"01": self.directory(manifested(files))})
                self.assert_status(self.report(supplied), "FAIL", 1)

    def test_intact_absent_full_payload_is_blocked_even_without_patch(self) -> None:
        for with_patch in (False, True):
            with self.subTest(with_patch=with_patch):
                files = dict(self.files["01"])
                files.pop("module01/artifact.txt")
                if with_patch:
                    files["patches/change.patch"] = b"Opaque synthetic patch, never applied.\n"
                supplied = dict(self.upstreams, **{"01": self.directory(manifested(files))})
                report = self.report(supplied)
                self.assert_status(report, "BLOCKED", 3)
                self.assertIn("FULL_PAYLOAD_MISSING", report["modules"]["01"]["unresolved"])

    def test_manifest_declared_missing_payload_is_fail_even_with_patch(self) -> None:
        files = dict(self.files["01"])
        files["patches/change.patch"] = b"Opaque synthetic patch.\n"
        files = manifested(files)
        files.pop("module01/artifact.txt")
        supplied = dict(self.upstreams, **{"01": self.directory(files)})
        self.assert_status(self.report(supplied), "FAIL", 1)

    def test_empty_changed_files_are_valid_metadata_but_blocked(self) -> None:
        self.files["01"].pop("module01/artifact.txt")
        self.replace_handoff(changed_files=[])
        report = self.report()
        self.assert_status(report, "BLOCKED", 3)
        self.assertIn("NO_CHANGED_FILES", report["modules"]["01"]["unresolved"])

    def test_undeclared_nontransport_files_block_but_tests_and_patches_are_opaque(self) -> None:
        self.files["01"]["tests/arbitrary.bin"] = b"opaque test support"
        self.files["01"]["patches/unparsed.patch"] = b"not a parsable patch"
        self.publish()
        self.assert_status(self.report(), "PASS", 0)
        self.files["01"]["unclassified.txt"] = b"must be classified by a reviewer"
        self.publish()
        self.assert_status(self.report(), "BLOCKED", 3)

    def test_ownership_rejects_present_and_absent_changed_paths_outside_prefix(self) -> None:
        for present in (False, True):
            with self.subTest(present=present):
                self.files["01"].pop("module01/artifact.txt", None)
                if present:
                    self.files["01"]["module02/outside.txt"] = b"outside ownership"
                self.replace_handoff(changed_files=["module02/outside.txt"])
                self.assert_status(self.report(), "FAIL", 1)

    def test_cross_module_exact_casefold_and_ancestor_conflicts_fail(self) -> None:
        original_files = copy.deepcopy(self.files)
        for left, right in (
            ("shared/value.txt", "shared/value.txt"),
            ("shared/Value.txt", "shared/value.txt"),
            ("shared/node", "shared/node/child.txt"),
            ("shared/Node", "shared/node/child.txt"),
        ):
            with self.subTest(left=left, right=right):
                self.files = copy.deepcopy(original_files)
                for module_id, name in (("01", left), ("02", right)):
                    self.config_data["modules"][module_id]["allowed_prefixes"] = ["shared/"]
                    self.files[module_id].pop(f"module{module_id}/artifact.txt")
                    self.files[module_id][name] = b"synthetic proposed file"
                    self.replace_handoff(module_id, changed_files=[name])
                self.write_config()
                self.assert_status(self.report(), "FAIL", 1)

    def test_overlapping_ownership_without_declared_conflicts_is_allowed(self) -> None:
        for module_id in ("01", "02"):
            self.config_data["modules"][module_id]["allowed_prefixes"] = ["shared/"]
            self.files[module_id].pop(f"module{module_id}/artifact.txt")
            name = f"shared/module{module_id}.txt"
            self.files[module_id][name] = b"separate file in shared ownership"
            self.replace_handoff(module_id, changed_files=[name])
        self.write_config()
        self.assert_status(self.report(), "PASS", 0)

    def test_changed_files_must_be_unique_canonical_file_paths(self) -> None:
        for changed in (
            ["module01/artifact.txt", "module01/artifact.txt"], ["module01/../escape"],
            ["module01//artifact.txt"], ["module01/artifact.txt/"], [""], [True],
        ):
            with self.subTest(changed=changed):
                self.replace_handoff(changed_files=changed)
                self.assert_status(self.report(), "FAIL", 1)

    def test_upstream_pass_and_submitted_code_never_execute_or_grant_approval(self) -> None:
        marker = self.root / "must-not-exist.txt"
        submitted = f"from pathlib import Path\nPath({str(marker)!r}).write_text('EXECUTED')\n".encode()
        self.files["01"]["tests/test_execute_me.py"] = submitted
        self.replace_handoff(
            e2e={"status": "PASS"}, dot_review={"status": "APPROVED"},
            customer_acceptance={"status": "PASS"}, deliverable=True,
            command=f"python tests/test_execute_me.py",
        )
        before = {
            str(path): (path.stat().st_size, path.stat().st_mtime_ns, digest(path.read_bytes()))
            for root in self.upstreams.values() for path in Path(root).rglob("*") if path.is_file()
        }
        self.assert_status(self.report(), "PASS", 0)
        self.assertFalse(marker.exists())
        after = {
            str(path): (path.stat().st_size, path.stat().st_mtime_ns, digest(path.read_bytes()))
            for root in self.upstreams.values() for path in Path(root).rglob("*") if path.is_file()
        }
        self.assertEqual(before, after)

    def test_producer_nonpass_and_declared_blockers_block_readiness_only(self) -> None:
        for status, blockers in (("FAIL", []), ("NOT_RUN", []), ("BLOCKED", []), ("PASS", ["synthetic missing input"])):
            with self.subTest(status=status, blockers=blockers):
                self.replace_handoff(run_status=status, blockers=blockers)
                report = self.report()
                self.assert_status(report, "BLOCKED", 3)
                self.assertEqual(report["modules"]["01"]["packaging_status"], "PASS")
                self.assertEqual(report["modules"]["01"]["reported_run_status"], status)

    def test_handoff_types_required_fields_and_branch_boundaries(self) -> None:
        original = self.fixture_files("01")
        invalid_changes = [
            {"module_id": 1}, {"module_id": "02"}, {"contract_version": "2.0"},
            {"base_commit": "A" * 40}, {"commit_sha": "short"},
            {"run_status": "PASSED"}, {"blockers": [True]},
            {"proposed_branch": ""}, {"proposed_branch": "main"},
            {"proposed_branch": "refs/heads/main"},
            {"customer_data_included": 0}, {"customer_data_included": True},
            {"input_hashes": {"CONTRACT.json": "bad"}},
        ]
        for changes in invalid_changes:
            with self.subTest(changes=changes):
                self.files["01"] = copy.deepcopy(original)
                self.replace_handoff(**changes)
                self.assert_status(self.report(), "FAIL", 1)
        handoff = json.loads(original["handoff.json"])
        handoff.pop("customer_data_included")
        self.files["01"] = copy.deepcopy(original)
        self.files["01"]["handoff.json"] = json_bytes(handoff)
        self.publish()
        self.assert_status(self.report(), "FAIL", 1)

    def test_pr_url_requires_exact_repository_https_and_commit_claim(self) -> None:
        valid = "https://github.com/1235357/zebra-techdocs-practicum/pull/123"
        self.replace_handoff(PR_url=valid, commit_sha="b" * 40)
        self.assert_status(self.report(), "PASS", 0)
        for url in (
            valid.replace("https://", "http://"), valid + "?x=1", valid + "#fragment",
            valid.replace("github.com/", "person@github.com/"),
            valid.replace("1235357/", "other/"), valid.rsplit("/", 1)[0] + "/0",
            valid.replace("github.com", "github.com.example.test"),
        ):
            with self.subTest(url=url):
                self.replace_handoff(PR_url=url, commit_sha="b" * 40)
                self.assert_status(self.report(), "FAIL", 1)
        self.replace_handoff(PR_url=valid, commit_sha=None)
        self.assert_status(self.report(), "FAIL", 1)

    def test_unreadable_absent_or_nonzip_inputs_are_bounded_failures(self) -> None:
        absent = self.root / "missing.zip"
        invalid = self.unique(".zip")
        invalid.write_bytes(b"plain text, not a ZIP")
        for path in (absent, invalid):
            with self.subTest(path=path.name):
                self.assert_capture_rejected(path)

    def test_zip_rejects_traversal_nonportable_empty_and_deep_raw_names(self) -> None:
        files = manifested(self.files["01"])
        names = [
            "../escape.txt", "/absolute.txt", "C:/drive.txt", "back\\slash.txt",
            "bad:name.txt", "a//b.txt", "./dot.txt", "a/../dotdot.txt",
            "trail /x.txt", "trail./x.txt", "control\x01.txt",
            "/".join(["d"] * 32 + ["deep.txt"]), "double//",
        ]
        for name in names:
            with self.subTest(name=repr(name)):
                self.assert_capture_rejected(self.archive(files, extra_entries=[(name, b"")]))
        self.assertFalse((self.root / "escape.txt").exists())

    def test_zip_nul_names_are_rejected_before_python_name_truncation(self) -> None:
        path = self.archive({"nameXtail": b"x"})
        path.write_bytes(path.read_bytes().replace(b"nameXtail", b"name\x00tail"))
        self.assert_capture_rejected(path)

    def test_zip_duplicates_casefold_and_file_ancestor_conflicts_fail(self) -> None:
        files = manifested(self.files["01"])
        variants = [
            [("RESULT.md", b"duplicate")],
            [("result.md", b"casefold duplicate")],
            [("tests", b"ancestor is a file")],
            [("TESTS/other.txt", b"implied directory case collision")],
            [("tests/", b""), ("Tests/", b"")],
        ]
        for entries in variants:
            with self.subTest(entries=[name for name, _ in entries]):
                self.assert_capture_rejected(self.archive(files, extra_entries=entries))

    def test_zip_symlink_special_modes_and_unsupported_compression_fail(self) -> None:
        files = manifested(self.files["01"])
        for mode in (stat.S_IFLNK | 0o777, stat.S_IFIFO | 0o600, stat.S_IFCHR | 0o600):
            with self.subTest(mode=mode):
                info = zipfile.ZipInfo("tests/special")
                info.create_system = 3
                info.external_attr = mode << 16
                self.assert_capture_rejected(self.archive(files, extra_entries=[(info, b"target")]))
        self.assert_capture_rejected(self.archive(files, compression=zipfile.ZIP_BZIP2))

    def test_directory_symlinks_hardlinks_special_files_and_casefold_fail(self) -> None:
        files = manifested(self.files["01"])
        root_link = self.unique()
        root_link.symlink_to(self.upstreams["01"], target_is_directory=True)
        self.assert_capture_rejected(root_link)
        file_link_root = self.directory(files)
        (file_link_root / "tests/link").symlink_to(self.contract)
        self.assert_capture_rejected(file_link_root)
        directory_link_root = self.directory(files)
        (directory_link_root / "tests/link").symlink_to(self.upstreams["02"], target_is_directory=True)
        self.assert_capture_rejected(directory_link_root)
        hardlink_root = self.directory(files)
        os.link(hardlink_root / "RESULT.md", hardlink_root / "tests/hardlink")
        self.assert_capture_rejected(hardlink_root)
        fifo_root = self.directory(files)
        os.mkfifo(fifo_root / "tests/fifo")
        self.assert_capture_rejected(fifo_root)
        case_root = self.directory(files)
        (case_root / "TESTS").mkdir()
        (case_root / "TESTS/other").write_bytes(b"collision")
        self.assert_capture_rejected(case_root)

    def test_config_and_contract_symlinks_are_rejected(self) -> None:
        config_link = self.unique()
        config_link.symlink_to(self.config)
        self.assert_status(receiver.validate_intake(config_link, self.contract, self.upstreams), "FAIL", 2)
        contract_link = self.unique()
        contract_link.symlink_to(self.contract)
        self.assert_status(receiver.validate_intake(self.config, contract_link, self.upstreams), "FAIL", 1)

    def test_zip_source_and_uncompressed_file_size_limits(self) -> None:
        huge_zip = self.unique(".zip")
        with huge_zip.open("wb") as stream:
            stream.seek(64 * MIB)
            stream.write(b"x")
        self.assert_capture_rejected(huge_zip)
        self.assert_capture_rejected(self.archive({"large.bin": b"x" * (8 * MIB + 1)}))

    def test_directory_per_file_and_combined_size_limits(self) -> None:
        oversized = self.unique()
        oversized.mkdir()
        with (oversized / "large.bin").open("wb") as stream:
            stream.seek(8 * MIB)
            stream.write(b"x")
        self.assert_capture_rejected(oversized)
        combined = self.unique()
        combined.mkdir()
        for index in range(4):
            with (combined / f"part{index}.bin").open("wb") as stream:
                stream.truncate(8 * MIB)
        (combined / "overflow.bin").write_bytes(b"x")
        self.assert_capture_rejected(combined)

    def test_combined_zip_size_limit_and_explicit_entry_count_limit(self) -> None:
        files = {f"part{i}.bin": b"x" * (8 * MIB) for i in range(4)}
        files["overflow.bin"] = b"x"
        self.assert_capture_rejected(self.archive(files))
        self.assert_capture_rejected(self.archive({}, extra_entries=[(f"dir{i}/", b"") for i in range(513)]))
        directory = self.unique()
        directory.mkdir()
        for index in range(513):
            (directory / f"dir{index}").mkdir()
        self.assert_capture_rejected(directory)

    def test_raw_depth_is_checked_before_wrapper_stripping(self) -> None:
        files = manifested(self.files["01"])
        files["/".join(["d"] * 31 + ["file.txt"])] = b"depth 32 without wrapper"
        self.assert_capture_rejected(self.archive(files, wrapper="result"))

    def test_zip_eocd_trailing_multidisk_zip64_count_and_directory_limits(self) -> None:
        original = self.archive(manifested(self.files["01"])).read_bytes()
        end = original.rfind(b"PK\x05\x06")
        self.assertGreaterEqual(end, 0)
        variants = [original + b"trailing data"]
        multidisk = bytearray(original)
        struct.pack_into("<H", multidisk, end + 4, 1)
        variants.append(bytes(multidisk))
        zip64 = bytearray(original)
        struct.pack_into("<HH", zip64, end + 8, 0xFFFF, 0xFFFF)
        variants.append(bytes(zip64))
        inconsistent = bytearray(original)
        struct.pack_into("<HH", inconsistent, end + 8, 1, 1)
        variants.append(bytes(inconsistent))
        central_over_limit = bytearray(original)
        struct.pack_into("<I", central_over_limit, end + 12, 2 * MIB + 1)
        variants.append(bytes(central_over_limit))
        for data in variants:
            with self.subTest(size=len(data)):
                path = self.unique(".zip")
                path.write_bytes(data)
                self.assert_capture_rejected(path)

    def test_encrypted_flags_and_declared_member_size_mismatch_fail(self) -> None:
        original = self.archive(manifested(self.files["01"])).read_bytes()
        local = original.index(b"PK\x03\x04")
        central = original.index(b"PK\x01\x02")
        encrypted = bytearray(original)
        local_flags = struct.unpack_from("<H", encrypted, local + 6)[0]
        central_flags = struct.unpack_from("<H", encrypted, central + 8)[0]
        struct.pack_into("<H", encrypted, local + 6, local_flags | 1)
        struct.pack_into("<H", encrypted, central + 8, central_flags | 1)
        size_mismatch = bytearray(original)
        declared = struct.unpack_from("<I", size_mismatch, central + 24)[0]
        struct.pack_into("<I", size_mismatch, central + 24, declared + 1)
        for data in (encrypted, size_mismatch):
            with self.subTest(kind="encrypted" if data is encrypted else "size"):
                path = self.unique(".zip")
                path.write_bytes(data)
                self.assert_capture_rejected(path)

    def test_corrupt_deflate_and_forced_local_zip64_fail_without_uncaught_errors(self) -> None:
        files = manifested(self.files["01"])
        path = self.archive(files)
        corrupt = bytearray(path.read_bytes())
        local = corrupt.index(b"PK\x03\x04")
        central = corrupt.index(b"PK\x01\x02")
        name_bytes, extra_bytes = struct.unpack_from("<HH", corrupt, local + 26)
        compressed_size = struct.unpack_from("<I", corrupt, central + 20)[0]
        start = local + 30 + name_bytes + extra_bytes
        corrupt[start:start + compressed_size] = b"\xff" * compressed_size
        path.write_bytes(corrupt)
        self.assert_capture_rejected(path)
        zip64_path = self.unique(".zip")
        with zipfile.ZipFile(zip64_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for name, data in files.items():
                with archive.open(name, "w", force_zip64=True) as member:
                    member.write(data)
        self.assert_capture_rejected(zip64_path)

    def test_stored_physical_bytes_cannot_be_hidden_by_zero_declared_size(self) -> None:
        files = dict(self.files["01"])
        files["module01/artifact.txt"] = b""
        path = self.archive_with_physical_member(
            manifested(files), "module01/artifact.txt", method=zipfile.ZIP_STORED,
            compressed=b"X", declared_size=0, declared_crc=zlib.crc32(b""),
        )
        self.assert_capture_rejected(path)

    def test_deflated_actual_output_cannot_be_hidden_by_understated_size(self) -> None:
        for claim, physical in ((b"", b"X"), (b"X", b"XY"), (b"", b"X" * (8 * MIB + 1))):
            with self.subTest(claim_bytes=len(claim), physical_bytes=len(physical)):
                files = dict(self.files["01"])
                files["module01/artifact.txt"] = claim
                path = self.archive_with_physical_member(
                    manifested(files), "module01/artifact.txt", method=zipfile.ZIP_DEFLATED,
                    compressed=self.raw_deflate(physical), declared_size=len(claim),
                    declared_crc=zlib.crc32(claim),
                )
                self.assert_capture_rejected(path)

    def test_deflated_member_rejects_trailing_bytes_and_concatenated_streams(self) -> None:
        claim = b"synthetic valid first stream"
        for trailing in (b"trailing bytes", self.raw_deflate(b"second stream")):
            with self.subTest(trailing=trailing):
                files = dict(self.files["01"])
                files["module01/artifact.txt"] = claim
                path = self.archive_with_physical_member(
                    manifested(files), "module01/artifact.txt", method=zipfile.ZIP_DEFLATED,
                    compressed=self.raw_deflate(claim) + trailing, declared_size=len(claim),
                    declared_crc=zlib.crc32(claim),
                )
                self.assert_capture_rejected(path)

    def test_deflated_truncated_stream_is_rejected_even_if_output_and_crc_match(self) -> None:
        claim = b"synthetic data before a missing deflate terminator"
        truncated = self.raw_deflate(claim)[:-1]
        probe = zlib.decompressobj(wbits=-zlib.MAX_WBITS)
        self.assertEqual(probe.decompress(truncated), claim)
        self.assertFalse(probe.eof)  # The complete output does not prove stream completion.
        files = dict(self.files["01"])
        files["module01/artifact.txt"] = claim
        path = self.archive_with_physical_member(
            manifested(files), "module01/artifact.txt", method=zipfile.ZIP_DEFLATED,
            compressed=truncated, declared_size=len(claim), declared_crc=zlib.crc32(claim),
        )
        self.assert_capture_rejected(path)

    def test_valid_empty_and_nonempty_deflated_physical_streams_pass(self) -> None:
        for content in (b"", b"X", b"repeated synthetic input " * 100):
            with self.subTest(content_bytes=len(content)):
                files = dict(self.files["01"])
                files["module01/artifact.txt"] = content
                complete = manifested(files)
                path = self.archive_with_physical_member(
                    complete, "module01/artifact.txt", method=zipfile.ZIP_DEFLATED,
                    compressed=self.raw_deflate(content), declared_size=len(content),
                    declared_crc=zlib.crc32(content),
                )
                with zipfile.ZipFile(path) as ordinary_reader:
                    self.assertEqual(ordinary_reader.read("module01/artifact.txt"), content)
                    self.assertIsNone(ordinary_reader.testzip())
                snapshot = receiver.inspect_bundle(path)
                self.assertEqual(dict(snapshot.files), complete)
                report = self.report(dict(self.upstreams, **{"01": path}))
                self.assert_status(report, "PASS", 0)

    def test_long_raw_and_declared_paths_fail_before_registry_amplification(self) -> None:
        for suffix in ("x" * 4096, "\u00e9" * 2048):
            name = "module01/" + suffix
            with self.subTest(utf8_bytes=len(name.encode("utf-8"))):
                archive = self.archive({name: b"x"})
                with self.assertRaises(receiver.BundleError):
                    receiver.inspect_bundle(archive)
                self.replace_handoff(changed_files=[name])
                self.assert_status(self.report(), "FAIL", 1)

    def test_declared_path_count_is_bounded_before_registry_allocation(self) -> None:
        self.replace_handoff(changed_files=[f"module01/path{n}.txt" for n in range(513)])
        self.assert_status(self.report(), "FAIL", 1)

    def test_error_details_remain_bounded_and_do_not_echo_file_contents(self) -> None:
        sentinel = "SYNTHETIC_PRIVATE_CONTENT_MUST_NOT_BE_ECHOED_" + "x" * 1200
        files = dict(self.files["01"])
        files["handoff.json"] = ("not-json-" + sentinel).encode()
        report = self.report(dict(self.upstreams, **{"01": self.directory(manifested(files))}))
        self.assert_status(report, "FAIL", 1)
        self.assertNotIn(sentinel, json.dumps(report))


if __name__ == "__main__":
    unittest.main()
