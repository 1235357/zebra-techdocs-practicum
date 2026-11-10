"""Offline experiment preparation and reviewer export. Never calls a model."""
import argparse, hashlib, json, random, math
from pathlib import Path
ROOT=Path(__file__).resolve().parent
DIMS=['evidence','applicability','actionability','uncertainty','readability']
def read(p): return json.loads(p.read_text())
def write(p,d): p.write_text(json.dumps(d,indent=2,ensure_ascii=False)+'\n')
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def obj_digest(d): return hashlib.sha256(json.dumps(d,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def verify_frozen(directory):
    m=read(directory/'manifest.json')
    if any(digest(ROOT/'inputs'/name)!=expected for name,expected in m['input_hashes'].items()): raise ValueError('frozen inputs changed')
    runs=read(directory/'runs.json')
    if [r['run_id'] for r in runs]!=m['planned_run_order']: raise ValueError('run order or membership changed')
    for r in runs:
        identity={k:r[k] for k in ['case_id','arm','repeat','input']}
        if obj_digest(identity)!=m['run_input_hashes'][r['run_id']]: raise ValueError('frozen run input changed')
    return runs
def prepare(out):
    if (out/'runs.json').exists(): raise ValueError('existing experiment: choose a fresh directory; do not overwrite results')
    out.mkdir(parents=True,exist_ok=True)
    questions=read(ROOT/'inputs/question-only.json')['cases']
    packets=read(ROOT/'inputs/official-context-packets.json')
    runs=[]
    for q in questions:
        for arm in ['question_only','fixed_official_context']:
            for repeat in range(1,4):
                payload={'question':q['question'],'version_facts':q['version_facts']}
                if arm=='fixed_official_context':
                    payload['official_context']=packets[q['record_id']]
                runs.append({'run_id':f"{q['record_id']}-{arm}-{repeat}",'case_id':q['record_id'],'arm':arm,'repeat':repeat,'status':'NOT_RUN','input':payload,'model':None,'provider':None,'settings':None,'started_at_utc':None,'duration_seconds':None,'input_tokens':None,'output_tokens':None,'cost_amount':None,'cost_currency':None,'output':None,'failure':None})
    manifest={'experiment_id':'zebra-methods-development-20261109-v2','source_checkout_head':'809d10eee23214af91f25b56ffc4703ca1e1f961','partition':'DEVELOPMENT_ONLY','case_count':2,'planned_runs':12,'instruction':'Use only the supplied context. Identify relevant prerequisites, version limits, supported next steps and missing information. Do not claim device execution or resolution. Cite supplied sources when present.','controls':{'same_model_and_settings_across_arms':True,'fresh_session_per_run':True,'external_tools':'DISABLED','order':'randomize and preserve order before actual execution','model_comparison':'NOT_ENABLED_IN_THIS_FIRST_METHOD_COMPARISON'},'source_packet_policy':'Current versioned official-source paraphrases with context, not historical snapshots, retrieval, or expert answers', 'input_hashes':{p.name:digest(p) for p in sorted((ROOT/'inputs').iterdir())},'claims_allowed':'Exploratory paired difference on two purposively selected public development questions only. No RAG or model-ranking claim.'}
    random.Random(20261109).shuffle(runs)
    manifest['planned_run_order']=[r['run_id'] for r in runs]
    manifest['run_input_hashes']={r['run_id']:obj_digest({k:r[k] for k in ['case_id','arm','repeat','input']}) for r in runs}
    write(out/'manifest.json',manifest);write(out/'runs.json',runs)
    return runs

def validate(runs):
    seen=set()
    for r in runs:
        if r['run_id'] in seen: raise ValueError('duplicate run id')
        seen.add(r['run_id'])
        if r['status'] not in ['NOT_RUN','FAILED','COMPLETED']: raise ValueError('status')
        if r['status']=='COMPLETED' and (not isinstance(r['output'],str) or not r['output'].strip() or not r['model'] or not r['provider'] or not r['started_at_utc']): raise ValueError('completed run lacks actual output or provenance')
        if r['status']=='FAILED' and not r['failure']: raise ValueError('missing failure')
        if r['status']=='NOT_RUN' and r['output'] is not None: raise ValueError('NOT_RUN has output')
        for field in ['duration_seconds','input_tokens','output_tokens','cost_amount']:
            if r[field] is not None and (isinstance(r[field],bool) or not isinstance(r[field],(int,float)) or not math.isfinite(r[field]) or r[field]<0): raise ValueError('invalid metric')
        if r['arm']=='question_only' and set(r['input'])!={'question','version_facts'}: raise ValueError('baseline leakage')
    return True

def export(runs,out):
    validate(runs)
    # Exclusive directory creation also rejects partial exports and symlinks.
    # Never rerandomize IDs or touch prior review bytes on a repeated export.
    try:
        out.mkdir(parents=True,exist_ok=False)
    except FileExistsError as exc:
        raise ValueError('review directory exists: preserve it and choose a fresh --review-directory') from exc
    done=[r for r in runs if r['status']=='COMPLETED'];random.SystemRandom().shuffle(done)
    reviews=[];key=[]
    for i,r in enumerate(done,1):
        bid=f'B{i:04d}'
        forbidden=[r['run_id'],r['arm']]+[v for v in [r['model'],r['provider']] if v and len(v)>=3]
        if any(label in r['output'] for label in forbidden): raise ValueError('output contains experiment label: coordinator review required; preserve raw output')
        reviews.append({'blind_id':bid,'question':r['input']['question'],'response':r['output'],'blinding_status':'METHOD_LABELS_REMOVED_CONTENT_MAY_REVEAL_ARM','reviewer_arm_guess':None,'scores':{d:'NOT_REVIEWED' for d in DIMS},'critical_errors':[],'source_sufficiency':'not_reviewed','reviewer':None,'adjudication':None,'device_outcome':'NOT_RUN'})
        key.append({'blind_id':bid,'run_id':r['run_id'],'case_id':r['case_id'],'arm':r['arm']})
    write(out/'reviewer_outputs.json',reviews);write(out/'coordinator_only_key.json',key)
    write(out/'coverage.json',{'planned':len(runs),'completed':len(done),'failed':sum(r['status']=='FAILED' for r in runs),'not_run':sum(r['status']=='NOT_RUN' for r in runs),'scored':0})
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('command',choices=['prepare','export']);parser.add_argument('--directory',type=Path,default=ROOT/'prepared');parser.add_argument('--review-directory',type=Path,help='New, nonexistent review output directory; never overwrites existing reviews');a=parser.parse_args()
    if a.command=='prepare': prepare(a.directory)
    else:
        export(verify_frozen(a.directory),a.review_directory if a.review_directory is not None else a.directory/'review')
