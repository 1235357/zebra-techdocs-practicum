import {prepareBatchExport,publicPresentationColumns} from './batch-export.js';
const enc=new TextEncoder();
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/package/2006/relationships',office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const xml=s=>{
 if(typeof s!=='string'||s.length>32767||/_x[0-9a-f]{4}_/i.test(s)||[...s].some(c=>{const n=c.codePointAt(0);return n!==9&&n!==10&&n!==13&&(n<32||(n>=0xd800&&n<=0xdfff)||n===0xfffe||n===0xffff);}))throw Error('A cell cannot be represented without loss in the XLSX format. Export CSV instead.');
 return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;').replaceAll('\r','&#13;');
};
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
function concat(parts){const o=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let pos=0;for(const p of parts){o.set(p,pos);pos+=p.length;}return o;}
function header(n,write){const a=new Uint8Array(n),d=new DataView(a.buffer);write((i,x)=>d.setUint16(i,x,true),(i,x)=>d.setUint32(i,x,true));return a;}
function zipStore(files){
 const local=[],central=[];let offset=0;
 for(const [name,value] of Object.entries(files)){
   const key=enc.encode(name),data=enc.encode(value),crc=crc32(data),n=data.length;
   const l=header(30,(u16,u32)=>{u32(0,0x04034b50);u16(4,20);u16(12,0x21);u32(14,crc);u32(18,n);u32(22,n);u16(26,key.length);});
   local.push(l,key,data);
   const c=header(46,(u16,u32)=>{u32(0,0x02014b50);u16(4,20);u16(6,20);u16(14,0x21);u32(16,crc);u32(20,n);u32(24,n);u16(28,key.length);u32(42,offset);});
   central.push(c,key);offset+=l.length+key.length+n;
 }
 const cd=concat(central),count=Object.keys(files).length;
 return concat([...local,cd,header(22,(u16,u32)=>{u32(0,0x06054b50);u16(8,count);u16(10,count);u32(12,cd.length);u32(16,offset);})]);
}
function linkFor(r){
 const s=r.evidence[0],u=new URL(s.sourceUrl),loc=s.sectionLocator;
 if(u.protocol!=='https:'||u.hostname!=='techdocs.zebra.com'||u.username||u.password||u.port||u.search||u.hash)throw Error('Target is not a supported official documentation URL.');
 if(loc?.status==='DOM_SECTION_BOUND'&&loc.headingText===r.targetHeading)u.hash=loc.anchor;
 return u.href;
}
// Always rebuild the table from verified individual records. No formulas or macros.
export async function buildBatchXlsx(records,{publicPresentation=false}={}){
 const {batch,records:selected}=await prepareBatchExport(records);
 const links=selected.map(linkFor);
 const all=[publicPresentation?publicPresentationColumns(batch):batch.columns,...batch.rows];
 const rows=all.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" s="'+(i===0?1:j===3?3:2)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
 const linksXml=links.map((_,i)=>'<hyperlink ref="D'+(i+2)+'" r:id="rId'+(i+1)+'"/>').join('');
 const relationships=links.map((u,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+office+'/hyperlink" Target="'+xml(u)+'" TargetMode="External"/>').join('');
 const types='<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
 const files={'[Content_Types].xml':types,'_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+office+'"><sheets><sheet name="DRAFT Review" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+office+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':'<styleSheet xmlns="'+ns+'"><fonts count="3"><font><sz val="11"/><name val="Times New Roman"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Times New Roman"/></font><font><color rgb="FF005A9C"/><u/><sz val="11"/><name val="Times New Roman"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF20364D"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'" xmlns:r="'+office+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="35" customWidth="1"/><col min="2" max="3" width="30" customWidth="1"/><col min="4" max="6" width="65" customWidth="1"/></cols><sheetData>'+rows+'</sheetData><autoFilter ref="A1:F'+all.length+'"/><hyperlinks>'+linksXml+'</hyperlinks></worksheet>',
 'xl/worksheets/_rels/sheet1.xml.rels':'<Relationships xmlns="'+rel+'">'+relationships+'</Relationships>'};
 return {bytes:zipStore(files),caseCount:batch.caseCount};
}
