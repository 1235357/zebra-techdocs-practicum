import hashlib,json,re,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='emdk13-et51ce'; CASE='ZF-518ea39222ae3e12'
A='terminal-model-build-runtime'; B='same-edition-barcode-guide'
OLD='https://techdocs.zebra.com/emdk-for-android/6-10/api'
NEW='https://techdocs.zebra.com/emdk-for-android/13-0/guide/barcode_scanning_guide/'
ASSETS='emdk-scanning11/assets/'
DIGESTS={
 'home_screen.png':'79219899a129848da2985853cbdeb84d998e3665813caa04046c874cf6c01e34',
 'status_scanning.png':'bffbef101defd9e0e06afb3a070c69c4b771971dbe4e6c57ce685167d3ae1f66',
 'status_idle.png':'56dc13bcd8f854cd02c69c2eba6f69f9e2c4e8375c19b398c747648eca1afbd6',
}
class ET51CEReview(unittest.TestCase):
 def test_both_edits_keep_code_and_images(self):
  orig,marked,clean=[(D/NAME/n).read_text() for n in ('original.html','index.html','clean.html')]
  pre=lambda s:re.findall(r'(?s)<pre\b.*?</pre>',s)
  img=lambda s:re.findall(r'<img\b[^>]*>',s)
  for s in (marked,clean,orig):
   self.assertEqual(len(re.findall(r"<pre\b",s)),22);self.assertEqual(s.count("</pre>"),22);self.assertEqual(pre(s),pre(orig))
   self.assertEqual(len(img(s)),3); self.assertEqual(img(s),img(orig))
   self.assertNotRegex(s,r'<(?:button|script|iframe|form)\b')
   self.assertIn('id="importantprogrammingtips"',s)
  self.assertIn(f'<del><a href="{OLD}">',marked)
  self.assertNotIn(f'href="{OLD}"',clean)
  for s in (marked,clean):
   self.assertIn('The Gradle dependency does not identify the EMDK runtime installed on the device.',s)
   self.assertIn(f'id="{B}"',s)
   self.assertIn(NEW,s)
   self.assertIn(f'id="{A}"',s)
  self.assertEqual(marked.count('<ins>'),2);self.assertEqual(clean.count('<ins>'),0)
  self.assertNotIn(f'id="{A}"',orig)
 def test_allowlisted_reused_images_with_article(self):
  config={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(config)) as c:
   prefix='/document-reader/'
   for f in ('index.html','clean.html','original.html','provenance.html','review.css'):
    r=c.get(prefix+NAME+'/'+f);self.assertEqual(r.status_code,200);self.assertEqual(r.content,(D/NAME/f).read_bytes())
   for f,p in DIGESTS.items():
    self.assertEqual(c.get(prefix+NAME+'/assets/'+f).status_code,404)
    r=c.get(prefix+ASSETS+f)
    self.assertEqual(r.status_code,200);self.assertEqual(hashlib.sha256(r.content).hexdigest(),p)
    self.assertTrue(r.headers['content-type'].startswith('image/png'))
   case=next(x for x in json.loads((D/'table-data.json').read_bytes())['rows'] if x[0]==CASE)
   self.assertEqual(case[9],'https://'+PUBLIC_HOST+prefix+NAME+'/index.html#'+A)
