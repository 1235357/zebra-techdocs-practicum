"""Integration against retained real public research projection, not new model execution."""
import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.app import create_app

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'http://127.0.0.1:8765'

class RealSeedIntegration(unittest.TestCase):
    def test_real_seed_persistence_and_readback(self):
        with tempfile.TemporaryDirectory(prefix='zebra-real-seed-') as tmp:
            db = str(Path(tmp)/'research.sqlite3')
            def app():
                return create_app(db_path=db, seed_path=str(ROOT/'data'/'seed.json'), frontend_dir=str(ROOT/'frontend'), origin=ORIGIN)
            with TestClient(app()) as client:
                cases = client.get('/api/cases').json()['cases']
                self.assertEqual(len(cases), 5)
                self.assertEqual(sum(c['recordedRunCount'] for c in cases), 2)
                detail = client.get('/api/cases/DW-SO-67463829').json()
                self.assertEqual(len(detail['runs']), 1)
                self.assertEqual(len(detail['runs'][0]['sources']), 2)
                self.assertTrue(all('/datawedge/8-2/' in s['url'] for s in detail['runs'][0]['sources']))
                payload = {'caseId':'DW-SO-67463829','idempotencyKey':'real-seed-check-20261020'}
                saved = client.post('/api/analyses', json=payload, headers={'Origin':ORIGIN})
                self.assertIn(saved.status_code, (200,201), saved.text)
                analysis = saved.json()['analysis']
                self.assertFalse(analysis['liveModelRun'])
                self.assertEqual(analysis['benchmarkStatus'], 'NOT_RUN')
                self.assertEqual(client.get('/api/analyses/'+analysis['id']).json()['analysis'], analysis)
                again = client.post('/api/analyses', json=payload, headers={'Origin':ORIGIN}).json()
                self.assertTrue(again['reused'])
                self.assertEqual(again['analysis'], analysis)
            with TestClient(app()) as restarted:
                self.assertEqual(restarted.get('/api/analyses/'+analysis['id']).json()['analysis'], analysis)
                unknown = restarted.get('/api/cases/DW-SO-76280041').json()
                self.assertEqual(len(unknown['runs']),1)
                self.assertIn('/datawedge/15-0/',unknown['runs'][0]['sources'][0]['url'])
                absent = restarted.get('/api/cases/DW-SO-69180232').json()
                self.assertEqual(absent['runs'],[])

if __name__ == '__main__':
    unittest.main()
