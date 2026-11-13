"""Aggregate-only dated homepage section, without exposing offline records."""
from html.parser import HTMLParser
from pathlib import Path
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import mobile_evidence as report
from backend import vercel_runtime as runtime
from backend.app import SECURITY_HEADERS
from test_mobile_evidence_view import no_database_or_network, values

ROOT = Path(__file__).resolve().parents[1]
MARKER = b'id="workflow-coverage"'


class SectionParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.elements = []
        self.comments = []
    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))
    def handle_comment(self, data):
        self.comments.append(data)


def production(**overrides):
    configured = values(branch='main', environment='production')
    configured.update(overrides)
    return runtime.create_vercel_app(configured)


class WorkflowCoverageTests(unittest.TestCase):
    def test_fixed_section_has_no_data_transport_or_active_content(self):
        parser = SectionParser()
        text = report.WORKFLOW_COVERAGE.decode('ascii')
        parser.feed(text)
        self.assertFalse(parser.comments)
        self.assertTrue(parser.elements)
        for tag, attrs in parser.elements:
            self.assertIn(tag, {'section', 'div', 'h2', 'p'})
            self.assertTrue(set(attrs) <= {'class', 'id', 'aria-labelledby'})
        self.assertEqual(parser.elements[0], ('section', {
            'class': 'tour-bar', 'id': 'workflow-coverage',
            'aria-labelledby': 'workflow-coverage-title'}))
        self.assertEqual(text.count('id="workflow-coverage-title"'), 1)
        self.assertNotRegex(text, r'https?://|file:|[A-Za-z]:\\|/workspace/|[0-9a-f]{40,}|ZF-[0-9a-f]+')

    def test_counts_are_dated_pending_subsets_not_completion(self):
        text = report.WORKFLOW_COVERAGE.decode()
        for required in ('10 November 2026', '2,854', '21 records', '1,394', '143 batches',
                         'up to 20 records', '0 additional completed reviews',
                         'All 2,854 records remain pending.', 'not a count of all Zebra forum',
                         'not completed review batches', 'not a live progress feed',
                         'existing case reports', 'not published through this section'):
            self.assertIn(required, text)
        self.assertNotRegex(text, r'\b100%\b|\bcomplete forum\b')

    def test_factory_defaults_do_not_expose_section(self):
        for original in (False, True):
            with self.subTest(original=original), no_database_or_network(), TestClient(
                    report.create_mobile_evidence_app(enable_original_snapshot=original)) as client:
                self.assertNotIn(MARKER, client.get('/').content)

    def test_production_main_section_once_and_readonly(self):
        with no_database_or_network(), TestClient(production()) as client:
            response = client.get('/case-review/')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.content.count(MARKER), 1)
            self.assertEqual(response.content.count(report.WORKFLOW_COVERAGE), 1)
            self.assertLess(response.content.index(report.HOME_LINK), response.content.index(MARKER))
            self.assertLess(response.content.index(MARKER), response.content.index(report.HOME_MARKER))
            for key, value in SECURITY_HEADERS.items():
                self.assertEqual(response.headers[key], value)
            self.assertEqual(client.get('/api/health').json(),
                             {'status': 'ok', 'mode': 'PUBLIC_READ_ONLY', 'persistentStorage': False})

    def test_section_removal_recovers_existing_home_exactly(self):
        with TestClient(report.create_mobile_evidence_app(enable_original_snapshot=True)) as old:
            baseline = old.get('/').content
        with no_database_or_network(), TestClient(production()) as client:
            self.assertEqual(client.get('/case-review/').content.replace(report.WORKFLOW_COVERAGE, b'', 1), baseline)

    def test_alternating_factories_do_not_leak_or_accumulate_state(self):
        with no_database_or_network(), TestClient(production()) as enabled, TestClient(
                report.create_mobile_evidence_app(enable_original_snapshot=True)) as disabled:
            for _ in range(6):
                self.assertEqual(enabled.get('/case-review/').content.count(MARKER), 1)
                self.assertNotIn(MARKER, disabled.get('/').content)
        with TestClient(report.create_mobile_evidence_app()) as later:
            self.assertNotIn(MARKER, later.get('/').content)

    def test_existing_readonly_preview_branches_never_show_section(self):
        branches = (runtime.MOBILE_EVIDENCE_BRANCH, runtime.SOURCE_CONTEXT_BRANCH,
                    *runtime.READ_ONLY_REVIEW_BRANCHES, runtime.MEETING_DEMO_BRANCH,
                    runtime.SOURCE_REVIEW_BRANCH, runtime.FORUM_MAINTAINER_BRANCH,
                    runtime.MIRROR_BRANCH)
        for branch in branches:
            with self.subTest(branch=branch), no_database_or_network(), TestClient(
                    runtime.create_vercel_app(values(branch=branch))) as client:
                self.assertNotIn(MARKER, client.get('/').content)

    def test_guarded_review_branch_remains_early_unavailable(self):
        class BranchOnly(dict):
            def get(self, key, *args):
                if key != 'VERCEL_GIT_COMMIT_REF':
                    raise AssertionError('Guard must run before other configuration reads')
                return runtime.MAIN_ROUTING_REVIEW_BRANCH
        with patch.object(report, 'create_mobile_evidence_app', side_effect=AssertionError('Factory read')), TestClient(
                runtime.create_vercel_app(BranchOnly())) as client:
            self.assertEqual(client.get('/').status_code, 503)
            self.assertNotIn(MARKER, client.get('/').content)

    def test_nonmain_production_refs_do_not_enable_section(self):
        for branch in (None, '', 'MAIN', 'main/', 'refs/heads/main', 'main-other', ' main'):
            with self.subTest(branch=branch), no_database_or_network(), TestClient(
                    production(VERCEL_GIT_COMMIT_REF=branch)) as client:
                self.assertNotIn(MARKER, client.get('/').content)

    def test_wrong_host_or_environment_does_not_enable_section(self):
        for overrides in ({'VERCEL_PROJECT_PRODUCTION_URL': 'other.invalid'},
                          {'VERCEL_PROJECT_PRODUCTION_URL': None},
                          {'VERCEL_ENV': 'development'}, {'VERCEL_ENV': 'Production'}):
            with self.subTest(overrides=overrides), no_database_or_network(), TestClient(
                    production(**overrides)) as client:
                self.assertNotIn(MARKER, client.get('/', headers={'Host': runtime.PUBLIC_HOST}).content)

    def test_fixed_reports_and_model_inputs_unchanged(self):
        with no_database_or_network(), TestClient(production()) as client:
            for route, filename, _ in report.REPORT_FILES:
                self.assertEqual(client.get(route).content,
                                 (ROOT / 'frontend/mobile-evidence' / filename).read_bytes())
            self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)

    def test_no_workflow_endpoint_or_raw_download(self):
        with no_database_or_network(), TestClient(production()) as client:
            for path in ('/workflow-coverage/', '/api/workflow-coverage', '/summary.json',
                         '/record_states.jsonl', '/batches.jsonl', '/event_index.jsonl',
                         '/input_manifest.json', '/output_manifest.json'):
                self.assertEqual(client.get(path).status_code, 404, path)
            self.assertEqual(client.post('/api/analyses', json={},
                                         headers={'Origin': 'https://' + runtime.PUBLIC_HOST}).status_code, 403)
            for method in ('POST', 'PUT', 'PATCH', 'DELETE'):
                self.assertEqual(client.request(method, '/workflow-coverage/', content=b'{}').status_code, 404)


if __name__ == '__main__':
    unittest.main()
