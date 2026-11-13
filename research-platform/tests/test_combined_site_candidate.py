"""Interaction checks for two fixed local candidates; not visual or device QA."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import unittest

from fastapi.testclient import TestClient
from backend import mobile_evidence as report
from backend import vercel_runtime as runtime
from backend.app import SECURITY_HEADERS
from test_mobile_evidence_view import no_database_or_network, values

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_FILES = {
    'documentation-proposals/proposals.json': '854151740a0c08691e2033d17794b985a33c4be4750b3b2d405da98d5b104334',
    'frontend/mobile-evidence/question-only.json': '5264d6bdf89f4bf61f6bae4b094061e42668e2d908abdfef16271cfb5980d4d7',
    'frontend/mobile-evidence/documentation-proposals.html': '2d3d951c87c08f48dcf50f640a1f6d316b60be9dfd7486d98e94f9954e6a758f',
    'frontend/mobile-evidence/index.html': 'b3d4eef0a80bb063a7f64fa5a068b29f6a55e8163967efc11ccf6c56fb9c9b6b',
}
COVERAGE_HASH = 'e2dfdf74446b12f8bc7318726becca2ae914f1099fdf813f93213b64f565c89f'



TC21_TRANSITION_20261111 = {'algorithm': 'sha256',
 'release': 'tc21-receiver-profile-20261111',
 'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
 'path': 'frontend/mobile-evidence/documentation-proposals.html',
 'before': '2d3d951c87c08f48dcf50f640a1f6d316b60be9dfd7486d98e94f9954e6a758f',
 'after': 'c2b0303cb904fc6159206d322d03c74a6e483642682e42bef357d2aaf6154a53',
 'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'}


def validate_tc21_transition_20261111(record):
    """Validate one immutable SHA256 transition, never a blanket exemption."""
    expected = {'algorithm': 'sha256', 'release': 'tc21-receiver-profile-20261111', 'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd', 'path': 'frontend/mobile-evidence/documentation-proposals.html', 'before': '2d3d951c87c08f48dcf50f640a1f6d316b60be9dfd7486d98e94f9954e6a758f', 'after': 'c2b0303cb904fc6159206d322d03c74a6e483642682e42bef357d2aaf6154a53', 'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'}
    if type(record) is not dict or set(record) != set(expected):
        raise ValueError("Exact TC21 transition fields required")
    if any(type(v) is not str for v in record.values()) or record != expected:
        raise ValueError("Exact TC21 transition required")
    return record["after"]

class Structure(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.elements = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))


def production():
    return runtime.create_vercel_app(values(branch='main', environment='production'))


class CombinedSiteCandidateTests(unittest.TestCase):
    def test_pinned_integrated_content_and_unchanged_coverage(self):
        effective = dict(EXPECTED_FILES)
        effective[TC21_TRANSITION_20261111["path"]] = validate_tc21_transition_20261111(TC21_TRANSITION_20261111)
        for path, expected in effective.items():
            with self.subTest(path=path):
                self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), expected)
        self.assertEqual(hashlib.sha256(report.WORKFLOW_COVERAGE).hexdigest(), COVERAGE_HASH)

    def test_home_composes_both_features_once_and_in_order(self):
        with no_database_or_network(), TestClient(production()) as client:
            home = client.get('/case-review/').content
            self.assertEqual(home.count(report.HOME_LINK), 1)
            self.assertEqual(home.count(report.WORKFLOW_COVERAGE), 1)
            self.assertEqual(home.count(b'href="/documentation-proposals/#case-index"'), 1)
            self.assertLess(home.index(report.HOME_LINK), home.index(report.WORKFLOW_COVERAGE))
            self.assertLess(home.index(report.WORKFLOW_COVERAGE), home.index(report.HOME_MARKER))
            structure = Structure(home.decode())
            ids = [a['id'] for _, a in structure.elements if 'id' in a]
            self.assertEqual(len(ids), len(set(ids)))
            self.assertEqual(sum(tag == 'h1' for tag, _ in structure.elements), 1)

    def test_factory_and_preview_keep_proposals_but_not_aggregate(self):
        for app in [report.create_mobile_evidence_app(),
                    report.create_mobile_evidence_app(enable_original_snapshot=True),
                    runtime.create_vercel_app(values(branch=runtime.MOBILE_EVIDENCE_BRANCH)),
                    runtime.create_vercel_app(values(branch=runtime.SOURCE_CONTEXT_BRANCH))]:
            with no_database_or_network(), TestClient(app) as client:
                self.assertNotIn(report.WORKFLOW_COVERAGE, client.get('/').content)
                self.assertIn(b'/documentation-proposals/#case-index', client.get('/').content)
                self.assertEqual(client.get('/documentation-proposals/').content,
                                 (ROOT / 'frontend/mobile-evidence/documentation-proposals.html').read_bytes())

    def test_existing_case_inputs_not_promoted_by_combination(self):
        with no_database_or_network(), TestClient(production()) as client:
            self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)
            questions = client.get('/mobile-evidence/question-only.json').content
            self.assertEqual(hashlib.sha256(questions).hexdigest(), EXPECTED_FILES['frontend/mobile-evidence/question-only.json'])
            self.assertEqual(len(json.loads(questions)['cases']), 2)
        proposals = json.loads((ROOT / 'documentation-proposals/proposals.json').read_text())
        self.assertEqual(proposals['counts'], {'device_runs': 0, 'model_runs': 0,
                         'software_documentation_proposals': 5, 'verified_fixes': 0})
        self.assertEqual(len(proposals['sources']), 17)
        for case in proposals['cases']:
            self.assertFalse(case['qa_admitted'])
            self.assertFalse(case['model_input'])
            self.assertFalse(case['root_cause_verified'])
            self.assertEqual(case['official_documentation_edit'], 'NOT_APPLIED')
            for field in ['model_run', 'device_run', 'reader_evaluation']:
                self.assertEqual(case[field], 'NOT_RUN')

    def test_same_site_assets_security_and_write_denial(self):
        with no_database_or_network(), TestClient(production()) as client:
            for route, filename, _ in report.REPORT_FILES:
                response = client.get(route)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.content, (ROOT / 'frontend/mobile-evidence' / filename).read_bytes())
                for key, value in SECURITY_HEADERS.items():
                    self.assertEqual(response.headers[key], value)
            self.assertEqual(client.post('/api/analyses', json={}).status_code, 403)
            for method in ['POST', 'PUT', 'PATCH', 'DELETE']:
                self.assertEqual(client.request(method, '/documentation-proposals/').status_code, 404)

    def test_combined_candidate_cannot_serve_support_or_raw_queue(self):
        paths = ['/record_states.jsonl', '/batches.jsonl', '/summary.json',
                 '/approved-aggregate.json', '/receipts/source-snapshot.json',
                 '/inputs/', '/changes.patch', '/REVIEW_MANIFEST.json',
                 '/documentation-proposals/proposals.json', '/api/workflow-coverage']
        with no_database_or_network(), TestClient(production()) as client:
            for path in paths:
                with self.subTest(path=path):
                    self.assertEqual(client.get(path).status_code, 404)

    def test_concurrent_instances_do_not_share_enabled_coverage(self):
        def sample(enabled):
            app = report.create_mobile_evidence_app(enable_workflow_coverage=enabled)
            with TestClient(app) as client:
                return [(client.get('/').content.count(report.WORKFLOW_COVERAGE),
                         client.get('/documentation-proposals/').status_code) for _ in range(3)]
        flags = [True, False] * 6
        with no_database_or_network(), ThreadPoolExecutor(max_workers=4) as pool:
            observed = list(pool.map(sample, flags))
        self.assertEqual(observed, [[(int(enabled), 200)] * 3 for enabled in flags])

    def test_manifest_is_complete_and_matches_actual_files(self):
        manifest = json.loads((ROOT / 'REVIEW_MANIFEST.json').read_text())
        files = {str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest()
                 for p in ROOT.rglob('*') if p.is_file()
                 and p.name != 'REVIEW_MANIFEST.json' and '__pycache__' not in p.parts}
        self.assertEqual(manifest, files)
