import builtins
from contextlib import ExitStack, contextmanager
import os
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import mobile_evidence as report
from backend import vercel_runtime as runtime
from backend.app import SECURITY_HEADERS
from backend.contracts import StartupError

ROOT = Path(__file__).resolve().parents[1]
BRANCH = 'dev/datawedge-source-context-20261110'
HOST = 'zebra-techdocs-practicum.vercel.app'


class UnreadableDatabase(dict):
    def get(self, key, *default):
        if key == 'DATABASE_URL':
            raise RuntimeError('DATABASE_URL')
        return super().get(key, *default)

    def __getitem__(self, key):
        if key == 'DATABASE_URL':
            raise RuntimeError('DATABASE_URL')
        return super().__getitem__(key)


def values(branch=BRANCH, host=HOST, environment='preview'):
    return UnreadableDatabase(VERCEL_ENV=environment, VERCEL_GIT_COMMIT_REF=branch,
                             VERCEL_PROJECT_PRODUCTION_URL=host,
                             DATABASE_URL='UNREADABLE_FIXTURE')


@contextmanager
def no_database_or_network():
    original = builtins.__import__
    def guarded(name, *args, **kwargs):
        if set(name.split('.')) & {'vercel_preview', 'postgres_store', 'psycopg', 'psycopg_binary'}:
            raise RuntimeError('DB_IMPORT')
        return original(name, *args, **kwargs)
    with ExitStack() as stack:
        for target in ('sqlite3.connect', 'socket.socket.connect', 'socket.create_connection'):
            stack.enter_context(patch(target, side_effect=RuntimeError('DB_NETWORK')))
        stack.enter_context(patch('builtins.__import__', side_effect=guarded))
        yield


class SourceContextPreviewTests(unittest.TestCase):
    def test_exact_branch_serves_both_reviewed_comparisons_and_fixed_assets(self):
        self.assertEqual(runtime.SOURCE_CONTEXT_BRANCH, BRANCH)
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values())) as client:
            self.assertEqual(client.get('/api/health').json(),
                             {'status': 'ok', 'mode': 'PUBLIC_READ_ONLY', 'persistentStorage': False})
            self.assertEqual(client.get('/').text.count('href="/mobile-evidence/"'), 1)
            for path, filename, media in report.REPORT_FILES:
                response = client.get(path)
                self.assertEqual(response.status_code, 200, path)
                self.assertEqual(response.content, (ROOT / 'frontend/mobile-evidence' / filename).read_bytes())
                self.assertTrue(response.headers['content-type'].startswith(media))
                for key, value in SECURITY_HEADERS.items():
                    self.assertEqual(response.headers[key], value)

    def test_persistence_and_private_routes_remain_unavailable(self):
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values())) as client:
            self.assertEqual(client.post('/api/analyses', json={}, headers={'Origin': 'https://' + HOST}).status_code, 403)
            self.assertEqual(client.get('/api/analyses/fixture').status_code, 403)
            for method in ('POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE'):
                for path, _, _ in report.REPORT_FILES:
                    self.assertEqual(client.request(method, path, content=b'{}').status_code, 404)
            for path in ('/original/', '/original/forum/', '/mobile-evidence/dataset.json',
                         '/mobile-evidence/sources.json', '/data/seed.json', '/.env',
                         '/api/local-candidates', '/local-candidate-review/', '/openapi.json',
                         '/mobile-evidence/%2e%2e/data/seed.json'):
                self.assertEqual(client.get(path).status_code, 404, path)

    def test_existing_project_host_validation_is_reused(self):
        for host in (None, '', HOST.upper(), HOST + '.', 'https://' + HOST, HOST + ':443', 'other.invalid'):
            with self.subTest(host=host), no_database_or_network(), \
                    patch.object(report, '_report_assets', side_effect=RuntimeError('ASSETS')), \
                    TestClient(runtime.create_vercel_app(values(host=host))) as client:
                for path in ('/', '/api/health', '/mobile-evidence/datawedge-comparison/', '/mobile-evidence/tc26-comparison/'):
                    self.assertEqual(client.get(path, headers={'Host': HOST, 'X-Forwarded-Host': HOST}).status_code, 503)

    def test_existing_asset_failure_behavior_is_reused(self):
        for error in (StartupError('FIXTURE'), OSError('FIXTURE')):
            with self.subTest(error=type(error).__name__), no_database_or_network(), \
                    patch.object(report, '_report_assets', side_effect=error), \
                    TestClient(runtime.create_vercel_app(values())) as client:
                self.assertEqual(client.get('/').status_code, 503)
                self.assertEqual(client.post('/api/analyses', json={}).status_code, 503)

    def test_near_match_branches_retain_existing_preview_dispatch(self):
        import backend.vercel_preview as preview
        sentinel = object()
        for branch in (BRANCH + '-extra', BRANCH.upper(), 'refs/heads/' + BRANCH, 'main', 'other', None):
            configured = values(branch=branch)
            with self.subTest(branch=branch), patch.object(preview, 'create_vercel_preview_app', return_value=sentinel) as factory:
                self.assertIs(runtime.create_vercel_app(configured), sentinel)
                factory.assert_called_once_with(configured)

    def test_production_main_and_nonmain_dispatch_remain_unchanged(self):
        sentinel = object()
        with no_database_or_network(), patch.object(report, 'create_mobile_evidence_app', return_value=sentinel) as factory:
            self.assertIs(runtime.create_vercel_app(values(branch='main', environment='production')), sentinel)
            factory.assert_called_once_with(enable_original_snapshot=True, enable_workflow_coverage=True, enable_public_reader=True)
        with no_database_or_network(), patch('backend.public_demo.create_public_demo_app', return_value=sentinel) as factory:
            self.assertIs(runtime.create_vercel_app(values(environment='production')), sentinel)
            factory.assert_called_once_with(enable_original_snapshot=False)
        for environment in (None, '', 'development', 'Preview'):
            with self.subTest(environment=environment), no_database_or_network(), TestClient(runtime.create_vercel_app(values(environment=environment))) as client:
                self.assertEqual(client.get('/mobile-evidence/datawedge-comparison/').status_code, 404)

    def test_cold_entrypoint_loads_report_without_database_configuration_or_drivers(self):
        code = r'''
import builtins, os, sys, warnings
warnings.filterwarnings('ignore', message='Using `httpx` with `starlette.testclient` is deprecated.*')
from unittest.mock import patch
from fastapi.testclient import TestClient
class Environment(dict):
    def get(self, key, *default):
        if key == 'DATABASE_URL': raise RuntimeError('DATABASE_URL')
        return super().get(key, *default)
    def __getitem__(self, key):
        if key == 'DATABASE_URL': raise RuntimeError('DATABASE_URL')
        return super().__getitem__(key)
os.environ = Environment(os.environ, VERCEL_ENV='preview', VERCEL_GIT_COMMIT_REF=sys.argv[1],
                        VERCEL_PROJECT_PRODUCTION_URL=sys.argv[2], DATABASE_URL='UNREADABLE_FIXTURE')
original = builtins.__import__
def guarded(name, *args, **kwargs):
    if set(name.split('.')) & {'vercel_preview', 'postgres_store', 'psycopg', 'psycopg_binary'}:
        raise RuntimeError('DB_IMPORT')
    return original(name, *args, **kwargs)
def require(ok, message):
    if not ok: raise RuntimeError(message)
with patch('builtins.__import__', side_effect=guarded), patch('sqlite3.connect', side_effect=RuntimeError('SQLITE')), patch('socket.socket.connect', side_effect=RuntimeError('NETWORK')), patch('socket.create_connection', side_effect=RuntimeError('NETWORK')):
    import app
    with TestClient(app.app) as client:
        valid = sys.argv[2] == 'zebra-techdocs-practicum.vercel.app'
        for path in ('/api/health', '/mobile-evidence/datawedge-comparison/', '/mobile-evidence/tc26-comparison/'):
            require(client.get(path).status_code == (200 if valid else 503), path)
        require(client.post('/api/analyses', json={}).status_code == (403 if valid else 503), 'POST')
        require(client.get('/api/analyses/fixture').status_code == (403 if valid else 503), 'PRIVATE_GET')
    require(not any(n in sys.modules for n in ('backend.vercel_preview', 'backend.postgres_store', 'psycopg', 'psycopg_binary')), 'MODULES')
'''
        optimization = ['-' + 'O' * sys.flags.optimize] if sys.flags.optimize else []
        env = {key: os.environ[key] for key in ('PATH', 'LANG', 'LC_ALL') if key in os.environ}
        env['PYTHONDONTWRITEBYTECODE'] = '1'
        for host in (HOST, '', 'other.invalid'):
            with self.subTest(host=host):
                result = subprocess.run([sys.executable, '-B', *optimization, '-c', code, BRANCH, host],
                                        cwd=ROOT, env=env, capture_output=True, text=True, timeout=15)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(result.stdout + result.stderr, '')


if __name__ == '__main__':
    unittest.main(verbosity=2)
