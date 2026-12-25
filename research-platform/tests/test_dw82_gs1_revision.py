import re
from pathlib import Path
import unittest
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

DOC=Path(__file__).resolve().parents[1]/'frontend/document-reader/dw82-gs1-intent'
KEY='gs1-datamatrix-label-type'
class DataWedge82GS1Test(unittest.TestCase):
 def test_exact_addition_and_original_restoration(self):
  def article(f):
   return re.search(r'<article>(.*?)</article>',(DOC/f).read_text(),re.S).group(1)
  original=article('original.html'); clean=article('clean.html'); marked=article('index.html')
  for content in (clean,marked):
   self.assertLess(content.index('com.symbol.datawedge.label_type'),content.index('id="'+KEY+'"'))
   self.assertLess(content.index('id="'+KEY+'"'),content.index('com.symbol.datawedge.data_string'))
   self.assertIn('/datawedge/8-2/guide/input/barcode/#gs1datamatrix',content)
   reduced=re.sub(r'<p id="'+KEY+r'">.*?</p>(?:<aside\b.*?</aside>)?','',content,flags=re.S)
   self.assertEqual(original,reduced)
  self.assertNotIn('<del',marked); self.assertIn('<strong>Added:</strong>',marked)
 def test_scoped_no_active_markup(self):
  for p in DOC.glob('*.html'):
   s=p.read_text(); self.assertIn("default-src 'none'",s)
   self.assertNotRegex(s,r'<(?:script|iframe|form|object)\b|\son\w+=')
   self.assertNotRegex(s,r'[\u3400-\u9fff]')
  self.assertIn('Code 128, FNC1 and byte output questions remain unresolved',(DOC/'provenance.html').read_text())
 def test_candidate_and_previous_image_on_production_adapter(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ('index.html','original.html','clean.html','provenance.html','review.css'):
    r=c.get('/document-reader/dw82-gs1-intent/'+name)
    self.assertEqual((r.status_code,r.content),(200,(DOC/name).read_bytes()))
   self.assertEqual(c.get('/document-reader/ehs8-settings/assets/settings-scope.png').status_code,200)
   self.assertEqual(c.get('/document-reader/eb34-settings/assets/settings-scope.png').status_code,404)
   self.assertIn('/document-reader/dw82-gs1-intent/index.html#gs1-datamatrix-label-type',c.get('/document-reader/corpus-v2.json').text)
