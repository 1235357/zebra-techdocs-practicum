"""Bounded synthetic original-site fixtures; no network, real source, or DB."""

import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app import (MAX_ORIGINAL_FILE_BYTES, MAX_ORIGINAL_FILES,
                         MAX_ORIGINAL_MANIFEST_BYTES, ORIGINAL_SECURITY_HEADERS,
                         SECURITY_HEADERS, _original_assets,
                         create_app, create_preview_app, create_unavailable_preview_app)
from backend.contracts import StartupError
from backend.preview_config import PreviewSettings
from backend.public_demo import create_public_demo_app
from backend.vercel_runtime import MEETING_DEMO_BRANCH, PUBLIC_HOST, create_vercel_app


class OriginalSnapshotTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="zebra-original-snapshot-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.frontend = self.root / "frontend"
        self.frontend.mkdir()
        for name, content in {
            "index.html": "<!doctype html><title>Existing fixture</title>",
            "app.js": '"use strict";', "style.css": "body { color: black; }",
            "source-research.html": "<html>Fixture research page</html>", "concept-demo.js": "", "concept-demo.css": "",
            "review-workspace.js": "", "review-workspace.css": "",
        }.items():
            (self.frontend / name).write_text(content, encoding="utf-8")
        self.original = self.frontend / "original"
        self.files = [
            ("index.html", b'<!doctype html><script src="/original/assets/site.js"></script>', "text/html"),
            ("assets/site.js", b'"use strict"; window.fixture = true;', "application/javascript"),
            ("assets/site.css", b"body { color: blue; }", "text/css"),
        ]

    def write_manifest(self, manifest=None):
        self.original.mkdir(exist_ok=True)
        if manifest is None:
            manifest = {"files": [
                {"path": path, "sha256": hashlib.sha256(content).hexdigest(), "mediaType": media}
                for path, content, media in self.files
            ]}
        (self.original / "asset-manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
        return manifest

    def snapshot(self):
        self.original.mkdir(exist_ok=True)
        for path, content, _media in self.files:
            target = self.original / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
        return self.write_manifest()

    def client(self):
        client = TestClient(create_unavailable_preview_app(self.frontend, allow_original_snapshot=True))
        self.addCleanup(client.close)
        return client

    def test_optional_directory_or_manifest_absence_preserves_existing_behavior(self):
        for manifest_absent in (False, True):
            with self.subTest(directory_present=manifest_absent):
                if manifest_absent:
                    self.original.mkdir()
                    (self.original / "index.html").write_text("NOT ALLOWLISTED")
                client = self.client()
                self.assertEqual(client.get("/").status_code, 200)
                self.assertIn("Existing fixture", client.get("/").text)
                self.assertEqual(client.get("/app.js").status_code, 200)
                self.assertEqual(client.get("/api/cases").status_code, 503)
                for path in ("/original/", "/original/index.html", "/original/site.js"):
                    self.assertEqual(client.get(path).status_code, 404)
                for key, value in SECURITY_HEADERS.items():
                    self.assertEqual(client.get("/").headers[key], value)

    def test_only_exact_manifest_files_and_index_alias_are_served(self):
        self.snapshot()
        (self.original / "unlisted.html").write_text("UNLISTED SENTINEL")
        client = self.client()
        self.assertEqual(client.get("/original/").content, self.files[0][1])
        for path, content, media in self.files:
            response = client.get("/original/" + path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.content, content)
            self.assertEqual(response.headers["content-type"].split(";")[0], media)
        for path in ("/original", "/original/unknown", "/original/INDEX.html",
                     "/original/assets", "/original/assets/", "/original/assets/site.js/",
                     "/original/asset-manifest.json", "/original/unlisted.html",
                     "/original/app.js", "/originalevil/index.html"):
            with self.subTest(path=path):
                response = client.get(path, follow_redirects=False)
                self.assertEqual(response.status_code, 404)
                self.assertEqual(response.json()["error"]["code"], "NOT_FOUND")
                self.assertNotIn("UNLISTED SENTINEL", response.text)
        self.assertEqual(client.post("/original/index.html").status_code, 404)

    def test_snapshot_bytes_remain_immutable_after_construction(self):
        self.snapshot()
        client = self.client()
        (self.original / "index.html").write_text("CHANGED AFTER STARTUP")
        (self.original / "assets/site.js").unlink()
        (self.original / "asset-manifest.json").unlink()
        with patch("backend.app._read_original_file", side_effect=AssertionError("Runtime disk read")):
            self.assertEqual(client.get("/original/").content, self.files[0][1])
            self.assertEqual(client.get("/original/assets/site.js").content, self.files[1][1])

    def test_original_csp_scope_changes_only_same_origin_images_and_fonts(self):
        self.snapshot()
        client = self.client()
        for path in ("/original/", "/original/index.html", "/original/assets/site.js",
                     "/original/missing.png"):
            with self.subTest(path=path):
                response = client.get(path)
                for key, value in ORIGINAL_SECURITY_HEADERS.items():
                    self.assertEqual(response.headers[key], value)
                csp = response.headers["Content-Security-Policy"]
                self.assertIn("img-src 'self'; font-src 'self'", csp)
                self.assertNotIn("unsafe-inline", csp)
                self.assertNotIn("unsafe-eval", csp)
                self.assertNotIn("https:", csp)
        for path in ("/", "/app.js", "/api/health", "/original", "/originalevil",
                     "/originalevil/index.html", "/Original/index.html"):
            with self.subTest(path=path):
                response = client.get(path, follow_redirects=False)
                for key, value in SECURITY_HEADERS.items():
                    self.assertEqual(response.headers[key], value)
        self.assertEqual(
            ORIGINAL_SECURITY_HEADERS["Content-Security-Policy"].replace(
                "img-src 'self'; font-src 'self'", "img-src 'none'; font-src 'none'"),
            SECURITY_HEADERS["Content-Security-Policy"])

    def test_traversal_encoded_paths_and_backslashes_cannot_select_other_assets(self):
        self.snapshot()
        client = self.client()
        for path in ("/original/%2e%2e/app.js", "/original/%2e%2e%2fapp.js",
                     "/original/assets/%2e%2e/index.html", "/original//index.html",
                     "/original/%252e%252e/app.js", "/original/assets%5csite.js",
                     "/original/%00index.html", "/original/.env"):
            with self.subTest(path=path):
                self.assertEqual(client.get(path).status_code, 404)

    def test_manifest_requires_strict_schema_and_json(self):
        manifest = self.snapshot()
        for invalid in (None, [], {}, {"files": None}, {"files": {}, "extra": 1},
                        {"files": [], "extra": 1}, {"files": [None]},
                        {"files": [{"path": "index.html"}]},
                        {"files": [{**manifest["files"][0], "extra": 1}]}):
            with self.subTest(manifest=invalid):
                (self.original / "asset-manifest.json").write_text(json.dumps(invalid))
                with self.assertRaises(StartupError):
                    self.client()
        for raw in (b"not json", b'\xff', b'{"files":[],"files":[]}',
                    b'{"files":[NaN]}', b'{"files":["\\ud800"]}'):
            with self.subTest(raw=raw):
                (self.original / "asset-manifest.json").write_bytes(raw)
                with self.assertRaises(StartupError):
                    self.client()
        self.write_manifest({"files": []})
        self.assertEqual(self.client().get("/original/").status_code, 404)

    def test_manifest_paths_reject_traversal_absolute_and_ambiguous_names(self):
        manifest = self.snapshot()
        for path in ("", ".", "..", "../index.html", "assets/../../index.html",
                     "/index.html", "assets\\site.js", "C:/site.js", "file://x.js",
                     "assets//site.js", "assets/./site.js", "assets/../index.html",
                     "%69ndex.html", "index.html?x", "index.html#x", "index.html\x00",
                     ".hidden.html", "assets./site.js", "a" * 129 + ".js",
                     "asset-manifest.json", 7, None):
            with self.subTest(path=path):
                self.write_manifest({"files": [{**manifest["files"][0], "path": path}]})
                with self.assertRaises(StartupError):
                    self.client()

    def test_duplicate_case_colliding_files_and_directory_components_rejected(self):
        manifest = self.snapshot()
        first = manifest["files"][0]
        for entries in ([first, first], [first, {**first, "path": "INDEX.html"}],
                        [manifest["files"][1], {**manifest["files"][2], "path": "Assets/site.css"}]):
            with self.subTest(entries=entries):
                self.write_manifest({"files": entries})
                with self.assertRaises(StartupError):
                    self.client()

    def test_digest_media_type_and_file_content_are_validated(self):
        manifest = self.snapshot()
        first = manifest["files"][0]
        for updates in ({"sha256": "0" * 64}, {"sha256": "A" * 64}, {"sha256": None},
                        {"sha256": "abc"}, {"mediaType": "application/javascript"},
                        {"mediaType": "text/html; charset=utf-8"}, {"mediaType": []},
                        {"path": "source.py", "mediaType": "text/plain"}):
            with self.subTest(updates=updates):
                self.write_manifest({"files": [{**first, **updates}]})
                with self.assertRaises(StartupError):
                    self.client()
        self.write_manifest(manifest)
        (self.original / "index.html").write_text("MUTATED")
        with self.assertRaises(StartupError):
            self.client()

    def test_symlinks_for_file_directory_manifest_and_snapshot_root_are_rejected(self):
        self.snapshot()
        outside = self.root / "outside.html"
        outside.write_bytes(self.files[0][1])
        target = self.original / "index.html"
        target.unlink()
        target.symlink_to(outside)
        with self.assertRaises(StartupError):
            self.client()
        target.unlink()
        target.write_bytes(self.files[0][1])
        assets = self.original / "assets"
        renamed_assets = self.root / "outside-assets"
        assets.rename(renamed_assets)
        assets.symlink_to(renamed_assets, target_is_directory=True)
        with self.assertRaises(StartupError):
            self.client()
        assets.unlink()
        renamed_assets.rename(assets)
        manifest = self.original / "asset-manifest.json"
        outside_manifest = self.root / "outside-manifest.json"
        manifest.rename(outside_manifest)
        manifest.symlink_to(outside_manifest)
        with self.assertRaises(StartupError):
            self.client()
        manifest.unlink()
        outside_manifest.rename(manifest)
        original_location = self.root / "outside-original"
        self.original.rename(original_location)
        self.original.symlink_to(original_location, target_is_directory=True)
        with self.assertRaises(StartupError):
            self.client()

    def test_missing_files_and_nonregular_asset_types_fail_closed_without_blocking(self):
        self.snapshot()
        target = self.original / "index.html"
        target.unlink()
        with self.assertRaises(StartupError):
            self.client()
        target.mkdir()
        with self.assertRaises(StartupError):
            self.client()
        target.rmdir()
        os.mkfifo(target)
        with self.assertRaises(StartupError):
            self.client()

    def test_file_count_manifest_size_individual_size_and_aggregate_size_are_bounded(self):
        manifest = self.snapshot()
        self.write_manifest({"files": [manifest["files"][0]] * (MAX_ORIGINAL_FILES + 1)})
        with self.assertRaises(StartupError):
            self.client()
        (self.original / "asset-manifest.json").write_bytes(b" " * (MAX_ORIGINAL_MANIFEST_BYTES + 1))
        with self.assertRaises(StartupError):
            self.client()
        self.write_manifest(manifest)
        with (self.original / "index.html").open("wb") as source:
            source.truncate(MAX_ORIGINAL_FILE_BYTES + 1)
        with self.assertRaises(StartupError):
            self.client()
        self.snapshot()
        total = sum(len(content) for _path, content, _media in self.files)
        with patch("backend.app.MAX_ORIGINAL_TOTAL_BYTES", total - 1):
            with self.assertRaises(StartupError):
                self.client()
        with patch("backend.app.MAX_ORIGINAL_TOTAL_BYTES", total):
            self.assertEqual(len(_original_assets(self.frontend)), 4)

    def seed_fixture(self):
        data = self.root / "data"
        data.mkdir(exist_ok=True)
        (data / "research_public.json").write_bytes(
            (Path(__file__).resolve().parents[1] / "data" / "research_public.json").read_bytes())
        seed = data / "seed.json"
        seed.write_text(json.dumps({"schemaVersion": 1, "cases": [], "runs": []}))
        return seed

    def test_all_constructors_default_to_snapshot_disabled_without_reading_manifest(self):
        self.snapshot()
        seed = self.seed_fixture()
        settings = PreviewSettings("https://fixture.example.com")
        with patch("backend.app._original_assets", side_effect=AssertionError("Unexpected snapshot read")), \
                patch("backend.public_demo.ROOT", self.root):
            apps = [
                create_unavailable_preview_app(self.frontend),
                create_preview_app(settings, self.frontend),
                create_app(self.root / "fixture.sqlite3", seed, self.frontend, "http://127.0.0.1:8765"),
                create_public_demo_app(),
            ]
            for app in apps:
                with self.subTest(store=app.state.store.__class__.__name__), TestClient(app) as client:
                    self.assertEqual(client.get("/").status_code, 200)
                    response = client.get("/original/")
                    self.assertEqual(response.status_code, 404)
                    self.assertEqual(response.headers["Content-Security-Policy"],
                                     SECURITY_HEADERS["Content-Security-Policy"])

    def test_runtime_enables_snapshot_only_for_exact_meeting_demo_preview(self):
        self.snapshot()
        self.seed_fixture()
        allowed = {"VERCEL_ENV": "preview", "VERCEL_GIT_COMMIT_REF": MEETING_DEMO_BRANCH}
        rejected = [
            {}, {"VERCEL_ENV": "development", "VERCEL_GIT_COMMIT_REF": MEETING_DEMO_BRANCH},
            {"VERCEL_ENV": "production", "VERCEL_PROJECT_PRODUCTION_URL": PUBLIC_HOST},
            {"VERCEL_ENV": "production", "VERCEL_PROJECT_PRODUCTION_URL": PUBLIC_HOST,
             "VERCEL_GIT_COMMIT_REF": MEETING_DEMO_BRANCH},
            {"VERCEL_ENV": "preview"},
            {"VERCEL_ENV": "preview", "VERCEL_GIT_COMMIT_REF": MEETING_DEMO_BRANCH + "-other"},
            {"VERCEL_ENV": "preview", "VERCEL_GIT_COMMIT_REF": MEETING_DEMO_BRANCH.upper()},
        ]
        with patch("backend.public_demo.ROOT", self.root), \
                patch("backend.vercel_runtime.ROOT", self.root), \
                patch("backend.vercel_preview.ROOT", self.root), \
                patch("backend.postgres_store.PostgresStore._connect", side_effect=AssertionError("Database")):
            with TestClient(create_vercel_app(allowed)) as client:
                self.assertEqual(client.get("/original/").content, self.files[0][1])
                self.assertEqual(client.get("/original/assets/site.js").status_code, 200)
                self.assertEqual(client.post("/api/analyses").status_code, 403)
                self.assertEqual(client.get("/api/cases").json()["mode"], "PUBLIC_READ_ONLY")
            for values in rejected:
                with self.subTest(values=values), \
                        patch("backend.app._original_assets", side_effect=AssertionError("Snapshot read")), \
                        TestClient(create_vercel_app(values)) as client:
                    self.assertEqual(client.get("/").status_code, 200)
                    self.assertEqual(client.get("/original/").status_code, 404)
                    self.assertEqual(client.get("/original/assets/site.js").status_code, 404)
            (self.original / "asset-manifest.json").write_text("INVALID")
            with TestClient(create_vercel_app(allowed)) as client:
                self.assertEqual(client.get("/").status_code, 200)
                self.assertEqual(client.get("/original/").status_code, 404)
                self.assertEqual(client.get("/api/cases").status_code, 503)


if __name__ == "__main__":
    unittest.main()
