from pathlib import Path
from unittest import TestCase
import re
from html.parser import HTMLParser
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
from fastapi.testclient import TestClient
ROOT=Path(__file__).resolve().parents[1]/'frontend/document-reader/ehs8-settings'

class Sections(HTMLParser):
 def __init__(self,s):
  self.nodes=[];super().__init__();self.feed(s)
 def handle_starttag(self,t,attrs): self.nodes.append((t,dict(attrs)))

class EHS8(TestCase):
 def test_only_the_declared_excerpt_additions(self):
  a,b,c=[(ROOT/i).read_text().split('<article>',1)[1].split('</article>',1)[0] for i in ('original.html','index.html','clean.html')]
  pattern=r'<p id="admin-mode-settings-scope">.*?</p>'
  self.assertEqual(re.sub(pattern+r'<aside class="note">.*?</aside>','',b,flags=re.S),a)
  self.assertEqual(re.sub(pattern,'',c,flags=re.S),a)
  self.assertLess(b.index('admin-mode-settings-scope'),b.index('See important NOTES'))
  self.assertIn('MX 11.7+',a);self.assertIn('OSx 11.5.21+',a)
  self.assertIn('does not block underlying features',a)
  self.assertEqual(a.count('excerpt-note'),2)
  for x in (a,b,c):
   self.assertNotRegex(x,r'third-party shortcut creator|low battery warning|chmod')
   self.assertFalse(any(tag in {'iframe','form','script','object'} for tag,_ in Sections(x).nodes))
   self.assertEqual(sum(tag=='img' for tag,_ in Sections(x).nodes),1)
 def test_expected_files_only(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as app:
   for p in ROOT.rglob('*'):
    if p.is_file():
     r=app.get('/document-reader/ehs8-settings/'+p.relative_to(ROOT).as_posix())
     self.assertEqual(r.status_code,200);self.assertEqual(r.content,p.read_bytes())
   self.assertEqual(app.get('/document-reader/ehs8-settings/browser-section.json').status_code,404)
