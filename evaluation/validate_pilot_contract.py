"""Offline contract checks only. Does not run or grade an AI/device experiment."""
import json
from pathlib import Path
from urllib.parse import urlparse

def validate(data):
    assert data['schema_version'] == 1
    assert data['status'] == 'proposed_public_source_contract_not_client_approved'
    ids=set()
    for case in data['cases']:
        assert case['id'] not in ids, 'duplicate case ID'
        ids.add(case['id'])
        assert case['partition']=='development_only'
        assert case['real_customer_ticket'] is False
        assert case['source_contains_answer'] is True
        source=urlparse(case['source_url'])
        assert source.scheme=='https' and source.hostname=='techdocs.zebra.com'
        assert source.path.startswith('/datawedge/15-0/') and source.fragment
        for key in ['required_answer_points','avoid_claims','clarification_candidates','user_visible_output','acceptance_checks']:
            assert isinstance(case[key],list) and case[key] and all(isinstance(v,str) and v.strip() for v in case[key])
        assert case['model_run_status']=='NOT_RUN'
        assert case['device_test_status']=='NOT_RUN'
        assert case['expert_review_status']=='PENDING'
    assert ids=={'DW-FAQ-001','DW-FAQ-002','DW-FAQ-003'}
    return len(ids)

if __name__=='__main__':
    import copy
    data=json.loads(Path(__file__).with_name('pilot-case-contract.json').read_text())
    assert validate(data)==3
    checks=1
    changes=[lambda d:d['cases'].append(copy.deepcopy(d['cases'][0])),lambda d:d['cases'][0].update(real_customer_ticket=True),lambda d:d['cases'][0].update(model_run_status='PASS'),lambda d:d['cases'][0].update(device_test_status='PASS'),lambda d:d['cases'][0].update(source_url='https://example.com/fake'),lambda d:d['cases'][0].update(required_answer_points=[]),lambda d:d['cases'][0].update(partition='held_out')]
    for change in changes:
        altered=copy.deepcopy(data);change(altered)
        try:validate(altered)
        except AssertionError:checks+=1
        else:raise AssertionError('invalid contract accepted')
    print(f'PASS: {checks} contract checks; 3 development cases. Model/device/expert tests NOT RUN.')
