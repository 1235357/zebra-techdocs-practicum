"""Canonical UTC syntax regressions; all mutations are local test fixtures."""
import copy
import json
from pathlib import Path
import unittest
from backend.contracts import StartupError, canonical_json
from backend.research_contracts import timestamp, validate_projection, hash_text, assemble_model_input

ROOT = Path(__file__).resolve().parents[1]

class ResearchTimestampTests(unittest.TestCase):
    def test_ascii_valid_dates_and_nullable(self):
        for value in ('2026-10-25T09:35:08Z', '2000-02-29T00:00:00Z', '0001-01-01T00:00:00Z', '9999-12-31T23:59:59Z'):
            self.assertIsNone(timestamp(value))
        self.assertIsNone(timestamp(None, nullable=True))
        with self.assertRaises(StartupError):timestamp(None)

    def test_non_ascii_years_rejected(self):
        for value in ('２０２５-01-01T00:00:00Z', '٢٠٢٥-01-01T00:00:00Z', '२०२५-01-01T00:00:00Z', '2０25-01-01T00:00:00Z'):
            with self.subTest(value=value), self.assertRaises(StartupError):timestamp(value)

    def test_every_numeric_position_rejects_unicode_digits(self):
        base='2026-10-25T09:35:08Z'
        for alphabet in ('０１２３４５６７８９','٠١٢٣٤٥٦٧٨٩'):
            for pos,character in enumerate(base):
                if character in '0123456789':
                    value=base[:pos]+alphabet[int(character)]+base[pos+1:]
                    with self.subTest(value=value), self.assertRaisesRegex(StartupError,'invalid UTC time'):
                        timestamp(value)

    def test_nonstring_values_rejected(self):
        for value in (True, 2026, [], {}, b'2026-01-01T00:00:00Z'):
            with self.subTest(value=value), self.assertRaises(StartupError):timestamp(value)

    def test_non_ascii_other_fields_rejected(self):
        for value in ('2026-０１-01T00:00:00Z', '2026-01-０１T00:00:00Z', '2026-01-01T００:00:00Z', '2026-01-01T00:００:00Z', '2026-01-01T00:00:００Z'):
            with self.subTest(value=value), self.assertRaises(StartupError):timestamp(value)

    def test_invalid_calendar_and_noncanonical_forms_rejected(self):
        for value in ('1900-02-29T00:00:00Z', '2026-02-30T00:00:00Z', '2026-01-01T24:00:00Z', '2026-01-01T00:00:60Z', '2026-1-01T00:00:00Z', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00.0Z', '2026-01-01t00:00:00z', '2026-01-01T00:00:00Z\n'):
            with self.subTest(value=value), self.assertRaises(StartupError):timestamp(value)

    def test_consistent_run_receipt_unicode_mutation_rejected(self):
        data=json.loads((ROOT/'research-evidence/d1-20261025/research_public.candidate.json').read_text())
        for value in ('２０２５-01-01T00:00:00Z', '٢٠٢٥-01-01T00:00:00Z'):
            fixture=copy.deepcopy(data)
            fixture['executionReceipts'][0]['observedAt']=value
            fixture['cases'][0]['runs'][0]['observedAt']=value
            with self.subTest(value=value), self.assertRaises(StartupError):validate_projection(fixture)

    def test_receipt_free_terminal_run_timestamp_rejected(self):
        data=json.loads((ROOT/'research-evidence/d1-20261025/research_public.candidate.json').read_text())
        data['executionReceipts']=[]
        run=data['cases'][0]['runs'][0]
        run.update(executionStatus='ERROR', output=None, executionEvidenceId=None,
                   reviewStatus='NOT_REVIEWED', exclusionReasons=['Synthetic fixture failure'])
        validate_projection(data)
        run['observedAt']='2026-10-25T09:35:0٨Z'
        with self.assertRaisesRegex(StartupError,'invalid UTC time'):validate_projection(data)

    def test_rehashed_document_timestamp_rejected(self):
        data=json.loads((ROOT/'data/research_public.json').read_text())
        case=data['cases'][0];condition=case['conditions'][1]
        doc={'id':'SYNTHETIC-TIME','url':'https://techdocs.zebra.com/synthetic-fixture',
             'documentVersion':'SYNTHETIC','observedAt':'2026-10-25T09:35:08Z',
             'contentText':'Synthetic time validation fixture, not technical evidence.',
             'contentSha256':'','publicationReviewId':'SYNTHETIC-PUB'}
        doc['contentSha256']=hash_text(doc['contentText'])
        condition['documents']=[doc];condition['preparationStatus']='PREPARED'
        data['publicationReceipts'].append({'id':'SYNTHETIC-PUB','status':'APPROVED',
            'scope':'PUBLIC_DOCUMENT','artifactSha256s':[doc['contentSha256']],
            'authorityBasis':'Synthetic fixture only'})
        def rebind():
            condition['documentPacketSha256']=hash_text(canonical_json(condition['documents']))
            condition['modelInputText']=assemble_model_input(case['question'],condition['neutralInstructions'],condition['documents'])
            condition['modelInputSha256']=hash_text(condition['modelInputText'])
            case['runs'][1]['modelInputSha256']=condition['modelInputSha256']
            hashes=data['publicationReceipts'][0]['artifactSha256s']
            if condition['modelInputSha256'] not in hashes:hashes.append(condition['modelInputSha256'])
        rebind();validate_projection(data)
        doc['observedAt']='2026-10-25T09:35:0٨Z';rebind()
        with self.assertRaisesRegex(StartupError,'invalid UTC time'):validate_projection(data)

    def test_real_saved_projection_remains_unchanged(self):
        path=ROOT/'research-evidence/d1-20261025/research_public.candidate.json'
        raw=path.read_bytes();data=json.loads(raw);before=copy.deepcopy(data)
        validate_projection(data)
        self.assertEqual(data,before)
        self.assertEqual(path.read_bytes(),raw)
