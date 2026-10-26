"""Selected real public records; local acceptance only, not model/device correctness."""
from copy import deepcopy
from pathlib import Path
import json
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.contracts import StartupError, canonical_json
from backend.research_contracts import load_research, hash_text
from backend.public_demo import create_observational_demo_app
from backend.vercel_runtime import create_vercel_app, OBSERVATIONAL_DEMO_BRANCH, PUBLIC_HOST
ROOT=Path(__file__).resolve().parents[1]
E=ROOT/'research-evidence/d2-20261026'

class ObservationalPreviewTests(unittest.TestCase):
    def test_exact_preview_never_reads_database_or_private_fallback(self):
        class Guard(dict):
            def get(self,key,*args):
                if key=='DATABASE_URL':raise AssertionError('Private DB read')
                return super().get(key,*args)
        values=Guard(VERCEL_ENV='preview',VERCEL_GIT_COMMIT_REF=OBSERVATIONAL_DEMO_BRANCH,VERCEL_GIT_COMMIT_SHA='a'*40,VERCEL_PROJECT_PRODUCTION_URL=PUBLIC_HOST)
        with patch('backend.vercel_preview.create_vercel_preview_app',side_effect=AssertionError('private fallback')),patch('socket.create_connection',side_effect=AssertionError('network')),patch('socket.socket.connect',side_effect=AssertionError('socket connect')),patch('sqlite3.connect',side_effect=AssertionError('SQLite connect')),patch('backend.postgres_store.PostgresStore.__init__',side_effect=AssertionError('Postgres store')),TestClient(create_vercel_app(values)) as client:
            health=client.get('/api/health').json()
            self.assertEqual(health['mode'],'PUBLIC_READ_ONLY');self.assertFalse(health['persistentStorage']);self.assertEqual(health['buildCommit'],'a'*40)
            self.assertEqual(health['projectionCanonicalSha256'],hash_text(canonical_json(load_research(E/'research_public.preview.json'))))
            self.assertEqual(client.get('/api/research/cases').json()['cases'][0]['runCount'],2)
    def test_near_miss_branches_and_nonpreview_do_not_activate(self):
        for branch in [OBSERVATIONAL_DEMO_BRANCH+'-x','prefix/'+OBSERVATIONAL_DEMO_BRANCH,OBSERVATIONAL_DEMO_BRANCH.upper(),None]:
            with self.subTest(branch=branch),patch('backend.public_demo.create_observational_demo_app',side_effect=AssertionError('activation')):
                with TestClient(create_vercel_app({'VERCEL_ENV':'preview','VERCEL_GIT_COMMIT_REF':branch})) as client:
                    self.assertEqual(client.get('/api/research/cases').status_code,503)
        for environment in ['production','development',None]:
            with self.subTest(env=environment),patch('backend.public_demo.create_observational_demo_app',side_effect=AssertionError('activation')):
                with TestClient(create_vercel_app({'VERCEL_ENV':environment,'VERCEL_GIT_COMMIT_REF':OBSERVATIONAL_DEMO_BRANCH,'VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST})) as client:
                    response=client.get('/api/research/cases')
                    if environment=='production':self.assertEqual(response.json()['cases'][0]['runCount'],0)
                    else:self.assertEqual(response.status_code,503)
    def test_exact_branch_wrong_or_missing_project_fails_closed(self):
        for host in [None, 'other.vercel.app', PUBLIC_HOST+'.evil', PUBLIC_HOST.upper()]:
            with self.subTest(host=host),patch('backend.vercel_preview.create_vercel_preview_app',side_effect=AssertionError('private fallback')),patch('backend.public_demo.create_observational_demo_app',side_effect=AssertionError('wrong project')),TestClient(create_vercel_app({'VERCEL_ENV':'preview','VERCEL_GIT_COMMIT_REF':OBSERVATIONAL_DEMO_BRANCH,'VERCEL_PROJECT_PRODUCTION_URL':host})) as client:
                self.assertEqual(client.get('/api/research/cases').status_code,503)

    def test_missing_or_invalid_artifact_fails_closed(self):
        with patch('backend.public_demo.PublicResearch',side_effect=StartupError('invalid artifact')),patch('backend.vercel_preview.create_vercel_preview_app',side_effect=AssertionError('fallback')),TestClient(create_vercel_app({'VERCEL_ENV':'preview','VERCEL_GIT_COMMIT_REF':OBSERVATIONAL_DEMO_BRANCH,'VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST})) as client:
            self.assertEqual(client.get('/api/research/cases').status_code,503)
    def test_commit_metadata_bounded_or_unknown(self):
        for value in [None,'secret-not-a-commit','a'*41,True,{}]:
            with self.subTest(value=value),TestClient(create_observational_demo_app(build_commit=value)) as client:
                self.assertIsNone(client.get('/api/health').json()['buildCommit'])
    def test_both_observations_and_readonly_surface(self):
        with TestClient(create_observational_demo_app()) as client:
            response=client.get('/api/research/cases/WEB-DOCS-PILOT-01');self.assertEqual(response.status_code,200);case=response.json()
            self.assertEqual([r['executionStatus'] for r in case['runs']],['COMPLETED','COMPLETED'])
            for run in case['runs']:
                self.assertEqual(run['isolationStatus'],'OBSERVATIONAL');self.assertEqual(run['reviewStatus'],'IN_REVIEW');self.assertEqual(run['hardwareStatus'],'NOT_RUN');self.assertIsNone(run['exactModelVersion'])
            self.assertEqual(hash_text(case['conditions'][1]['modelInputText']),'6b9ae239ac7b1b235ee1466c3cda06d3b670ae0dd27b177587c5b3486dceb201')
            self.assertEqual(hash_text(case['runs'][1]['output']['publishedText']),'46d663e0bd977ff49d7168e0959527409093690cd7eae199a89a2804980d78c2')
            self.assertIsNone(case['runs'][1]['sourceTraceId'])
            for route in ['/api/research/import','/research-evidence/d2-20261026/research_public.preview.json','/backend/research_public.py','/original-question.html']:
                self.assertEqual(client.get(route).status_code,404)
            self.assertEqual(client.post('/api/analyses',json={}).status_code,403)
            for method in ['post','put','delete','patch']:self.assertEqual(client.request(method.upper(),'/api/research/cases',json={}).status_code,404)
    def test_public_copy_changes_only_authority_and_current_next_action(self):
        old=load_research(E/'research_public.v2.candidate.json');new=load_research(E/'research_public.preview.json');copy=deepcopy(new)
        self.assertEqual(len(old['publicationReceipts']),len(new['publicationReceipts']))
        for prior,current in zip(old['publicationReceipts'],copy['publicationReceipts']):
            self.assertIn('specific owner approval',current['authorityBasis']);current['authorityBasis']=prior['authorityBasis']
        proposal=copy['cases'][0]['recommendations'][0]
        self.assertEqual(proposal['basisRunIds'],[r['id'] for r in copy['cases'][0]['runs']])
        self.assertTrue(proposal['text'].startswith('Independently review the recorded D1 and D2 claims'))
        self.assertEqual(proposal['status'],'PROPOSED')
        proposal['text']=old['cases'][0]['recommendations'][0]['text']
        proposal['basisRunIds']=old['cases'][0]['recommendations'][0]['basisRunIds']
        self.assertEqual(copy,old)
