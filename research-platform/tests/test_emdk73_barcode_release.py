import json,re,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NAME='emdk73-barcode'; CASE='ZF-2dd3a3d61dccff00'
class BarcodeSampleReview(unittest.TestCase):
 def test_insertion_preserves_original_step_sequence(self):
  orig,marked,clean=((D/NAME/f).read_text() for f in ('original.html','index.html','clean.html'))
  strip=lambda s: re.sub(r'>\s*<','><',s)
  for s in (orig,marked,clean):
   self.assertEqual(re.findall(r'<h2 id="([^"]+)',s),['overview','requirements','usingsampleapp'])
   self.assertEqual(s.count('<img '),3)
   self.assertEqual(re.search(r'<ol>.*?</ol>',s,re.S)[0].count('<li>'),3)
   self.assertIn('"SSI" mode',s); self.assertIn('demonstration purposes only',s)
   self.assertIn('Barcode_data-review.png',s); self.assertNotIn('Barcode_data.jpg',s)
   self.assertNotRegex(s,r'<(?:script|form|iframe)\b')
  for s in (marked,clean):
   self.assertRegex(s,r'(?s)press the scan trigger\..*?</p>\s*<p class="proposal" id="arming-before-trigger"')
   self.assertIn('trigger type alone does not start a read',s)
   self.assertIn('while one is already pending',s)
   reverted=re.sub(r'<(p|aside)\b(?=[^>]*\bid="(?:arming-before-trigger|trigger-evidence)")[^>]*>.*?</\1>','',s,flags=re.S)
   self.assertEqual(strip(reverted),strip(orig))
  self.assertEqual(marked.count('<ins>'),1);self.assertEqual(clean.count('<ins>'),0)
  self.assertIn('does not establish a missing read',marked)

 def test_production_route_and_asset_allowlist(self):
  config={'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}
  with TestClient(create_vercel_app(config)) as c:
   for f in ('index.html','clean.html','original.html','provenance.html','review.css','assets/Barcode.jpg','assets/Barcode_scanner_list.jpg','assets/Barcode_data-review.png'):
    r=c.get('/document-reader/'+NAME+'/'+f);self.assertEqual(r.status_code,200)
    self.assertEqual(r.content,(D/NAME/f).read_bytes())
   self.assertEqual(c.get('/document-reader/'+NAME+'/assets/Barcode_data.jpg').status_code,404)
   self.assertEqual(c.get('/document-reader/'+NAME+'/source.json').status_code,404)
   data=json.loads((D/'table-data.json').read_bytes())
   r=next(x for x in data['rows'] if x[0]==CASE)
   self.assertEqual(r[9],'https://'+PUBLIC_HOST+'/document-reader/'+NAME+'/index.html#arming-before-trigger')
