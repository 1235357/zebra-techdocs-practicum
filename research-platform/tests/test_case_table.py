import csv,io,json,re,unittest,zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app,PUBLIC_HOST
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def current_projection():
 from scripts.build_case_exports import reviewed_projection
 fields,rows=reviewed_projection(json.loads((D/'table-data.json').read_text()),json.loads((D.parents[1]/'scripts/review-decisions.json').read_text()))
 return {'fields':fields,'rows':rows}
class CaseTableTests(unittest.TestCase):
 def test_table_and_exports_share_complete_rows(self):
  data=current_projection();rows=data['rows'];self.assertEqual(len(rows),57);self.assertEqual(len({r[0] for r in rows}),57)
  self.assertEqual(list(csv.reader(io.StringIO((D/'zebra-cases.csv').read_text(encoding='utf-8-sig')))),[data['fields']]+rows)
  h=(D/'index.html').read_text();self.assertNotIn('id="directory"',h);self.assertNotIn('directory-toggle',h)
  self.assertIn('download="zebra-case-review-20261130.csv"',h);self.assertIn('download="zebra-case-review-20261130.xlsx"',h);self.assertIn('id="findings"',h);self.assertEqual(h.split('<main id="case-table"')[1].split('</main>')[0].count('<th scope="col">'),6);self.assertNotRegex(h,r'[\u3400-\u9fff]')
  self.assertIn('<main id="case-table"',h);self.assertIn('id="reader-workspace" class="workspace" hidden',h)
  for r in rows:
   self.assertIn(r[0],h);self.assertIn(r[9].removeprefix('https://zebra-techdocs-practicum.vercel.app').replace('&','&amp;'),h);self.assertTrue(r[8].startswith('https://'));self.assertIn(r[6],('Public forum','Public forum (archived)','Historical external reference (not in formal evaluation)'))
   self.assertTrue(r[9].startswith('https://zebra-techdocs-practicum.vercel.app/#doc=') or r[9] in ['https://zebra-techdocs-practicum.vercel.app/document-reader/ehs28-revised.html#linkremoval','https://zebra-techdocs-practicum.vercel.app/document-reader/sc13-revised.html#plugin_configbundle','https://zebra-techdocs-practicum.vercel.app/document-reader/eb18-revised.html#massdeployment','https://zebra-techdocs-practicum.vercel.app/document-reader/si11-revised.html#revision-p1','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk-setup9/index.html#package-version','https://zebra-techdocs-practicum.vercel.app/document-reader/soft-scan-trigger15/index.html#resultcodes','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk-scanning11/index.html#barcode-lifecycle-reference','https://zebra-techdocs-practicum.vercel.app/document-reader/stagenow-filemgr54/index.html#target-uri','https://zebra-techdocs-practicum.vercel.app/document-reader/datawedge-rfid15/index.html#rfid-rssi-reporting','https://zebra-techdocs-practicum.vercel.app/document-reader/datawedge-intent15/index.html#broadcast-receiver-scope','https://zebra-techdocs-practicum.vercel.app/document-reader/datawedge-keystroke13/index.html#startup-input-readiness','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk-xamarin-sam7/index.html#sam-version-note','https://zebra-techdocs-practicum.vercel.app/document-reader/stagenow-wifi511/index.html#proxy-scope-verification','https://zebra-techdocs-practicum.vercel.app/document-reader/eb-intent30/index.html#datawedge-callback-example','https://zebra-techdocs-practicum.vercel.app/document-reader/dw15-faq/index.html#scanner-status-vs-decode-outcome','https://zebra-techdocs-practicum.vercel.app/document-reader/dw11-result/index.html#command-status-and-result-details','https://zebra-techdocs-practicum.vercel.app/document-reader/dw14-rfid/index.html#read-bank-vs-prefilter-bank','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk11-rs6100/index.html#rs6100-device-enumeration','https://zebra-techdocs-practicum.vercel.app/document-reader/dw112-workflow/index.html#image-capture-versus-free-form-ocr','https://zebra-techdocs-practicum.vercel.app/document-reader/dw81-licensing/index.html#license-and-build-specific-menu','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk74-cradle/index.html#callback-power-and-removal','https://zebra-techdocs-practicum.vercel.app/document-reader/dw82-rfid/index.html#configuration-versus-rfid-output','https://zebra-techdocs-practicum.vercel.app/document-reader/oemconfig135-power/index.html#payload-value-type','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk73-barcode/index.html#arming-before-trigger','https://zebra-techdocs-practicum.vercel.app/document-reader/stagenow32-lki/index.html#lki-version-scope','https://zebra-techdocs-practicum.vercel.app/document-reader/stagenow32-lki/index.html#keyboard-visibility-vs-picker','https://zebra-techdocs-practicum.vercel.app/document-reader/dw73-suspend/index.html#suspend-result-vs-status','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk13-et51ce/index.html#terminal-model-build-runtime','https://zebra-techdocs-practicum.vercel.app/document-reader/xamarin80-uimgr/index.html#device-policy-vs-field-focus','https://zebra-techdocs-practicum.vercel.app/document-reader/eb16-printer/index.html#select-printer-in-app','https://zebra-techdocs-practicum.vercel.app/document-reader/oeminfo-properties/index.html#touch-mode-snapshot','https://zebra-techdocs-practicum.vercel.app/document-reader/oeminfo-properties/index.html#sim-eid-provider-fields','https://zebra-techdocs-practicum.vercel.app/document-reader/eb56-rhofile/index.html#android-scoped-storage-paths','https://zebra-techdocs-practicum.vercel.app/document-reader/eb17-buttonbar/index.html#buttonbar1-javascript-case','https://zebra-techdocs-practicum.vercel.app/document-reader/ehs40-wireless/index.html#wireless-info-not-wifi-settings','https://zebra-techdocs-practicum.vercel.app/document-reader/xamarin70-scanner/index.html#scanner-enable-readiness','https://zebra-techdocs-practicum.vercel.app/document-reader/rfid-xamarin-trigger/index.html#trigger-mode-not-data-delivery','https://zebra-techdocs-practicum.vercel.app/document-reader/sc13-revised.html#set-config-multiple-plugin-bundles','https://zebra-techdocs-practicum.vercel.app/document-reader/sc13-revised.html#verify-decoder-settings','https://zebra-techdocs-practicum.vercel.app/document-reader/dw15-profiles-list/index.html#profiles-list-result-receiver','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk70-dependency/index.html#check-sdk-dependency-repository','https://zebra-techdocs-practicum.vercel.app/document-reader/stagenow56-smartprofiles/index.html#smart-profile-plus-error','https://zebra-techdocs-practicum.vercel.app/document-reader/emdk-scanning11/index.html#debug-vs-release-scanner-startup','https://zebra-techdocs-practicum.vercel.app/document-reader/eb34-battery/index.html#smart-battery-status-example','https://zebra-techdocs-practicum.vercel.app/document-reader/ehs8-settings/index.html#admin-mode-settings-scope','https://zebra-techdocs-practicum.vercel.app/document-reader/dw82-gs1-intent/index.html#gs1-datamatrix-label-type','https://zebra-techdocs-practicum.vercel.app/document-reader/eb33-featuredemo/index.html#enable-versus-start','https://zebra-techdocs-practicum.vercel.app/document-reader/stagenow58-dsd/index.html#dsd-xpert-step','https://zebra-techdocs-practicum.vercel.app/document-reader/dw113-launcher/index.html#launcher-active-profile','https://zebra-techdocs-practicum.vercel.app/document-reader/mx154-filemgr/index.html#sftp-workflow-edition','https://zebra-techdocs-practicum.vercel.app/document-reader/eb56-api-runtime/index.html#eb-runtime-boundary','https://zebra-techdocs-practicum.vercel.app/document-reader/dw62-intent-receiver/index.html#receiving-app-intent-filter','https://zebra-techdocs-practicum.vercel.app/document-reader/ehs40-settings-access/index.html#settings-control-scope'])
  self.assertEqual(data['fields'][:6],['Case ID','Feature / Component','Documentation Finding','Target TechDocs Page / Section','Evidence & Missing Content','Original draft TechDocs Action']);self.assertEqual(data['fields'][-2:],['Editorial disposition','Current review decision'])
  from urllib.parse import urlsplit
  historic=[r for r in rows if r[6]=='Historical external reference (not in formal evaluation)']
  official=[r for r in rows if r[6] in ('Public forum','Public forum (archived)')]
  self.assertEqual((len(historic),len(official)),(3,54))
  self.assertEqual({r[0] for r in historic},{'DW-SO-76280041','DW-SO-62862519','DW-SO-76959165'})
  self.assertTrue(all(urlsplit(r[8]).hostname=='stackoverflow.com' for r in historic))
  self.assertTrue(all(urlsplit(r[8]).hostname=='developer.zebra.com' for r in official))
  self.assertNotIn('SPR Key',h)
 def test_case_ids_are_first_cell_row_headers_in_export_order(self):
  from html import unescape
  markup=(D/'index.html').read_text().split('<tbody>',1)[1].split('</tbody>',1)[0]
  rows=re.findall(r'<tr class="(?:priority-example|archived-example)" data-review-group="[^"]+">(.*?)</tr>',markup,re.S)
  projection=current_projection()['rows']
  self.assertEqual(len(rows),57)
  for markup_row,record in zip(rows,projection,strict=True):
   row=re.fullmatch(r'<th scope="row"><a href="([^"]+)"[^>]*>([^<]+)</a>.*?</th>(.*)',markup_row,re.S)
   self.assertIsNotNone(row,record[0])
   self.assertEqual(row[2],record[0])
   self.assertEqual(unescape(row[1]),record[9].removeprefix('https://zebra-techdocs-practicum.vercel.app'))
   self.assertEqual(len(re.findall(r'<td[ >]',row[3])),5)
 def test_xlsx_real_text_workbook_hyperlinks_and_no_external_connections(self):
  data=current_projection()
  with zipfile.ZipFile(D/'zebra-cases.xlsx') as z:
   self.assertNotIn('xl/vbaProject.bin',z.namelist());self.assertFalse(any('externalLinks' in n or 'connections' in n for n in z.namelist()))
   sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'));self.assertEqual(sheet.findall('.//s:f',NS),[])
   rows=[[ ''.join(c.itertext()) for c in row.findall('s:c/s:is',NS)] for row in sheet.findall('s:sheetData/s:row',NS)]
   self.assertEqual(rows,[data['fields']]+data['rows']);self.assertEqual(len(sheet.findall('s:hyperlinks/s:hyperlink',NS)),228)
   rel=ET.fromstring(z.read('xl/worksheets/_rels/sheet1.xml.rels'))
   for r in rel:self.assertTrue(r.attrib['Target'].startswith('https://'))
 def test_priority_subset_is_generated_from_same_projection(self):
  from scripts.build_case_exports import priority_rows,csv_bytes,xlsx_bytes
  data=json.loads((D/'table-data.json').read_text())
  subset=priority_rows(data['rows'])
  self.assertEqual(len(subset),3)
  self.assertEqual((D/'priority-cases.csv').read_bytes(),csv_bytes(data['fields'],subset))
  self.assertEqual((D/'priority-cases.xlsx').read_bytes(),xlsx_bytes(data['fields'],subset))
  markup=(D/'index.html').read_text().split('<tbody>',1)[1].split('</tbody>',1)[0]
  keys=re.findall(r'<tr class="priority-example" data-review-group="candidate"><th scope="row"><a[^>]*>([^<]+)</a>',markup)
  self.assertEqual(keys,[row[0] for row in subset])
  status_index=data['fields'].index('Revision status')
  for row in data['rows']:
   prefix='Priority correction candidate | ' if row[0] in keys else 'Archived example; not a current recommendation | '
   self.assertTrue(row[status_index].startswith(prefix),row[0])
 def test_live_app_download_bytes_and_scope(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   for name in ['zebra-cases.csv','zebra-cases.xlsx','priority-cases.csv','priority-cases.xlsx']:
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
  from scripts.build_case_exports import csv_bytes,xlsx_bytes,workbook_projection
  data=current_projection()
  self.assertEqual(csv_bytes(data['fields'],data['rows']),(D/'zebra-cases.csv').read_bytes())
  self.assertEqual(workbook_projection(xlsx_bytes(data['fields'],data['rows'])),workbook_projection((D/'zebra-cases.xlsx').read_bytes()))

class ImportClosureTests(unittest.TestCase):
 def test_result_mode_note_preserves_original_examples_and_receiver(self):
  h=(D/'index.html').read_text()
  original=re.search('<template id="import-latest-original">(.*?)</template>',h,re.S).group(1)
  revised=re.search('<template id="import-latest-revised">(.*?)</template>',h,re.S).group(1)
  pres=lambda current:re.findall(r'<pre[^>]*>.*?</pre>',current,re.S)
  self.assertEqual(pres(revised),pres(original))
  self.assertEqual(len(pres(original)),4)
  self.assertEqual(revised.count('id="comment-i3"'),1)
  self.assertNotIn('data-edit="I3"',revised)
  self.assertIn('I3 explains why this revision keeps the original sender code.',revised)
  self.assertNotIn('I3 marks the proposed sender result-mode replacement',revised)
  self.assertIn('does not say whether changing this example preserves the import-specific result list',revised)
  self.assertIn('https://techdocs.zebra.com/datawedge/15-0/guide/api/resultinfo/#parameters',revised)
  self.assertIn('https://techdocs.zebra.com/datawedge/15-0/guide/api/importconfig/#examplecode',revised)
  data=json.loads((D/'table-data.json').read_text())
  row=next(r for r in data['rows'] if r[0]=='ZF-9654d98532d21b1d')
  self.assertIn('Preserve the original example and receiver',row[5])
  self.assertIn('multi-file result unverified',row[11])
  self.assertEqual(row[3],'https://techdocs.zebra.com/datawedge/15-0/guide/api/importconfig/')
  self.assertNotIn('https://techdocs.zebra.com/datawedge/latest/guide/api/importconfig/',h)
  self.assertNotIn('https://techdocs.zebra.com/datawedge/latest/guide/api/importconfig/',(D/'fixture.js').read_text())
  self.assertIn('https://techdocs.zebra.com/datawedge/15-0/guide/api/importconfig/#resultbundle',revised)
  self.assertIn('https://techdocs.zebra.com/datawedge/15-0/guide/api/importconfig/#intentbehavior',revised)
  self.assertNotIn('The proposed edit changes one value',(D/'methods.html').read_text())

 def test_notify_added_result_code_and_original_preservation(self):
  h=(D/'index.html').read_text();n=re.search(r'<template id="notify-latest-revised">(.*?)</template>',h,re.S)[1];o=re.search(r'<template id="notify-latest-original">(.*?)</template>',h,re.S)[1]
  blocks=re.findall(r'<pre\b[^>]*>.*?</pre>',n,re.S);original=re.findall(r'<pre\b[^>]*>.*?</pre>',o,re.S)
  restored=[re.sub(r'<ins class="inserted-copy" data-edit="N4">.*?</ins>','',b,flags=re.S) for b in blocks]
  self.assertEqual(restored,original);self.assertEqual(len(blocks),2)
  self.assertIn('i.putExtra("SEND_RESULT", "LAST_RESULT");',blocks[1]);self.assertIn('id="comment-n4"',n)
  self.assertIn('not a device-tested fix',n);self.assertIn('The receiver lifecycle and application-specific handling are not provided',n)
  data=json.loads((D/'table-data.json').read_text());r=next(x for x in data['rows'] if x[0]=='ZF-d19627eb162c4aee');self.assertIn('N4',r[5]);self.assertIn('15.0',r[11]);self.assertIn('unverified',r[4]);self.assertEqual(r[17],'public-table-20261120-r62')

 def test_methods_report_route_is_bounded_and_honest(self):
  with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
   r=c.get('/document-reader/methods.html');self.assertEqual(r.status_code,200);self.assertEqual(r.content,(D/'methods.html').read_bytes());self.assertIn('connect-src \'none\'',r.headers['content-security-policy'])
   self.assertEqual(c.post('/document-reader/methods.html',json={}).status_code,404)
  h=(D/'methods.html').read_text();self.assertIn('NOT_RUN',h);self.assertIn('do not automatically carry over',h);self.assertNotRegex(h,r'[\u3400-\u9fff]');self.assertIn('/#doc=import-latest&amp;section=comment-i3',h);self.assertNotIn('<script',h);self.assertNotIn('<form',h);self.assertNotIn('/workspace/',h)
  self.assertIn('href="/document-reader/methods.html"',(D/'index.html').read_text())
