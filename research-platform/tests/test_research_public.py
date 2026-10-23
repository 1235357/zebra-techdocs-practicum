"""Local integration only; no hosted, model or hardware claim."""
from pathlib import Path
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.public_demo import create_public_demo_app
from backend.app import create_unavailable_preview_app, SECURITY_HEADERS
from backend.research_public import PublicResearch
from backend.contracts import StartupError
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST, MEETING_DEMO_BRANCH, SOURCE_REVIEW_BRANCH, RESEARCH_DEMO_BRANCH
ROOT=Path(__file__).resolve().parents[1]

class ResearchPublicTests(unittest.TestCase):
    def test_get_only_exact_schema_and_copy_identity(self):
        with TestClient(create_public_demo_app()) as client:
            catalog=client.get('/api/research/cases').json()
            self.assertEqual(catalog,{'schemaVersion':1,'mode':'PUBLIC_READ_ONLY','cases':[{'id':'WEB-DOCS-PILOT-01','title':'Can public documentation support an Android web integration decision?','requirementCount':7,'runCount':0}]})
            response=client.get('/api/research/cases/WEB-DOCS-PILOT-01');c=response.json()
            self.assertEqual(c['id'],'WEB-DOCS-PILOT-01')
            for k,v in SECURITY_HEADERS.items():self.assertEqual(response.headers[k],v)
            self.assertNotIn('publicationReceipts',c)
            for route in ['/api/research/cases/missing','/api/research/cases/'+'x'*121,'/data/research_public.json','/backend/research_contracts.py']:
                self.assertEqual(client.get(route).status_code,404)
            for method in ['post','put','patch','delete']:
                self.assertEqual(getattr(client,method)('/api/research/cases').status_code,404)
            self.assertEqual(client.post('/api/analyses').status_code,403)
            self.assertEqual(client.get('/api/analyses/x').status_code,403)
            self.assertEqual(client.get('/api/cases').status_code,200)

    def test_immutable_deep_copy(self):
        store=PublicResearch(ROOT/'data/research_public.json')
        c=store.get_case('WEB-DOCS-PILOT-01');c['runs'][0]['executionStatus']='COMPLETED'
        self.assertEqual(store.get_case(c['id'])['runs'][0]['executionStatus'],'NOT_RUN')

    def test_missing_service_unavailable(self):
        with TestClient(create_unavailable_preview_app(ROOT/'frontend')) as client:
            for route in ['/api/research/cases','/api/research/cases/WEB-DOCS-PILOT-01']:
                response=client.get(route);self.assertEqual(response.status_code,503)
                self.assertEqual(response.json()['error']['code'],'RESEARCH_UNAVAILABLE')

    def test_bad_projection_direct_raises_wrapper_unavailable_no_db_fallback(self):
        with patch('backend.research_public.load_research',side_effect=StartupError('bad fixture')):
            with self.assertRaises(StartupError):create_public_demo_app()
            configs=[{'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST}]+[{'VERCEL_ENV':'preview','VERCEL_GIT_COMMIT_REF':b} for b in [MEETING_DEMO_BRANCH,SOURCE_REVIEW_BRANCH,RESEARCH_DEMO_BRANCH]]
            with patch('backend.vercel_preview.create_vercel_preview_app',side_effect=AssertionError('private fallback')):
                for config in configs:
                    with TestClient(create_vercel_app(config)) as client:
                        self.assertEqual(client.get('/api/research/cases').status_code,503)
                        self.assertEqual(client.get('/api/health').status_code,503)

    def test_exact_research_branch_public_without_database_config(self):
        class NoDatabaseRead(dict):
            def get(self, key, *args):
                if key == 'DATABASE_URL':
                    raise AssertionError('Public branch read database configuration')
                return super().get(key, *args)
        config=NoDatabaseRead(VERCEL_ENV='preview',VERCEL_GIT_COMMIT_REF=RESEARCH_DEMO_BRANCH,DATABASE_URL='PRIVATE_SENTINEL')
        with patch('backend.vercel_preview.create_vercel_preview_app',side_effect=AssertionError('private preview')), patch('backend.store.Store.__init__',side_effect=AssertionError('SQLite')), patch('backend.postgres_store.PostgresStore.__init__',side_effect=AssertionError('Postgres')):
            with TestClient(create_vercel_app(config)) as client:
                self.assertEqual(client.get('/api/research/cases').status_code,200)
                self.assertEqual(client.get('/api/cases').json()['mode'],'PUBLIC_READ_ONLY')
                self.assertEqual(client.post('/api/analyses').status_code,403)
                self.assertEqual(client.get('/api/analyses/private').status_code,403)
                self.assertFalse(client.get('/api/health').json()['persistentStorage'])

    def test_similar_research_branch_names_do_not_gain_public_mode(self):
        for branch in [RESEARCH_DEMO_BRANCH+'-other',RESEARCH_DEMO_BRANCH.upper(),'prefix/'+RESEARCH_DEMO_BRANCH,RESEARCH_DEMO_BRANCH+'/',None]:
            with self.subTest(branch=branch), TestClient(create_vercel_app({'VERCEL_ENV':'preview','VERCEL_GIT_COMMIT_REF':branch})) as client:
                self.assertEqual(client.get('/api/research/cases').status_code,503)
                self.assertEqual(client.get('/api/cases').status_code,503)
                self.assertEqual(client.post('/api/analyses').status_code,503)

    def test_public_routes_do_not_connect_or_use_private_intake(self):
        with patch('socket.create_connection',side_effect=AssertionError('network')),patch('backend.store.Store.__init__',side_effect=AssertionError('database')):
            with TestClient(create_public_demo_app()) as client:
                self.assertEqual(client.get('/api/research/cases').status_code,200)
                c=client.get('/api/research/cases/WEB-DOCS-PILOT-01').json()
                self.assertTrue(all(not condition['documents'] for condition in c['conditions']))
                self.assertTrue(all(run['output'] is None for run in c['runs']))
                self.assertNotIn('http',c['conditions'][0]['modelInputText'])
                for route in ['/research-evidence/','/intake_manifest.json','/data/','/api/research/import']:
                    self.assertEqual(client.get(route).status_code,404)

if __name__=='__main__':unittest.main()
