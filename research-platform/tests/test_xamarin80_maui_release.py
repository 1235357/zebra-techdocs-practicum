import hashlib,json,re,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='xamarin80-uimgr'
CASE='ZF-9c261a518e8eee8e'
A='device-policy-vs-field-focus'
IMAGE='assets/mx131_activity.png'
DIGEST='29d517938d564542daa23bb8907026f86caf01b9a9a5bd1da78f482f19903025'
class XamarinKeyboardReview(unittest.TestCase):
 def test_one_inline_addition_and_no_collateral_rendered_changes(self):
  states=[(D/NAME/n).read_text() for n in ('original.html','index.html','clean.html')]
  def article(s):return s.split('<article id="source-article">',1)[1].split('</article>',1)[0]
  orig,marked,clean=map(article,states)
  remove = lambda t: re.sub(fr'<p class="proposal" id="{A}">.*?</p>|<aside .*?id="focus-review-note">.*?</aside>', '', t, flags=re.S)
  self.assertEqual(remove(marked),orig)
  self.assertEqual(remove(clean),orig)
  self.assertEqual(marked.count('<ins>'),1)
  self.assertNotIn('<ins>',clean)
  self.assertNotIn('<del>',marked)
  for r in states:
   self.assertEqual(len(re.findall(r'<h[2345]\b',r)),121)
   self.assertEqual(len(re.findall(r'<table\b',r)),59)
   self.assertEqual(len(re.findall(r'<pre\b',r)),28)
   self.assertNotRegex(r,r'<(?:script|iframe|form)\b|[\u3400-\u9fff]')
   self.assertIn('<a href="#virtual-keyboard-showhide">Virtual Keyboard Show/Hide</a>',r)
   self.assertIn('Android API: 26+',r)
  self.assertIn('API level 21 or later',marked)
  self.assertIn('Dismissing an already visible keyboard is a separate action.',clean)
 def test_live_adapter_routes_image_and_case_review_link(self):
  config={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(config)) as c:
   prefix='/document-reader/'+NAME+'/'
   for f in ('index.html','clean.html','original.html','provenance.html','review.css',IMAGE):
    r=c.get(prefix+f)
    self.assertEqual(r.status_code,200)
    self.assertEqual(r.content,(D/NAME/f).read_bytes())
   self.assertEqual(hashlib.sha256(c.get(prefix+IMAGE).content).hexdigest(),DIGEST)
   row=next(r for r in json.loads((D/'table-data.json').read_bytes())['rows'] if r[0]==CASE)
   self.assertEqual(row[9],'https://'+PUBLIC_HOST+prefix+'index.html#'+A)
