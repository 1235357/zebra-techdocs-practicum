import copy,csv,io,json,tempfile,unittest,zipfile
from pathlib import Path
from collections import Counter
from xml.etree import ElementTree as ET
from lxml import html
from scripts.build_case_exports import reviewed_projection,csv_bytes,xlsx_bytes,priority_rows,reconcile,workbook_projection
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
S={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
def read_workbook(b):
 with zipfile.ZipFile(io.BytesIO(b)) as z:
  t=ET.fromstring(z.read('xl/worksheets/sheet1.xml')); rel={x.get('Id'):x.get('Target') for x in ET.fromstring(z.read('xl/worksheets/_rels/sheet1.xml.rels'))}
  return ([[''.join(c.itertext()) for c in r.findall('s:c/s:is',S)] for r in t.findall('s:sheetData/s:row',S)],{x.get('ref'):rel[x.get('{'+S['r']+'}id')] for x in t.findall('.//s:hyperlink',S)},len(t.findall('.//s:f',S)))
class CurrentProjectionTests(unittest.TestCase):
 def setUp(self):
  self.old=json.loads((D/'table-data.json').read_text());self.overlay=json.loads((D.parents[1]/'scripts/review-decisions.json').read_text())
 def test_canonical_matches_live_markup_and_existing_download(self):
  fields,rows=reviewed_projection(self.old,self.overlay)
  self.assertEqual((len(rows),len(fields)),(57,21))
  self.assertEqual(Counter(r['group'] for r in self.overlay['records']),{'candidate':31,'existing':14,'hold':8,'historical':3,'correction':1})
  self.assertEqual(csv_bytes(fields,rows),(D/'zebra-cases.csv').read_bytes())
  self.assertEqual(read_workbook(xlsx_bytes(fields,rows)),read_workbook((D/'zebra-cases.xlsx').read_bytes()))
  self.assertEqual(read_workbook(xlsx_bytes(fields,rows))[2],0)
  self.assertEqual(len(read_workbook(xlsx_bytes(fields,rows))[1]),228)
  cv2_by_id={c['id']:c for c in json.loads((D/'corpus-v2.json').read_text(encoding='utf-8'))['cases']}
  outcome_map={'candidate':'candidate_edit','existing':'keep_guide','hold':'needs_evidence','historical':'historical','correction':'draft_note_fix'}
  for rec in self.overlay['records']:
   c=cv2_by_id[rec['case_id']]
   self.assertEqual(c['cohort'],'historicalSO' if rec['group']=='historical' else 'core54')
   self.assertEqual(c['outcome'],outcome_map[rec['group']])
 def test_historical_priority_stays_byte_exact(self):
  chosen=priority_rows(self.old['rows']); self.assertEqual(csv_bytes(self.old['fields'],chosen),(D/'priority-cases.csv').read_bytes());self.assertEqual(xlsx_bytes(self.old['fields'],chosen),(D/'priority-cases.xlsx').read_bytes())
 def test_reject_overlay_scope_or_identity_errors(self):
  for mut in (lambda o:o['records'].pop(),lambda o:o['records'].append(o['records'][0]),lambda o:o['records'][0].update(case_id='unknown'),lambda o:o['records'][0].update(disposition='Approved'),lambda o:o['records'][0].update(group='historical',disposition='Historical reference'),lambda o:o['records'][0].update(decision=''),lambda o:o['records'][0].update(decision='Approved'),lambda o:o.update(schema='unknown')):
   with self.subTest(mut=mut):
    bad=copy.deepcopy(self.overlay);mut(bad)
    with self.assertRaises(ValueError):reviewed_projection(self.old,bad)
 def test_duplicate_source_rejected(self):
  self.old['rows'].append(self.old['rows'][0]);self.assertRaises(ValueError,reviewed_projection,self.old,self.overlay)

 def test_check_and_write_preserve_equivalent_xlsx(self):
  fields,rows=reviewed_projection(self.old,self.overlay); generated=xlsx_bytes(fields,rows); original=(D/'zebra-cases.xlsx').read_bytes()
  self.assertNotEqual(generated,original)
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'export.xlsx';p.write_bytes(original)
   self.assertEqual(reconcile(p,generated,check=True,semantic=True),'equivalent-preserved');self.assertEqual(p.read_bytes(),original)
   self.assertEqual(reconcile(p,generated,check=False,semantic=True),'equivalent-preserved');self.assertEqual(p.read_bytes(),original)
   changed=copy.deepcopy(rows);changed[0][1]='Updated feature';different=xlsx_bytes(fields,changed)
   self.assertNotEqual(workbook_projection(different),workbook_projection(original))
   with self.assertRaises(ValueError):reconcile(p,different,check=True,semantic=True)
   self.assertEqual(p.read_bytes(),original)
   self.assertEqual(reconcile(p,different,check=False,semantic=True),'written');self.assertEqual(p.read_bytes(),different)

 def test_bad_coordinates_and_workbook_mapping_reject_or_regenerate(self):
  fields,rows=reviewed_projection(self.old,self.overlay); generated=xlsx_bytes(fields,rows); original=(D/'zebra-cases.xlsx').read_bytes()
  def mutation(part,old,new):
   dst=io.BytesIO()
   with zipfile.ZipFile(io.BytesIO(original)) as src,zipfile.ZipFile(dst,'w') as out:
    for name in src.namelist():
     content=src.read(name)
     if name==part:
      self.assertIn(old,content);content=content.replace(old,new,1)
     out.writestr(name,content)
   return dst.getvalue()
  bad_inputs=[
   mutation('xl/worksheets/sheet1.xml',b'r="A1"',b'r="Z1"'),
   mutation('xl/worksheets/sheet1.xml',b'<row r="1"',b'<row r="99"'),
   mutation('xl/_rels/workbook.xml.rels',b'Target="/xl/worksheets/sheet1.xml"',b'Target="/xl/worksheets/other.xml"'),
   mutation('xl/workbook.xml',b'state="visible"',b'state="hidden"'),
   b'not an XLSX',
  ]
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'export.xlsx'
   for bad in bad_inputs:
    p.write_bytes(bad)
    with self.assertRaises(ValueError):reconcile(p,generated,check=True,semantic=True)
    self.assertEqual(p.read_bytes(),bad)
    self.assertEqual(reconcile(p,generated,check=False,semantic=True),'written')
    self.assertEqual(p.read_bytes(),generated)

 def test_overlay_is_bound_to_source_projection(self):
  damaged=copy.deepcopy(self.old);damaged['rows'][0][1]='Changed source'
  with self.assertRaisesRegex(ValueError,'source projection changed'):reviewed_projection(damaged,self.overlay)
  invalid=copy.deepcopy(self.overlay);invalid['source_commit']='unknown'
  with self.assertRaisesRegex(ValueError,'source commit identifier'):reviewed_projection(self.old,invalid)

 def test_unknown_semantic_variant_is_not_reviewed_even_if_text_matches(self):
  fields,rows=reviewed_projection(self.old,self.overlay); generated=xlsx_bytes(fields,rows)
  original=(D/'zebra-cases.xlsx').read_bytes()
  variant=io.BytesIO()
  with zipfile.ZipFile(io.BytesIO(original)) as src,zipfile.ZipFile(variant,'w') as dst:
   for name in src.namelist():dst.writestr(name,src.read(name))
   dst.writestr('unexpected.xml','<unexpected/>')
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'export.xlsx'
   p.write_bytes(variant.getvalue())
   with self.assertRaises(ValueError):reconcile(p,generated,check=True,semantic=True)
   self.assertEqual(reconcile(p,generated,check=False,semantic=True),'written')
   p.unlink()
   with self.assertRaises(zipfile.BadZipFile):reconcile(p,b'bad generation',check=False,semantic=True)
   self.assertFalse(p.exists())
