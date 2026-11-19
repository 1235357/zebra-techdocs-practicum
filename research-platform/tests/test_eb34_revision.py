from pathlib import Path
import re
import unittest
from html.parser import HTMLParser
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST

D=Path(__file__).resolve().parents[1]/'frontend/document-reader/eb34-battery'
class Capture(HTMLParser):
 def __init__(self,source):
  self.tags=[];super().__init__();self.feed(source)
 def handle_starttag(self,tag,attrs):
  self.tags.append((tag,dict(attrs)))

class EB34Revision(unittest.TestCase):
 def test_localized_addition_keeps_source(self):
  source,marked,clean=(f.read_text() for f in (D/'original.html',D/'index.html',D/'clean.html'))
  article=lambda s:s.split('<article>',1)[1].split('</article>',1)[0]
  prefix=r'<p id="smart-battery-status-example">.*?</p>'
  self.assertEqual(re.sub(prefix+r'<aside class="note">.*?</aside>','',article(marked),flags=re.S),article(source))
  self.assertEqual(re.sub(prefix,'',article(clean),flags=re.S),article(source))
  self.assertIn('uses <code>batteryStatus()</code> and does not demonstrate',marked)
  self.assertIn('Which invocation forms',marked)
  self.assertNotIn('Which invocation forms',clean)
  for value in (source,marked,clean):
   doc=Capture(value)
   self.assertEqual(sum(tag=='pre' for tag,_ in doc.tags),3)
   self.assertEqual(sum(tag=='img' for tag,_ in doc.tags),4)
   self.assertEqual(sum(tag in ('h2','h3','h4') for tag,_ in doc.tags),67)
   self.assertFalse(any(tag in ('script','iframe','form','object') or any(k.startswith('on') for k in attrs) for tag,attrs in doc.tags))
   self.assertNotRegex(value,r'[\u3400-\u9fff]')
 def test_precise_public_routes_and_private_capture_unavailable(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for file in D.rglob('*'):
    if file.is_file():
     url='/document-reader/eb34-battery/'+file.relative_to(D).as_posix()
     r=c.get(url)
     self.assertEqual(r.status_code,200,url)
     self.assertEqual(r.content,file.read_bytes(),url)
   self.assertEqual(c.get('/document-reader/eb34-battery/browser-capture.json').status_code,404)
   self.assertEqual(c.post('/document-reader/eb34-battery/index.html',json={}).status_code,404)
