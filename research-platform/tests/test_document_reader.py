import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST
from backend.document_reader import attach_public_reader
from backend.app import SECURITY_HEADERS
ROOT=Path(__file__).resolve().parents[1]
class ReaderTests(unittest.TestCase):
 def test_main_only_reader_exact_routes_and_security(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   r=c.get('/');self.assertEqual(r.status_code,200);self.assertIn('direct-reader-20261113-r2',r.text);self.assertIn("connect-src 'none'",r.headers['content-security-policy']);self.assertNotIn('data.js',r.text)
   old=c.get('/case-review/');self.assertEqual(old.status_code,200);self.assertIn('Forum maintenance agent demo',old.text);self.assertEqual(old.headers['content-security-policy'],SECURITY_HEADERS['Content-Security-Policy'])
   for name in ['engine.js','page.js','fixture.js','style.css']:
    r=c.get('/document-reader/'+name);self.assertEqual(r.status_code,200);self.assertIn("connect-src 'none'",r.headers['content-security-policy']);self.assertNotIn('dw150-notify-peripheral-versus-host',r.text)
   for p in ['/document-reader/data.json','/document-reader/data.js','/document-reader/','/document-reader/engine.js/','/case-review','/internal-review/document-excerpts/data.json']:
    self.assertEqual(c.get(p).status_code,404,p)
   self.assertEqual(len(c.get('/api/cases').json()['cases']),7);self.assertEqual(c.post('/api/analyses',json={}).status_code,403)
 def test_other_modes_do_not_expose_reader(self):
  for values in [{},{'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'other'}]:
   with TestClient(create_vercel_app(values)) as c:
    self.assertNotIn('direct-reader-20261113-r2',c.get('/').text);self.assertEqual(c.get('/document-reader/page.js').status_code,404)
 def test_old_console_absolute_resources_and_no_new_internal_payload(self):
  old=(ROOT/'frontend/index.html').read_text();self.assertNotRegex(old,r'(?:src|href)="(?![/#]|https?:)[^"]+')
  for p in (ROOT/'frontend/document-reader').iterdir():
   self.assertIn(p.name,['methods.html','index.html','engine.js','page.js','fixture.js','style.css','table-data.json','zebra-cases.csv','zebra-cases.xlsx','oeminfo-stagenow_access_mgr.png','oeminfo-oeminfo_coding.jpg']);self.assertNotIn(b'dw150-notify-peripheral-versus-host',p.read_bytes())
 def test_missing_base_is_rejected(self):
  with self.assertRaises(Exception):attach_public_reader({})
class OEMinfoImagesTests(unittest.TestCase):
 def test_exact_images_and_reader_only_policy(self):
  import hashlib
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name,mime,sha in [('oeminfo-stagenow_access_mgr.png','image/png','47d116ea923548b0e3cbe9353524a5380062a3376f2b52d9bb979dee059566dc'),('oeminfo-oeminfo_coding.jpg','image/jpeg','1a749f0e573e6a7367518437d71ce2236d51f35bb5682a8e695b387330ac9412')]:
    r=c.get('/document-reader/'+name);self.assertEqual(r.status_code,200);self.assertEqual(r.headers['content-type'],mime);self.assertEqual(hashlib.sha256(r.content).hexdigest(),sha)
   self.assertIn("img-src 'self'",c.get('/').headers['content-security-policy']);self.assertIn("connect-src 'none'",c.get('/').headers['content-security-policy']);self.assertEqual(c.get('/case-review/').headers['content-security-policy'],SECURITY_HEADERS['Content-Security-Policy'])
   for path in ['/document-reader/unknown.png','/document-reader/../oeminfo-stagenow_access_mgr.png','/document-reader/oeminfo-stagenow_access_mgr.png/']:
    self.assertEqual(c.get(path).status_code,404)
 def test_images_absent_from_other_modes(self):
  with TestClient(create_vercel_app({})) as c:self.assertEqual(c.get('/document-reader/oeminfo-stagenow_access_mgr.png').status_code,404)

if __name__=='__main__':unittest.main()
