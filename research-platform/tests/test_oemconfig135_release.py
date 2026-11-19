import json,re,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST

D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='oemconfig135-power'
CASE='ZF-a5bafc4259ba6a5e'
FRAGMENT='payload-value-type'

class PowerReview(unittest.TestCase):
 def test_capture_and_exact_insertion(self):
  def scan(file): return (D/NAME/file).read_text()
  a=scan('original.html'); b=scan('index.html'); c=scan('clean.html')
  for s in (a,b,c):
   self.assertEqual(re.findall(r'<h[45] id="([^"]+)',s),['powerconfiguration-1','stayawake','timeout','mode-1','brightness'])
   self.assertEqual(s.count('<table>'),3)
   self.assertIn('10 percent or less',s)
   self.assertIn('not the full 13.5 schema page',s)
   self.assertNotRegex(s,r'<(?:script|iframe|form|img)\b')
  for s in (b,c):
   lo,mid=s.split('id="mode-1"',1)
   self.assertRegex(mid,r'(?s)</table>\s*<p class="proposal" id="payload-value-type"')
   self.assertIn('<code>"2"</code> for Manual',mid)
   self.assertIn('<code>"1"</code> for Automatic',mid)
   self.assertIn('Brightness field is an integer',mid)
   self.assertIn('does not confirm that OEMConfig received or applied',mid)
   removed=re.sub(r'<(p|aside)\b(?=[^>]*\bid="(?:payload-value-type|processing-is-separate|revision-evidence)")[^>]*>.*?</\1>','',s,flags=re.S)
   squash=lambda text:re.sub(r'>\s*<','><',text)
   self.assertEqual(squash(removed),squash(a))
  self.assertEqual(b.count('<ins>'),2)
  self.assertEqual(c.count('<ins>'),0)
  self.assertEqual(b.count('<del>'),0)
  self.assertIn('not establish the cause',b)

 def test_exact_routes_returns_and_read_only(self):
  env={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(env)) as client:
   for file in ('index.html','clean.html','original.html','provenance.html','review.css'):
    url='/document-reader/'+NAME+'/'+file
    r=client.get(url); self.assertEqual(r.status_code,200)
    self.assertEqual(r.content,(D/NAME/file).read_bytes())
    self.assertIn("connect-src 'none'",r.headers['content-security-policy'])
   rows=json.loads((D/'table-data.json').read_bytes())['rows']
   row=next(x for x in rows if x[0]==CASE)
   self.assertEqual(row[9],'https://'+PUBLIC_HOST+'/document-reader/'+NAME+'/index.html#'+FRAGMENT)
   self.assertEqual(client.get('/document-reader/'+NAME+'/raw.json').status_code,404)
