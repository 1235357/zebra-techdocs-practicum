"""Reproduce v2 on the existing development cases, without any model call."""
import datetime
import json
from pathlib import Path
from retrieve_v2 import retrieve

root = Path(__file__).resolve().parent
source = json.loads((root / 'faq-cache.json').read_text())
contract = json.loads((root.parent.parent / 'evaluation/pilot-case-contract.json').read_text())
results = []
for case in contract['cases']:
    hits = retrieve(case['question'], source['records'])
    results.append({'case_id': case['id'], 'expected_url': case['source_url'],
                    'top1_matches_expected': bool(hits and hits[0]['url'] == case['source_url']),
                    'hits': [{k: h[k] for k in ['question', 'url', 'score']} for h in hits]})
result = {'method': 'title_weighted_length_normalized_v2',
          'executed_at_utc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
          'source_sha256': source['sha256'],
          'partition': 'development_only_used_for_tuning_NOT_held_out',
          'model_run_status': 'NOT_RUN', 'device_test_status': 'NOT_RUN', 'results': results}
(root / 'comparison_v2.json').write_text(json.dumps(result, indent=2))
print(sum(r['top1_matches_expected'] for r in results), '/', len(results), 'development top-1')
