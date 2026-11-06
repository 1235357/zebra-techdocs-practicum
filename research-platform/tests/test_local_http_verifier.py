"""Smoke-check acceptance must run even with Python optimization enabled."""
import json
from pathlib import Path
import subprocess
import sys
import unittest


CHECKER = Path(__file__).with_name('verify_local_http.py')
FIXTURE = r'''
import importlib.util, io, json, pathlib, sys
path = pathlib.Path(sys.argv[1]).resolve()
sys.path.insert(0, str(path.parents[1]))
spec = importlib.util.spec_from_file_location('smoke_checker', path)
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)
fault = sys.argv[2]
calls = []
generation = 0
saved = {'id': 'isolated-fixture', 'liveModelRun': fault == 'model'}
def start(database):
    global generation
    generation += 1
    calls.append(['start', generation])
    return object(), object()
def stop(server, thread):
    calls.append(['stop', generation])
def request(path, payload=None):
    calls.append(['request', generation, path, payload is not None])
    if path == '/api/health':
        return {'storage': 'wrong' if fault == 'health' else 'sqlite-local'}
    if path == '/api/cases':
        return {'cases': [None] * (4 if fault == 'cases' else 5)}
    if path == '/api/analyses':
        return {'analysis': dict(saved), 'reused': fault != 'idempotency'}
    if path == '/api/analyses/isolated-fixture':
        value = dict(saved)
        if (fault == 'readback' and generation == 1) or (fault == 'restart' and generation == 2):
            value['mismatch'] = True
        return {'analysis': value}
    raise RuntimeError('Unexpected fixture request: ' + path)
def page(url, timeout):
    calls.append(['page', generation])
    body = ('<title>Forum maintenance agent demo · Zebra research prototype</title>'
            '<div id="question-detail"></div><div id="evidence"></div>').encode('utf-8')
    mutations = {'title': '<title>', 'question': 'id="question-detail"', 'evidence': 'id="evidence"'}
    if fault in mutations:
        body = body.replace(mutations[fault].encode(), b'absent')
    return io.BytesIO(body)
checker.start, checker.stop, checker.request = start, stop, request
checker.urllib.request.urlopen = page
try:
    checker.main()
finally:
    print('FIXTURE_CALLS=' + json.dumps(calls), file=sys.stderr)
'''


class LocalHTTPVerifierTests(unittest.TestCase):
    def run_fixture(self, fault):
        optimization = ['-' + 'O' * sys.flags.optimize] if sys.flags.optimize else []
        return subprocess.run([sys.executable, '-B', *optimization, '-c', FIXTURE, str(CHECKER), fault],
                              capture_output=True, text=True, timeout=10)

    def rejected(self, fault, message):
        result = self.run_fixture(fault)
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertNotIn('"realLocalHTTP": "PASS"', result.stdout)
        self.assertIn(message, result.stderr)
        calls = json.loads(next(line.removeprefix('FIXTURE_CALLS=')
                                for line in result.stderr.splitlines() if line.startswith('FIXTURE_CALLS=')))
        self.assertEqual(sum(row[0] == 'start' for row in calls), sum(row[0] == 'stop' for row in calls))

    def test_success_observes_every_semantic_check_and_restart(self):
        result = self.run_fixture('none')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)['realLocalHTTP'], 'PASS')
        calls = json.loads(result.stderr.removeprefix('FIXTURE_CALLS='))
        self.assertEqual(calls, [
            ['start', 1], ['request', 1, '/api/health', False], ['request', 1, '/api/cases', False],
            ['request', 1, '/api/analyses', True], ['request', 1, '/api/analyses/isolated-fixture', False],
            ['request', 1, '/api/analyses', True], ['page', 1], ['stop', 1],
            ['start', 2], ['request', 2, '/api/analyses/isolated-fixture', False], ['stop', 2]])

    def test_health_mismatch_fails(self):
        self.rejected('health', 'Health storage is not sqlite-local')

    def test_case_count_mismatch_fails(self):
        self.rejected('cases', 'Expected five public seed cases')

    def test_readback_mismatch_fails(self):
        self.rejected('readback', 'Independent analysis readback differs')

    def test_model_execution_claim_fails(self):
        self.rejected('model', 'Smoke check unexpectedly claims a live model run')

    def test_idempotency_mismatch_fails(self):
        self.rejected('idempotency', 'Idempotent analysis request was not reused')

    def test_page_title_mismatch_fails(self):
        self.rejected('title', 'Demo page title differs')

    def test_missing_question_detail_fails(self):
        self.rejected('question', 'Demo question detail is missing')

    def test_missing_evidence_view_fails(self):
        self.rejected('evidence', 'Demo evidence view is missing')

    def test_restart_persistence_mismatch_fails(self):
        self.rejected('restart', 'Analysis did not persist across restart')


if __name__ == '__main__':
    unittest.main(verbosity=2)
