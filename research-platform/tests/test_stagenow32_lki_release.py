import json,re,unittest
from pathlib import Path
from html import unescape
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='stagenow32-lki'
CASE='ZF-679c2e28308240c6'
OLD='On most devices, the indicator is displayed in the Status Bar at the top of the screen.'
class LKIReview(unittest.TestCase):
 def test_exact_replacement_preserves_structure(self):
  orig,marked,clean=[(D/NAME/f).read_text() for f in ('original.html','index.html','clean.html')]
  tags=lambda s,tag:re.findall(r'<'+tag+r'\b[^>]*>',s)
  for mode in (marked,clean):
   for tag in ('h[1-6]','table','pre','img'):
    self.assertEqual(tags(mode,tag),tags(orig,tag))
   self.assertRegex(mode,r'id=["\']lki-version-scope["\']')
   self.assertNotRegex(mode,r'<(?:script|iframe|form)\b')
  self.assertEqual(unescape(orig).count(OLD),1)
  self.assertRegex(unescape(marked),r'<del[^>]*>\s*'+re.escape(OLD))
  self.assertRegex(unescape(marked),r'<ins[^>]*>[^<]*3\.3')
  self.assertNotIn(OLD,unescape(clean))
  self.assertIn('MC93 devices only',unescape(clean))
  self.assertIn('MX 9.0',unescape(clean))
 def test_public_routes_and_case_identity(self):
  config={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  prefix='/document-reader/'+NAME+'/'
  with TestClient(create_vercel_app(config)) as c:
   for f in (D/NAME).rglob('*'):
    if f.is_file():
     r=c.get(prefix+f.relative_to(D/NAME).as_posix())
     self.assertEqual(r.status_code,200);self.assertEqual(r.content,f.read_bytes())
   self.assertEqual(c.get(prefix+'source.json').status_code,404)
   case=next(x for x in json.loads((D/'table-data.json').read_bytes())['rows'] if x[0]==CASE)
   self.assertEqual(case[9],'https://'+PUBLIC_HOST+prefix+'index.html#lki-version-scope')

 def test_adjacent_virtual_keyboard_scope(self):
  mode=lambda n: (D/NAME/n).read_text()
  start='<h2 id="virtual-keyboard-showhide">'
  end='<h2 id="lki-usage-enabledisable">'
  section=lambda s:s[s.index(start):s.index(end,s.index(start))]
  old,marked,clean=[section(mode(n)) for n in ('original.html','index.html','clean.html')]
  for verb in ('Shows','Hides'):
   example=verb+' the Gear icon in the Notifications panel.'
   self.assertIn(example,old)
   self.assertIn('<del>'+example+'</del>',marked)
   self.assertNotIn(example,clean)
  for text in ('Allows the on-screen keyboard','Prevents the on-screen keyboard','does not document a way to hide or disable only the keyboard-picker icon'):
   self.assertIn(text,marked);self.assertIn(text,clean)
  for view in ('index.html','clean.html'):
   self.assertIn('id="keyboard-visibility-vs-picker"',mode(view))
   self.assertIn('provenance.html#keyboard-evidence',mode(view))
   self.assertIn('id="lki-version-scope"',mode(view))
  self.assertIn('id="keyboard-evidence"',mode('provenance.html'))
  data=json.loads((D/'table-data.json').read_bytes())['rows']
  row=next(x for x in data if x[0]=='ZF-9e956c2e5922f219')
  self.assertEqual(row[9],'https://'+PUBLIC_HOST+'/document-reader/stagenow32-lki/index.html#keyboard-visibility-vs-picker')

 def test_shared_case_header_identity_and_anchors(self):
  for filename in ('index.html','clean.html','original.html','provenance.html'):
   page=(D/NAME/filename).read_text()
   header=page.split('<header>',1)[1].split('</header>',1)[0]
   for case in ('ZF-679c2e28308240c6','ZF-9e956c2e5922f219'):
    self.assertIn(case,header)
   for target in ('index.html#keyboard-visibility-vs-picker','clean.html#keyboard-visibility-vs-picker','original.html#virtual-keyboard-showhide','provenance.html#keyboard-evidence'):
    self.assertIn('href="'+target+'"',header)
    page_name,fragment=target.split('#',1)
    self.assertEqual((D/NAME/page_name).read_text().count('id="'+fragment+'"'),1)
