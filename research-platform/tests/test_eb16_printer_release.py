from pathlib import Path
import hashlib,json,re,unittest
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='eb16-printer'; CASE='ZF-a66938f00b7d3d57'; A='select-printer-in-app'
IMAGES={'right-click_view_source.png':'df6eae9cccdc1084cc2e30ea42d8ff682feb5d25a7873a4b7f28a6aa4d72b3fd',
        'camera_source.png':'9839d4433e082971e04c7cc9431b77a05d4c50d48dcb2f7af64c8ca1eb32a4a8'}
class EB16PrinterReview(unittest.TestCase):
 def test_exact_source_context_and_bounded_added_prose(self):
  states=[(D/NAME/n).read_text() for n in ('original.html','index.html','clean.html')]
  def article(s):return s.split('<article id="source-article">',1)[1].split('</article>',1)[0]
  orig,marked,clean=map(article,states)
  remove=lambda t:re.sub(fr'<p class="proposal" id="{A}">.*?</p>|<aside id="driver-id-evidence".*?</aside>','',t,flags=re.S)
  self.assertEqual(remove(marked),orig); self.assertEqual(remove(clean),orig)
  self.assertEqual(marked.count('<ins>'),1)
  self.assertNotIn('<ins>',clean); self.assertNotIn('<del>',marked)
  for t in states:
   self.assertEqual(len(re.findall(r'<h[23]\b',t)),13)
   self.assertIn('on Enterprise Browser for Android only',t)
   self.assertEqual(len(re.findall(r'<img\b',t)),2)
   self.assertNotRegex(t,r'<(?:script|iframe|form)\b|[\u3400-\u9fff]')
  self.assertIn('It does not skip discovery or guarantee',marked)
  self.assertIn('not its Bluetooth or IP address',clean)
 def test_prod_routes_pinned_images_and_reader_row(self):
  config={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(config)) as c:
   prefix='/document-reader/'+NAME+'/'
   for f in ('index.html','clean.html','original.html','provenance.html','review.css'):
    r=c.get(prefix+f);self.assertEqual(r.status_code,200);self.assertEqual(r.content,(D/NAME/f).read_bytes())
   for f,h in IMAGES.items():
    r=c.get(prefix+'assets/'+f);self.assertEqual(r.status_code,200);self.assertEqual(hashlib.sha256(r.content).hexdigest(),h)
   r=next(r for r in json.loads((D/'table-data.json').read_bytes())['rows'] if r[0]==CASE)
   self.assertEqual(r[9],'https://'+PUBLIC_HOST+prefix+'index.html#'+A)
