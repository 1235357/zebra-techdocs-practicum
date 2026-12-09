"""Regenerate fixed public table exports using only Python's standard library.
Input is the reviewed, committed public projection, never a client upload.
"""
import argparse,csv,io,json,re,zipfile,os,tempfile,hashlib
from xml.etree import ElementTree as ET
from pathlib import Path
from xml.sax.saxutils import escape,quoteattr
from urllib.parse import urlsplit
D=Path(__file__).resolve().parents[1]/'frontend/document-reader'
BAD=re.compile('[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]')
FORMULA=re.compile(r'^[\s\x00-\x1f\x7f]*[=+\-@]')
S='http://schemas.openxmlformats.org/spreadsheetml/2006/main';R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
def value(v):
 s='' if v is None else str(v)
 if BAD.search(s) or any(0xd800<=ord(c)<=0xdfff or ord(c) in (0xfffe,0xffff) for c in s):raise ValueError('Invalid XML/text control; source preserved, export rejected')
 if len(s)>32767:raise ValueError('Cell exceeds Excel text limit')
 return s

def csv_bytes(fields,rows):
 b=io.StringIO(newline='');w=csv.writer(b,lineterminator='\r\n')
 for row in [fields]+rows:
  if len(row)!=len(fields):raise ValueError('Column mismatch')
  out=[]
  for v in row:
   s=value(v);out.append("'"+s if FORMULA.match(s) else s)
  w.writerow(out)
 return b'\xef\xbb\xbf'+b.getvalue().encode('utf-8')
def col(n):
 s=''
 while n:n,i=divmod(n-1,26);s=chr(65+i)+s
 return s

def xlsx_bytes(fields,rows,url_columns=(3,8,9,10)):
 if len(rows)>10000 or len(fields)>64:raise ValueError('Export bound exceeded')
 rels=[];links=[];xml=[]
 for rn,row in enumerate([fields]+rows,1):
  if len(row)!=len(fields):raise ValueError('Column mismatch')
  cells=[]
  for cn,v in enumerate(row,1):
   s=value(v);ref=col(cn)+str(rn)
   cells.append('<c r='+quoteattr(ref)+' t="inlineStr" s="'+('1' if rn==1 else '0')+'"><is><t xml:space="preserve">'+escape(s).replace('\r','&#13;')+'</t></is></c>')
   if rn>1 and cn-1 in url_columns and s:
    u=urlsplit(s)
    if u.scheme not in ('https','http') or not u.hostname or u.username or u.password or any(c.isspace() for c in s):raise ValueError('Unsafe hyperlink')
    rid='rId'+str(len(rels)+1);rels.append('<Relationship Id='+quoteattr(rid)+' Type="'+R+'/hyperlink" Target='+quoteattr(s)+' TargetMode="External"/>');links.append('<hyperlink ref='+quoteattr(ref)+' r:id='+quoteattr(rid)+'/>')
  xml.append('<row r="'+str(rn)+'">'+''.join(cells)+'</row>')
 sheet='<worksheet xmlns="'+S+'" xmlns:r="'+R+'"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+str(len(fields))+'" width="36" customWidth="1"/></cols><sheetData>'+''.join(xml)+'</sheetData><autoFilter ref="A1:'+col(len(fields))+str(len(rows)+1)+'"/>'+('<hyperlinks>'+''.join(links)+'</hyperlinks>' if links else '')+'</worksheet>'
 parts={'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<workbook xmlns="'+S+'" xmlns:r="'+R+'"><sheets><sheet name="Public cases" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':'<styleSheet xmlns="'+S+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf fontId="1" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':sheet,
 'xl/worksheets/_rels/sheet1.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+''.join(rels)+'</Relationships>'}
 b=io.BytesIO()
 with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_DEFLATED) as z:
  for name,content in sorted(parts.items()):
   info=zipfile.ZipInfo(name,date_time=(2026,11,13,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+content)
 return b.getvalue()
# Exact reviewed styled workbook from main fa69f891; only this noncanonical artifact may be preserved.
REVIEWED_STYLED_WORKBOOK_SHA256='e3cdff5cba884167e40bbebe2f5481cfdca555b3e3166a53fbe0be9742fead96'
PRIORITY_CASE_IDS=frozenset(('ZF-1307bb38010b04a6','ZF-9e956c2e5922f219','ZF-d3fe7791128cec41'))

def priority_rows(rows):
 selected=[r for r in rows if r[0] in PRIORITY_CASE_IDS]
 if len(selected)!=len(PRIORITY_CASE_IDS) or {r[0] for r in selected}!=PRIORITY_CASE_IDS:raise ValueError('Priority case IDs missing or duplicated')
 return selected

def reviewed_projection(data,overlay):
 """Preserve the original draft fields and join explicit decisions in published order."""
 if overlay.get('schema') != 'public-editorial-overlay/v1':raise ValueError('Unsupported review overlay schema')
 if not isinstance(overlay.get('source_commit'),str) or not re.fullmatch('[0-9a-f]{40}',overlay['source_commit']):raise ValueError('Missing source commit identifier')
 canonical=json.dumps(data,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode('utf-8')
 if overlay.get('source_projection_sha256') != hashlib.sha256(canonical).hexdigest():raise ValueError('Review overlay source projection changed')
 if not isinstance(data.get('fields'),list) or len(data['fields']) != 19 or data['fields'][5] != 'Recommended TechDocs Action':raise ValueError('Unexpected historical projection schema')
 source={}
 for r in data.get('rows',[]):
  if not isinstance(r,list) or len(r)!=19 or not isinstance(r[0],str) or r[0] in source:raise ValueError('Invalid or duplicate historical row')
  source[r[0]]=r
 fields=list(data['fields']);fields[5]='Original draft TechDocs Action';fields += ['Editorial disposition','Current review decision']
 current=[]
 allowed={
  'candidate': {'Editorial candidate; independent approval pending':'Editorial candidate — not approved','Priority correction candidate; approval pending':'Review priority correction; approval pending'},
  'existing': {'Existing documentation; defer edit':'Retain existing guidance; defer edit'},
  'hold': {'Additional evidence needed':'Verify missing evidence before editing'},
  'historical': {'Historical reference':'Historical only; excluded from formal evaluation'},
  'correction': {'Action text requires correction':'Review corrected action text; approval pending'},
 }
 for entry in overlay.get('records',[]):
  if not isinstance(entry,dict) or set(entry)!= {'case_id','group','disposition','decision'}:raise ValueError('Unexpected review record')
  case_id,group,disposition,decision=(entry[k] for k in ('case_id','group','disposition','decision'))
  if not all(isinstance(v,str) and v.strip() for v in (case_id,group,disposition,decision)):raise ValueError('Missing review field')
  if case_id not in source:raise ValueError('Unknown or duplicate case ID')
  if allowed.get(group,{}).get(disposition) != decision:raise ValueError('Disposition/group/decision mismatch')
  original=source.pop(case_id)
  if (group=='historical') != (original[6]=='Historical external reference (not in formal evaluation)'):raise ValueError('Historical scope mismatch')
  current.append(original+[disposition,decision])
 if source:raise ValueError('Missing review records')
 return fields,current

def workbook_projection(blob):
 """Compare verified sheet identity, cell coordinates, text and link targets, not style."""
 ns={'s':S,'r':R}
 with zipfile.ZipFile(io.BytesIO(blob)) as z:
  names=z.namelist()
  if len(names)!=len(set(names)) or any('externalLinks' in n or 'connections' in n or 'vbaProject' in n for n in names):raise ValueError('Unexpected workbook content')
  root_rels=ET.fromstring(z.read('_rels/.rels'))
  office=[r for r in root_rels if r.get('Type')==R+'/officeDocument']
  if len(office)!=1 or office[0].get('Target') not in ('xl/workbook.xml','/xl/workbook.xml') or office[0].get('TargetMode') not in (None,'Internal'):raise ValueError('Invalid workbook relationship')
  workbook=ET.fromstring(z.read('xl/workbook.xml'))
  sheets=workbook.findall('s:sheets/s:sheet',ns)
  if len(sheets)!=1 or sheets[0].get('name')!='Public cases' or sheets[0].get('sheetId')!='1' or sheets[0].get('state','visible')!='visible':raise ValueError('Unexpected or hidden worksheet')
  ident=sheets[0].get('{'+R+'}id')
  wb_rels=ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
  ids=[r.get('Id') for r in wb_rels]
  matches=[r for r in wb_rels if r.get('Id')==ident]
  if len(ids)!=len(set(ids)) or len(matches)!=1 or matches[0].get('Type')!=R+'/worksheet' or matches[0].get('Target') not in ('worksheets/sheet1.xml','/xl/worksheets/sheet1.xml') or matches[0].get('TargetMode') not in (None,'Internal'):raise ValueError('Invalid worksheet mapping')
  sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
  if sheet.findall('.//s:f',ns):raise ValueError('Unexpected formula')
  if any(x.get('hidden') in ('1','true') for x in sheet.findall('s:cols/s:col',ns)):raise ValueError('Hidden column')
  rows=[]; addresses=set(); width=None
  for rn,row in enumerate(sheet.findall('s:sheetData/s:row',ns),1):
   if row.get('r')!=str(rn) or row.get('hidden') in ('1','true'):raise ValueError('Unexpected or hidden row coordinate')
   values=[]
   for cn,c in enumerate(row.findall('s:c',ns),1):
    ref=col(cn)+str(rn)
    if c.get('r')!=ref or c.get('t')!='inlineStr':raise ValueError('Unexpected cell coordinate or type')
    value_node=c.find('s:is',ns)
    if value_node is None:raise ValueError('Missing inline cell')
    values.append(''.join(value_node.itertext()));addresses.add(ref)
   if width is None:width=len(values)
   if not width or len(values)!=width:raise ValueError('Unexpected row width')
   rows.append(values)
  if not rows:raise ValueError('No worksheet data')
  rels={}
  for r in ET.fromstring(z.read('xl/worksheets/_rels/sheet1.xml.rels')):
   if r.get('Type')!=R+'/hyperlink' or r.get('TargetMode')!='External' or r.get('Id') in rels:raise ValueError('Unexpected or duplicate relationship')
   rels[r.get('Id')]=r.get('Target')
  links={}
  for h in sheet.findall('.//s:hyperlink',ns):
   ref,ident=h.get('ref'),h.get('{'+R+'}id')
   if ref not in addresses or ref in links or ident not in rels:raise ValueError('Invalid or duplicate link')
   links[ref]=rels[ident]
  if len(links)!=len(rels):raise ValueError('Unused relationship')
  return rows,links

def reconcile(path,generated,check=False,semantic=False):
 # Always validate a generated semantic workbook before comparing or writing.
 expected=workbook_projection(generated) if semantic else None
 if path.exists():
  existing=path.read_bytes()
  if existing==generated:return 'exact'
  # Preserve only the byte-exact previously reviewed styled workbook. Unknown
  # variants are not trusted even if their visible text happens to match.
  if semantic and hashlib.sha256(existing).hexdigest()==REVIEWED_STYLED_WORKBOOK_SHA256:
   if workbook_projection(existing)==expected:return 'equivalent-preserved'
 if check:raise ValueError('Export differs or is invalid: '+path.name)

 # Explicit write only; replace a single file atomically after successful generation.
 with tempfile.NamedTemporaryFile(dir=path.parent,prefix='.'+path.name+'.',delete=False) as f:
  tmp=Path(f.name)
  try:f.write(generated)
  except BaseException:
   tmp.unlink(missing_ok=True);raise
 try:
  os.chmod(tmp,(path.stat().st_mode & 0o777) if path.exists() else 0o644)
  os.replace(tmp,path)
 finally:tmp.unlink(missing_ok=True)
 return 'written'

def main():
 parser=argparse.ArgumentParser(description=__doc__);mode=parser.add_mutually_exclusive_group();mode.add_argument('--check',action='store_true');mode.add_argument('--write',action='store_true');args=parser.parse_args()
 data=json.loads((D/'table-data.json').read_text());overlay=json.loads((Path(__file__).with_name('review-decisions.json')).read_text())
 fields,rows=reviewed_projection(data,overlay)
 csv_data=csv_bytes(fields,rows);xlsx_data=xlsx_bytes(fields,rows)
 # Historical priority download retains its 19-column contract until reviewed separately.
 selected=priority_rows(data['rows'])
 priority_csv=csv_bytes(data['fields'],selected);priority_xlsx=xlsx_bytes(data['fields'],selected)
 for name,b,sem in [('zebra-cases.csv',csv_data,False),('zebra-cases.xlsx',xlsx_data,True),('priority-cases.csv',priority_csv,False),('priority-cases.xlsx',priority_xlsx,False)]:
  print(name,reconcile(D/name,b,check=not args.write,semantic=sem))
if __name__=='__main__':main()
