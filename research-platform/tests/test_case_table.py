import csv,io,json,re,unittest,zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
class CaseTableTests(unittest.TestCase):
 def test_table_and_exports_share_complete_rows(self):
  data=json.loads((D/'table-data.json').read_text());rows=data['rows'];self.assertEqual(len(rows),5);self.assertEqual(len({r[0] for r in rows}),5)
  self.assertEqual(list(csv.reader(io.StringIO((D/'zebra-cases.csv').read_text(encoding='utf-8-sig')))),[data['fields']]+rows)
  h=(D/'index.html').read_text();self.assertNotIn('id="directory"',h);self.assertNotIn('directory-toggle',h)
  self.assertIn('<main id="case-table"',h);self.assertIn('id="reader-workspace" class="workspace" hidden',h)
  for r in rows:
   self.assertIn(r[0],h);self.assertIn(r[9].removeprefix('https://zebra-techdocs-practicum.vercel.app'),h);self.assertIn(r[8],h);self.assertEqual(r[6],'Public forum')
   self.assertTrue(r[9].startswith('https://zebra-techdocs-practicum.vercel.app/#doc='))
 def test_xlsx_real_text_workbook_hyperlinks_and_no_external_connections(self):
  data=json.loads((D/'table-data.json').read_text())
  with zipfile.ZipFile(D/'zebra-cases.xlsx') as z:
   self.assertNotIn('xl/vbaProject.bin',z.namelist());self.assertFalse(any('externalLinks' in n or 'connections' in n for n in z.namelist()))
   sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'));self.assertEqual(sheet.findall('.//s:f',NS),[])
   rows=[[ ''.join(c.itertext()) for c in row.findall('s:c/s:is',NS)] for row in sheet.findall('s:sheetData/s:row',NS)]
   self.assertEqual(rows,[data['fields']]+data['rows']);self.assertEqual(len(sheet.findall('s:hyperlinks/s:hyperlink',NS)),20)
   rel=ET.fromstring(z.read('xl/worksheets/_rels/sheet1.xml.rels'))
   for r in rel:self.assertTrue(r.attrib['Target'].startswith('https://'))
 def test_live_app_download_bytes_and_scope(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ['zebra-cases.csv','zebra-cases.xlsx']:
    r=c.get('/document-reader/'+name);self.assertEqual(r.status_code,200);self.assertEqual(r.content,(D/name).read_bytes())
   self.assertEqual(c.get('/document-reader/table-data.json').status_code,404)
   self.assertEqual(c.post('/api/analyses',json={}).status_code,403)

class ExportGeneratorTests(unittest.TestCase):
 def test_formula_like_and_unicode_roundtrip_as_text(self):
  from scripts.build_case_exports import csv_bytes,xlsx_bytes
  samples=['=1+1','+1+1','-1+1','@SUM(1,1)',' \t=1+1','\r\n+1','00123','12345678901234567890','中文, "quote"\nline']
  rows=[[v] for v in samples];actual=list(csv.reader(io.StringIO(csv_bytes(['Text'],rows).decode('utf-8-sig'))))
  self.assertEqual(actual,[['Text']]+[["'"+v if i<6 else v] for i,v in enumerate(samples)])
  with zipfile.ZipFile(io.BytesIO(xlsx_bytes(['Text'],rows,url_columns=()))) as z:
   sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'));self.assertEqual(sheet.findall('.//s:f',NS),[])
   self.assertEqual([''.join(c.itertext()) for c in sheet.findall('.//s:c/s:is',NS)],['Text']+samples)
 def test_controls_unsafe_links_empty_and_determinism(self):
  from scripts.build_case_exports import csv_bytes,xlsx_bytes
  for bad in ['\x00=1','\x01@a','\x7f','\ud800','a'*32768]:
   for fn in [csv_bytes,xlsx_bytes]:
    with self.assertRaises(ValueError):fn(['Text'],[[bad]])
  for url in ['javascript:alert(1)','file:///etc/passwd','https://user:pass@example.com/','https://example.com/\nfoo']:
   with self.assertRaises(ValueError):xlsx_bytes(['URL'],[[url]],url_columns=(0,))
  self.assertEqual(xlsx_bytes(['Text'],[]),xlsx_bytes(['Text'],[]))
  self.assertEqual(list(csv.reader(io.StringIO(csv_bytes(['Text'],[]).decode('utf-8-sig')))),[['Text']])
 def test_regenerate_matches_committed_downloads(self):
  from scripts.build_case_exports import csv_bytes,xlsx_bytes
  data=json.loads((D/'table-data.json').read_text())
  self.assertEqual(csv_bytes(data['fields'],data['rows']),(D/'zebra-cases.csv').read_bytes())
  self.assertEqual(xlsx_bytes(data['fields'],data['rows']),(D/'zebra-cases.xlsx').read_bytes())
