"""Immutable approved research projection; no network, database or import API."""
from copy import deepcopy
from .research_contracts import load_research, hash_text, canonical_json
from .storage import NotFoundError

class PublicResearch:
    def __init__(self, path):
        self._data = load_research(path)
        self.projection_digest = hash_text(canonical_json(self._data))

    def list_cases(self):
        return {'schemaVersion': 1, 'mode': 'PUBLIC_READ_ONLY', 'cases': [
            {'id': c['id'], 'title': c['title'], 'requirementCount': len(c['requirements']),
             'runCount': sum(r['executionStatus'] != 'NOT_RUN' for r in c['runs'])}
            for c in self._data['cases']]}

    def get_case(self, case_id):
        for case in self._data['cases']:
            if case['id'] == case_id:
                return deepcopy(case)
        raise NotFoundError('Public research case not found')
