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
   r=c.get('/');self.assertEqual(r.status_code,200);self.assertIn('direct-reader-20261113-r2',r.text);root_csp=r.headers['content-security-policy'];self.assertIn("connect-src 'self'",root_csp);self.assertIn("img-src 'self' data: https://1235357.github.io",root_csp);self.assertIn("media-src 'self' https://1235357.github.io",root_csp);self.assertIn("frame-src 'self'",root_csp);self.assertIn("font-src 'self'",root_csp);self.assertIn("object-src 'none'",root_csp);self.assertIn("base-uri 'none'",root_csp);self.assertIn("form-action 'none'",root_csp);self.assertIn("frame-ancestors 'none'",root_csp);self.assertNotIn('unsafe-inline',root_csp);self.assertNotIn('data.js',r.text)
   for name in ['corpus-v2.json','corpus-v2-summary.json','corpus-census-summary.json','corpus-census-rows.json','live-browse-20261225.json','portal-v2.js','knowledge-universe.js','Zebra_Executive_Brief_2p.pdf','demo-poster-v100.png','live-techdocs-check-20261225.json','fonts/newsreader-normal.woff2','fonts/newsreader-italic.woff2','fonts/AtkinsonHyperlegibleNext-Variable.woff2','fonts/AtkinsonHyperlegibleNext-Italic-Variable.woff2','fonts/AtkinsonHyperlegibleMono-Variable.woff2']:
    vr=c.get('/document-reader/'+name);self.assertEqual(vr.status_code,200,name);self.assertIn("connect-src 'none'",vr.headers['content-security-policy'])
    if name=='Zebra_Executive_Brief_2p.pdf':self.assertIn("frame-ancestors 'self'",vr.headers['content-security-policy'])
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
   if p.name in {'fonts','emdk-setup9','soft-scan-trigger15','emdk-scanning11','stagenow-filemgr54','datawedge-rfid15','datawedge-intent15','datawedge-keystroke13','emdk-xamarin-sam7','stagenow-wifi511','eb-intent30','dw15-faq','dw11-result','dw14-rfid','emdk11-rs6100','dw112-workflow','dw81-licensing','emdk74-cradle','dw82-rfid','oemconfig135-power','emdk73-barcode','stagenow32-lki','dw73-suspend','emdk13-et51ce','xamarin80-uimgr','eb16-printer','oeminfo-properties','eb56-rhofile','dw15-switch-profile','stagenow522-nav','eb17-buttonbar', 'eb34-battery', 'ehs8-settings', 'dw82-gs1-intent', 'eb33-featuredemo', 'stagenow58-dsd', 'dw113-launcher', 'mx154-filemgr', 'eb56-api-runtime', 'dw62-intent-receiver', 'ehs40-settings-access','ehs40-wireless','xamarin70-scanner','rfid-xamarin-trigger','dw15-profiles-list','emdk70-dependency','stagenow56-smartprofiles'}:
    self.assertTrue(p.is_dir())
    if p.name=='fonts':
     self.assertEqual(sorted(f.name for f in p.iterdir()),['AtkinsonHyperlegibleMono-Variable.woff2','AtkinsonHyperlegibleNext-Italic-Variable.woff2','AtkinsonHyperlegibleNext-Variable.woff2','Newsreader-OFL.txt','OFL-Atkinson-Mono.txt','OFL-Atkinson-Next.txt','newsreader-italic.woff2','newsreader-normal.woff2'])
    continue
   self.assertIn(p.name,['corpus-v2.json','corpus-v2-summary.json','corpus-census-summary.json','corpus-census-rows.json','live-browse-20261225.json','Zebra_Executive_Brief_2p.pdf','demo-poster-v100.png','live-techdocs-check-20261225.json','portal-v2.js','knowledge-universe.js','favicon.svg','newsreader-normal.woff2','AtkinsonHyperlegibleNext-Variable.woff2','AtkinsonHyperlegibleMono-Variable.woff2','project-shift.html','project-shift.css','project-shift-comparison.svg','coverage-review.html','coverage-review.css','review-queue.html','review-queue.js','integrated-findings-20261130.html','integrated-findings-20261130.css','Zebra_Integrated_Findings_20261130.pdf','Zebra_Final_Findings_20261207.pdf','privacy-policy.html','prospective-harness-workbook.xlsx','prospective-harness-matrix.csv','harness-console-topology.png','harness-analytics-outcome-b.png']+['si11-original.html', 'si11-revised.html']+['eb18-ehs_kiosk.png', 'eb18-ehs_applications.png', 'eb18-original.html', 'eb18-revised.html']+['sc13-nested_bundles_labelled.png', 'sc13-setconfig_nested.jpg', 'sc13-original.html', 'sc13-revised.html','sc13-multiplugin-clean.html','sc13-multiplugin-evidence.html','sc13-wt5400-clean.html','sc13-wt5400-evidence.html']+['methods.html','index.html','engine.js','page.js','fixture.js','style.css','table-data.json','zebra-cases.csv','zebra-cases.xlsx','priority-cases.csv','priority-cases.xlsx','oeminfo-stagenow_access_mgr.png','oeminfo-oeminfo_coding.jpg']+['ehs28-060c66f2b9f26c4a.png', 'ehs28-08edc687b7afb70f.png', 'ehs28-11751a368384e8d8.png', 'ehs28-1a8b6ffaff66bcc6.png', 'ehs28-1f9352ff639a615d.png', 'ehs28-203e0dce336ba5c7.png', 'ehs28-20522257f0a14acd.png', 'ehs28-2f492bb5a783a060.png', 'ehs28-3048946e9b15dbf8.png', 'ehs28-31e36940058fab90.png', 'ehs28-3214b1d850fbee22.png', 'ehs28-36d01782afe696c5.png', 'ehs28-37f5a348b71925ba.png', 'ehs28-456caba3a2676e5a.png', 'ehs28-4a31843e12ac790a.png', 'ehs28-4aff5646c8485a17.png', 'ehs28-4e0aec49f99e94cb.png', 'ehs28-53da274acffe9cef.png', 'ehs28-5777cc69756e9f9a.png', 'ehs28-5a3ea28d08bc7606.png', 'ehs28-5a4bb2b5c270aa04.png', 'ehs28-5abf3ad0bc58b0ae.png', 'ehs28-6121303ede8c85ff.png', 'ehs28-6924306acb371722.png', 'ehs28-6bc2469b8fd95113.png', 'ehs28-71d8d2ccb1be57da.png', 'ehs28-76f9ea82d1e81725.png', 'ehs28-811824b28332a761.png', 'ehs28-83169ea8afd40ad9.png', 'ehs28-87e8416f4cc54790.png', 'ehs28-92418c84d9f8ad84.png', 'ehs28-a5b62dc4a19698a7.png', 'ehs28-aa4f7cba7ed98e7f.png', 'ehs28-af044e2f13724c9c.png', 'ehs28-afbb00a95100dc1a.png', 'ehs28-bc12f723da85ba84.png', 'ehs28-bd671a77721c3f2d.png', 'ehs28-c6a3e6f926b59ca6.png', 'ehs28-d047fd3cfc2e9cb2.png', 'ehs28-d21d6a9e761f47bf.png', 'ehs28-d47d4aa455d3f647.png', 'ehs28-dc5de4d73dc3e51f.png', 'ehs28-e5a8e21e77d86511.png', 'ehs28-ea6597af1183bb0f.png', 'ehs28-ed548c8663e4292a.png', 'ehs28-original.html', 'ehs28-revised.html', 'ehs28-style.css']);self.assertNotIn(b'dw150-notify-peripheral-versus-host',p.read_bytes())
 def test_project_shift_only_serves_fixed_public_assets(self):
  conf={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(conf)) as c:
   home=c.get('/')
   self.assertNotIn('href="/document-reader/project-shift.html"',home.text)
   for name,mime in [('project-shift.html','text/html'),('project-shift.css','text/css'),('project-shift-comparison.svg','image/svg+xml')]:
    resp=c.get('/document-reader/'+name)
    self.assertEqual(resp.status_code,200)
    self.assertTrue(resp.headers['content-type'].startswith(mime))
    self.assertEqual(resp.content,(ROOT/'frontend/document-reader'/name).read_bytes())
   self.assertEqual(c.get('/document-reader/project-shift.drawio').status_code,404)
   self.assertEqual(c.get('/document-reader/project-shift.svg').status_code,404)
   self.assertEqual(c.get('/document-reader/project-shift-comparison.drawio').status_code,404)
   self.assertEqual(c.get('/design-assets/project-shift-comparison.drawio').status_code,404)
   html=c.get('/document-reader/project-shift.html').text
   self.assertIn('<img src="project-shift-comparison.svg"',html)
   self.assertIn('50 of 50 numbered modules',html)
   self.assertIn('one repeated document family',html)
   self.assertIn('<del><code>ButtonBar1.method()</code></del> <ins><code>buttonBar1.method()</code></ins>',html)
   for n in range(1,51):
    self.assertEqual(html.count(f'https://techdocs.zebra.com/enterprise-browser/latest/api/re2x/buttonbar/buttonbar{n}/#syntax'),1)
   self.assertIn('<figcaption>',html)
   self.assertNotIn('viewer.diagrams.net',html)
   self.assertIn("img-src 'self'", c.get('/document-reader/project-shift.html').headers['content-security-policy'])
   self.assertEqual(c.get('/REVIEW_MANIFEST.json').status_code,404)
  with TestClient(create_vercel_app({})) as c:
   self.assertEqual(c.get('/document-reader/project-shift.html').status_code,404)
   self.assertEqual(c.get('/document-reader/project-shift-comparison.svg').status_code,404)
 def test_editorial_review_public_assets(self):
  conf={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  targets={'coverage-review.html':'text/html','coverage-review.css':'text/css','review-queue.html':'text/html','review-queue.js':'application/javascript'}
  with TestClient(create_vercel_app(conf)) as c:
   for name,mime in targets.items():
    resp=c.get('/document-reader/'+name)
    self.assertEqual(resp.status_code,200)
    self.assertTrue(resp.headers['content-type'].startswith(mime))
    self.assertEqual(resp.content,(ROOT/'frontend/document-reader'/name).read_bytes())
   self.assertEqual(c.get('/document-reader/review-queue.json').status_code,404)
  with TestClient(create_vercel_app({})) as c:
   for name in targets:
    self.assertEqual(c.get('/document-reader/'+name).status_code,404)
 def test_missing_base_is_rejected(self):
  with self.assertRaises(Exception):attach_public_reader({})
class OEMinfoImagesTests(unittest.TestCase):
 def test_exact_images_and_reader_only_policy(self):
  import hashlib
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name,mime,sha in [('oeminfo-stagenow_access_mgr.png','image/png','b8390e6049af3dfa6f140023395346320d7550477682a5bb86159c2b5ec80f22'),('oeminfo-oeminfo_coding.jpg','image/jpeg','17aad4c737a30686068a80ae31ce2e35e493006c839b7512b8579bdc8ea54ac4')]:
    r=c.get('/document-reader/'+name);self.assertEqual(r.status_code,200);self.assertEqual(r.headers['content-type'],mime);self.assertEqual(hashlib.sha256(r.content).hexdigest(),sha)
   self.assertIn("img-src 'self' data: https://1235357.github.io",c.get('/').headers['content-security-policy']);self.assertIn("connect-src 'self'",c.get('/').headers['content-security-policy']);self.assertIn("media-src 'self' https://1235357.github.io",c.get('/').headers['content-security-policy']);self.assertEqual(c.get('/case-review/').headers['content-security-policy'],SECURITY_HEADERS['Content-Security-Policy'])
   for path in ['/document-reader/unknown.png','/document-reader/../oeminfo-stagenow_access_mgr.png','/document-reader/oeminfo-stagenow_access_mgr.png/']:
    self.assertEqual(c.get(path).status_code,404)
 def test_images_absent_from_other_modes(self):
  with TestClient(create_vercel_app({})) as c:self.assertEqual(c.get('/document-reader/oeminfo-stagenow_access_mgr.png').status_code,404)

if __name__=='__main__':unittest.main()

class EHSCompleteTests(unittest.TestCase):
 def test_fixed_assets_policy_and_original_code(self):
  import json,hashlib,re
  D=ROOT/'frontend/document-reader';records=json.loads((ROOT/'documentation-proposals/ehs28-assets.json').read_text())
  self.assertEqual(len(records),45)
  a=(D/'ehs28-original.html').read_text();b=(D/'ehs28-revised.html').read_text()
  self.assertEqual(re.findall(r'<pre\b.*?</pre>',a,re.S),re.findall(r'<pre\b.*?</pre>',b,re.S))
  self.assertNotIn('data-edit="E1"',a);self.assertEqual(b.count('data-edit="E1"'),1)
  self.assertNotRegex(b,r'<(?:style|script|iframe|form)\b')
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ['ehs28-revised.html','ehs28-original.html']:
    r=c.get('/document-reader/'+name);self.assertEqual(r.status_code,200)
    policy=r.headers['content-security-policy'];self.assertIn("img-src 'self'",policy);self.assertIn("connect-src 'none'",policy);self.assertNotIn('unsafe-inline',policy)
   self.assertEqual(c.get('/document-reader/ehs28-style.css').status_code,200)
   for x in records:
    r=c.get('/document-reader/ehs28-'+Path(x['path']).name);self.assertEqual(r.status_code,200);self.assertEqual(hashlib.sha256(r.content).hexdigest(),x['sha256'])
   self.assertEqual(c.get('/document-reader/ehs28-unknown.png').status_code,404)

class SetConfigCompleteTests(unittest.TestCase):
 def test_full_code_images_and_policies(self):
  import json,re,hashlib
  D=ROOT/'frontend/document-reader';a=(D/'sc13-original.html').read_text();b=(D/'sc13-revised.html').read_text()
  self.assertEqual(re.findall(r'<pre\b.*?</pre>',a,re.S),re.findall(r'<pre\b.*?</pre>',b,re.S));self.assertEqual(a.count('<pre'),36)
  self.assertNotIn('data-edit="S1"',a);self.assertEqual(b.count('data-edit="S1"'),1);self.assertNotIn('[Truncated]',b);self.assertLess(len(b.encode()),256*1024)
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ['sc13-original.html','sc13-revised.html']:
    r=c.get('/document-reader/'+name);self.assertEqual(r.status_code,200);self.assertIn("img-src 'self'",r.headers['content-security-policy']);self.assertIn("connect-src 'none'",r.headers['content-security-policy'])
   for x in json.loads((ROOT/'documentation-proposals/sc13-assets.json').read_text()):
    r=c.get('/document-reader/sc13-'+x['filename']);self.assertEqual(r.status_code,200);self.assertEqual(hashlib.sha256(r.content).hexdigest(),x['sha256'])

class EB18CompleteTests(unittest.TestCase):
 def test_body_scope_fixed_routes_images_and_policy(self):
  import json,re,hashlib
  D=ROOT/'frontend/document-reader';a=(D/'eb18-original.html').read_text();b=(D/'eb18-revised.html').read_text()
  self.assertNotIn('data-edit="B1"',a);self.assertEqual(b.count('data-edit="B1"'),1)
  for phrase in ['Android 5.x','Android 4.4','factory reset','every subsequent restart']:
   self.assertIn(phrase,a);self.assertIn(phrase,b)
  self.assertNotRegex(b,r'<(?:script|style|iframe|form)\b');self.assertEqual(a.count('<img'),2)
  source_a=a[a.index('<h2 id="overview"'):];source_b=b[b.index('<h2 id="overview"'):]
  source_b=re.sub(r'\n<aside class="revision-note" data-edit="B1">.*?</aside>','',source_b,flags=re.S)
  self.assertEqual(source_a,source_b)
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ['eb18-original.html','eb18-revised.html']:
    r=c.get('/document-reader/'+name);self.assertEqual(r.status_code,200);self.assertIn("img-src 'self'",r.headers['content-security-policy']);self.assertIn("connect-src 'none'",r.headers['content-security-policy'])
   for x in json.loads((ROOT/'documentation-proposals/eb18-assets.json').read_text()):
    r=c.get('/document-reader/eb18-'+x['name']);self.assertEqual(r.status_code,200);self.assertEqual(hashlib.sha256(r.content).hexdigest(),x['sha256'])
   self.assertEqual(c.get('/document-reader/eb18-unknown.png').status_code,404)


class KeystrokeStartup13Tests(unittest.TestCase):
 def test_setup_addition_and_captured_article_parity(self):
  from lxml import html
  folder=ROOT/'frontend/document-reader/datawedge-keystroke13'
  parse=lambda mode:html.fromstring((folder/mode).read_bytes()).xpath('//article')[0]
  marked,clean,original=[parse(mode) for mode in ('index.html','clean.html','original.html')]
  clean_p=clean.xpath('.//*[@id="startup-input-readiness"]')[0]
  note=marked.xpath('.//*[@id="startup-input-readiness"]')[0]
  self.assertIn('check two things before and after the tap',clean_p.text_content())
  self.assertEqual(note.xpath('./ins')[0].text_content(),clean_p.text_content())
  self.assertEqual(clean_p.getprevious().getprevious().get('id'),'keystrokeoutputsetup')
  self.assertIn('does not establish why',note.getnext().text_content())
  from lxml import etree
  def body_without_edit(doc):
   for n in doc.xpath('.//*[@id="startup-input-readiness"]|.//aside[@aria-label="Revision rationale"]'):
    n.getparent().remove(n)
   return etree.tostring(doc)
  self.assertEqual(body_without_edit(marked),body_without_edit(original))
  self.assertEqual(body_without_edit(clean),body_without_edit(original))
  self.assertEqual(len(original.xpath('.//h2|.//h3|.//h4')),14)
  self.assertEqual(len(original.xpath('.//table')),3)
  self.assertEqual(len(original.xpath('.//pre')),1)
  self.assertEqual(len(original.xpath('.//img')),35)
  self.assertEqual(len(set(original.xpath('.//img/@src'))),26)
 def test_all_31_routes_are_exact_and_preserve_secure_boundary(self):
  from PIL import Image
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as client:
   folder=ROOT/'frontend/document-reader/datawedge-keystroke13'
   pfx='/document-reader/datawedge-keystroke13/'
   files=sorted(p for p in folder.rglob('*') if p.is_file())
   self.assertEqual(len(files),31)
   for path in files:
    route=pfx+path.relative_to(folder).as_posix()
    r=client.get(route)
    self.assertEqual(r.status_code,200,route);self.assertEqual(r.content,path.read_bytes())
    if path.parent.name=='assets':
     with Image.open(path) as im:
      self.assertEqual(r.headers['content-type'],{'JPEG':'image/jpeg','PNG':'image/png'}[im.format])
      im.verify()
    self.assertIn("connect-src 'none'",r.headers['content-security-policy'])
   for route in (pfx,pfx+'absent',pfx+'index.html/'):
    self.assertEqual(client.get(route).status_code,404)
   self.assertEqual(client.post(pfx+'index.html').status_code,404)
  with TestClient(create_vercel_app({})) as client:
   self.assertEqual(client.get('/document-reader/datawedge-keystroke13/index.html').status_code,404)
