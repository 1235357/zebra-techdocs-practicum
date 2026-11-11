"""Historical method evidence: deterministic projection and read-only routes."""
import copy
import hashlib
import importlib.util
import json
import re
from pathlib import Path
import shutil
import tempfile
import unittest
from fastapi.testclient import TestClient
from backend import vercel_runtime
from backend.app import SECURITY_HEADERS
from test_mobile_evidence_view import no_database_or_network, values

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('build_method_analysis', ROOT / 'research-platform/tools/build_method_analysis.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)

class MethodAnalysisTests(unittest.TestCase):
    def setUp(self):
        self.documents = builder.read_inputs(ROOT)

    def test_generated_outputs_are_exact_and_deterministic(self):
        builder.build(ROOT, check=True)
        self.assertEqual(builder.outputs(ROOT), builder.outputs(ROOT))
        for name, raw in builder.outputs(ROOT).items():
            self.assertEqual((ROOT / builder.OUTPUT / name).read_bytes(), raw)
            self.assertTrue(raw.endswith(b'\n'))
        output = json.loads(builder.outputs(ROOT)['method-analysis.json'])
        self.assertEqual([m['top1_matches'] for m in output['methods']], [2, 2, 3])
        self.assertEqual([[r['expected_rank_in_retained_top3'] for r in m['results']] for m in output['methods']], [[1, None, 1], [1, 1, 2], [1, 1, 1]])
        self.assertEqual(output['model_run_status'], 'NOT_RUN')
        self.assertEqual(output['device_test_status'], 'NOT_RUN')
        self.assertEqual(output['evidence_kind'], 'HISTORICAL_RETRIEVAL_RESULTS_NOT_NEW_EXECUTION')
        for path, digest in output['input_sha256'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)

    def test_responsive_heading_keeps_word_boundary_without_break(self):
        text = builder.outputs(ROOT)['method-analysis.html'].decode()
        heading = re.search(r'<h1>(.*?)</h1>', text).group(1)
        without_break = re.sub(r'<br\s*/?>', '', heading)
        self.assertEqual(' '.join(without_break.split()), 'What the evidence can tell us.')

    def test_invalid_input_leaves_both_outputs_unchanged(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for relative in builder.INPUTS:
                target = root / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / relative, target)
            out = root / builder.OUTPUT
            out.mkdir(parents=True)
            for name in ('method-analysis.html', 'method-analysis.json'):
                (out / name).write_bytes(b'PRESERVE')
            (root / builder.CONTRACT).write_text('{}')
            with self.assertRaisesRegex(ValueError, 'digest changed'): builder.build(root)
            for name in ('method-analysis.html', 'method-analysis.json'):
                self.assertEqual((out / name).read_bytes(), b'PRESERVE')

    def test_semantic_mutations_rejected(self):
        p = 'prototype/retrieval/comparison_v0.json'
        mutations = [
            lambda d: d[p]['results'].append(copy.deepcopy(d[p]['results'][0])),
            lambda d: d[p]['results'].pop(),
            lambda d: d[p]['results'][0].update(case_id='OTHER'),
            lambda d: d[p]['results'][0].update(expected_url='https://example.com/'),
            lambda d: d[p]['results'][0].update(question='Different question'),
            lambda d: d[p]['results'][0].update(top1_matches_expected=False),
            lambda d: d[p]['results'][0].update(top1_matches_expected=1),
            lambda d: d[p]['results'][0]['hits'].append(copy.deepcopy(d[p]['results'][0]['hits'][0])),
            lambda d: d[p]['results'][0]['hits'][1].update(url=d[p]['results'][0]['hits'][0]['url']),
            lambda d: d[p]['results'][0]['hits'][0].update(url='javascript:alert(1)'),
            lambda d: d[p].update(source_sha256='0' * 64),
            lambda d: d[p].update(partition='held_out'),
            lambda d: d[p].update(model_run_status='COMPLETED'),
            lambda d: d[p].update(device_test_status='COMPLETED'),
            lambda d: d[p].update(method='best_model'),
            lambda d: d[builder.CONTRACT]['cases'][0].update(real_customer_ticket=True),
        ]
        for mutation in mutations:
            with self.subTest(mutation=mutation):
                documents = copy.deepcopy(self.documents); mutation(documents)
                with self.assertRaises(ValueError): builder.summarize(documents)

    def test_symlink_paths_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'evaluation').symlink_to(ROOT / 'evaluation', target_is_directory=True)
            with self.assertRaisesRegex(ValueError, 'Symlink'): builder.read_inputs(root)
            with self.assertRaisesRegex(ValueError, 'Symlink'): builder.fixed_path(root, 'evaluation/output')

    def test_private_extra_fields_are_not_projected(self):
        documents = copy.deepcopy(self.documents)
        for doc in documents.values(): doc['private_note'] = 'PRIVATE_FIXTURE_DO_NOT_PROJECT'
        data = builder.summarize(documents); text = json.dumps(data) + builder.render(data)
        for forbidden in ('PRIVATE_FIXTURE_DO_NOT_PROJECT', 'faq-cache.json', 'fireflies', 'github.com/1235357/zebra-techdocs-practicum', '"evidence":'):
            self.assertNotIn(forbidden, text)

    def test_render_escapes_dynamic_values(self):
        data = builder.summarize(self.documents); value = '<script>alert("bad")</script>'
        data['cases'][0]['question'] = data['cases'][0]['expected_url'] = value
        data['methods'][0]['label'] = data['methods'][0]['historical_executed_at_utc'] = value
        text = builder.render(data)
        self.assertNotIn(value, text); self.assertIn('&lt;script&gt;', text); self.assertNotIn('<script', text)

    def test_truthful_boundaries_navigation_and_accessibility(self):
        text = builder.outputs(ROOT)['method-analysis.html'].decode()
        for expected in ('not 9 independent questions', 'Used for tuning.', 'NOT_RUN', 'after tuning', 'not a completed experiment', 'historical declaration', 'scope="row"', 'scope="col"', 'tabindex="0"', 'href="#analysis"', '/method-analysis/evidence.json', '/documentation-proposals/#case-index', 'href="/"'):
            self.assertIn(expected, text)
        for prohibited in ('<script', '<form', '<iframe', 'style=', 'onclick=', 'best model', '100%'):
            self.assertNotIn(prohibited, text)

    def test_fixed_routes_readonly_without_database_or_network(self):
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            for route, filename, media in (('/method-analysis/', 'method-analysis.html', 'text/html'), ('/method-analysis/evidence.json', 'method-analysis.json', 'application/json'), ('/method-analysis/style.css', 'method-analysis.css', 'text/css')):
                r = client.get(route)
                self.assertEqual(r.status_code, 200); self.assertEqual(r.content, (ROOT / builder.OUTPUT / filename).read_bytes())
                self.assertTrue(r.headers['content-type'].startswith(media))
                for header, value in SECURITY_HEADERS.items():
                    if header != 'Content-Security-Policy': self.assertEqual(r.headers[header], value)
                self.assertIn("script-src 'self'", r.headers['content-security-policy'])
                for method in ('POST', 'PUT', 'PATCH', 'DELETE'):
                    self.assertEqual(client.request(method, route, content=b'{}').status_code, 404)
            self.assertEqual(client.get('/').text.count('href="/method-analysis/"'), 1)
            self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)
            self.assertEqual(client.get('/documentation-proposals/').text.count('<article'), 7)
            self.assertEqual(client.post('/api/analyses', json={}).status_code, 403)
            for route in ('/method-analysis/faq-cache.json', '/method-analysis/comparison_v0.json', '/method-analysis/DESIGN.md', '/method-analysis/method-analysis.json', '/evaluation/pilot-case-contract.json', '/.env'):
                self.assertEqual(client.get(route).status_code, 404)

    def test_wrong_host_does_not_expose_analysis(self):
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(values(host='wrong.example', branch='main', environment='production'))) as client:
            self.assertEqual(client.get('/api/health').status_code, 503)
            self.assertEqual(client.get('/method-analysis/').status_code, 404)

if __name__ == '__main__': unittest.main()
