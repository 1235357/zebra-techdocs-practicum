import hashlib,json,re,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
N='oeminfo-properties'
A=('touch-mode-snapshot','sim-eid-provider-fields')
IDS=('ZF-5965f7a7e1cb97d0','ZF-7e32105dc98575db')
ASSETS={'oeminfo-stagenow_access_mgr.png':'b8390e6049af3dfa6f140023395346320d7550477682a5bb86159c2b5ec80f22',
        'oeminfo-oeminfo_coding.jpg':'17aad4c737a30686068a80ae31ce2e35e493006c839b7512b8579bdc8ea54ac4'}
class SharedOEMInfoBatch(unittest.TestCase):
 def test_two_reversible_insertions_and_unmodified_section_context(self):
  states=[(D/N/f).read_text() for f in ('original.html','index.html','clean.html')]
  original,marked,clean=[s.split('<article id="source-article">',1)[1].split('</article>',1)[0] for s in states]
  for s in (marked,clean):
   clean_body=s
   for a in A:
    clean_body=re.sub(rf'<p id="{a}" class="proposal">.*?</p>|<aside id="{a}-note".*?</aside>','',clean_body,flags=re.S)
   self.assertEqual(clean_body,original)
  self.assertEqual(marked.count('<ins>'),2)
  self.assertNotIn('<ins>',clean);self.assertNotIn('<del>',marked)
  for s in states:
   self.assertEqual(len(re.findall(r'<h[2345]\b',s)),45)
   self.assertEqual(len(re.findall(r'<pre\b',s)),12)
   self.assertEqual(len(re.findall(r'<img\b',s)),2)
   self.assertNotRegex(s,r'<(?:script|iframe|form)\b|[\u3400-\u9fff]')
  for a in A:
   self.assertIn('clean.html#'+a,states[1]);self.assertIn('provenance.html#'+a,states[1])
 def test_shared_article_two_separate_case_links_and_assets(self):
  cfg={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(cfg)) as c:
   for f in ('index.html','clean.html','original.html','provenance.html','review.css'):
    r=c.get('/document-reader/'+N+'/'+f)
    self.assertEqual(r.status_code,200);self.assertEqual(r.content,(D/N/f).read_bytes())
   for f,h in ASSETS.items():
    r=c.get('/document-reader/'+f)
    self.assertEqual(r.status_code,200);self.assertEqual(hashlib.sha256(r.content).hexdigest(),h)
   rows={r[0]:r for r in json.loads((D/'table-data.json').read_bytes())['rows']}
   for k,a in zip(IDS,A):self.assertEqual(rows[k][9],'https://'+PUBLIC_HOST+'/document-reader/'+N+'/index.html#'+a)
   self.assertTrue(rows['ZF-2197faef96fad785'][9].endswith('#doc=oeminfo-complete'))
