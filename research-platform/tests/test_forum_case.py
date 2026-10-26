"""Isolated regressions, not model, forum or device execution evidence."""
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.forum_case import forum_case, FORUM_CASE_ID
from backend.public_demo import create_public_demo_app
from backend.source_review import source_review
from backend.vercel_runtime import create_vercel_app, FORUM_MAINTAINER_BRANCH

class ForumCaseTests(unittest.TestCase):
    def test_case_is_default_public_question_without_expert_output(self):
        with TestClient(create_public_demo_app()) as c:
            catalog=c.get('/api/cases').json()['cases']
            self.assertEqual(catalog[0]['id'], 'ZF-WEB-INTEGRATION')
            self.assertEqual(catalog[0]['recordedRunCount'],0)
            d=c.get('/api/cases/'+FORUM_CASE_ID).json()
            self.assertEqual(d['runs'],[])
            self.assertIsNone(d['case']['reportedContext']['androidVersion'])
            self.assertIsNone(d['case']['sourceObservedAt'])
            self.assertIn('supplied',d['case']['reportedContext']['sourceProvenance'].replace('user-provided','supplied'))
            self.assertFalse(d['sourceReview']['modelRun'])
            self.assertFalse(d['sourceReview']['deviceTested'])
            self.assertEqual(c.post('/api/analyses',json={'caseId':FORUM_CASE_ID}).status_code,403)
    def test_case_and_review_are_copy_isolated_and_hash_bound(self):
        a=forum_case();a['reportedContext']['androidVersion']='13'
        self.assertIsNone(forum_case()['reportedContext']['androidVersion'])
        self.assertIsNone(source_review(a))
        b=source_review(forum_case());b['finding']='changed'
        self.assertNotEqual(source_review(forum_case())['finding'],'changed')
    def test_exact_preview_does_not_read_database_or_call_provider(self):
        class Values(dict):
            def get(self,k,*a):
                if k in ('DATABASE_URL','DEEPSEEK_API_KEY'):raise AssertionError('secret config read')
                return super().get(k,*a)
        with patch('socket.socket.connect',side_effect=AssertionError('network')),patch('backend.vercel_preview.create_vercel_preview_app',side_effect=AssertionError('wrong preview')):
            with TestClient(create_vercel_app(Values(VERCEL_ENV='preview',VERCEL_GIT_COMMIT_REF=FORUM_MAINTAINER_BRANCH))) as c:
                self.assertEqual(c.get('/api/cases/'+FORUM_CASE_ID).status_code,200)
                self.assertFalse(c.get('/api/health').json()['persistentStorage'])
    def test_near_branch_does_not_enable_public_route(self):
        with patch('backend.vercel_preview.create_vercel_preview_app',return_value='unavailable') as fallback:
            self.assertEqual(create_vercel_app({'VERCEL_ENV':'preview','VERCEL_GIT_COMMIT_REF':FORUM_MAINTAINER_BRANCH+'-other'}),'unavailable')
            fallback.assert_called_once()
