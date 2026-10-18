"""Standalone context collection helper, NOT a compatibility decision engine.
Official rationale: https://techdocs.zebra.com/datawedge/15-0/guide/matrix/
Run isolated synthetic tests: python context_check.py
No network, model, device access or external writes. Not yet wired into the UI.
"""
import unittest

FIELDS = ('device_model', 'android_version', 'build_version', 'scan_engine',
          'datawedge_version', 'feature')
UNKNOWN = {'unknown', 'n/a', 'not known', '?'}

def inspect_context(context):
    """Identify missing facts; even complete facts cannot establish support.

    Version fields are opaque strings, not sortable numbers. A blank user field
    is unknown; it is NOT an official matrix declaration of no dependency.
    No license credential, serial number or personal identifier is accepted.
    """
    if not isinstance(context, dict) or set(context) - set(FIELDS):
        raise ValueError('Only the six documented context fields are accepted')
    missing = []
    for key in FIELDS:
        value = context.get(key)
        if value is not None and (not isinstance(value, str) or len(value) > 160):
            raise ValueError('Context values must be strings of at most 160 characters')
        if value is None or not value.strip() or value.strip().lower() in UNKNOWN:
            missing.append(key)
    return {'compatibility': 'UNKNOWN',
            'stage': 'NEED_CONTEXT' if missing else 'NEED_VERIFIED_FEATURE_ROW',
            'missing_fields': missing,
            'license_requirement': 'UNVERIFIED',
            'device_test': 'NOT_RUN'}

class ContextTests(unittest.TestCase):
    def test_empty(self):
        self.assertEqual(inspect_context({})['missing_fields'], list(FIELDS))
    def test_complete_does_not_claim_support(self):
        result = inspect_context(dict.fromkeys(FIELDS, 'synthetic fixture'))
        self.assertEqual(result['stage'], 'NEED_VERIFIED_FEATURE_ROW')
        self.assertEqual(result['compatibility'], 'UNKNOWN')
    def test_unknown_is_not_no_dependency(self):
        for value in ('', ' ', 'UNKNOWN', 'n/a', '?', None):
            self.assertIn('device_model', inspect_context({'device_model':value})['missing_fields'])
    def test_reject_identifiers_and_credentials(self):
        for key in ('serial_number', 'license_key', 'password'):
            with self.assertRaises(ValueError):
                inspect_context({key:'synthetic'})
    def test_bounds_and_types(self):
        for value in (1, [], {}, 'x'*161):
            with self.assertRaises(ValueError):
                inspect_context({'feature':value})
        with self.assertRaises(ValueError):
            inspect_context([])
    def test_no_mutation(self):
        value = {'feature': ' scan '}
        inspect_context(value)
        self.assertEqual(value, {'feature':' scan '})

if __name__ == '__main__':
    unittest.main(verbosity=2)
