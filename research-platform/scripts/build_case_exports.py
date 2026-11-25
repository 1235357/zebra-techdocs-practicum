"""Regenerate fixed public table exports using only Python's standard library.
Input is the reviewed, committed public projection, never a client upload.
"""
import csv,io,json,re,zipfile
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
PRIORITY_CASE_IDS=frozenset(('ZF-1307bb38010b04a6','ZF-9e956c2e5922f219','ZF-d3fe7791128cec41'))

def priority_rows(rows):
 selected=[r for r in rows if r[0] in PRIORITY_CASE_IDS]
 if len(selected)!=len(PRIORITY_CASE_IDS) or {r[0] for r in selected}!=PRIORITY_CASE_IDS:raise ValueError('Priority case IDs missing or duplicated')
 return selected

def main():
 data=json.loads((D/'table-data.json').read_text());fields,rows=data['fields'],data['rows']
 csv_data=csv_bytes(fields,rows);xlsx_data=xlsx_bytes(fields,rows)
 selected=priority_rows(rows)
 priority_csv=csv_bytes(fields,selected);priority_xlsx=xlsx_bytes(fields,selected)
 (D/'zebra-cases.csv').write_bytes(csv_data);(D/'zebra-cases.xlsx').write_bytes(xlsx_data)
 (D/'priority-cases.csv').write_bytes(priority_csv);(D/'priority-cases.xlsx').write_bytes(priority_xlsx)
if __name__=='__main__':main()
