"""Fixed public report routing: no database access or answer leakage into inputs."""
import builtins
from contextlib import ExitStack, contextmanager
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import mobile_evidence as report
from backend import vercel_runtime as runtime
from backend.app import SECURITY_HEADERS
from backend.contracts import StartupError
from backend.public_demo import create_public_demo_app

ROOT = Path(__file__).resolve().parents[1]
BRANCH = 'dev/mobile-evidence-view-20261106'
HOST = 'zebra-techdocs-practicum.vercel.app'
SNAPSHOT = ROOT.parent / 'research' / 'mobile-software-evidence-20261106'


class UnreadableDatabase(dict):
    def get(self, key, *default):
        if key == 'DATABASE_URL':
            raise AssertionError('DATABASE_URL was read')
        return super().get(key, *default)

    def __getitem__(self, key):
        if key == 'DATABASE_URL':
            raise AssertionError('DATABASE_URL was read')
        return super().__getitem__(key)


def values(host=HOST, branch=BRANCH, environment='preview'):
    return UnreadableDatabase(VERCEL_ENV=environment, VERCEL_GIT_COMMIT_REF=branch,
                             VERCEL_PROJECT_PRODUCTION_URL=host,
                             DATABASE_URL='FIXTURE_MUST_NOT_BE_READ')


@contextmanager
def no_database_or_network():
    original = builtins.__import__
    def guarded(name, *args, **kwargs):
        if set(name.split('.')) & {'vercel_preview', 'postgres_store', 'psycopg', 'psycopg_binary'}:
            raise AssertionError('Writable adapter or database driver imported')
        return original(name, *args, **kwargs)
    with ExitStack() as stack:
        for target in ('sqlite3.connect', 'socket.socket.connect', 'socket.create_connection'):
            stack.enter_context(patch(target, side_effect=AssertionError('Database/network I/O')))
        stack.enter_context(patch('builtins.__import__', side_effect=guarded))
        yield


class MobileEvidenceViewTests(unittest.TestCase):
    def test_exact_branch_fixed_report_health_headers_and_home_link(self):
        self.assertEqual(runtime.MOBILE_EVIDENCE_BRANCH, BRANCH)
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values())) as client:
            self.assertEqual(client.get('/api/health').json(),
                             {'status': 'ok', 'mode': 'PUBLIC_READ_ONLY', 'persistentStorage': False})
            self.assertEqual(client.get('/').text.count('href="/mobile-evidence/"'), 1)
            for route, filename, media in report.REPORT_FILES:
                result = client.get(route)
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.content, (ROOT / 'frontend/mobile-evidence' / filename).read_bytes())
                self.assertTrue(result.headers['content-type'].startswith(media))
                for key, value in SECURITY_HEADERS.items():
                    self.assertEqual(result.headers[key], value)

    def test_report_inputs_are_exact_question_only_not_answers_or_later_docs(self):
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values())) as client:
            raw = client.get('/mobile-evidence/question-only.json').content
            self.assertEqual(raw, (SNAPSHOT / 'question-only.json').read_bytes())
            content = json.loads(raw)
            self.assertEqual(len(content['cases']), 2)
            for case in content['cases']:
                self.assertEqual(set(case), {'record_id', 'question', 'source_url', 'version_facts'})
            for forbidden in (b'8.1.45', b'scanner.Enable();', b'scanner.Read();', b'reply_summary', b'finding'):
                self.assertNotIn(forbidden, raw)

    def test_existing_catalog_and_input_assets_are_unchanged(self):
        with TestClient(create_public_demo_app(enable_original_snapshot=False)) as baseline:
            paths = ['/api/cases', '/app.js', '/review-workspace.js', '/concept-demo.js']
            paths += ['/api/cases/' + row['id'] for row in baseline.get('/api/cases').json()['cases']]
            expected = {p: baseline.get(p).content for p in paths}
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values())) as client:
            for path, body in expected.items():
                self.assertEqual(client.get(path).content, body, path)
            self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)
            for case in json.loads((SNAPSHOT / 'question-only.json').read_bytes())['cases']:
                self.assertEqual(client.get('/api/cases/' + case['record_id']).status_code, 404)

    def test_all_write_methods_and_private_routes_denied(self):
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values())) as client:
            self.assertEqual(client.post('/api/analyses', json={}, headers={'Origin': 'https://' + HOST}).status_code, 403)
            self.assertEqual(client.get('/api/analyses/fixture').status_code, 403)
            for method in ('POST', 'PUT', 'PATCH', 'DELETE'):
                for route, _, _ in report.REPORT_FILES:
                    self.assertEqual(client.request(method, route, content=b'{}').status_code, 404)
            for path in ('/mobile-evidence/dataset.json', '/mobile-evidence/sources.json',
                         '/mobile-evidence/../data/seed.json', '/mobile-evidence/%2e%2e/data/seed.json',
                         '/mobile-evidence/index.html', '/original/', '/original/forum/',
                         '/local-candidate-review/', '/api/local-candidates', '/.env', '/openapi.json',
                         '/research/mobile-software-evidence-20261106/dataset.json'):
                self.assertEqual(client.get(path).status_code, 404, path)

    def test_wrong_or_missing_host_fails_before_assets_without_database(self):
        for host in (None, '', HOST.upper(), HOST + '.', 'https://' + HOST, HOST + ':443', 'other.invalid'):
            with self.subTest(host=host), no_database_or_network(), \
                    patch.object(report, '_report_assets', side_effect=AssertionError('Assets read')), \
                    TestClient(runtime.create_vercel_app(values(host))) as client:
                for path in ('/', '/api/health', '/mobile-evidence/', '/mobile-evidence/question-only.json'):
                    self.assertEqual(client.get(path, headers={'Host': HOST}).status_code, 503)
                self.assertEqual(client.post('/api/analyses', json={}).status_code, 503)

    def test_report_asset_or_seed_failures_fail_closed(self):
        for target in ('_report_assets', '_frontend_assets', 'load_seed'):
            for error in (StartupError('fixture'), OSError('fixture')):
                with self.subTest(target=target, error=type(error).__name__), no_database_or_network(), \
                        patch.object(report, target, side_effect=error), \
                        TestClient(runtime.create_vercel_app(values())) as client:
                    for path in ('/', '/api/health', '/mobile-evidence/'):
                        reply = client.get(path)
                        self.assertEqual(reply.status_code, 503)
                        self.assertEqual(reply.headers['cache-control'], 'no-store')

    def test_missing_or_duplicate_home_marker_fails_closed(self):
        for home in (b'<html></html>', report.HOME_MARKER * 2):
            with self.subTest(home=home), no_database_or_network(), \
                    patch.object(report, '_frontend_assets', return_value={'/': (home, 'text/html')}), \
                    TestClient(runtime.create_vercel_app(values())) as client:
                self.assertEqual(client.get('/api/health').status_code, 503)

    def test_only_three_bounded_regular_report_files_are_loaded(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            assets = root / 'frontend/mobile-evidence'
            assets.mkdir(parents=True)
            for _, filename, _ in report.REPORT_FILES:
                (assets / filename).write_bytes(b'fixture')
            (assets / '.env').write_bytes(b'NOT_SERVED')
            with patch.object(report, 'ROOT', root):
                self.assertEqual(set(report._report_assets()), {r for r, _, _ in report.REPORT_FILES})
                (assets / 'index.html').write_bytes(b'x' * (report.REPORT_FILE_LIMIT + 1))
                with self.assertRaises(StartupError): report._report_assets()
                (assets / 'index.html').unlink()
                (assets / 'index.html').symlink_to(assets / '.env')
                with self.assertRaises(StartupError): report._report_assets()
                (assets / 'index.html').unlink()
                os.mkfifo(assets / 'index.html')
                with self.assertRaises(StartupError): report._report_assets()

    def test_nonmain_production_and_other_review_routes_do_not_expose_report(self):
        configured = [values(branch=b) for b in runtime.READ_ONLY_REVIEW_BRANCHES]
        configured += [values(branch=b, environment='production') for b in (BRANCH, 'other')]
        with TestClient(create_public_demo_app(enable_original_snapshot=False)) as baseline:
            expected_cases = baseline.get('/api/cases').content
            expected_home = baseline.get('/').content
        for config in configured:
            with self.subTest(config=config), no_database_or_network(), \
                    patch.object(report, 'create_mobile_evidence_app', side_effect=AssertionError('Report enabled')), \
                    TestClient(runtime.create_vercel_app(config)) as client:
                self.assertEqual(client.get('/').content, expected_home)
                self.assertEqual(client.get('/api/cases').content, expected_cases)
                self.assertEqual(client.get('/mobile-evidence/').status_code, 404)

    def test_production_main_report_preserves_public_boundary(self):
        with TestClient(create_public_demo_app(enable_original_snapshot=True)) as old:
            paths = ['/api/cases', '/app.js', '/review-workspace.js', '/concept-demo.js',
                     '/original/', '/original/forum/']
            expected = {p: (old.get(p).status_code, old.get(p).content) for p in paths}
        with no_database_or_network(), TestClient(runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            self.assertEqual(client.get('/api/health').json()['mode'], 'PUBLIC_READ_ONLY')
            self.assertFalse(client.get('/api/health').json()['persistentStorage'])
            for path, expected_reply in expected.items():
                actual=client.get(path)
                self.assertEqual((actual.status_code,actual.content),expected_reply,path)
            for route, filename, media in report.REPORT_FILES:
                self.assertEqual(client.get(route).content,(ROOT/'frontend/mobile-evidence'/filename).read_bytes())
            self.assertEqual(client.post('/api/analyses',json={}).status_code,403)
            self.assertEqual(client.get('/api/analyses/fixture').status_code,403)
            for path in ['/mobile-evidence/dataset.json','/mobile-evidence/sources.json','/.env','/data/seed.json','/api/local-candidates']:
                self.assertEqual(client.get(path).status_code,404,path)

    def test_main_routing_review_branch_is_asset_free_for_all_environments(self):
        for environment in ('preview', 'production', None, ''):
            for host in (HOST, None, '', 'wrong.example'):
                with self.subTest(environment=environment,host=host), no_database_or_network(), patch.object(report, '_frontend_assets', side_effect=AssertionError('Assets opened')), patch.object(report, '_report_assets', side_effect=AssertionError('Report opened')), TestClient(runtime.create_vercel_app(values(host=host, branch=runtime.MAIN_ROUTING_REVIEW_BRANCH, environment=environment))) as client:
                    for path in ('/', '/mobile-evidence/', '/mobile-evidence/question-only.json', '/original/', '/api/cases', '/api/health'):
                        response=client.get(path)
                        self.assertEqual(response.status_code,503)
                        self.assertNotIn('TC26',response.text)
                        for key,value in SECURITY_HEADERS.items(): self.assertEqual(response.headers[key],value)
                    self.assertEqual(client.post('/api/analyses',json={}).status_code,503)

    def test_main_report_requires_exact_production_host(self):
        for host in (None, '', HOST + '.example.com', 'https://' + HOST, HOST.upper()):
            with self.subTest(host=host), no_database_or_network(), TestClient(runtime.create_vercel_app(values(host=host, branch='main', environment='production'))) as client:
                self.assertEqual(client.get('/mobile-evidence/').status_code, 404)
                self.assertEqual(client.get('/api/health').status_code, 503)
                self.assertEqual(client.post('/api/analyses', json={}).status_code, 503)

    def test_production_report_failure_never_falls_through(self):
        for target in ('_report_assets','_frontend_assets','load_seed'):
            for error in (StartupError('fixture'),OSError('fixture')):
                with no_database_or_network(), patch.object(report,target,side_effect=error), TestClient(runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
                    self.assertEqual(client.get('/api/health').status_code,503)
                    self.assertEqual(client.post('/api/analyses',json={}).status_code,503)

    def test_branch_lookalikes_retain_existing_preview_dispatch(self):
        import backend.vercel_preview as preview
        sentinel = object()
        for branch in (BRANCH + '-extra', BRANCH.upper(), 'refs/heads/' + BRANCH, None):
            config = values(branch=branch)
            with self.subTest(branch=branch), patch.object(preview, 'create_vercel_preview_app', return_value=sentinel) as factory:
                self.assertIs(runtime.create_vercel_app(config), sentinel)
                factory.assert_called_once_with(config)

    def test_fresh_entrypoint_has_no_database_read_import_or_connection(self):
        code = r'''
import builtins, os, sys, warnings
warnings.filterwarnings('ignore', message='Using `httpx` with `starlette.testclient` is deprecated.*')
from unittest.mock import patch
from fastapi.testclient import TestClient
class Env(dict):
    def get(self, key, *default):
        if key == 'DATABASE_URL': raise RuntimeError('Database read')
        return super().get(key, *default)
    def __getitem__(self, key):
        if key == 'DATABASE_URL': raise RuntimeError('Database read')
        return super().__getitem__(key)
os.environ = Env(VERCEL_ENV='preview', VERCEL_GIT_COMMIT_REF='dev/mobile-evidence-view-20261106',
                 VERCEL_PROJECT_PRODUCTION_URL=sys.argv[1])
original = builtins.__import__
def guarded(name, *args, **kwargs):
    if set(name.split('.')) & {'vercel_preview', 'postgres_store', 'psycopg', 'psycopg_binary'}:
        raise RuntimeError('Forbidden import')
    return original(name, *args, **kwargs)
with patch('sqlite3.connect', side_effect=RuntimeError('SQLite')), patch('socket.socket.connect', side_effect=RuntimeError('Network')), patch('builtins.__import__', side_effect=guarded):
    import app
    with TestClient(app.app) as client:
        expected = 200 if sys.argv[1] == 'zebra-techdocs-practicum.vercel.app' else 503
        if client.get('/mobile-evidence/').status_code != expected: raise RuntimeError('Wrong report status')
        if client.post('/api/analyses', json={}).status_code != (403 if expected == 200 else 503): raise RuntimeError('Write accepted')
print('PASS')
'''
        for host in (HOST, 'wrong.invalid'):
            result = subprocess.run([sys.executable, *(['-O'] if sys.flags.optimize else []), '-B', '-c', code, host],
                                    cwd=ROOT, capture_output=True, timeout=25)
            self.assertEqual(result.returncode, 0, result.stderr.decode())
            self.assertEqual(result.stdout.strip(), b'PASS')


if __name__ == '__main__':
    unittest.main()
