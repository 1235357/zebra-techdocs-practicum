"""Offline validation of a fixed two-case development evidence snapshot, not answer truth."""
import argparse, hashlib, json, re
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent
IDS=['ZF-13bfdb2fe504ac65','ZF-1b034c8f202807a0']
DATASET='zebra-mobile-software-evidence-20261106-v1'
URLS=['https://developer.zebra.com/content/zebra-tc26-scanner-does-not-scan-when-config-changed-code-xamarin','https://developer.zebra.com/forum/25681']
DOCS={'xamarin70':'https://techdocs.zebra.com/emdk-for-xamarin/7-0/tutorial/barcodeapitutorial/','datawedge81':'https://techdocs.zebra.com/datawedge/8-1/guide/about/'}
QUESTION_ROLES={'QUESTION_AUTHOR_REPORTED_INSTALLED_NOT_RUNTIME_VERIFIED','LINKED_DOCUMENT_VERSION_NOT_INSTALLED_VERSION','UNKNOWN'}
ALLOWED_SUBSYSTEMS={'EMDK_BARCODE','DATAWEDGE'}
EXPECTED_FILES=frozenset({'README.md','PUBLICATION_SCOPE.md','dataset.json','question-only.json','sources.json','validate.py','tests/test_mobile_evidence.py','MANIFEST.json'})
# Independently frozen reviewed question-only bytes; not derived from the mutable dataset at validation time.
QUESTION_INPUT_SHA256='5264d6bdf89f4bf61f6bae4b094061e42668e2d908abdfef16271cfb5980d4d7'
CASE_KEYS={'record_id','topic','question_summary','version_facts','documentation_ids','finding','reply_summary','resolution_status','missing_evidence','evidence','primary_subsystem','scope_status','scope_reason','scope_rule_version','source_url','member_sha256','question_sha256','gold','qa_admitted','answer_correctness','device_run','model_run','expert_signoff','absolute_post_date','source_capture'}
SOURCE_KEYS={'body_sha256','bytes','content_type','document_version','evidence_scope','final_url','full_html_in_repository','historical_page_at_question_date_verified','http_status','id','method','retry_count','text_sha256','time_utc','title','url'}
HEX64=re.compile(r'^[0-9a-f]{64}$')
def need(ok,message):
 if not ok:raise ValueError(message)
def strict(data):
 def pairs(items):
  result={}
  for k,v in items:need(k not in result,'duplicate JSON key');result[k]=v
  return result
 return json.loads(data,object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('nonfinite JSON')))
def sha(data):return hashlib.sha256(data).hexdigest()
def canonical(data):return (json.dumps(data,ensure_ascii=False,indent=2,sort_keys=True)+'\n').encode()
def expected_projection(dataset):
 return {'schema_version':'1.0.0','dataset_id':DATASET,'input_kind':'QUESTION_ONLY_PARAPHRASES_NOT_ORIGINAL_VERBATIM','cases':[{'record_id':c['record_id'],'question':c['question_summary'],'version_facts':[v for v in c['version_facts'] if v['role'] in QUESTION_ROLES],'source_url':c['source_url']} for c in dataset['cases']]}
def validate_payloads(dataset,questions,sources):
 need(set(dataset)=={'schema_version','dataset_id','scope','counts','cases'},'dataset keys')
 need(dataset['schema_version']=='1.0.0' and dataset['dataset_id']==DATASET,'dataset version')
 need(dataset['counts']=={'cases':2,'new_live_questions':0,'verified_qa':0,'expert_gold':0},'counts')
 need(all(type(v) is int for v in dataset['counts'].values()),'counts must be integers, not booleans')
 cases=dataset['cases'];need([c['record_id'] for c in cases]==IDS,'case identities')
 need([c['source_url'] for c in cases]==URLS,'source identities')
 need(set(sources)==set(DOCS),'official source identities')
 need('RFID' in dataset['scope']['excluded'] and 'host' in dataset['scope']['excluded'],'scope exclusion')
 quoted={k:0 for k in sources}
 for i,c in enumerate(cases):
  need(set(c)==CASE_KEYS,'case fields')
  need(c['primary_subsystem'] in ALLOWED_SUBSYSTEMS and c['primary_subsystem']==['EMDK_BARCODE','DATAWEDGE'][i] and c['scope_status']=='IN_SCOPE','primary subsystem scope')
  need(c['scope_rule_version']=='MOBILE_COMPUTING_SOFTWARE_EXCLUDES_INDEPENDENT_RFID_1.0' and c['scope_reason'],'scope contract')
  need(c['gold'] is False and c['qa_admitted'] is False and c['expert_signoff'] is False,'answer promotion')
  need(c['answer_correctness']=='UNKNOWN' and c['device_run']==c['model_run']=='NOT_RUN','run/correctness promotion')
  need(c['absolute_post_date'] is None,'relative date converted into unsupported absolute date')
  for k in ['member_sha256','question_sha256']:need(HEX64.fullmatch(c[k]),'invalid source digest')
  capture=c['source_capture'];need(capture['forum_snapshot_date']=='2026-10-26' and capture['live_forum_refresh']=='NOT_ATTEMPTED_AFTER_ROBOTS_HTTP403','capture boundary')
  need(set(capture)=={'archive_member','archive_sha256','forum_snapshot_date','independent_source_review_date','live_forum_refresh','source_review_is_not_answer_correctness'},'capture fields')
  need(capture['source_review_is_not_answer_correctness'] is True,'source review boundary')
  need(c['documentation_ids']==[['xamarin70'],['datawedge81']][i],'case-document join')
  need(c['missing_evidence'] and c['finding'] and c['question_summary'],'required narrative')
  for e in c['evidence']:
   need(set(e)=={'claim_type','document_id','normalized_text_char_range','quote','source_html_sha256','text_sha256'},'evidence fields')
   key=e['document_id'];need(key in c['documentation_ids'],'evidence joins another case')
   need(e['source_html_sha256']==sources[key]['body_sha256'] and e['text_sha256']==sources[key]['text_sha256'],'evidence digest binding')
   need(len(e['normalized_text_char_range'])==2 and 0<=e['normalized_text_char_range'][0]<e['normalized_text_char_range'][1],'evidence offset')
   quoted[key]+=len(e['quote'].split())
 for key,source in sources.items():
  need(set(source)==SOURCE_KEYS,'official source fields')
  need(source['id']==key and source['url']==source['final_url']==DOCS[key],'official source URL')
  need(source['http_status']==200 and source['method']=='GET' and type(source['bytes']) is int and source['bytes']>0,'successful acquisition receipt')
  need(source['full_html_in_repository'] is False and source['historical_page_at_question_date_verified'] is False,'source coverage promotion')
  need(HEX64.fullmatch(source['body_sha256']) and HEX64.fullmatch(source['text_sha256']),'official digest')
 need(all(0<n<=25 for n in quoted.values()),'bounded quotation budget')
 need('Professional-series devices' in cases[1]['evidence'][0]['quote'],'license condition removed')
 need(cases[1]['version_facts'][0]['value']=='8.1.39' and cases[1]['version_facts'][2]['value']=='8.1.45','patch-version conflation')
 need(cases[0]['version_facts'][0]['role']=='LINKED_DOCUMENT_VERSION_NOT_INSTALLED_VERSION','linked tutorial promoted to installed version')
 need(questions==expected_projection(dataset),'question projection drift or answer leakage')
 need(sha(canonical(questions))==QUESTION_INPUT_SHA256,'reviewed question-only content changed')
 need('8.1.45' not in json.dumps(questions),'documentation version leaked into question-only input')
 return {'status':'PASS_FIXED_SNAPSHOT_STRUCTURE','cases':2,'verified_qa':0,'expert_gold':0,'device_runs':0,'model_runs':0,'source_authenticity_checked_by_validator':False}
def read_payloads(root=ROOT):return [strict((Path(root)/n).read_bytes()) for n in ['dataset.json','question-only.json','sources.json']]
def verify_manifest(root=ROOT):
 root=Path(root);manifest=strict((root/'MANIFEST.json').read_bytes());need(manifest['schema_version']=='1.0.0','manifest schema')
 entries=list(root.rglob('*'));need(not any(p.is_symlink() for p in entries),'symlink member or directory')
 seen=set()
 for item in manifest['files']:
  name=item['path'];p=Path(name);need(not p.is_absolute() and '..' not in p.parts and '\\' not in name,'unsafe manifest path')
  need(name not in seen,'duplicate manifest entry');seen.add(name);target=root/p
  need(target.is_file() and not target.is_symlink() and target.resolve().is_relative_to(root.resolve()),'missing/symlink/escaped file')
  b=target.read_bytes();need(len(b)==item['bytes'] and sha(b)==item['sha256'],'manifest mismatch '+name)
 actual={str(p.relative_to(root)) for p in entries if p.is_file()}
 need(actual==EXPECTED_FILES,'unexpected or missing file path')
 need(seen==EXPECTED_FILES-{'MANIFEST.json'},'unlisted source files')
 return len(seen)
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--root',type=Path,default=ROOT);a=ap.parse_args();r=validate_payloads(*read_payloads(a.root));r['manifest_members_verified']=verify_manifest(a.root);print(json.dumps(r,indent=2))
if __name__=='__main__':main()
