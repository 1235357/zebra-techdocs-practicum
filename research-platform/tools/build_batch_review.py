"""Fixed aggregate publication plus an explicit PRIVATE offline planning mode.

No network, model, database, admission or review-state transitions.
"""
import argparse
import hashlib
import html
import json
import os
from pathlib import Path
import re
import stat
import sys

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/batch-review/aggregate.json')
OUTPUT = Path('research-platform/frontend/batch-review')
INPUT_SHA256 = '9d40f65f6f1cd4d810a99e7222f03a75441f59682928ba02e5324d79957aef0b'
SCREENING_SHA256 = '0c43264cff5adadc9a9761f98b58cab69845108b077f9323537bccf93305ef2b'
BRIDGE_SHA256 = 'c2f93b3829f51f34728db64576d64f41ed5c99b554a406e87c8e2a6b777df0ae'
PARTITION = 'screening-plan-20261111-v1'
COUNTS = ('records','product_term','development_term','platform_term','no_rule_hit','version_mentions','quality_flags','unreviewed_document_links','preliminary_artifacts','integrated_preliminary','standalone_preliminary','public_proposals')
TIERS = {'ZEBRA_PRODUCT_TERM':'product_term','DEVELOPMENT_OR_INTERFACE_TERM':'development_term','PLATFORM_TERM_ONLY':'platform_term','NO_INHERITED_RULE_HIT':'no_rule_hit'}
ROUTES = (('/batch-review/','index.html','text/html'),('/batch-review/data.json','data.json','application/json'),('/batch-review/app.js','app.js','text/javascript'),('/batch-review/style.css','style.css','text/css'))
CONTENT_SHA256 = '871c1dc0f418f7a3dba07aa01df7671a85fe0094c5c429669ca3f7c75326a1f2'
META = {'archive_snapshot_date': '2026-10-26',
 'as_of_date_utc': '2026-11-11',
 'batch_count': 143,
 'batch_size_limit': 20,
 'partition_id': 'screening-plan-20261111-v1',
 'schema_version': 1,
 'scope': {'coverage': '2,854 parsed records from one fixed offline archive, not all Zebra forum questions '
                       'or admitted Q&A.',
           'filter_counts': 'Filtering groups counts all records in matching groups, not records that '
                            'individually meet the filter.',
           'partition': 'New deterministic planning partition, not a reconstruction of the historical 143 '
                        'workflow batches. Technical groups are not topic clusters or a representative '
                        'sample.',
           'preliminary_artifacts': 'Counts indicate existing local preliminary-review artifacts and their '
                                    'integration state, not validated answers, completed full reviews, '
                                    'expert signoff or new research.',
           'public_proposals': 'Links lead only to existing public editorial proposals. They do not '
                               'establish a verified fix or an official documentation change.',
           'quality_flags': 'Records with existing quality flags, not flag occurrences. No flag does not '
                            'establish completeness.',
           'source_clearance': 'Underlying screening and review records remain local-only. Aggregate counts '
                               'do not authorize their publication, training or model ingestion.',
           'unreviewed_document_links': 'Records with unreviewed official-link candidates, not verified '
                                        'documentation matches.',
           'version_mentions': 'Records with an inherited version-pattern match, not verified installed or '
                               'affected versions.'},
 'title': 'Archive screening planning groups'}
TOTALS = {'development_term': 541,
 'integrated_preliminary': 34,
 'no_rule_hit': 1413,
 'platform_term': 186,
 'preliminary_artifacts': 50,
 'product_term': 714,
 'public_proposals': 9,
 'quality_flags': 187,
 'records': 2854,
 'standalone_preliminary': 16,
 'unreviewed_document_links': 44,
 'version_mentions': 229}
PUBLIC_LINKS = [{'title': 'DataWedge Instant Reporting', 'url': '/documentation-proposals/#ZF-16e8ae12dd7704f0'},
 {'title': 'Enterprise Browser listener diagnostics',
  'url': '/documentation-proposals/enterprise-browser-listener/'},
 {'title': 'DataWedge 6.2 broadcast delivery: documentation review',
  'url': '/documentation-proposals/#ZF-2d4d077ffd880919'},
 {'title': 'Keep field policy separate from scanner state', 'url': '/documentation-proposals/scanner-state/'},
 {'title': 'AppManager installation source', 'url': '/documentation-proposals/#ZF-5fa823583b6e52d5'},
 {'title': 'Import Config: storage access and result reporting',
  'url': '/documentation-proposals/#ZF-9654d98532d21b1d'},
 {'title': 'EHS Wi-Fi settings access', 'url': '/documentation-proposals/#ZF-b0ecae85e7c986ea'},
 {'title': 'Proposed addition: choosing EMDK versions',
  'url': '/documentation-proposals/#ZF-bcf0e6c203210172'},
 {'title': 'Notify and TC21: scanner target versus host audio',
  'url': '/documentation-proposals/#ZF-d19627eb162c4aee'}]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fields(value, expected):
    require(type(value) is dict and set(value) == set(expected.split() if isinstance(expected,str) else expected), 'Unexpected fields')


def canonical(value):
    return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()


def encoded(value):
    return (json.dumps(value,indent=2,sort_keys=True,ensure_ascii=False,allow_nan=False)+'\n').encode()


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def unique_object(pairs):
    result={}
    for key,value in pairs:
        require(key not in result,'Duplicate JSON key');result[key]=value
    return result


def reject_constant(value):
    raise ValueError('Nonfinite JSON value')


def decode(raw):
    return json.loads(raw,object_pairs_hook=unique_object,parse_constant=reject_constant)


def checked_path(path):
    path=Path(path)
    require('..' not in path.parts,'Path traversal rejected')
    path=path.absolute()
    for part in (*reversed(path.parents),path):
        require(not part.is_symlink(),'Symlink component rejected')
    return path


def fixed_path(root,relative):
    relative=Path(relative)
    require(not relative.is_absolute() and '..' not in relative.parts,'Invalid fixed path')
    return checked_path(checked_path(root)/relative)


def read_bytes(path,limit):
    path=checked_path(path)
    require(stat.S_ISREG(path.lstat().st_mode),'Not a regular file')
    with os.fdopen(os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK),'rb') as stream:
        before=os.fstat(stream.fileno())
        require(stat.S_ISREG(before.st_mode) and before.st_nlink==1,'Not a single regular file')
        require(before.st_size<=limit,'Oversized input')
        raw=stream.read(limit+1);after=os.fstat(stream.fileno());current=path.stat(follow_symlinks=False)
    identity=lambda s:(s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns)
    require(len(raw)<=limit and identity(before)==identity(after)==identity(current),'Input changed during read')
    return raw


def validate_public(data):
    fields(data,set(META)|{'totals','batches'})
    require(type(data['schema_version']) is int and type(data['batch_count']) is int and type(data['batch_size_limit']) is int,'Invalid integer metadata')
    require({k:data[k] for k in META}==META,'Public metadata changed')
    fields(data['totals'],COUNTS)
    require(all(type(data['totals'][k]) is int for k in COUNTS) and data['totals']==TOTALS,'Public totals changed')
    require(type(data['batches']) is list and len(data['batches'])==143,'Batch count changed')
    sums={k:0 for k in COUNTS};links=[]
    for index,batch in enumerate(data['batches'],1):
        fields(batch,'batch_id counts public_proposal_links')
        require(batch['batch_id']==f'SP-{index:03d}','Batch identity/order changed')
        count=batch['counts'];fields(count,COUNTS)
        expected=14 if index==143 else 20
        require(all(type(count[k]) is int and 0<=count[k]<=expected for k in COUNTS),'Invalid batch count')
        require(count['records']==expected,'Batch denominator changed')
        require(sum(count[k] for k in TIERS.values())==expected,'Term counts do not partition records')
        require(count['integrated_preliminary']+count['standalone_preliminary']==count['preliminary_artifacts'],'Preliminary split mismatch')
        require(count['preliminary_artifacts']+count['public_proposals']<=expected,'Artifact overlap impossible')
        require(type(batch['public_proposal_links']) is list and len(batch['public_proposal_links'])==count['public_proposals'],'Public link count mismatch')
        for link in batch['public_proposal_links']:
            fields(link,'title url');require(link in PUBLIC_LINKS,'Unreviewed public title or URL');links.append(link)
        for k in COUNTS:sums[k]+=count[k]
    require(sums==TOTALS and links==PUBLIC_LINKS,'Aggregate sums or public link order changed')
    require(digest(canonical(data))==CONTENT_SHA256,'Reviewed aggregate content changed')


def read_public(root=ROOT):
    raw=read_bytes(fixed_path(root,INPUT),256*1024)
    require(digest(raw)==INPUT_SHA256,'Reviewed aggregate input digest mismatch')
    data=decode(raw);validate_public(data);return data


def source_read(path,source_root,expected_sha,expected_bytes,cache):
    p=checked_path(path);source_root=checked_path(source_root)
    require(p.is_relative_to(source_root) and p!=source_root,'Source outside explicit root')
    require(type(expected_bytes) is int and 0<expected_bytes<=8*1024*1024,'Invalid source size')
    if p not in cache:
        cache[p]=read_bytes(p,8*1024*1024)
    raw=cache[p]
    require(len(raw)==expected_bytes and digest(raw)==expected_sha,'Pinned source bytes changed')
    return raw


def verify_artifact(item,source_root,cache):
    artifact=item['artifact']
    base={'path','bytes','sha256','record_canonical_sha256'}
    require(type(artifact) is dict and set(artifact) in (base|{'line_1based'},base|{'json_pointer'}),'Unexpected artifact fields')
    raw=source_read(artifact['path'],source_root,artifact['sha256'],artifact['bytes'],cache)
    if 'line_1based' in artifact:
        n=artifact['line_1based'];lines=raw.splitlines()
        require(type(n) is int and 1<=n<=len(lines),'Invalid record line')
        record=decode(lines[n-1])
    else:
        pointer=artifact['json_pointer'];record=decode(raw)
        require(type(pointer) is str and (pointer=='' or re.fullmatch(r'/(?:records|cases)/(?:0|[1-9][0-9]*)',pointer)),'Unsupported JSON pointer')
        if pointer:
            _,key,n=pointer.split('/')
            require(type(record) is dict and key in record and type(record[key]) is list and int(n)<len(record[key]),'Record pointer missing')
            record=record[key][int(n)]
    require(type(record) is dict,'Artifact record is not an object')
    identities=[record[k] for k in ('record_id','case_id') if k in record]
    require(identities==[item['record_id']],'Artifact record identity mismatch')
    require(digest(canonical(record))==artifact['record_canonical_sha256'],'Artifact record digest mismatch')


def verify_private_inputs(screening,bridge_path,source_root):
    """Verify source data; no publication, execution or state transition follows here."""
    root=checked_path(source_root);require(root.is_dir(),'Source root missing')
    screening=checked_path(screening);bridge_path=checked_path(bridge_path)
    require(screening.is_relative_to(root) and bridge_path.is_relative_to(root),'Input outside source root')
    bridge_raw=read_bytes(bridge_path,64*1024)
    require(digest(bridge_raw)==BRIDGE_SHA256,'Private bridge digest mismatch')
    bridge=decode(bridge_raw)
    fields(bridge,'schema_version bridge_id as_of_date_utc source_main_commit restriction evidence_scope source_clearance screening_source preliminary_records public_proposals counts join_checks')
    require(type(bridge['schema_version']) is int and bridge['schema_version']==1,'Invalid private schema')
    require(bridge['bridge_id']==PARTITION+'-private-bridge','Private bridge identity changed')
    require(bridge['restriction']=='LOCAL_ONLY_DO_NOT_COMMIT_SERVE_UPLOAD_OR_USE_AS_MODEL_INPUT','Private restriction changed')
    fields(bridge['screening_source'],'path bytes sha256')
    require(checked_path(bridge['screening_source']['path'])==screening and bridge['screening_source']['sha256']==SCREENING_SHA256,'Screening source binding changed')
    cache={};src=bridge['screening_source'];raw=source_read(screening,root,src['sha256'],src['bytes'],cache)
    rows=[decode(line) for line in raw.splitlines()]
    require(len(rows)==2854,'Screening row count changed')
    ids=[]
    for row in rows:
        require(type(row) is dict and re.fullmatch(r'ZF-[0-9a-f]{16}',row.get('record_id','')),'Invalid screening identity')
        require(row['admitted'] is False and row['gold'] is False and row['privacy_review_status']=='NOT_REVIEWED_LOCAL_ONLY' and row['answer_correctness']=='UNKNOWN' and row['qa_pair_status']=='NOT_ASSEMBLED_OR_REVIEWED' and row['model_run_status']=='NOT_RUN','Screening status promotion')
        require(row['term_tier'] in TIERS and type(row['version_screening']['mentions']) is list and type(row['source_quality']['existing_flags']) is list and type(row['official_document_links']['urls']) is list,'Invalid consumed metadata')
        ids.append(row['record_id'])
    require(len(set(ids))==2854,'Duplicate screening record')
    require(type(bridge['preliminary_records']) is list and len(bridge['preliminary_records'])==50 and type(bridge['public_proposals']) is list and len(bridge['public_proposals'])==9,'Bridge count changed')
    prelim_ids=[];public_ids=[];integrated=0
    for item in bridge['preliminary_records']:
        fields(item,'record_id integration_status artifact restriction')
        require(item['integration_status'] in ('INTEGRATED','STANDALONE_ONLY') and item['restriction']=='LOCAL_ONLY_NO_EXTERNAL_SHARING_CLEARANCE','Preliminary boundary changed')
        require(('line_1based' in item['artifact'])==(item['integration_status']=='INTEGRATED'),'Integration locator mismatch')
        verify_artifact(item,root,cache);prelim_ids.append(item['record_id']);integrated+=item['integration_status']=='INTEGRATED'
    public_links=[]
    for item in bridge['public_proposals']:
        fields(item,'record_id title url artifact publication_scope')
        require(item['publication_scope']=='EXISTING_PUBLIC_EDITORIAL_PROPOSAL_NOT_VALIDATED_ANSWER','Public proposal boundary changed')
        verify_artifact(item,root,cache);public_ids.append(item['record_id']);public_links.append({k:item[k] for k in ('title','url')})
    require(prelim_ids==sorted(set(prelim_ids)) and public_ids==sorted(set(public_ids)),'Bridge ID duplication/order')
    require(not set(prelim_ids)&set(public_ids) and (set(prelim_ids)|set(public_ids))<=set(ids),'Bridge membership/overlap mismatch')
    require(integrated==34 and public_links==PUBLIC_LINKS,'Bridge accounting changed')
    # join_checks is prior source-preparation evidence, not a newly executed historical comparison.
    return rows,bridge,{'screening_sha256':digest(raw),'bridge_sha256':digest(bridge_raw),'verified_source_files':len(cache),'verified_artifact_records':59},[screening,bridge_path,*cache]


def derive_plan(rows,bridge):
    """Construct the public object only from whitelisted counters and approved links."""
    preliminary={x['record_id']:x for x in bridge['preliminary_records']}
    published={x['record_id']:x for x in bridge['public_proposals']}
    ordered=sorted(rows,key=lambda x:x['record_id']);batches=[];private=[]
    for start in range(0,len(ordered),20):
        group=ordered[start:start+20];bid=f'SP-{start//20+1:03d}';counts={k:0 for k in COUNTS};links=[]
        for row in group:
            rid=row['record_id'];counts['records']+=1;counts[TIERS[row['term_tier']]]+=1
            flags={'version_mentions':bool(row['version_screening']['mentions']),'quality_flags':bool(row['source_quality']['existing_flags']),'unreviewed_document_links':bool(row['official_document_links']['urls'])}
            for k,value in flags.items():counts[k]+=value
            preliminary_item=preliminary.get(rid);public_item=published.get(rid)
            if preliminary_item:
                counts['preliminary_artifacts']+=1
                counts['integrated_preliminary' if preliminary_item['integration_status']=='INTEGRATED' else 'standalone_preliminary']+=1
            public_link=None
            if public_item:
                counts['public_proposals']+=1;public_link={k:public_item[k] for k in ('title','url')};links.append(public_link)
            private.append({'batch_id':bid,'record_id':rid,'source_url':row['source_url'],'archive_member':row['archive_member'],'screening_row_sha256':digest(canonical(row)),'scope_status':'UNADMITTED_SCREENING_RECORD_LOCAL_ONLY','feature_flags':flags,'preliminary_artifact':preliminary_item,'public_proposal':public_link})
        batches.append({'batch_id':bid,'counts':counts,'public_proposal_links':links})
    totals={k:sum(x['counts'][k] for x in batches) for k in COUNTS}
    public={**META,'totals':totals,'batches':batches}
    return public,private


def private_result(screening,bridge,source_root):
    rows,source,receipt,paths=verify_private_inputs(screening,bridge,source_root)
    public,private=derive_plan(rows,source);validate_public(public)
    require(digest(encoded(public))==INPUT_SHA256,'Independent aggregate reference mismatch')
    require(len(private)==2854 and {x['record_id'] for x in private}=={x['record_id'] for x in rows},'Incomplete private membership')
    return public,private,receipt,paths


def open_directory(path):
    """Pin each directory component without following a symlink ancestor."""
    path=checked_path(path)
    fd=os.open(path.anchor,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            next_fd=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
            os.close(fd);fd=next_fd
        return fd
    except BaseException:
        os.close(fd);raise


def write_new(name,raw,*,directory_fd):
    require(type(name) is str and Path(name).name==name and name not in ('.','..'),'Invalid output basename')
    with os.fdopen(os.open(name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=directory_fd),'wb') as stream:
        stream.write(raw)


def same_directory(path,fd):
    path=checked_path(path);current=path.stat(follow_symlinks=False);pinned=os.fstat(fd)
    require(stat.S_ISDIR(current.st_mode) and (current.st_dev,current.st_ino)==(pinned.st_dev,pinned.st_ino),'Output directory changed during write')


def plan(screening,bridge,source_root,out,repository_root=ROOT):
    public,private,inputs,input_paths=private_result(screening,bridge,source_root)
    out=checked_path(out);repo=checked_path(repository_root)
    require(not out.exists() and not out.is_relative_to(repo) and not repo.is_relative_to(out),'Output must be new and outside repository')
    for p in input_paths:
        require(not out.is_relative_to(p.parent) and not p.is_relative_to(out),'Output overlaps a source directory')
    outputs={'public-aggregate.json':encoded(public),'private-record-map.jsonl':b''.join(canonical(x)+b'\n' for x in private)}
    require(len(outputs['private-record-map.jsonl'])<=4*1024*1024,'Oversized private result')
    receipt={'schema_version':1,'partition_id':PARTITION,'result':'COMPLETE_PRIVATE_PLAN_NOT_QA_REVIEW','record_count':2854,'batch_count':143,'restriction':'PRIVATE_DIRECTORY_DO_NOT_PUBLISH','inputs':inputs,'outputs':{name:{'bytes':len(raw),'sha256':digest(raw)} for name,raw in outputs.items()},'observed_checks':{'source_hashes_and_record_locators':True,'complete_unique_membership':True,'independent_public_reference_match':True},'historical_queue_equality':'NOT_REVERIFIED_BY_PLANNER','model_run':'NOT_RUN','device_run':'NOT_RUN'}
    # All validation precedes creation. A failed write leaves no successful receipt.
    parent_fd=open_directory(out.parent);out_fd=None
    try:
        os.mkdir(out.name,mode=0o700,dir_fd=parent_fd)
        out_fd=os.open(out.name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=parent_fd)
        same_directory(out,out_fd)
        for name,raw in outputs.items():
            write_new(name,raw,directory_fd=out_fd)
            same_directory(out,out_fd)
        try:
            write_new('receipt.json',encoded(receipt),directory_fd=out_fd)
            same_directory(out,out_fd)
        except BaseException as exc:
            # Revoke this operation's completion marker if its final check fails.
            # An exclusive-create collision is not ours to remove.
            if not isinstance(exc,FileExistsError):
                try:os.unlink('receipt.json',dir_fd=out_fd)
                except FileNotFoundError:pass
            raise
        return receipt
    finally:
        if out_fd is not None:os.close(out_fd)
        os.close(parent_fd)


def select_batch(screening,bridge,source_root,batch_id):
    require(type(batch_id) is str and re.fullmatch(r'SP-[0-9]{3}',batch_id),'Invalid exact batch ID')
    public,private,_,_=private_result(screening,bridge,source_root)
    require(batch_id in {x['batch_id'] for x in public['batches']},'Unknown batch ID')
    selected=[x for x in private if x['batch_id']==batch_id]
    return {'schema_version':1,'partition_id':PARTITION,'batch_id':batch_id,'restriction':'LOCAL_ONLY_DO_NOT_UPLOAD_OR_USE_AS_MODEL_INPUT','operation':'SELECTION_ONLY_NOT_REVIEW_OR_EXECUTION','records':selected}


def esc(value):
    return html.escape(str(value),quote=True)


def render(data):
    scopes=''.join('<p>'+esc(data['scope'][k])+'</p>' for k in ('partition','preliminary_artifacts','public_proposals','source_clearance','quality_flags','version_mentions','unreviewed_document_links'))
    public_links=''.join('<li><a href="'+esc(x['url'])+'">'+esc(x['title'])+'</a></li>' for x in PUBLIC_LINKS)
    options=''.join('<option value="'+key+'">'+label+'</option>' for key,label in [('all','All planning groups'),('quality','With existing quality flags'),('versions','With version-pattern mentions'),('document_links','With unreviewed official-link leads'),('preliminary','With local preliminary artifacts'),('published','With published proposals')])
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{esc(data['title'])} · Zebra research prototype</title><link rel="stylesheet" href="/batch-review/style.css"><script type="module" src="/batch-review/app.js"></script></head>
<body><a class="skip-link" href="#batch-main">Skip to batch explorer</a><header class="site-header"><a href="/">Zebra research prototype</a><a href="/research-cases/">Editorial dataset</a></header><main id="batch-main" class="batch-review">
<section class="hero"><p class="eyebrow">ARCHIVE PLANNING / SNAPSHOT 11 NOV 2026 (UTC)</p><h1>Plan reviews across the archive</h1><p>{esc(data['scope']['coverage'])}</p><p>These are new planning groups over the existing local index. Filtering does not analyze a question, validate an answer or run a model.</p></section>
<section class="stats-grid" aria-label="Snapshot counts"><div class="stat"><strong>2,854</strong><span>Parsed screening records</span></div><div class="stat"><strong>143</strong><span>New planning groups</span></div><div class="stat"><strong>50</strong><span>Local preliminary artifacts</span></div><div class="stat"><strong>9</strong><span>Existing public proposals</span></div></section>
<p class="scope-note">The 50 preliminary records comprise 34 integrated records and 16 standalone records. They are separate from the nine public proposals. Artifact existence is not completed quality/privacy review or Q&amp;A admission.</p>
<section class="explorer" aria-labelledby="explorer-title"><h2 id="explorer-title">Explore the planning groups</h2><div class="controls"><label for="batch-filter">Show groups<select id="batch-filter" disabled>{options}</select></label><label for="batch-search">Planning-group ID<input id="batch-search" disabled type="search" maxlength="6" placeholder="SP-027" autocomplete="off" spellcheck="false"></label></div>
<p id="batch-summary" aria-live="polite">The fixed snapshot and public proposals are available below. Interactive filtering requires JavaScript.</p><p class="scope-note">{esc(data['scope']['filter_counts'])}</p><p id="batch-error" role="alert" hidden></p><p id="batch-empty" hidden>No planning groups match these controls.</p><div id="batch-results" class="batch-list"></div><div class="pagination"><button id="batch-prev" type="button" disabled>Previous</button><span id="batch-page" aria-live="polite"></span><button id="batch-next" type="button" disabled>Next</button></div><noscript><p>Interactive filtering needs JavaScript. You can still read the scope and public proposals below or open the aggregate JSON.</p></noscript></section>
<section class="scope" aria-labelledby="scope-title"><h2 id="scope-title">What the counts mean</h2>{scopes}<p>Rule categories are inherited keyword matches, not human topic labels. No match does not mean a question is outside software scope. The original archive is dated 26 October 2026; this is a fixed planning snapshot, not a live forum or progress feed.</p><p>Private membership and source locators remain in the local planning files. The historical 143-batch state was not recovered. No official Zebra page is changed and no new device, reader or model experiment is performed by this tool.</p><p><a href="/batch-review/data.json">Open the aggregate-only JSON</a> · <a href="/method-analysis/">Overall method analysis</a></p></section>
<section class="published" aria-labelledby="published-title"><h2 id="published-title">Continue from existing public proposals</h2><ul>{public_links}</ul></section></main><footer class="site-footer"><p>Independent student research. Read-only planning, not official Zebra support or a verified answer dataset.</p></footer></body></html>
'''


def outputs(root=ROOT):
    data=read_public(root)
    return {'index.html':render(data).encode(),'data.json':encoded(data)}


def build(root=ROOT,check=False):
    generated=outputs(root);paths={name:fixed_path(root,OUTPUT/name) for name in generated}
    for name,path in paths.items():
        require(not path.exists() or path.is_file(),'Output is not a regular file')
        require(len(generated[name])<=256*1024,'Oversized public output')
    if check:
        for name,path in paths.items():require(path.is_file() and path.read_bytes()==generated[name],'Generated output missing or stale')
    else:
        for name,path in paths.items():path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(generated[name])
    return tuple(paths)


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__);modes=parser.add_mutually_exclusive_group();modes.add_argument('--plan',action='store_true');modes.add_argument('--select');modes.add_argument('--check',action='store_true')
    for name in ('screening','bridge','source-root','out'):parser.add_argument('--'+name)
    args=parser.parse_args(argv)
    try:
        private_mode=args.plan or args.select is not None
        if private_mode:
            require(all((args.screening,args.bridge,args.source_root)),'Private mode requires explicit source inputs')
            require(bool(args.out)==bool(args.plan),'Only --plan requires --out')
            if args.plan:
                receipt=plan(args.screening,args.bridge,args.source_root,args.out);print(json.dumps({'result':receipt['result'],'record_count':receipt['record_count'],'batch_count':receipt['batch_count']}))
            else:sys.stdout.buffer.write(encoded(select_batch(args.screening,args.bridge,args.source_root,args.select)))
        else:
            require(not any((args.screening,args.bridge,args.source_root,args.out)),'Source arguments require an explicit private mode')
            print('\n'.join(build(check=args.check)))
    except (ValueError,OSError,TypeError,KeyError,IndexError) as exc:
        print('Batch planning/build refused: '+str(exc),file=sys.stderr);return 1
    return 0


if __name__=='__main__':
    raise SystemExit(main())
