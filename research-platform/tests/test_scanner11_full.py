import re,json,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
class Scanner11FullTests(unittest.TestCase):
 def test_addition_reversible_and_original_code_preserved(self):
  o=(D/'si11-original.html').read_text();r=(D/'si11-revised.html').read_text()
  start='<h2 id="scanner_input_plugin"';ob=o[o.index(start):].removesuffix('</body></html>');rb=r[r.index(start):].removesuffix('</body></html>')
  self.assertEqual(re.sub(r'<aside class="revision-note" data-edit="P1" id="revision-p1">.*?</aside>\n','',rb,flags=re.S),ob)
  self.assertEqual(len(re.findall('<pre',ob)),5);self.assertEqual(re.findall(r'<pre.*?</pre>',ob,re.S),re.findall(r'<pre.*?</pre>',rb,re.S));self.assertNotIn('comment-p1',ob);self.assertIn('Barcode Input is enabled',rb);self.assertIn('IDLE alone',rb);self.assertIn('not a vendor-validated controller or repair',rb)
 def test_routes_csp_and_seventh_row(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for n in ['si11-original.html','si11-revised.html']:
    r=c.get('/document-reader/'+n);self.assertEqual(r.status_code,200);self.assertEqual(r.content,(D/n).read_bytes());self.assertIn("connect-src 'none'",r.headers['content-security-policy']);self.assertEqual(c.post('/document-reader/'+n).status_code,404)
   self.assertEqual(c.get('/document-reader/si11-source.html').status_code,404)
  rows=json.loads((D/'table-data.json').read_text())['rows'];r=next(x for x in rows if x[0]=='ZF-309748b7f64d03ca');self.assertIn('NOT_RUN',r[16]);self.assertEqual(r[13],'complete_official_article');self.assertIn('11.0',r[11]);self.assertIn('unverified',r[4])
