"""Exact review previews are read-only without consulting database configuration."""
import builtins
from contextlib import contextmanager, ExitStack
import os
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import vercel_runtime as runtime
from backend.contracts import StartupError
from backend.public_demo import create_public_demo_app


ROOT = Path(__file__).resolve().parents[1]
BRANCHES = ('dev/http-smoke-guard-20261106', 'dev/mobile-software-evidence-20261106')
HOST = 'zebra-techdocs-practicum.vercel.app'
FORBIDDEN_MODULES = ('vercel_preview', 'postgres_store', 'psycopg', 'psycopg_binary')


class UnreadableDatabase(dict):
    def get(self, key, *default):
        if key == 'DATABASE_URL':
            raise AssertionError('DATABASE_URL was read')
        return super().get(key, *default)

    def __getitem__(self, key):
        if key == 'DATABASE_URL':
            raise AssertionError('DATABASE_URL was read')
        return super().__getitem__(key)


def values(branch, host=HOST):
    return UnreadableDatabase(VERCEL_ENV='preview', VERCEL_GIT_COMMIT_REF=branch,
                             VERCEL_PROJECT_PRODUCTION_URL=host,
                             VERCEL_BRANCH_URL='ignored-preview.invalid',
                             DATABASE_URL='FIXTURE_VALUE_MUST_NEVER_BE_READ')


@contextmanager
def no_database_or_network():
    original_import = builtins.__import__
    def guarded_import(name, *args, **kwargs):
        if any(part in name.split('.') for part in FORBIDDEN_MODULES):
            raise AssertionError('Writable adapter or driver imported: ' + name)
        return original_import(name, *args, **kwargs)
    with ExitStack() as stack:
        for target in ('sqlite3.connect', 'socket.socket.connect', 'socket.create_connection'):
            stack.enter_context(patch(target, side_effect=AssertionError('Unexpected database/network I/O')))
        stack.enter_context(patch('builtins.__import__', side_effect=guarded_import))
        yield


class ScopedReviewPreviewTests(unittest.TestCase):
    def test_exact_project_and_branches_are_fixed(self):
        self.assertEqual(runtime.PUBLIC_HOST, HOST)
        self.assertEqual(runtime.READ_ONLY_REVIEW_BRANCHES, BRANCHES)

    def test_both_branches_serve_unchanged_public_projection_without_database(self):
        with TestClient(create_public_demo_app(enable_original_snapshot=False)) as baseline:
            paths = ['/', '/app.js', '/api/health', '/api/cases']
            paths += ['/api/cases/' + row['id'] for row in baseline.get('/api/cases').json()['cases']]
            expected = {path: (baseline.get(path).status_code, baseline.get(path).content) for path in paths}
        for branch in BRANCHES:
            with self.subTest(branch=branch), no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch))) as client:
                for path, (status, body) in expected.items():
                    reply = client.get(path)
                    self.assertEqual((reply.status_code, reply.content), (status, body))
                self.assertEqual(client.get('/api/health').json()['mode'], 'PUBLIC_READ_ONLY')
                self.assertFalse(client.get('/api/health').json()['persistentStorage'])
                self.assertEqual(client.app.state.store.__class__.__name__, 'PublicEvidence')

    def test_saved_analysis_reads_and_writes_are_refused(self):
        for branch in BRANCHES:
            with self.subTest(branch=branch), no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch))) as client:
                for headers in ({}, {'Origin': 'https://' + HOST},
                                {'Host': HOST, 'X-Forwarded-Host': HOST, 'Origin': 'https://ignored-preview.invalid'}):
                    self.assertEqual(client.post('/api/analyses', json={'caseId': 'DW-SO-67463829', 'idempotencyKey': 'review-test'}, headers=headers).status_code, 403)
                    self.assertEqual(client.get('/api/analyses/fixture', headers=headers).status_code, 403)
                for method in ('PUT', 'PATCH', 'DELETE'):
                    self.assertEqual(client.request(method, '/api/analyses', json={}).status_code, 404)

    def test_no_original_snapshot_or_private_candidate_routes(self):
        for branch in BRANCHES:
            with self.subTest(branch=branch), no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch))) as client:
                for path in ('/original/', '/original/forum/', '/local-candidate-review/', '/api/local-candidates',
                             '/research/mobile-software-evidence-20261106/case_metadata.jsonl',
                             '/data/seed.json', '/.env', '/openapi.json'):
                    self.assertEqual(client.get(path).status_code, 404, path)

    def test_bad_or_missing_project_host_fails_closed_without_database(self):
        for branch in BRANCHES:
            for host in (None, '', 'another.vercel.app', HOST.upper(), HOST + '.', HOST + '/',
                         'https://' + HOST, HOST + ':443', HOST + '\n', '*.' + HOST, 1):
                with self.subTest(branch=branch, host=host), no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch, host))) as client:
                    for path in ('/api/health', '/api/cases', '/api/analyses/fixture'):
                        self.assertEqual(client.get(path, headers={'Host': HOST, 'X-Forwarded-Host': HOST}).status_code, 503)
                    self.assertEqual(client.post('/api/analyses', json={}, headers={'Origin': 'https://' + HOST}).status_code, 503)
                    self.assertNotIn('FIXTURE_VALUE', client.get('/api/health').text)

    def test_fixed_asset_failures_never_fall_back_to_writable_preview(self):
        for branch in BRANCHES:
            for error in (StartupError('test seed failure'), OSError('test file failure')):
                with self.subTest(branch=branch, error=type(error).__name__), no_database_or_network(), \
                        patch('backend.public_demo.create_public_demo_app', side_effect=error), \
                        TestClient(runtime.create_vercel_app(values(branch))) as client:
                    self.assertEqual(client.get('/api/health').status_code, 503)
                    self.assertEqual(client.post('/api/analyses', json={}).status_code, 503)

    def test_other_preview_branches_retain_existing_dispatch(self):
        import backend.vercel_preview as preview
        sentinel = object()
        for branch in ('another-branch', BRANCHES[0] + '-extra', BRANCHES[1].upper(),
                       'refs/heads/' + BRANCHES[0], None):
            configured = values(branch)
            with self.subTest(branch=branch), patch.object(preview, 'create_vercel_preview_app', return_value=sentinel) as factory:
                self.assertIs(runtime.create_vercel_app(configured), sentinel)
                factory.assert_called_once_with(configured)

    def test_persistent_frontend_asset_failure_returns_asset_free_503(self):
        for branch in BRANCHES:
            for error in (StartupError('persistent assets invalid'), OSError('persistent assets missing')):
                with self.subTest(branch=branch, error=type(error).__name__), no_database_or_network(), \
                        patch('backend.public_demo._frontend_assets', side_effect=error), \
                        patch('backend.app._frontend_assets', side_effect=error), \
                        TestClient(runtime.create_vercel_app(values(branch))) as client:
                    self.assertEqual(client.get('/api/health').status_code, 503)
                    self.assertEqual(client.get('/api/cases').status_code, 503)
                    self.assertEqual(client.get('/api/analyses/fixture').status_code, 503)
                    self.assertEqual(client.post('/api/analyses', json={}).status_code, 503)
                    for path in ('/', '/app.js', '/unknown', '/.env'):
                        reply = client.get(path)
                        self.assertEqual(reply.status_code, 503)
                        self.assertEqual(reply.headers['cache-control'], 'no-store')
                        self.assertEqual(reply.headers['x-content-type-options'], 'nosniff')

    def test_wrong_host_fails_before_opening_any_frontend_asset(self):
        for branch in BRANCHES:
            with self.subTest(branch=branch), no_database_or_network(), \
                    patch('backend.public_demo._frontend_assets', side_effect=AssertionError('Assets read')), \
                    patch('backend.app._frontend_assets', side_effect=AssertionError('Assets read')), \
                    TestClient(runtime.create_vercel_app(values(branch, 'wrong.invalid'))) as client:
                self.assertEqual(client.get('/api/health').status_code, 503)

    def test_existing_special_preview_and_production_dispatch_are_unchanged(self):
        sentinel = object()
        existing = (runtime.MEETING_DEMO_BRANCH, runtime.SOURCE_REVIEW_BRANCH,
                    runtime.FORUM_MAINTAINER_BRANCH, runtime.MIRROR_BRANCH)
        for branch in existing:
            with self.subTest(branch=branch), patch('backend.public_demo.create_public_demo_app', return_value=sentinel) as factory:
                self.assertIs(runtime.create_vercel_app(values(branch)), sentinel)
                factory.assert_called_once_with(enable_original_snapshot=True)
        for branch in ('other', *BRANCHES):
            configured = values(branch)
            configured['VERCEL_ENV'] = 'production'
            with self.subTest(branch=branch), patch('backend.public_demo.create_public_demo_app', return_value=sentinel) as factory:
                self.assertIs(runtime.create_vercel_app(configured), sentinel)
                factory.assert_called_once_with(enable_original_snapshot=branch == 'main')

    def test_other_environments_cannot_enable_review_preview(self):
        for environment in (None, '', 'development', 'Preview'):
            configured = values(BRANCHES[0])
            configured['VERCEL_ENV'] = environment
            with self.subTest(environment=environment), no_database_or_network(), TestClient(runtime.create_vercel_app(configured)) as client:
                self.assertEqual(client.get('/api/health').status_code, 503)

    def test_fresh_entrypoint_never_reads_database_or_imports_writable_adapter(self):
        code = r'''
import builtins, os, sys, warnings
warnings.filterwarnings('ignore', message='Using `httpx` with `starlette.testclient` is deprecated.*')
from unittest.mock import patch
from fastapi.testclient import TestClient
class Environment(dict):
    def get(self, key, *default):
        if key == 'DATABASE_URL': raise RuntimeError('Database configuration read')
        return super().get(key, *default)
    def __getitem__(self, key):
        if key == 'DATABASE_URL': raise RuntimeError('Database configuration read')
        return super().__getitem__(key)
os.environ = Environment(os.environ, VERCEL_ENV='preview', VERCEL_GIT_COMMIT_REF=sys.argv[1],
                        VERCEL_PROJECT_PRODUCTION_URL=sys.argv[2], DATABASE_URL='UNREADABLE_FIXTURE')
original_import = builtins.__import__
def guarded_import(name, *args, **kwargs):
    if any(p in name.split('.') for p in ('vercel_preview', 'postgres_store', 'psycopg', 'psycopg_binary')):
        raise RuntimeError('Writable adapter or driver import')
    return original_import(name, *args, **kwargs)
def require(ok, message):
    if not ok: raise RuntimeError(message)
with patch('sqlite3.connect', side_effect=RuntimeError('SQLite')), patch('socket.socket.connect', side_effect=RuntimeError('Network')), patch('socket.create_connection', side_effect=RuntimeError('Network')), patch('builtins.__import__', side_effect=guarded_import):
    import app
    with TestClient(app.app) as client:
        valid = sys.argv[2] == 'zebra-techdocs-practicum.vercel.app'
        require(client.get('/api/health').status_code == (200 if valid else 503), 'Health mismatch')
        require(client.post('/api/analyses', json={}).status_code == (403 if valid else 503), 'Write boundary mismatch')
        require(client.get('/api/analyses/fixture').status_code == (403 if valid else 503), 'Private read mismatch')
    require(not any(name in sys.modules for name in ('backend.vercel_preview', 'backend.postgres_store', 'psycopg', 'psycopg_binary')), 'Forbidden module loaded')
'''
        optimization = ['-' + 'O' * sys.flags.optimize] if sys.flags.optimize else []
        env = {key: os.environ[key] for key in ('PATH', 'LANG', 'LC_ALL') if key in os.environ}
        env['PYTHONDONTWRITEBYTECODE'] = '1'
        for branch in BRANCHES:
            for host in (HOST, 'wrong.invalid', ''):
                with self.subTest(branch=branch, host=host):
                    result = subprocess.run([sys.executable, '-B', *optimization, '-c', code, branch, host],
                                            cwd=ROOT, env=env, capture_output=True, text=True, timeout=15)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(result.stdout + result.stderr, '')


if __name__ == '__main__':
    unittest.main(verbosity=2)
