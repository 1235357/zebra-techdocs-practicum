"""Run both methods against the same existing three development questions."""
import json, datetime
from pathlib import Path
import retrieve, retrieve_v0
root=Path(__file__).resolve().parent
source=json.loads((root/'faq-cache.json').read_text())
# Repository-relative contract: no customer data.
contract=json.loads((root.parent.parent/'evaluation/pilot-case-contract.json').read_text())
for label,method in [('v0',retrieve_v0.retrieve),('v1',retrieve.retrieve)]:
 rows=[]
 for case in contract['cases']:
  hits=method(case['question'],source['records'])
  rows.append({'case_id':case['id'],'question':case['question'],'expected_url':case['source_url'],'top1_matches_expected':bool(hits and hits[0]['url']==case['source_url']),'hits':[{k:h[k] for k in ['question','url','score']} for h in hits]})
 result={'method':label,'executed_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source_sha256':source['sha256'],'partition':'development_only_used_for_tuning_NOT_held_out','model_run_status':'NOT_RUN','device_test_status':'NOT_RUN','results':rows}
 (root/('comparison_'+label+'.json')).write_text(json.dumps(result,indent=2))
 print(label,sum(r['top1_matches_expected'] for r in rows),'/',len(rows))
