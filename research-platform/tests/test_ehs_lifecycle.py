"""Repository-self-contained contracts for two questions and one shared EHS note.

Offline software tests only: no Android, SDK, model, device or reader runs.
Frozen baseline main: 7dbdfe597f9e06bf06fa9a51b008b8e0c5bd5160.
"""
import copy
import hashlib
import html
from html.parser import HTMLParser
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import mobile_evidence, vercel_runtime
from backend.app import SECURITY_HEADERS
from test_mobile_evidence_view import no_database_or_network, values
from test_device_readiness import forbid_file_access

ROOT = Path(__file__).resolve().parents[2]
PLATFORM = ROOT / 'research-platform'
INPUT = Path('research-platform/documentation-proposals/ehs-lifecycle.json')
QUESTIONS = INPUT.with_name('ehs-lifecycle-questions.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence')
SCRIPT = ROOT / 'research-platform/tools/build_ehs_lifecycle.py'
ROUTE = '/documentation-proposals/ehs-lifecycle/'
ROUTES = ((ROUTE, 'ehs-lifecycle.html', 'text/html'),
          (ROUTE + 'evidence.json', 'ehs-lifecycle.json', 'application/json'),
          (ROUTE + 'question-only.json', 'ehs-lifecycle-questions.json', 'application/json'))
NAMES = tuple(name for _, name, _ in ROUTES)
EVIDENCE_SHA = 'd33b4b88420a002c9751c7c92cdd21779eb5f772268c0720abe33e2d39b60cfb'
QUESTIONS_SHA = '3e3f214c14af76ab2e35ea3476a5c71591daa983fda3adb66197119f2f729329'
CONTENT_SHA = '365b869b3e82c7d9a68a336c6454b8fe304e392274372966ae2a049b3a41fab1'
QUESTION_CONTENT_SHA = '735cbe9c14f843b047cc975ca07e6d8ee6add363e3029301853d1f5e31d08a90'
IDS = ('ZF-00924fd080651624', 'ZF-fbf5a630bfcb9f4f')
LIMIT = 256 * 1024
spec = importlib.util.spec_from_file_location('ehs_lifecycle_builder', SCRIPT)
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def nodes(value, path=()):
    yield path, value
    if type(value) is dict:
        for key, child in value.items():
            yield from nodes(child, path + (key,))
    elif type(value) is list:
        for index, child in enumerate(value):
            yield from nodes(child, path + (index,))


def at(value, path):
    for key in path:
        value = value[key]
    return value


def mutated(value):
    if type(value) is dict:
        return {**value, '_unreviewed': True}
    if type(value) is list:
        return value + ['unreviewed']
    if type(value) is bool:
        return not value
    if type(value) is int:
        return value + 1
    if type(value) is str:
        return value + ' unreviewed'
    return 'unreviewed'



# Exact dated evolution from reviewed main 41f2a6e4b016ac9bd98987be5d30291f14066aa9.
# SHA-256 and Git blob SHA-1 are deliberately not interchangeable.
# The historical map below/above is retained verbatim; no baseline refresh.
TRANSITIONS_20261111 = (
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/tools/build_method_analysis.py',
        'before': 'af42d25143fa170e9928b5727d9e228ee6cecd5d',
        'after': '55fd9751d66ce3c690e1a6957eb355938447a140',
        'reason': 'Validate and render the dated saved UI-mode observations.',
    },
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/frontend/mobile-evidence/method-analysis.html',
        'before': '152729b71f3f17d510357fee6370b386dc8e4f14',
        'after': '549cf158f1674330d7e05066df919f48eaf26bed',
        'reason': 'Present the complete dated saved inputs, responses and caveats.',
    },
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/frontend/mobile-evidence/method-analysis.css',
        'before': '6f8e156cec794b54c5359c4a89e63df0994bd062',
        'after': '2de2326cbbb1fd201430dadb30adcf1bfd5a34e8',
        'reason': 'Style complete observation text and responsive native expanders.',
    },
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/tests/test_method_analysis.py',
        'before': '8b95c4746050f84ccb39abb52f1854f4d2abb6a4',
        'after': '0d6243eab6df8ae9bdfe33aefebc56180ce774ff',
        'reason': 'Verify the dated observation contract and preserved historical layer.',
    },
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/tests/test_enterprise_browser_listener.py',
        'before': '71e84f14928112d73f7e263c0873ba94cddecfa2',
        'after': 'd751f4a9fbe8cbf25c09f0cf690629f83c5a6b73',
        'reason': 'Evolve the earlier method HTML preservation guard explicitly.',
    },
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/tests/test_scanner_state_case.py',
        'before': '4ac86fbfa02583602d3764f2b4abf33dfd297b84',
        'after': 'f185b937a6074d11cbc8e2105047679f645dd754',
        'reason': 'Consume the validated method HTML transition in the scanner-state preservation check.',
    },
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/tests/test_android_integration.py',
        'before': '39503c836eb5475fe2eeb789517784d94a41f103',
        'after': 'f8f057744f1d5bbf644c6fa6d88bfbd5e22e0b1b',
        'reason': 'Evolve the Android preservation guard after its dependencies.',
    },
    {
        'algorithm': 'git-blob-sha1',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/tests/test_device_readiness.py',
        'before': '3f32253a2f50a1541d7965737a1dd66a9b1f465e',
        'after': 'e40bb6eac25755f9449cd7c5a5feeba0516f0605',
        'reason': 'Evolve the Device Readiness preservation guard after its dependencies.',
    },
)


def apply_historical_transitions_20261111(transitions):
    """Apply only this dated, exact release transition; never refresh a baseline."""
    expected = dict(BASELINE_BLOBS)
    allowed = (
        ('research-platform/tools/build_method_analysis.py', 'Validate and render the dated saved UI-mode observations.'),
        ('research-platform/frontend/mobile-evidence/method-analysis.html', 'Present the complete dated saved inputs, responses and caveats.'),
        ('research-platform/frontend/mobile-evidence/method-analysis.css', 'Style complete observation text and responsive native expanders.'),
        ('research-platform/tests/test_method_analysis.py', 'Verify the dated observation contract and preserved historical layer.'),
        ('research-platform/tests/test_enterprise_browser_listener.py', 'Evolve the earlier method HTML preservation guard explicitly.'),
        ('research-platform/tests/test_scanner_state_case.py', 'Consume the validated method HTML transition in the scanner-state preservation check.'),
        ('research-platform/tests/test_android_integration.py', 'Evolve the Android preservation guard after its dependencies.'),
        ('research-platform/tests/test_device_readiness.py', 'Evolve the Device Readiness preservation guard after its dependencies.'),
    )
    fields = {'algorithm', 'release', 'baseline', 'path', 'before', 'after', 'reason'}
    if type(transitions) not in (tuple, list):
        raise ValueError('Transition ledger must be a tuple or list')
    seen = set()
    for entry in transitions:
        if type(entry) is not dict or set(entry) != fields:
            raise ValueError('Unknown or missing transition fields')
        if any(type(value) is not str for value in entry.values()):
            raise ValueError('Transition fields must be strings')
        path = entry['path']
        if path in seen:
            raise ValueError('Duplicate transition path')
        seen.add(path)
        if path not in expected:
            raise ValueError('Orphan transition path')
        if path not in dict(allowed):
            raise ValueError('Unapproved transition path')
        if entry['algorithm'] != 'git-blob-sha1':
            raise ValueError('Wrong transition algorithm')
        if entry['release'] != 'saved-ui-mode-observations-20261111':
            raise ValueError('Wrong transition release')
        if entry['baseline'] != '41f2a6e4b016ac9bd98987be5d30291f14066aa9':
            raise ValueError('Wrong transition baseline')
        if entry['reason'] != dict(allowed)[path]:
            raise ValueError('Wrong transition reason')
        for key in ('before', 'after'):
            value = entry[key]
            if len(value) != 40 or any(c not in '0123456789abcdef' for c in value):
                raise ValueError('Invalid transition digest')
        if entry['before'] != expected[path]:
            raise ValueError('Broken transition before chain')
        if entry['after'] == entry['before']:
            raise ValueError('No-op transition')
        expected[path] = entry['after']
    if tuple(entry['path'] for entry in transitions) != tuple(path for path, _ in allowed):
        raise ValueError('Exact transition targets and order required')
    return expected


TRANSITIONS_TC21_20261111 = ({'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tools/build_documentation_proposals.py',
  'before': '6ed087da078441eca854d29c467475c9cf6575ab',
  'after': 'a3e12e1586b3aaead199b4c0c569519964abd569',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/frontend/mobile-evidence/documentation-proposals.html',
  'before': '11e87f0449e19dfdf68591fd85f466951c54b450',
  'after': '46e10f5121f5cda4c61967897b3f3500fe7b6e62',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_documentation_proposals.py',
  'before': 'f60168f85c7f193b87a3f855d8c3ddbcabb45976',
  'after': '4ba1a0e0ab3d99617e00763dc474619b20441b9a',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_additional_case_comparison.py',
  'before': 'f6cf456e28a0b56703120ec046eaa622fe5cffe4',
  'after': '41d6d160aafd3ed70137be2511895c312c21ae35',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_broadcast_proposal_integration.py',
  'before': '8c582c21f9fc8687ba8761451677338ea5396987',
  'after': '1156abe801178ad320f58f922c851283a2c633ce',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_ehs_proposal_integration.py',
  'before': 'eb40153376769147828530509c140680aecd718d',
  'after': '1b1b157af392ca56eb67bd0d9165f0f80ad1ffb9',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_emdk_proposal_integration.py',
  'before': '92dacc0d394683a534027f11930dba61e83db322',
  'after': '7d93a307204cbbd041962ca2516f3128b666fb1e',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_enterprise_browser_listener.py',
  'before': 'd751f4a9fbe8cbf25c09f0cf690629f83c5a6b73',
  'after': '447589598a7206d9b1d3530c1f1f6f0f09412bd2',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_scanner_state_case.py',
  'before': 'f185b937a6074d11cbc8e2105047679f645dd754',
  'after': '6a4b3603e472f720c97ffe18a6c248c70aa534d3',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_combined_site_candidate.py',
  'before': 'f65f67f706e9ddff97e261895b0614bf8dcafd9e',
  'after': '72a6cfa17dba7297478d7d1e32ba163ea200e31d',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_method_analysis.py',
  'before': '0d6243eab6df8ae9bdfe33aefebc56180ce774ff',
  'after': '1b6ceca4e0c207db60839260e470d6aa3d722786',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_tc75_pair.py',
  'before': '61a0d39ef4eabd06588ea6428ddd0dda52d9001e',
  'after': '45cbac6631ea910b9274180767de213986dd6b21',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_android_integration.py',
  'before': 'f8f057744f1d5bbf644c6fa6d88bfbd5e22e0b1b',
  'after': 'e5e8348c970439a3dd71f1a8f95ac8ef7038364f',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'tc21-receiver-profile-20261111',
  'baseline': '28aabe44d8e7ccb8919e10a90521f90513ab0fbd',
  'path': 'research-platform/tests/test_device_readiness.py',
  'before': 'e40bb6eac25755f9449cd7c5a5feeba0516f0605',
  'after': 'd5459841ca3eb113dcc243eb77e367ef2131da02',
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'})


def apply_tc21_transitions_20261111(expected, transitions):
    """Validate the fixed second layer without reading any actual file bytes."""
    expected = dict(expected)
    allowed = ('research-platform/tools/build_documentation_proposals.py', 'research-platform/frontend/mobile-evidence/documentation-proposals.html', 'research-platform/tests/test_documentation_proposals.py', 'research-platform/tests/test_additional_case_comparison.py', 'research-platform/tests/test_broadcast_proposal_integration.py', 'research-platform/tests/test_ehs_proposal_integration.py', 'research-platform/tests/test_emdk_proposal_integration.py', 'research-platform/tests/test_enterprise_browser_listener.py', 'research-platform/tests/test_scanner_state_case.py', 'research-platform/tests/test_combined_site_candidate.py', 'research-platform/tests/test_method_analysis.py', 'research-platform/tests/test_tc75_pair.py', 'research-platform/tests/test_android_integration.py', 'research-platform/tests/test_device_readiness.py')
    fields = {'algorithm', 'release', 'baseline', 'path', 'before', 'after', 'reason'}
    if type(transitions) not in (tuple, list):
        raise ValueError('Transition ledger must be a tuple or list')
    seen = set()
    for entry in transitions:
        if type(entry) is not dict or set(entry) != fields:
            raise ValueError('Unknown or missing transition fields')
        if any(type(value) is not str for value in entry.values()):
            raise ValueError('Transition fields must be strings')
        path = entry['path']
        if path in seen:
            raise ValueError('Duplicate transition path')
        seen.add(path)
        if path not in expected:
            raise ValueError('Orphan transition path')
        if path not in allowed:
            raise ValueError('Unapproved transition path')
        for key, value in (('algorithm', 'git-blob-sha1'),
                           ('release', 'tc21-receiver-profile-20261111'),
                           ('baseline', '28aabe44d8e7ccb8919e10a90521f90513ab0fbd'),
                           ('reason', 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.')):
            if entry[key] != value:
                raise ValueError('Wrong transition ' + key)
        for key in ('before', 'after'):
            value = entry[key]
            if len(value) != 40 or any(c not in '0123456789abcdef' for c in value):
                raise ValueError('Invalid transition digest')
        if entry['before'] != expected[path]:
            raise ValueError('Broken transition before chain')
        if entry['after'] == entry['before']:
            raise ValueError('No-op transition')
        expected[path] = entry['after']
    if tuple(entry['path'] for entry in transitions) != allowed:
        raise ValueError('Exact transition targets and order required')
    return expected


def preservation_expectations_tc21_20261111(historical, tc21, root=ROOT):
    """Apply both exact layers before checking every original-map file once."""
    expected = apply_tc21_transitions_20261111(
        apply_historical_transitions_20261111(historical), tc21)
    seen = {entry['path'] for entry in historical} | {entry['path'] for entry in tc21}
    # Actual-byte validation covers every original entry, including paths that
    # have no transition. No preserved file is skipped or repinned from disk.
    for path, wanted in expected.items():
        raw = (root / path).read_bytes()
        actual = hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()
        if actual != wanted:
            label = 'Transition after mismatch: ' if path in seen else 'Preserved baseline mismatch: '
            raise ValueError(label + path)
    return expected


# Third dated transition. Historical maps and both 20261111 ledgers stay fixed.
# Dependencies are pinned Android -> Device Readiness -> EHS; never this file.
TRANSITIONS_PUBLIC_READER_20261113 = ({'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/backend/app.py',
  'before': 'e209c152f46fefcebf7bdfba85cd8a76e112419c',
  'after': '420b53ef83479a768da875059a25b39a67af1c39',
  'reason': 'Register the exact public reader and retained case-review routes.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/backend/vercel_runtime.py',
  'before': 'e0c15c0aa493fe23679510a96546b6534c35ca0c',
  'after': 'c3b27c3d405ec3fe5e459c0f381fa90ae51ea328',
  'reason': 'Select the public reader homepage without changing protected modes.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/tests/test_combined_site_candidate.py',
  'before': '72a6cfa17dba7297478d7d1e32ba163ea200e31d',
  'after': '71014555ed46b8717caaaa9fbcc99c6fa291819b',
  'reason': 'Check the retained evidence homepage at its explicit case-review route.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/tests/test_documentation_proposals.py',
  'before': '4ba1a0e0ab3d99617e00763dc474619b20441b9a',
  'after': 'd015265c20a4c85212dae1c7807843fa77274778',
  'reason': 'Check preserved proposal links at the retained case-review route.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/tests/test_method_analysis.py',
  'before': '1b6ceca4e0c207db60839260e470d6aa3d722786',
  'after': '6b07805e3d57331f500726d6f7c099883fdb83f7',
  'reason': 'Check preserved method-analysis links at the retained case-review route.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/tests/test_source_context_preview.py',
  'before': 'ca5587367c3ead3da6fc468b92e23d02eb033a7a',
  'after': '177587955e307981cacb8932637cc59ec3f2441b',
  'reason': 'Check preserved source-context rendering at the retained case-review route.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/tests/test_workflow_coverage.py',
  'before': 'e5b364333e1fac3aa1013f60570d76106f85dbf9',
  'after': '3fcd55ab81a692650c80fe5755d3d6c291763da7',
  'reason': 'Check preserved workflow rendering at the retained case-review route.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/tests/test_android_integration.py',
  'before': 'e5e8348c970439a3dd71f1a8f95ac8ef7038364f',
  'after': '868ef3ea6e1f34a78f2b7fcb61709404262e237a',
  'reason': 'Extend the Android preservation guard with the explicit public-reader transition.'},
 {'algorithm': 'git-blob-sha1',
  'release': 'public-inline-reader-20261113',
  'baseline': '7184821dfeff8491cfcb7a9649313a48492735a5',
  'path': 'research-platform/tests/test_device_readiness.py',
  'before': 'd5459841ca3eb113dcc243eb77e367ef2131da02',
  'after': 'ab37a945c52b9fc900bd5cc094997aac5fa79cb4',
  'reason': 'Extend the Device Readiness preservation guard after the Android guard.'})


def apply_public_reader_transitions_20261113(expected, transitions):
    """Validate the third dated layer without reading or repinning actual bytes."""
    expected = dict(expected)
    allowed = (('research-platform/backend/app.py',
  'Register the exact public reader and retained case-review routes.'),
 ('research-platform/backend/vercel_runtime.py',
  'Select the public reader homepage without changing protected modes.'),
 ('research-platform/tests/test_combined_site_candidate.py',
  'Check the retained evidence homepage at its explicit case-review route.'),
 ('research-platform/tests/test_documentation_proposals.py',
  'Check preserved proposal links at the retained case-review route.'),
 ('research-platform/tests/test_method_analysis.py',
  'Check preserved method-analysis links at the retained case-review route.'),
 ('research-platform/tests/test_source_context_preview.py',
  'Check preserved source-context rendering at the retained case-review route.'),
 ('research-platform/tests/test_workflow_coverage.py',
  'Check preserved workflow rendering at the retained case-review route.'),
 ('research-platform/tests/test_android_integration.py',
  'Extend the Android preservation guard with the explicit public-reader transition.'),
 ('research-platform/tests/test_device_readiness.py',
  'Extend the Device Readiness preservation guard after the Android guard.'))
    fields = {'algorithm', 'release', 'baseline', 'path', 'before', 'after', 'reason'}
    if type(transitions) not in (tuple, list):
        raise ValueError('Transition ledger must be a tuple or list')
    seen = set()
    for entry in transitions:
        if type(entry) is not dict or set(entry) != fields:
            raise ValueError('Unknown or missing transition fields')
        if any(type(value) is not str for value in entry.values()):
            raise ValueError('Transition fields must be strings')
        path = entry['path']
        if path in seen:
            raise ValueError('Duplicate transition path')
        seen.add(path)
        if path not in expected:
            raise ValueError('Orphan transition path')
        if path not in dict(allowed):
            raise ValueError('Unapproved transition path')
        for key, value in (('algorithm', 'git-blob-sha1'),
                           ('release', 'public-inline-reader-20261113'),
                           ('baseline', '7184821dfeff8491cfcb7a9649313a48492735a5'),
                           ('reason', dict(allowed)[path])):
            if entry[key] != value:
                raise ValueError('Wrong transition ' + key)
        for key in ('before', 'after'):
            value = entry[key]
            if len(value) != 40 or any(c not in '0123456789abcdef' for c in value):
                raise ValueError('Invalid transition digest')
        if entry['before'] != expected[path]:
            raise ValueError('Broken transition before chain')
        if entry['after'] == entry['before']:
            raise ValueError('No-op transition')
        expected[path] = entry['after']
    if tuple(entry['path'] for entry in transitions) != tuple(path for path, _ in allowed):
        raise ValueError('Exact transition targets and order required')
    return expected



TABLE_TRANSITIONS = ({'path': 'research-platform/backend/app.py', 'before': '420b53ef83479a768da875059a25b39a67af1c39', 'after': 'f311c2767f5861fd8a24f6eae325b3a356441938', 'baseline': '5e9a702c7b9a041d2eb91eff5b22bab02e618b27', 'reason': 'Table homepage bounded static export routes and downstream preservation layer.'}, {'path': 'research-platform/tests/test_android_integration.py', 'before': '868ef3ea6e1f34a78f2b7fcb61709404262e237a', 'after': 'a9e16fa7fe06947216f8cd249080e53718d86303', 'baseline': '5e9a702c7b9a041d2eb91eff5b22bab02e618b27', 'reason': 'Table homepage bounded static export routes and downstream preservation layer.'}, {'path': 'research-platform/tests/test_device_readiness.py', 'before': 'ab37a945c52b9fc900bd5cc094997aac5fa79cb4', 'after': '9bafa39606de6edb0793ee5002df9978d649219f', 'baseline': '5e9a702c7b9a041d2eb91eff5b22bab02e618b27', 'reason': 'Table homepage bounded static export routes and downstream preservation layer.'})
def apply_table_transition(expected, entries=TABLE_TRANSITIONS):
    if entries != TABLE_TRANSITIONS:
        raise ValueError('Exact table transitions required')
    result = dict(expected)
    for entry in entries:
        if result.get(entry['path']) != entry['before']:
            raise ValueError('Transition after mismatch: ' + entry['path'])
        result[entry['path']] = entry['after']
    return result


OEM_TABLE_TRANSITIONS = ({'path': 'research-platform/backend/app.py', 'before': 'f311c2767f5861fd8a24f6eae325b3a356441938', 'after': '693427e98363351f1c57482ee95bb3d92654f79a'}, {'path': 'research-platform/tests/test_android_integration.py', 'before': 'a9e16fa7fe06947216f8cd249080e53718d86303', 'after': '4208c06ba9a0902103bbe11610084fe3ff342b4f'}, {'path': 'research-platform/tests/test_device_readiness.py', 'before': '9bafa39606de6edb0793ee5002df9978d649219f', 'after': '53165ac1a9f245d25e62bed9ab04b815ec6871ae'})
def apply_oem_table_transition(expected):
    result = dict(expected)
    for entry in OEM_TABLE_TRANSITIONS:
        if result.get(entry['path']) != entry['before']:
            raise ValueError('OEM table transition mismatch: ' + entry['path'])
        result[entry['path']] = entry['after']
    return result

EMDK_SETUP_TRANSITIONS = (
    ('research-platform/backend/app.py', '693427e98363351f1c57482ee95bb3d92654f79a', 'e5b82b299481d4fd76855ede41fc69102b702550'),
    ('research-platform/tests/test_android_integration.py', '4208c06ba9a0902103bbe11610084fe3ff342b4f', '8e471cb9b1d5370b8e1914552e6df82044e27ad5'),
    ('research-platform/tests/test_device_readiness.py', '53165ac1a9f245d25e62bed9ab04b815ec6871ae', 'd2c7569f48352694df9c40757450517c5bb8a5bd'),
)


def apply_emdk_setup_transition(expected):
    """Keep previous releases pinned while validating the EMDK Setup delta."""
    result = dict(expected)
    for path, before, after in EMDK_SETUP_TRANSITIONS:
        if result.get(path) != before:
            raise ValueError('EMDK Setup transition mismatch: ' + path)
        result[path] = after
    return result


SOFT_SCAN_TRIGGER_TRANSITIONS = (('research-platform/backend/app.py', 'e5b82b299481d4fd76855ede41fc69102b702550', '7fe7451519648615b1895c53e56fcb91f56468db'), ('research-platform/tests/test_android_integration.py', '8e471cb9b1d5370b8e1914552e6df82044e27ad5', '5154b6092909d1a48cb327886bbf5a3b802fcbfd'), ('research-platform/tests/test_device_readiness.py', 'd2c7569f48352694df9c40757450517c5bb8a5bd', '4f5989e6713d30a7937dd7b5d3732de00d87fa12'))
 

EMDK_SCAN_LIFECYCLE_TRANSITIONS = (('research-platform/backend/app.py', '7fe7451519648615b1895c53e56fcb91f56468db', '7a4fe59ed900b4dc32a247146609d3704b86ca50'), ('research-platform/tests/test_android_integration.py', '5154b6092909d1a48cb327886bbf5a3b802fcbfd', 'a59506f388ad0a54e4ccdf44e5e7818f4c6e8b62'), ('research-platform/tests/test_device_readiness.py', '4f5989e6713d30a7937dd7b5d3732de00d87fa12', 'defd737ada442cb7be9274879874c0697fe1e9f4'))
  
STAGENOW_TARGET_TRANSITIONS = (('research-platform/backend/app.py', '7a4fe59ed900b4dc32a247146609d3704b86ca50', '5ac70cbe101a5d9d49f3c1fda85188f59b744d84'), ('research-platform/tests/test_android_integration.py', 'a59506f388ad0a54e4ccdf44e5e7818f4c6e8b62', '30ce4a1fbf971fd3e1ec787ef4f6976a75ec789b'), ('research-platform/tests/test_device_readiness.py', 'defd737ada442cb7be9274879874c0697fe1e9f4', '0dc5c2dcb6a31f69104deb1202049cadb2e4c28e'))
  
RFID_REPORTING_TRANSITIONS = (('research-platform/backend/app.py', '5ac70cbe101a5d9d49f3c1fda85188f59b744d84', '95c860f401cd3851fc763ba4c0a1cf8b02ebe072'), ('research-platform/tests/test_android_integration.py', '30ce4a1fbf971fd3e1ec787ef4f6976a75ec789b', '0f40de2aaf4554dce3e31e54428832012dbd7c8c'), ('research-platform/tests/test_device_readiness.py', '0dc5c2dcb6a31f69104deb1202049cadb2e4c28e', '0f353f0a46114d2d7577040132a4f69b307b196d'))
  
INTENT_RECEIVER_TRANSITIONS = (('research-platform/backend/app.py', '95c860f401cd3851fc763ba4c0a1cf8b02ebe072', '368653a673194494b6e3081e04ac761b963d408a'), ('research-platform/tests/test_android_integration.py', '0f40de2aaf4554dce3e31e54428832012dbd7c8c', '0a5963727a11865ec3509428c0a121e7097a9cb6'), ('research-platform/tests/test_device_readiness.py', '0f353f0a46114d2d7577040132a4f69b307b196d', '87545cf567d9d812ae805284ee78726bb19d8cfb'))
  
KEYSTROKE_STARTUP_TRANSITIONS = (('research-platform/backend/app.py', '368653a673194494b6e3081e04ac761b963d408a', 'b6dd88560691b13a7558c662d069935629f453c2'), ('research-platform/tests/test_android_integration.py', '0a5963727a11865ec3509428c0a121e7097a9cb6', 'f1eac2601179b26732ca4af046cc2a63a57abb44'), ('research-platform/tests/test_device_readiness.py', '87545cf567d9d812ae805284ee78726bb19d8cfb', '23117243667a79c2d78cf093240e680017419923'))
  
SAM_SAMPLE_TRANSITIONS = (('research-platform/backend/app.py', 'b6dd88560691b13a7558c662d069935629f453c2', 'a7c27a2b3059db507f2ba274d6b51abef4b562be'), ('research-platform/tests/test_android_integration.py', 'f1eac2601179b26732ca4af046cc2a63a57abb44', '2750171fed807d176dfd9c8cede506d39977cf7d'), ('research-platform/tests/test_device_readiness.py', '23117243667a79c2d78cf093240e680017419923', '67ef377530f9a6e1e190586ca57710806205fbe1'))

TC78_PROXY_TRANSITIONS = (('research-platform/backend/app.py', 'a7c27a2b3059db507f2ba274d6b51abef4b562be', '0cc245c86f057693c069e60d20af5669041d368a'), ('research-platform/tests/test_android_integration.py', '2750171fed807d176dfd9c8cede506d39977cf7d', '83fb74f57e174aff197ddcd1e4b31d53cc072a55'), ('research-platform/tests/test_device_readiness.py', '67ef377530f9a6e1e190586ca57710806205fbe1', '5810f868cce98bdeaa906df19079ed13319cfb31'))

EB_LISTENER_TRANSITIONS = (('research-platform/backend/app.py', '0cc245c86f057693c069e60d20af5669041d368a', '40d9ef120c19e7b7b917e8c4c5c00a013461a932'), ('research-platform/tests/test_android_integration.py', '83fb74f57e174aff197ddcd1e4b31d53cc072a55', '7dec91fe806fb3e3b8b9eeb0ebc47de84380bdc5'), ('research-platform/tests/test_device_readiness.py', '5810f868cce98bdeaa906df19079ed13319cfb31', '552b8c9c4e974829d67f137a45857c2976414453'))

DW15_FAQ_TRANSITIONS = (('research-platform/backend/app.py', '40d9ef120c19e7b7b917e8c4c5c00a013461a932', '2174b5ac92bfacb3f889a3ed5e0f270060456a9c'), ('research-platform/tests/test_android_integration.py', '7dec91fe806fb3e3b8b9eeb0ebc47de84380bdc5', '8689491409c957a24393059faeda84d143af6d27'), ('research-platform/tests/test_device_readiness.py', '552b8c9c4e974829d67f137a45857c2976414453', 'a0d039fbd87a01481497050fdb8dd722fbce5a1b'))

ET40_RESULT_TRANSITIONS = (('research-platform/backend/app.py', '2174b5ac92bfacb3f889a3ed5e0f270060456a9c', 'd50e90a25198a53e3ac3582a3f9b3f45ac25129d'), ('research-platform/tests/test_android_integration.py', '8689491409c957a24393059faeda84d143af6d27', '7b918fd467811558b3e58ddfa00f454a2ccaea84'), ('research-platform/tests/test_device_readiness.py', 'a0d039fbd87a01481497050fdb8dd722fbce5a1b', 'b7737b16a93c0ddd445d56f9f6e2e5d0d5ae25a4'))

RFID_BANK_TRANSITIONS = (('research-platform/backend/app.py', 'd50e90a25198a53e3ac3582a3f9b3f45ac25129d', 'f245f4f4cd1a46ce242414a82c222763b6c8dcb1'), ('research-platform/tests/test_android_integration.py', '7b918fd467811558b3e58ddfa00f454a2ccaea84', 'e7ea53a66f9a082177f8c7322de3a9a786072e8f'), ('research-platform/tests/test_device_readiness.py', 'b7737b16a93c0ddd445d56f9f6e2e5d0d5ae25a4', 'fbc5a97150374d135c718a77c613d47acbba8f41'))

RS6100_TRANSITIONS = (('research-platform/backend/app.py', 'f245f4f4cd1a46ce242414a82c222763b6c8dcb1', 'abcc7122dd0ed07bd327e4d2f5288e2002b2fbad'), ('research-platform/tests/test_android_integration.py', 'e7ea53a66f9a082177f8c7322de3a9a786072e8f', '98cae2a3a05ee011c8647254f3c5e4222a611584'), ('research-platform/tests/test_device_readiness.py', 'fbc5a97150374d135c718a77c613d47acbba8f41', '7a19c4d17a7476cc6f7a01b46746baf2f4100249'))

OCR112_TRANSITIONS = (('research-platform/backend/app.py', 'abcc7122dd0ed07bd327e4d2f5288e2002b2fbad', '2af146bd5238e3afceec4036307c47ee02562513'), ('research-platform/tests/test_android_integration.py', '98cae2a3a05ee011c8647254f3c5e4222a611584', '68dd35425a62da9cf7ec87ab980326d058e56e31'), ('research-platform/tests/test_device_readiness.py', '7a19c4d17a7476cc6f7a01b46746baf2f4100249', '29ec3a161a73ada97dda4ccf128d0937652bdf05'))

LICENSE81_TRANSITIONS = (('research-platform/backend/app.py', '2af146bd5238e3afceec4036307c47ee02562513', '92818441a8ade85ece0bfa0f264282fb6ff7d20c'), ('research-platform/tests/test_android_integration.py', '68dd35425a62da9cf7ec87ab980326d058e56e31', '16666f1d7020b7a7bf009529e384873a6abcf8f5'), ('research-platform/tests/test_device_readiness.py', '29ec3a161a73ada97dda4ccf128d0937652bdf05', 'f2be0207cf9eebbc3ba26c31663ac0aa9d9bccb9'))

CRADLE74_TRANSITIONS = (('research-platform/backend/app.py', '92818441a8ade85ece0bfa0f264282fb6ff7d20c', '233f8bd667590380dd336dbba79927e27f6c1a16'), ('research-platform/tests/test_android_integration.py', '16666f1d7020b7a7bf009529e384873a6abcf8f5', '6a7242f24db7ba5d909b60c265273f322584c692'), ('research-platform/tests/test_device_readiness.py', 'f2be0207cf9eebbc3ba26c31663ac0aa9d9bccb9', 'e41842a6b0fa830ff5fa053cc4a49da2f4bcd9c9'))

RFID82_TRANSITIONS = (('research-platform/backend/app.py', '233f8bd667590380dd336dbba79927e27f6c1a16', 'a35f5fea30bd966cd2d28c26b9400eeffc75499b'), ('research-platform/tests/test_android_integration.py', '6a7242f24db7ba5d909b60c265273f322584c692', '3f6bd673d0b29ab6ac60f2e1e85ab29369c0bb10'), ('research-platform/tests/test_device_readiness.py', 'e41842a6b0fa830ff5fa053cc4a49da2f4bcd9c9', '0817228bc70f89df50ef3b697f5b98fdeab362f3'))

ORIGINAL_MEDIA_TRANSITIONS = (('research-platform/frontend/original/assets/home/images/nws2.jpg', '948053f85fe0cbc33defd0110b29f1e815478a31', '2d76116bea1ef1954b7bd34bade57ac657b5685c'), ('research-platform/frontend/original/asset-manifest.json', '2f9d3f0e15d92b88854bcec8f2e641dbda17a606', '669483cb775a30d09e9d3abc97cb22ae85a2c8dd'), ('research-platform/tests/test_android_integration.py', '3f6bd673d0b29ab6ac60f2e1e85ab29369c0bb10', 'c72180cbc81fdf04db455f0d7caed188d150bc15'), ('research-platform/tests/test_device_readiness.py', '0817228bc70f89df50ef3b697f5b98fdeab362f3', '372af025b74c27f0882da2bc83ccaac0b8b8012f'))

OEMCONFIG135_TRANSITIONS = (('research-platform/backend/app.py', 'a35f5fea30bd966cd2d28c26b9400eeffc75499b', 'd75853608960801d357df8e66aa48acd40015846'), ('research-platform/tests/test_android_integration.py', 'c72180cbc81fdf04db455f0d7caed188d150bc15', '991f06f5914aa8eb02a19c4fe82cd196d7791ee9'), ('research-platform/tests/test_device_readiness.py', '372af025b74c27f0882da2bc83ccaac0b8b8012f', '9702bc2622de6f56028a8139365a261f1a484dcb'))

EMDK73_BARCODE_TRANSITIONS = (('research-platform/backend/app.py', 'd75853608960801d357df8e66aa48acd40015846', 'd8baa4eec1f3849a0e84619b05e9ad79eccca279'), ('research-platform/tests/test_android_integration.py', '991f06f5914aa8eb02a19c4fe82cd196d7791ee9', 'eff63fc9bb867fa7f0868f3f97ab0dd6f432e9da'), ('research-platform/tests/test_device_readiness.py', '9702bc2622de6f56028a8139365a261f1a484dcb', '40c7d7d2a03fdcce86f7698a5a376210ec2ac4bd'))

STAGENOW32_LKI_TRANSITIONS = (('research-platform/backend/app.py', 'd8baa4eec1f3849a0e84619b05e9ad79eccca279', '389b9640ea63b8185997d045e41f3f6673862410'), ('research-platform/tests/test_android_integration.py', 'eff63fc9bb867fa7f0868f3f97ab0dd6f432e9da', '936b1e70c3e84b723b0d6a4168231112ffb7391b'), ('research-platform/tests/test_device_readiness.py', '40c7d7d2a03fdcce86f7698a5a376210ec2ac4bd', 'fccaf9572f556f7a905d8e7bf23996fb13639e21'))

DW73_SUSPEND_TRANSITIONS = (('research-platform/backend/app.py', '389b9640ea63b8185997d045e41f3f6673862410', '09f76300d3523755141a75cf764f326329e80bf3'), ('research-platform/tests/test_android_integration.py', '936b1e70c3e84b723b0d6a4168231112ffb7391b', '58557ca86345f5a0e24b53e26428e83d9b468cc0'), ('research-platform/tests/test_device_readiness.py', 'fccaf9572f556f7a905d8e7bf23996fb13639e21', 'a73cd475490f333463609dc4713a34b7a43e9054'))

EMDK13_ET51CE_TRANSITIONS = (('research-platform/backend/app.py', '09f76300d3523755141a75cf764f326329e80bf3', '1717f9c131ea0b0f1f22051a59cd9caf7bf7fc91'), ('research-platform/tests/test_android_integration.py', '58557ca86345f5a0e24b53e26428e83d9b468cc0', 'dc2ac0873cb93170d0db450323d3ad7ab0711510'), ('research-platform/tests/test_device_readiness.py', 'a73cd475490f333463609dc4713a34b7a43e9054', '266d67375969168adfddfb740fedc633155704c4'))

XAMARIN80_TRANSITIONS = (('research-platform/backend/app.py', '1717f9c131ea0b0f1f22051a59cd9caf7bf7fc91', '0c53b6c89b27f907d1c1d7bfdf01760891ea0799'), ('research-platform/tests/test_android_integration.py', 'dc2ac0873cb93170d0db450323d3ad7ab0711510', '8fe50988e81b9c4a508927183059fd3bd57a4f17'), ('research-platform/tests/test_device_readiness.py', '266d67375969168adfddfb740fedc633155704c4', '150446d4f078818006c969799a9cfc76bb21648b'))

EB16_PRINTER_TRANSITIONS = (('research-platform/backend/app.py', '0c53b6c89b27f907d1c1d7bfdf01760891ea0799', '86261a36d0cc2587af661d217d4ed9da3d69ecae'), ('research-platform/tests/test_android_integration.py', '8fe50988e81b9c4a508927183059fd3bd57a4f17', 'd843acd48564ee001e2e9c4fa5fa839798f0d4c0'), ('research-platform/tests/test_device_readiness.py', '150446d4f078818006c969799a9cfc76bb21648b', '18542c2974f4cafba4501cb2a48f56df9b533708'))

OEMINFO_BATCH_TRANSITIONS = (('research-platform/backend/app.py', '86261a36d0cc2587af661d217d4ed9da3d69ecae', '3d27f09bc992381c17f9ccaba81147cdf7e4e4ab'), ('research-platform/tests/test_android_integration.py', 'd843acd48564ee001e2e9c4fa5fa839798f0d4c0', '6a21e6ac26dd4ef0fd7e2ece16bc44c59d2b06c9'), ('research-platform/tests/test_device_readiness.py', '18542c2974f4cafba4501cb2a48f56df9b533708', '8e9fb1c3cbf7ffd35018f60ab7c0256e1c49e2cc'))

EB56_RHOFILE_TRANSITIONS = (('research-platform/backend/app.py', '3d27f09bc992381c17f9ccaba81147cdf7e4e4ab', 'e8f487f5388b3931d728896fd7fd7231c0d1451e'), ('research-platform/tests/test_android_integration.py', '6a21e6ac26dd4ef0fd7e2ece16bc44c59d2b06c9', '956844e4896301ca848289ea16b1d71c5ebbdd21'), ('research-platform/tests/test_device_readiness.py', '8e9fb1c3cbf7ffd35018f60ab7c0256e1c49e2cc', '95cda5acaa81162aee2cc11910bbff9d247fab9f'))

R40_TRANSITIONS = (('research-platform/backend/app.py', 'e8f487f5388b3931d728896fd7fd7231c0d1451e', 'a667bd5394c7ef526a44d925ffc15f4a9396bf0a'), ('research-platform/tests/test_android_integration.py', '956844e4896301ca848289ea16b1d71c5ebbdd21', 'fff283f76710cf4e5cbbe0bf1181f52ca26ef60f'), ('research-platform/tests/test_device_readiness.py', '95cda5acaa81162aee2cc11910bbff9d247fab9f', '64bcd92bc320b37e435978e53b5a6eb55018fbfb'))

R41_TRANSITIONS = (('research-platform/backend/app.py', 'a667bd5394c7ef526a44d925ffc15f4a9396bf0a', 'a64c8cb273492285e9a8d6520812dea41e477c03'), ('research-platform/tests/test_android_integration.py', 'fff283f76710cf4e5cbbe0bf1181f52ca26ef60f', '694c3762bc363b2c827e8742b6a683e8ab9f647b'), ('research-platform/tests/test_device_readiness.py', '64bcd92bc320b37e435978e53b5a6eb55018fbfb', 'e27632f15f1833e98ca24e267790176caf7a8290'))

R43_TRANSITIONS = (('research-platform/backend/app.py', 'a64c8cb273492285e9a8d6520812dea41e477c03', '6b117a49d21ab5164ecb37a7daa4a11eab032308'), ('research-platform/tests/test_android_integration.py', '694c3762bc363b2c827e8742b6a683e8ab9f647b', '39aac8d3dfe70eced43613e1c27066edd98c0031'), ('research-platform/tests/test_device_readiness.py', 'e27632f15f1833e98ca24e267790176caf7a8290', '3f78d1094a3f9c65022d976fb45d475e8372cc6b'))

R44_TRANSITIONS = (('research-platform/backend/app.py', '6b117a49d21ab5164ecb37a7daa4a11eab032308', '8035dbbe15c0dc9165c05df721fc0f1257103237'), ('research-platform/tests/test_android_integration.py', '39aac8d3dfe70eced43613e1c27066edd98c0031', 'fb0af4ca83df8b942e628c582d8f089cfac1425c'), ('research-platform/tests/test_device_readiness.py', '3f78d1094a3f9c65022d976fb45d475e8372cc6b', '8689595e4ff7fefda463d4e0c7ee32fe5c53a57d'))

R45_TRANSITIONS = (('research-platform/backend/app.py', '8035dbbe15c0dc9165c05df721fc0f1257103237', '272c072d9eaf6ff7a3969cebbb4238e27e19509c'), ('research-platform/tests/test_android_integration.py', 'fb0af4ca83df8b942e628c582d8f089cfac1425c', 'e7d40c9490c5de4a296c4582ca04e4000765434c'), ('research-platform/tests/test_device_readiness.py', '8689595e4ff7fefda463d4e0c7ee32fe5c53a57d', '96efa36e9f136defe3c92a34a4eab3e21d24a388'))

R46_TRANSITIONS = (('research-platform/backend/app.py', '272c072d9eaf6ff7a3969cebbb4238e27e19509c', 'b718731b300de6e4846ef5a522ce0e65d158746f'), ('research-platform/tests/test_android_integration.py', 'e7d40c9490c5de4a296c4582ca04e4000765434c', 'f49dacc351856116be885a2d9e81f7bd7e9431ea'), ('research-platform/tests/test_device_readiness.py', '96efa36e9f136defe3c92a34a4eab3e21d24a388', 'ba40ed02ee701f87edf314c10eaf377790caa016'))

R47_TRANSITIONS = (('research-platform/backend/app.py', 'b718731b300de6e4846ef5a522ce0e65d158746f', '603b01f306079c264842cf9faa84c056271cb874'), ('research-platform/tests/test_android_integration.py', 'f49dacc351856116be885a2d9e81f7bd7e9431ea', 'dbf59822b93aa3025ef32988cb9eb0487d28df86'), ('research-platform/tests/test_device_readiness.py', 'ba40ed02ee701f87edf314c10eaf377790caa016', 'd101f0f901810f823d43b0e2e348f54304fc0979'))

R48_TRANSITIONS = (('research-platform/backend/app.py', '603b01f306079c264842cf9faa84c056271cb874', '7116d030a0cc04245e16cc3ed8c04288b29a24dc'), ('research-platform/tests/test_android_integration.py', 'dbf59822b93aa3025ef32988cb9eb0487d28df86', 'c710b5eee9f4447dde0ce0af772d0817a50aa419'), ('research-platform/tests/test_device_readiness.py', 'd101f0f901810f823d43b0e2e348f54304fc0979', 'b6b58dc9e6940334fbf8e3d1369b75b550ea8583'))

R49_TRANSITIONS = (('research-platform/backend/app.py', '7116d030a0cc04245e16cc3ed8c04288b29a24dc', '3168a0f746aa50fc2afd0d06814b98f716552d0c'), ('research-platform/tests/test_android_integration.py', 'c710b5eee9f4447dde0ce0af772d0817a50aa419', 'c5ec3a473c47e3ec417d8c1636b67b80f41371e6'), ('research-platform/tests/test_device_readiness.py', 'b6b58dc9e6940334fbf8e3d1369b75b550ea8583', 'b5cf75fdafc2f03b16df4098112560344df7144b'))

R50_TRANSITIONS = (('research-platform/backend/app.py', '3168a0f746aa50fc2afd0d06814b98f716552d0c', 'e01fe5f3ecc45677e5821da639d89c9b930ed3cb'), ('research-platform/tests/test_android_integration.py', 'c5ec3a473c47e3ec417d8c1636b67b80f41371e6', 'ce523930d9afd1274bf47672cfe2237d9a5782c7'), ('research-platform/tests/test_device_readiness.py', 'b5cf75fdafc2f03b16df4098112560344df7144b', 'd44c1b4fa5e12828339e6de938c6654c5c73270e'))

def apply_inline_figure_transition(expected):
    updated = dict(expected)
    for name, before, after in (
        ('research-platform/backend/app.py', '3fea67ce67737f9cc0560266db92e5de06730900', 'e4b3a0e9a80384e5689270b00995ee39cec577dd'),
        ('research-platform/tests/test_android_integration.py', 'c3c5596689fa9c4d031a5afde92c037a1e878df7', '024ea82d689a653ce9f017eb2fd47e5bca59bacc'),
        ('research-platform/tests/test_device_readiness.py', '01d49ba621010461069170098b22abe4bbfdcd7d', 'a7b6d603ec5afc24e3d1464190e63ca1d1235070'),
    ):
        if updated.get(name) != before:
            raise ValueError("Inline figure transition before mismatch: " + name)
        updated[name] = after
    return updated


def apply_project_shift_transition(expected):
    updated = dict(expected)
    name = 'research-platform/backend/app.py'
    if updated.get(name) != '5fbb5235d7116afd5e449d8731dfa7b13d53698e':
        raise ValueError("Project Shift transition mismatch: " + name)
    updated[name] = '3fea67ce67737f9cc0560266db92e5de06730900'
    name = '.github/workflows/research-platform-tests.yml'
    if updated.get(name) != '40cf1e7870b7fdfa91d7bfae6d2eac4e8d25ae1b':
        raise ValueError("Project Shift transition mismatch: " + name)
    updated[name] = 'a0fd14e665001b9a09c9947b33d74995a12483c2'
    name = 'research-platform/tests/test_android_integration.py'
    if updated.get(name) != 'f739f9f60881f292a6bd1c5233ef47b8d485f45e':
        raise ValueError("Project Shift transition mismatch: " + name)
    updated[name] = 'c3c5596689fa9c4d031a5afde92c037a1e878df7'
    name = 'research-platform/tests/test_device_readiness.py'
    if updated.get(name) != '09690426b7c9f710dbcc146a42309ec0e8fead8e':
        raise ValueError("Project Shift transition mismatch: " + name)
    updated[name] = '01d49ba621010461069170098b22abe4bbfdcd7d'
    return updated


def apply_r62_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'cd2d8107bdb813cc7405c7e7f6a0a504cbbeddc4', '5fbb5235d7116afd5e449d8731dfa7b13d53698e'), ('research-platform/tests/test_android_integration.py', '5c3b2c04b3ab94c9ff4adde0815be826d2c599dd', 'f739f9f60881f292a6bd1c5233ef47b8d485f45e'), ('research-platform/tests/test_device_readiness.py', 'd60ddaf2ce5daf2487fe7902df03f5b08d621557', '09690426b7c9f710dbcc146a42309ec0e8fead8e')):
        if updated.get(name) != before:
            raise ValueError("R62 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r61_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '0ecb44863bed897eab59d90c04bef5e2e547bd11', 'cd2d8107bdb813cc7405c7e7f6a0a504cbbeddc4'), ('research-platform/tests/test_android_integration.py', 'b73f8e70bbd31b19b22231838ed50c2b9876e23d', '5c3b2c04b3ab94c9ff4adde0815be826d2c599dd'), ('research-platform/tests/test_device_readiness.py', '4099930989960a864501e2eec4ac88bd05d24654', 'd60ddaf2ce5daf2487fe7902df03f5b08d621557')):
        if updated.get(name) != before:
            raise ValueError("R61 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r60_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'a76de12561c5a41a2c2d33b36c2596dc2c5273fc', '0ecb44863bed897eab59d90c04bef5e2e547bd11'), ('research-platform/tests/test_android_integration.py', 'dfa7473cc1cacaa0f5743b76835830813bb01428', 'b73f8e70bbd31b19b22231838ed50c2b9876e23d'), ('research-platform/tests/test_device_readiness.py', '424d7ee53a15a00a9669d4fb6c25400df995ad70', '4099930989960a864501e2eec4ac88bd05d24654')):
        if updated.get(name) != before:
            raise ValueError("R60 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r59_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '9b43545fcce48e490368297016794c45c2762832', 'a76de12561c5a41a2c2d33b36c2596dc2c5273fc'), ('research-platform/tests/test_android_integration.py', '819988248b1d002c2fcdd0dde16972e585fd58a0', 'dfa7473cc1cacaa0f5743b76835830813bb01428'), ('research-platform/tests/test_device_readiness.py', '4222f9e488e94b38d2ab09288bfdb7a040dbfdb6', '424d7ee53a15a00a9669d4fb6c25400df995ad70')):
        if updated.get(name) != before:
            raise ValueError("R59 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r58_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'e4c1acf9db13db4edc1ab963754a9068627c4741', '9b43545fcce48e490368297016794c45c2762832'), ('research-platform/tests/test_android_integration.py', 'aed4aaf0f3a743a2bf5fe78ed649fd4c564b4119', '819988248b1d002c2fcdd0dde16972e585fd58a0'), ('research-platform/tests/test_device_readiness.py', '8c7ca018262a72f94b744446fcffb9e8c850afc7', '4222f9e488e94b38d2ab09288bfdb7a040dbfdb6')):
        if updated.get(name) != before:
            raise ValueError("R58 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r56_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'ae6453c6baa74f7071ce9e54362080c5c2a8feec', 'e4c1acf9db13db4edc1ab963754a9068627c4741'), ('research-platform/tests/test_android_integration.py', 'efb7d37c90c6545c54dbc03b05fe9c29a91a17ac', 'aed4aaf0f3a743a2bf5fe78ed649fd4c564b4119'), ('research-platform/tests/test_device_readiness.py', 'd94224b3c239194f9043d76408676dcc406c78c9', '8c7ca018262a72f94b744446fcffb9e8c850afc7')):
        if updated.get(name) != before:
            raise ValueError("R56 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r55_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '7f196b7390bccceafa80d85ac1b1ce9917795897', 'ae6453c6baa74f7071ce9e54362080c5c2a8feec'), ('research-platform/tests/test_android_integration.py', 'd3cb5bf60995c702971915233a89ff2afaa53669', 'efb7d37c90c6545c54dbc03b05fe9c29a91a17ac'), ('research-platform/tests/test_device_readiness.py', 'a119a4e5fbc151fd4ed4f3826d79cd2481029948', 'd94224b3c239194f9043d76408676dcc406c78c9')):
        if updated.get(name) != before:
            raise ValueError("R55 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r54_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '5cfe3d8c47365ae16f4025a86b7c7e5634b1cc60', '7f196b7390bccceafa80d85ac1b1ce9917795897'), ('research-platform/tests/test_android_integration.py', '24efae962c170162bca23f919215d69ebaabbc73', 'd3cb5bf60995c702971915233a89ff2afaa53669'), ('research-platform/tests/test_device_readiness.py', 'b293c0cd68f039c16e2ee933963e30f63aa4be38', 'a119a4e5fbc151fd4ed4f3826d79cd2481029948')):
        if updated.get(name) != before:
            raise ValueError("R54 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r53_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'e687d14147b86eba82f7dc20444e3c09be5a00be', '5cfe3d8c47365ae16f4025a86b7c7e5634b1cc60'), ('research-platform/tests/test_android_integration.py', '357d05468a173af8a6c72ad9e9031f4a5c57ba80', '24efae962c170162bca23f919215d69ebaabbc73'), ('research-platform/tests/test_device_readiness.py', '01f6eb44e7010043b9e1a4778dadd6ca154907ed', 'b293c0cd68f039c16e2ee933963e30f63aa4be38')):
        if updated.get(name) != before:
            raise ValueError("R53 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r52_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'e01fe5f3ecc45677e5821da639d89c9b930ed3cb', 'e687d14147b86eba82f7dc20444e3c09be5a00be'), ('research-platform/tests/test_android_integration.py', 'ce523930d9afd1274bf47672cfe2237d9a5782c7', '357d05468a173af8a6c72ad9e9031f4a5c57ba80'), ('research-platform/tests/test_device_readiness.py', 'd44c1b4fa5e12828339e6de938c6654c5c73270e', '01f6eb44e7010043b9e1a4778dadd6ca154907ed')):
        if updated.get(name) != before:
            raise ValueError("R52 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r50_transition(expected):
    updated = dict(expected)
    for name, before, after in R50_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("R50 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r49_transition(expected):
    updated = dict(expected)
    for name, before, after in R49_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("R49 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r48_transition(expected):
    updated = dict(expected)
    for name, before, after in R48_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("R48 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r47_transition(expected):
    updated = dict(expected)
    for name, before, after in R47_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("R47 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r46_transition(expected):
    updated = dict(expected)
    for name, before, after in R46_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("R46 forum batch transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r45_transition(expected):
    updated = dict(expected)
    for name, before, after in R45_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("Xamarin 7.0 scanner transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r44_transition(expected):
    updated = dict(expected)
    for name, before, after in R44_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("EHS 4.0 Wireless transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r43_transition(expected):
    updated = dict(expected)
    for name, before, after in R43_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("EB56 RhoFile transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r41_transition(expected):
    updated = dict(expected)
    for name, before, after in R41_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("R41 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r40_transition(expected):
    updated = dict(expected)
    for name, before, after in R40_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("R40 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_eb56_rhofile_transition(expected):
    updated = dict(expected)
    for name, before, after in EB56_RHOFILE_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("EB56 RhoFile transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_oeminfo_batch_transition(expected):
    updated = dict(expected)
    for name, before, after in OEMINFO_BATCH_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("OEMinfo batch transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_eb16_printer_transition(expected):
    updated = dict(expected)
    for name, before, after in EB16_PRINTER_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("EB16 Printer transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_xamarin80_transition(expected):
    updated = dict(expected)
    for name, before, after in XAMARIN80_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("Xamarin 8 UI Manager transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_emdk13_et51ce_transition(expected):
    updated = dict(expected)
    for name, before, after in EMDK13_ET51CE_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("EMDK13 ET51CE transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_dw73_suspend_transition(expected):
    updated = dict(expected)
    for name, before, after in DW73_SUSPEND_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("DW7.3 suspend transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_stagenow32_lki_transition(expected):
    updated = dict(expected)
    for name, before, after in STAGENOW32_LKI_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("StageNow 3.2 LKI transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_emdk73_barcode_transition(expected):
    updated = dict(expected)
    for name, before, after in EMDK73_BARCODE_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("EMDK 7.3 barcode transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_oemconfig135_transition(expected):
    updated = dict(expected)
    for name, before, after in OEMCONFIG135_TRANSITIONS:
        if updated.get(name) != before:
            raise ValueError("OEMConfig 13.5 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_original_media_transition(expected):
    updated = dict(expected)
    for name, original, revised in ORIGINAL_MEDIA_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("Original media transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_rfid82_transition(expected):
    updated = dict(expected)
    for name, original, revised in RFID82_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("RFID 8.2 transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_cradle74_transition(expected):
    updated = dict(expected)
    for name, original, revised in CRADLE74_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("EC30 cradle transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_licensing81_transition(expected):
    updated = dict(expected)
    for name, original, revised in LICENSE81_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("DataWedge 8.1 licensing transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_ocr112_transition(expected):
    updated = dict(expected)
    for name, original, revised in OCR112_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("OCR112 transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_rs6100_transition(expected):
    updated = dict(expected)
    for name, original, revised in RS6100_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("RS6100 transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_rfid_bank_transition(expected):
    updated = dict(expected)
    for name, original, revised in RFID_BANK_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("RFID bank transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_et40_result_transition(expected):
    updated = dict(expected)
    for name, original, revised in ET40_RESULT_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("ET40 Result Codes transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_dw15_faq_transition(expected):
    updated = dict(expected)
    for name, original, revised in DW15_FAQ_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("DataWedge FAQ transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_eb_listener_transition(expected):
    updated = dict(expected)
    for name, original, revised in EB_LISTENER_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("EB listener transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_tc78_proxy_transition(expected):
    updated = dict(expected)
    for name, original, revised in TC78_PROXY_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("TC78 proxy transition mismatch: " + name)
        updated[name] = revised
    return updated

def apply_sam_sample_transition(expected):
    updated = dict(expected)
    for name, original, revised in SAM_SAMPLE_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError("SAM sample transition mismatch: " + name)
        updated[name] = revised
    return updated


def apply_keystroke_startup_transition(expected):
    updated = dict(expected)
    for name, original, revised in KEYSTROKE_STARTUP_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError('Keystroke startup transition mismatch: ' + name)
        updated[name] = revised
    return updated


def apply_intent_receiver_transition(expected):
    updated = dict(expected)
    for name, original, revised in INTENT_RECEIVER_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError('Intent receiver transition mismatch: ' + name)
        updated[name] = revised
    return updated


def apply_rfid_reporting_transition(expected):
    updated = dict(expected)
    for name, original, revised in RFID_REPORTING_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError('RFID reporting transition mismatch: ' + name)
        updated[name] = revised
    return updated


def apply_stagenow_target_transition(expected):
    updated = dict(expected)
    for name, original, revised in STAGENOW_TARGET_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError('StageNow Target URI transition mismatch: ' + name)
        updated[name] = revised
    return updated


def apply_emdk_scan_lifecycle_transition(expected):
    updated = dict(expected)
    for name, original, revised in EMDK_SCAN_LIFECYCLE_TRANSITIONS:
        if updated.get(name) != original:
            raise ValueError('EMDK scanning lifecycle transition mismatch: ' + name)
        updated[name] = revised
    return updated


def apply_soft_scan_trigger_transition(expected):
    result = dict(expected)
    for path, before, after in SOFT_SCAN_TRIGGER_TRANSITIONS:
        if result.get(path) != before:
            raise ValueError('Soft Scan Trigger transition mismatch: ' + path)
        result[path] = after
    return result


PRIORITY_WEB_TRANSITIONS = (
    ('research-platform/tests/test_android_integration.py', '024ea82d689a653ce9f017eb2fd47e5bca59bacc', '2c789089f79085e3d9c383bb6256edb2e2ef4a7a'),
    ('research-platform/tests/test_device_readiness.py', 'a7b6d603ec5afc24e3d1464190e63ca1d1235070', 'd486a46ba7d9153c75ca2c807b18f36dee121eea'),
    ('research-platform/backend/app.py', 'e4b3a0e9a80384e5689270b00995ee39cec577dd', '7c48168e4f328feac0c2dcd850c491ba40a69c40'),
    ('research-platform/backend/vercel_runtime.py', 'c3b27c3d405ec3fe5e459c0f381fa90ae51ea328', '1973507a1b837b2b23d621ab6b6223ec3900d75b'),
)

def apply_priority_web_transition(expected):
    result = dict(expected)
    for path, before, after in PRIORITY_WEB_TRANSITIONS:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

EDITORIAL_REVIEW_TRANSITIONS = (('research-platform/backend/app.py', '7c48168e4f328feac0c2dcd850c491ba40a69c40', '3d1fc69db49b9ebb5b567aa14c735d1b608ffcb6'), ('research-platform/tests/test_android_integration.py', '2c789089f79085e3d9c383bb6256edb2e2ef4a7a', '174a470921802840035f44fe5e6048d71bdf0593'), ('research-platform/tests/test_device_readiness.py', 'd486a46ba7d9153c75ca2c807b18f36dee121eea', 'ca9030539e0b450822c940aaf767192b535df6e9'))

def apply_editorial_review_transition(expected):
    """Apply only pinned before/after values; preserve the earlier history."""
    result = dict(expected)
    for path, before, after in EDITORIAL_REVIEW_TRANSITIONS:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Nov 30, 2026: fb8405da2039a7b8021700968c903de394a05e09 adds only three
# fixed integrated-report routes. Earlier pins remain immutable.
INTEGRATED_REPORT_TRANSITIONS_20261130 = (('research-platform/backend/app.py', '3d1fc69db49b9ebb5b567aa14c735d1b608ffcb6', '192e04575911f6a1b7467df44768496d89ad3067'), ('research-platform/tests/test_android_integration.py', '174a470921802840035f44fe5e6048d71bdf0593', '795c3133c8e7a76c5d9330a7a86abaccd9bf7032'), ('research-platform/tests/test_device_readiness.py', 'ca9030539e0b450822c940aaf767192b535df6e9', 'f6e24f53702ecdd15a43981dedfcda017c994f89'))

def apply_integrated_report_transition(expected):
    result = dict(expected)
    for path, before, after in INTEGRATED_REPORT_TRANSITIONS_20261130:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Dec 9, 2026: reviewed exact main 25c1fec routes and root release documentation;
# original receipts and all earlier transitions remain unchanged.
FINAL_REPORT_TRANSITIONS_20261209 = (('README.md', 'a56c692aabc442e3d87ae4549ee8ac726a5871af', 'a6802617cf0ecdad024a37fff0196749f6238f7d'), ('STATUS.md', '390bafdcbb28e4f3382f58b947b7f4f602c41397', '9748278c8eb1c67bbabd4a3b84334c3f169dba63'), ('research-platform/backend/app.py', '192e04575911f6a1b7467df44768496d89ad3067', 'bfad7c8f502004d20102253dd0a20893903d8c73'), ('research-platform/tests/test_android_integration.py', '795c3133c8e7a76c5d9330a7a86abaccd9bf7032', 'b3f754edea52fa1a29d0007d0fd5890318776881'), ('research-platform/tests/test_device_readiness.py', 'f6e24f53702ecdd15a43981dedfcda017c994f89', '0bba8f4e437a874ce573f1e9512b6289cf040c7f'), ('research-platform/tests/test_broadcast_proposal_integration.py', '1156abe801178ad320f58f922c851283a2c633ce', '15a6a71bfd569dcbde2733fdebc539887cf2fbf2'), ('research-platform/tests/test_method_analysis.py', '6b07805e3d57331f500726d6f7c099883fdb83f7', '5edddbbf71d5ee02aa8437ade4bc5a0e2b7db9fb'))

def apply_final_report_transition(expected):
    result = dict(expected)
    for path, before, after in FINAL_REPORT_TRANSITIONS_20261209:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Prospective integration of private PR #60; separate from PR #61 receipt.
PREVIEW_REPORT_TRANSITIONS_20261209 = (('research-platform/backend/vercel_runtime.py', '1973507a1b837b2b23d621ab6b6223ec3900d75b', '9fe0de0f79ec2e7f007181698402b0d84f70fde8'), ('research-platform/tests/test_android_integration.py', 'b3f754edea52fa1a29d0007d0fd5890318776881', '868ce073411264504f5cbf61cce9e0036a088f39'), ('research-platform/tests/test_device_readiness.py', '0bba8f4e437a874ce573f1e9512b6289cf040c7f', 'e6c6a6e1d5fb9e92c2c7588d9de0d983558173e0'))

def apply_preview_report_transition(expected):
    result = dict(expected)
    for path, before, after in PREVIEW_REPORT_TRANSITIONS_20261209:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Prospective customer-first README revision; all prior receipts remain immutable.
CUSTOMER_README_TRANSITIONS_20261209 = (('README.md', 'a6802617cf0ecdad024a37fff0196749f6238f7d', '68a21e947dd63e021ce8b4bd9e719e0bf0073f13'), ('research-platform/tests/test_android_integration.py', '868ce073411264504f5cbf61cce9e0036a088f39', 'b64418bdedfb0c7c01d45c4647dbf006f262852f'), ('research-platform/tests/test_device_readiness.py', 'e6c6a6e1d5fb9e92c2c7588d9de0d983558173e0', '657f27c30e3395113fd0d4c2c92e1330047cb2b0'))

def apply_customer_readme_transition(expected):
    result = dict(expected)
    for path, before, after in CUSTOMER_README_TRANSITIONS_20261209:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact read-only customer preview route and verification; prior layers remain immutable.
CUSTOMER_WALKTHROUGH_ROUTING_TRANSITIONS_20261209 = (('research-platform/backend/vercel_runtime.py', '9fe0de0f79ec2e7f007181698402b0d84f70fde8', '915440fea2473dc21691bafcebbf37b2501e6173'), ('research-platform/tests/test_android_integration.py', 'b64418bdedfb0c7c01d45c4647dbf006f262852f', 'e6c4286115fea0527136a587d8dbb62c28dfc9d5'), ('research-platform/tests/test_device_readiness.py', '657f27c30e3395113fd0d4c2c92e1330047cb2b0', '7aca7efaae40f4b7f4de774d47a26fe9edfba015'))

def apply_customer_walkthrough_routing_transition(expected):
    result = dict(expected)
    for path, before, after in CUSTOMER_WALKTHROUGH_ROUTING_TRANSITIONS_20261209:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result


# Exact v0.59.0 Zebra TechDocs Assistant release + d64cb7d static demo transitions; prior layers remain immutable.
HARNESS_V059_TRANSITIONS_20261223 = (
    ('README.md', '68a21e947dd63e021ce8b4bd9e719e0bf0073f13', 'a901f5c7482b65c211c2dfdd54936327931d70c6'),
    ('STATUS.md', '9748278c8eb1c67bbabd4a3b84334c3f169dba63', '3c0d5020040d3492894daed2d521a60b505d27fb'),
    ('demo-release-manifest.json', 'fdc9ea1f7e6439e2c08f531b257f7b9891e0a939', '5ff0efa8eb6ee1f71d6e6d07e6da02cec038696e'),
    ('demo/index.html', 'fd6602f22632eefbcfafe4a0f42be66a529da7e7', '3bb16eac8abe3cf60df16bb81b6062ecd68c9731'),
    ('demo/styles.css', '37f1e099a3bb5f3262f892df4200507b1c88782f', '6e2c42cb59c76fe5b353171637f8be57a4e65f9a'),
    ('research-platform/tests/test_android_integration.py', 'e6c4286115fea0527136a587d8dbb62c28dfc9d5', '449f09718823178a81c55f4718390aeba717a512'),
    ('research-platform/tests/test_device_readiness.py', '7aca7efaae40f4b7f4de774d47a26fe9edfba015', 'bf99ab98509d4546b4bcc9e0dcec70f7f83e2fdb'),
)

def apply_harness_v059_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V059_TRANSITIONS_20261223:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.60.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V060_TRANSITIONS_20261223 = (
    ('README.md', 'a901f5c7482b65c211c2dfdd54936327931d70c6', '62f2980808282e120e9f3a926bbe418195a709b2'),
    ('STATUS.md', '3c0d5020040d3492894daed2d521a60b505d27fb', '164581b0d3b1022e350ff0db01df0c559fcc42ce'),
    ('research-platform/tests/test_android_integration.py', '449f09718823178a81c55f4718390aeba717a512', '4176b6565d9e9ef283ea6fd1ab75be9c7e4afb03'),
    ('research-platform/tests/test_device_readiness.py', 'bf99ab98509d4546b4bcc9e0dcec70f7f83e2fdb', '0a42a132498f8d3527248f69d4ff7061f4363685'),
)

def apply_harness_v060_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V060_TRANSITIONS_20261223:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.61.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V061_TRANSITIONS_20261224 = (
    ('README.md', '62f2980808282e120e9f3a926bbe418195a709b2', '724b0403d6656915714cbb61aaa9ce793ee69a5f'),
    ('STATUS.md', '164581b0d3b1022e350ff0db01df0c559fcc42ce', '706a2e634fd3710d69df391df445ee0556a13dc7'),
    ('research-platform/tests/test_android_integration.py', '4176b6565d9e9ef283ea6fd1ab75be9c7e4afb03', '7dfd4d099bc5f9420e216c61fd4538e46d8ce7ec'),
    ('research-platform/tests/test_device_readiness.py', '0a42a132498f8d3527248f69d4ff7061f4363685', '0cfa1e012d50a0684f6432cd451282fc3ea105d2'),
)

def apply_harness_v061_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V061_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.63.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V063_TRANSITIONS_20261224 = (
    ('README.md', '0b1f84576ab6eaf6ce89f705882001abe6be8776', '0d905f506a00edb42892e60c7f1bb2641418a649'),
    ('STATUS.md', '30bdc42fd65a68c84169618360d0c34a6a37826a', '0add96dc9890f2a13d0e429501fba02e2e4813cc'),
    ('research-platform/tests/test_android_integration.py', '4bd919558bd18108fc0325d61911ed5d9742c62f', '5e9c285dbe0df3376f15077bf1d36c49a9c3c5d5'),
    ('research-platform/tests/test_device_readiness.py', 'f28750bee5215d28bdc2ebf663ed1d9374ed11d4', '61ded6e156561c57b3966b44f537e3659d4ac3bf'),
)

def apply_harness_v063_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V063_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V063_REMOVALS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.62.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.62.0-firefox.zip',
})
HARNESS_V063_ADDITIONS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.63.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.63.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v0.63.0.json',
    'browser-harness/docs/CONCEPTS-v0.63.0.md',
    'browser-harness/docs/DESIGN-LEDGER-v0.63.0.json',
    'browser-harness/docs/DESIGN-v0.63.0-TRUE-AUTONOMOUS-GOOGLE-SWARM.md',
    'browser-harness/tests/swarm-core-v63.test.mjs',
    'browser-harness/tests/swarm-runtime-v63.test.mjs',
    'browser-harness/tests/swarm-ui-v63.test.mjs',
})

# Exact v0.64.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V064_TRANSITIONS_20261224 = (
    ('README.md', '0d905f506a00edb42892e60c7f1bb2641418a649', '98330e0bf31b516b481c1e22071db11c633b7091'),
    ('STATUS.md', '0add96dc9890f2a13d0e429501fba02e2e4813cc', 'c0cd5806cef6fab8d0699c33e95a4bc5d90023fc'),
    ('research-platform/tests/test_android_integration.py', '5e9c285dbe0df3376f15077bf1d36c49a9c3c5d5', 'efec84c2272a4f4f982dc457b8a727ca40ebc35b'),
    ('research-platform/tests/test_device_readiness.py', '61ded6e156561c57b3966b44f537e3659d4ac3bf', '03a9efe8f9de3424420d84cb558535387efa718e'),
)

def apply_harness_v064_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V064_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V064_REMOVALS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.63.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.63.0-firefox.zip',
})
HARNESS_V064_ADDITIONS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.64.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.64.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v0.64.0.json',
    'browser-harness/docs/DESIGN-v0.64.0-QINGZHI-AND-NATIVE-SWARM.md',
    'browser-harness/extension/_locales/en/messages.json',
    'browser-harness/extension/fonts/AtkinsonHyperlegibleMono-OFL.txt',
    'browser-harness/extension/fonts/AtkinsonHyperlegibleMono-Variable.woff2',
    'browser-harness/extension/fonts/AtkinsonHyperlegibleNext-OFL.txt',
    'browser-harness/extension/fonts/AtkinsonHyperlegibleNext-Variable.woff2',
    'browser-harness/extension/fonts/Newsreader-OFL.txt',
    'browser-harness/extension/fonts/newsreader-normal.woff2',
    'browser-harness/extension/tokens/sunlit-paper.json',
    'browser-harness/tests/design-tokens-v64.test.mjs',
})

# Exact v0.65.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V065_TRANSITIONS_20261224 = (
    ('README.md', '98330e0bf31b516b481c1e22071db11c633b7091', '89625f8f6377d6737712e23730e1fe2b31562763'),
    ('STATUS.md', 'c0cd5806cef6fab8d0699c33e95a4bc5d90023fc', '54fef55144d475ca86bb4954f74f070f211dfe8a'),
    ('research-platform/backend/app.py', 'bfad7c8f502004d20102253dd0a20893903d8c73', '8005d7e534c6407a9d3a0eedac0601a1664b8ec6'),
    ('research-platform/tests/test_android_integration.py', 'efec84c2272a4f4f982dc457b8a727ca40ebc35b', 'e04d473c147cf56490d80294664e477280174d2c'),
    ('research-platform/tests/test_device_readiness.py', '03a9efe8f9de3424420d84cb558535387efa718e', '90d2e59e474e9d334f061b6152023940921d5222'),
)

def apply_harness_v065_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V065_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V065_REMOVALS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.64.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.64.0-firefox.zip',
})
HARNESS_V065_ADDITIONS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.65.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.65.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v0.65.0.json',
    'browser-harness/docs/DESIGN-v0.65.0-UNBOXED-REAL-PATTERNS.md',
    'browser-harness/tests/design-tokens-v65.test.mjs',
    'research-platform/frontend/document-reader/AtkinsonHyperlegibleMono-Variable.woff2',
    'research-platform/frontend/document-reader/AtkinsonHyperlegibleNext-Variable.woff2',
    'research-platform/frontend/document-reader/favicon.svg',
    'research-platform/frontend/document-reader/newsreader-normal.woff2',
})
HARNESS_V065_PLATFORM_ADDITIONS_20261224 = frozenset(p for p in HARNESS_V065_ADDITIONS_20261224 if p.startswith("research-platform/"))

# Exact v0.66.0 Zebra TechDocs Assistant & Flagship Report Portal release transitions; prior layers remain immutable.
HARNESS_V066_TRANSITIONS_20261224 = (
    ('README.md', '89625f8f6377d6737712e23730e1fe2b31562763', 'ec6b47bcf0e5ccf646e5c2b3039f300391eea768'),
    ('STATUS.md', '54fef55144d475ca86bb4954f74f070f211dfe8a', '35027e203d10d770b0d7088a1b1bd4119f4c48e5'),
    ('research-platform/backend/app.py', '8005d7e534c6407a9d3a0eedac0601a1664b8ec6', '2b44c6a82836014a549d6e79dc6922487d9d7198'),
    ('research-platform/tests/test_android_integration.py', 'e04d473c147cf56490d80294664e477280174d2c', '40d8216dc1f6fdcbbb8d8bff9a7da82a71c6bb52'),
    ('research-platform/tests/test_device_readiness.py', '90d2e59e474e9d334f061b6152023940921d5222', 'd72897608fc708762449f3d0bb2284fe4b0503c4'),
)

def apply_harness_v066_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V066_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V066_REMOVALS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.65.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.65.0-firefox.zip',
})
HARNESS_V066_ADDITIONS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.66.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.66.0-firefox.zip',
    'browser-harness/deliverables/zebra-extension-v0.66.0-demo.mp4',
    'browser-harness/docs/CODE-LEDGER-v0.66.0.json',
    'browser-harness/tests/v66-fixes.test.mjs',
    'research-platform/frontend/document-reader/Zebra_Executive_Brief_2p.pdf',
    'research-platform/frontend/document-reader/corpus-v2-summary.json',
    'research-platform/frontend/document-reader/corpus-v2.json',
    'research-platform/frontend/document-reader/fonts/AtkinsonHyperlegibleMono-Variable.woff2',
    'research-platform/frontend/document-reader/fonts/AtkinsonHyperlegibleNext-Italic-Variable.woff2',
    'research-platform/frontend/document-reader/fonts/AtkinsonHyperlegibleNext-Variable.woff2',
    'research-platform/frontend/document-reader/fonts/Newsreader-OFL.txt',
    'research-platform/frontend/document-reader/fonts/OFL-Atkinson-Mono.txt',
    'research-platform/frontend/document-reader/fonts/OFL-Atkinson-Next.txt',
    'research-platform/frontend/document-reader/fonts/newsreader-italic.woff2',
    'research-platform/frontend/document-reader/fonts/newsreader-normal.woff2',
    'research-platform/frontend/document-reader/knowledge-universe.js',
    'research-platform/frontend/document-reader/portal-v2.js',
    'research-platform/scripts/build_corpus_v2.py',
    'research-platform/scripts/build_exec_brief_pdf.py',
})
HARNESS_V066_PLATFORM_ADDITIONS_20261224 = frozenset(p for p in HARNESS_V066_ADDITIONS_20261224 if p.startswith("research-platform/"))

# Exact v1.0.0 Zebra TechDocs Assistant & Flagship Report Portal release transitions; prior layers remain immutable.
HARNESS_V100_TRANSITIONS_20261224 = (
    ('README.md', 'ec6b47bcf0e5ccf646e5c2b3039f300391eea768', '671b80ebe1bef90c6471168378cc73b7be5a1bda'),
    ('STATUS.md', '35027e203d10d770b0d7088a1b1bd4119f4c48e5', 'b2f13d186afa4c65848ec1415b2d18f4fe185bba'),
    ('research-platform/backend/app.py', '2b44c6a82836014a549d6e79dc6922487d9d7198', 'd1910e4f4869d6f6bc0b76bf5849429e7f6551d6'),
    ('research-platform/tests/test_android_integration.py', '40d8216dc1f6fdcbbb8d8bff9a7da82a71c6bb52', '4f387613440e7494ba5725314b6c3d77ae59f901'),
    ('research-platform/tests/test_device_readiness.py', 'd72897608fc708762449f3d0bb2284fe4b0503c4', '56882dc18a3dc05069ffb924516e54c078ddb5d5'),
)

def apply_harness_v100_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V100_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V100_REMOVALS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.66.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.66.0-firefox.zip',
    'browser-harness/deliverables/zebra-extension-v0.66.0-demo.mp4',
})
HARNESS_V100_ADDITIONS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.0.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.0.0-firefox.zip',
    'browser-harness/deliverables/zebra-extension-v1.0.0-demo.mp4',
    'browser-harness/docs/CODE-LEDGER-v1.0.0.json',
    'browser-harness/tests/v100-swarm-parity.test.mjs',
    'research-platform/frontend/document-reader/demo-poster-v100.png',
    'research-platform/frontend/document-reader/live-techdocs-check-20261225.json',
    'research-platform/scripts/verify_live_techdocs.py',
})
HARNESS_V100_PLATFORM_ADDITIONS_20261224 = frozenset(p for p in HARNESS_V100_ADDITIONS_20261224 if p.startswith("research-platform/"))

# Exact v1.0.1 Zebra TechDocs Assistant & 682-thread full-census portal release transitions; prior layers remain immutable.
HARNESS_V101_TRANSITIONS_20261225 = (
    ('README.md', '671b80ebe1bef90c6471168378cc73b7be5a1bda', '4c839ef712871d28fec78d12d1cecc621cd92e80'),
    ('STATUS.md', 'b2f13d186afa4c65848ec1415b2d18f4fe185bba', '61053d375750ad834cf82a5e896fb4a4e377ba9e'),
    ('research-platform/backend/app.py', 'd1910e4f4869d6f6bc0b76bf5849429e7f6551d6', '1baf556ee4a0c66ed9bf81963df4f396796bdad6'),
    ('research-platform/tests/test_android_integration.py', '4f387613440e7494ba5725314b6c3d77ae59f901', 'e5fb77b47b4241bad8a129f0e9e77682e38202c0'),
    ('research-platform/tests/test_device_readiness.py', '56882dc18a3dc05069ffb924516e54c078ddb5d5', 'e3214a4c6026f46a0af38a50492eb66256373307'),
)

def apply_harness_v101_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V101_TRANSITIONS_20261225:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V101_REMOVALS_20261225 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.0.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.0.0-firefox.zip',
})
HARNESS_V101_ADDITIONS_20261225 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.0.1-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.0.1-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v1.0.1.json',
    'browser-harness/tests/v101-ops-fixes.test.mjs',
    'research-platform/frontend/document-reader/corpus-census-rows.json',
    'research-platform/frontend/document-reader/corpus-census-summary.json',
    'research-platform/frontend/document-reader/live-browse-20261225.json',
    'research-platform/scripts/build_full_census_634.py',
})
HARNESS_V101_PLATFORM_ADDITIONS_20261225 = frozenset(p for p in HARNESS_V101_ADDITIONS_20261225 if p.startswith("research-platform/"))

# Exact v1.0.2 Zebra TechDocs Assistant & deduplicated 157/5,149 live-conflict release transitions; prior layers remain immutable.
HARNESS_V102_TRANSITIONS_20261226 = (
    ('README.md', '4c839ef712871d28fec78d12d1cecc621cd92e80', 'e6ff5da54355337d6702fd046b8148327d1d3e45'),
    ('STATUS.md', '61053d375750ad834cf82a5e896fb4a4e377ba9e', '98b65d3fd6e957103788da6c5add2cec63fc5495'),
    ('research-platform/tests/test_android_integration.py', 'e5fb77b47b4241bad8a129f0e9e77682e38202c0', '842e0b6400065b7ff86d867fc46cc1d173004661'),
    ('research-platform/tests/test_device_readiness.py', 'e3214a4c6026f46a0af38a50492eb66256373307', 'da07dc6fb23ea2901b4a3209bf820478c45364bb'),
)

def apply_harness_v102_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V102_TRANSITIONS_20261226:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V102_REMOVALS_20261226 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.0.1-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.0.1-firefox.zip',
})
HARNESS_V102_ADDITIONS_20261226 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.0.2-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.0.2-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v1.0.2.json',
    'browser-harness/tests/v102-d2-fixes.test.mjs',
})
HARNESS_V102_PLATFORM_ADDITIONS_20261226 = frozenset(p for p in HARNESS_V102_ADDITIONS_20261226 if p.startswith("research-platform/"))

# Exact v1.1.0 Zebra TechDocs Assistant & 14-portal/180-page live audit release transitions; prior layers remain immutable.
HARNESS_V110_TRANSITIONS_20261227 = (
    ('README.md', 'e6ff5da54355337d6702fd046b8148327d1d3e45', '32592c237390bd9824c6db7d1f4fcf574bcec1fa'),
    ('STATUS.md', '98b65d3fd6e957103788da6c5add2cec63fc5495', '6f8b700ba6ff0b37dda3ade152692d778aac8bb6'),
    ('research-platform/tests/test_android_integration.py', '842e0b6400065b7ff86d867fc46cc1d173004661', '4ee226f566799c8a5424c15fd3a8825fc33e3796'),
    ('research-platform/tests/test_device_readiness.py', 'da07dc6fb23ea2901b4a3209bf820478c45364bb', '1f07e405488203333aeaf52b229375fe6afab309'),
)

def apply_harness_v110_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V110_TRANSITIONS_20261227:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V110_REMOVALS_20261227 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.0.2-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.0.2-firefox.zip',
})
HARNESS_V110_ADDITIONS_20261227 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.1.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.1.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v1.1.0.json',
    'browser-harness/tests/v110-d2-fixes.test.mjs',
})
HARNESS_V110_PLATFORM_ADDITIONS_20261227 = frozenset(p for p in HARNESS_V110_ADDITIONS_20261227 if p.startswith("research-platform/"))

# Exact v1.2.0 Zebra TechDocs Assistant & complete 14-portal/180-page live audit release transitions; prior layers remain immutable.
HARNESS_V120_TRANSITIONS_20261227 = (
    ('README.md', '32592c237390bd9824c6db7d1f4fcf574bcec1fa', '9b96017b29126344ec5bc1fbcc1e623b205d736f'),
    ('STATUS.md', '6f8b700ba6ff0b37dda3ade152692d778aac8bb6', 'e4797ff86d521a604948552051766bb8c29a2fa4'),
    ('research-platform/backend/app.py', '1baf556ee4a0c66ed9bf81963df4f396796bdad6', 'b64bd1f6510b977dd122c4f517c5da516d490419'),
    ('research-platform/tests/test_android_integration.py', '4ee226f566799c8a5424c15fd3a8825fc33e3796', '9bc425e937d4f95fe4eb392e59292bfdd1dad20a'),
    ('research-platform/tests/test_device_readiness.py', '1f07e405488203333aeaf52b229375fe6afab309', '9c0e7ebbe2fab3539d584d5bb57f4857cfd9c39f'),
)

def apply_harness_v120_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V120_TRANSITIONS_20261227:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V120_REMOVALS_20261227 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.1.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.1.0-firefox.zip',
})
HARNESS_V120_ADDITIONS_20261227 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.2.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.2.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v1.2.0.json',
    'browser-harness/tests/v120-native-swarm.test.mjs',
    'browser-harness/tests/v120-resilience.test.mjs',
})
HARNESS_V120_PLATFORM_ADDITIONS_20261227 = frozenset(p for p in HARNESS_V120_ADDITIONS_20261227 if p.startswith("research-platform/"))

# Exact v1.2.1 TechDocs & Support Audit Assistant release transitions; prior layers remain immutable.
HARNESS_V121_TRANSITIONS_20261229 = (
    ('README.md', '9b96017b29126344ec5bc1fbcc1e623b205d736f', 'bd56b627333a1639acfa42a5c40b54bd52d73bfe'),
    ('STATUS.md', 'e4797ff86d521a604948552051766bb8c29a2fa4', 'e6d7a3ad92694e610348c38cba18c107c2dd6d58'),
    ('research-platform/tests/test_android_integration.py', '9bc425e937d4f95fe4eb392e59292bfdd1dad20a', 'dcee14812d2810d50b0c619a1d0cf866555b06a6'),
    ('research-platform/tests/test_device_readiness.py', '9c0e7ebbe2fab3539d584d5bb57f4857cfd9c39f', 'a241f4d4b3ca51d4e972e859efa368caa8f8344c'),
)

def apply_harness_v121_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V121_TRANSITIONS_20261229:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V121_REMOVALS_20261229 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.2.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.2.0-firefox.zip',
})
HARNESS_V121_ADDITIONS_20261229 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.2.1-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.2.1-firefox.zip',
})
HARNESS_V121_PLATFORM_ADDITIONS_20261229 = frozenset(p for p in HARNESS_V121_ADDITIONS_20261229 if p.startswith("research-platform/"))

# Exact v1.2.2 pstack first-click MV3 gesture fix, honest readiness, hub exclusion & unslop release transitions; prior layers remain immutable.
HARNESS_V122_TRANSITIONS_20261229 = (
    ('README.md', 'bd56b627333a1639acfa42a5c40b54bd52d73bfe', '2c74e0e5929ba5f4d8c37e168d00b9b309656ec5'),
    ('STATUS.md', 'e6d7a3ad92694e610348c38cba18c107c2dd6d58', '022b0e724f08204e8d8ba4c1a50b83e2c8138c19'),
    ('research-platform/tests/test_android_integration.py', 'dcee14812d2810d50b0c619a1d0cf866555b06a6', '2db72876c18ca52ecb9bdd30da504e1d7d08e7fe'),
    ('research-platform/tests/test_device_readiness.py', 'a241f4d4b3ca51d4e972e859efa368caa8f8344c', '66d6b074364beb5c91a936f4e0fd7a37a2efe891'),
)

def apply_harness_v122_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V122_TRANSITIONS_20261229:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V122_REMOVALS_20261229 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.2.1-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.2.1-firefox.zip',
})
HARNESS_V122_ADDITIONS_20261229 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v1.2.2-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v1.2.2-firefox.zip',
    'browser-harness/tests/v122-pstack-firstclick.test.mjs',
})
HARNESS_V122_PLATFORM_ADDITIONS_20261229 = frozenset(p for p in HARNESS_V122_ADDITIONS_20261229 if p.startswith("research-platform/"))

# Exact v0.62.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V062_TRANSITIONS_20261224 = (
    ('README.md', '724b0403d6656915714cbb61aaa9ce793ee69a5f', '0b1f84576ab6eaf6ce89f705882001abe6be8776'),
    ('STATUS.md', '706a2e634fd3710d69df391df445ee0556a13dc7', '30bdc42fd65a68c84169618360d0c34a6a37826a'),
    ('research-platform/tests/test_android_integration.py', '7dfd4d099bc5f9420e216c61fd4538e46d8ce7ec', '4bd919558bd18108fc0325d61911ed5d9742c62f'),
    ('research-platform/tests/test_device_readiness.py', '0cfa1e012d50a0684f6432cd451282fc3ea105d2', 'f28750bee5215d28bdc2ebf663ed1d9374ed11d4'),
)

def apply_harness_v062_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V062_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

HARNESS_V062_REMOVALS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.61.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.61.0-firefox.zip',
})
HARNESS_V062_ADDITIONS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.62.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.62.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v0.62.0.json',
    'browser-harness/docs/CONCEPTS-v0.62.0.md',
    'browser-harness/docs/DESIGN-LEDGER-v0.62.0.json',
    'browser-harness/docs/DESIGN-v0.62.0-NATIVE-GOOGLE-SWARM.md',
    'browser-harness/docs/SWARM-ARCHITECTURE-RESEARCH-v0.62.0.md',
    'browser-harness/extension/swarm/swarm-board.mjs',
    'browser-harness/extension/swarm/swarm-recorded-run.mjs',
    'browser-harness/extension/swarm/swarm-runtime.mjs',
    'browser-harness/extension/swarm/swarm-tools.mjs',
    'browser-harness/extension/swarm/swarm-ui.mjs',
    'browser-harness/extension/swarm/swarm-wake.mjs',
    'browser-harness/extension/swarm/swarm.css',
    'browser-harness/tests/swarm-core-v62.test.mjs',
    'browser-harness/tests/swarm-runtime-v62.test.mjs',
    'browser-harness/tests/swarm-ui-v62.test.mjs',
})

HARNESS_V061_REMOVALS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.60.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.60.0-firefox.zip',
})
HARNESS_V061_ADDITIONS_20261224 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.61.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.61.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v0.61.0.json',
    'browser-harness/docs/CONCEPTS-v0.61.0.md',
    'browser-harness/docs/DESIGN-LEDGER-v0.61.0.json',
    'browser-harness/docs/DESIGN-v0.61.0-REAL-ACCURACY-AND-INTERACTIVE-WORKBENCH.md',
    'browser-harness/extension/archive-detect.mjs',
    'browser-harness/extension/popup.css',
    'browser-harness/extension/popup.html',
    'browser-harness/extension/popup.js',
    'browser-harness/extension/word-diff.mjs',
    'browser-harness/tests/core-accuracy-v61.test.mjs',
    'browser-harness/tests/studio-ui-v61.test.mjs',
})

HARNESS_V060_REMOVALS_20261223 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.59.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.59.0-firefox.zip',
})
HARNESS_V060_ADDITIONS_20261223 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.60.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.60.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v0.60.0.json',
    'browser-harness/docs/CONCEPTS-v0.60.0.md',
    'browser-harness/docs/DESIGN-LEDGER-v0.60.0.json',
    'browser-harness/docs/DESIGN-v0.60.0-SUNLIT-OBSERVATORY-AND-CLIENT-SHOWCASE.md',
    'browser-harness/extension/doc-linter.mjs',
    'browser-harness/extension/showcase-run.mjs',
    'browser-harness/tests/doc-linter.test.mjs',
    'browser-harness/tests/showcase-v60.test.mjs',
    'browser-harness/tests/studio-ui-v60.test.mjs',
})


HARNESS_V059_REMOVALS_20261223 = frozenset({
    'browser-harness/cws-release/techdocs-research-harness-v0.56.0-cws.zip',
})
HARNESS_V059_ADDITIONS_20261223 = frozenset({
    '.gitattributes',
    'browser-harness/LOAD-UNPACKED.md',
    'browser-harness/cws-release/techdocs-research-harness-v0.59.0-cws.zip',
    'browser-harness/cws-release/techdocs-research-harness-v0.59.0-firefox.zip',
    'browser-harness/docs/CODE-LEDGER-v0.58.0.json',
    'browser-harness/docs/CODE-LEDGER-v0.59.0.json',
    'browser-harness/docs/CONCEPTS-v0.58.0.md',
    'browser-harness/docs/CONCEPTS-v0.59.0.md',
    'browser-harness/docs/DESIGN-LEDGER-v0.58.0.json',
    'browser-harness/docs/DESIGN-LEDGER-v0.59.0.json',
    'browser-harness/docs/DESIGN-v0.58.0-STUDIO-RESILIENCE-PARITY-AND-RELEASE.md',
    'browser-harness/docs/DESIGN-v0.59.0-KNOWLEDGE-UNIVERSE-AND-SIMPLE-UX.md',
    'browser-harness/extension/harness-hooks.mjs',
    'browser-harness/extension/studio-art.mjs',
    'browser-harness/extension/universe-canvas.mjs',
    'browser-harness/extension/universe-model.mjs',
    'browser-harness/scripts/check_version_parity.py',
    'browser-harness/tests/harness-hooks.test.mjs',
    'browser-harness/tests/orchestrator-v58.test.mjs',
    'browser-harness/tests/studio-ui-v58.test.mjs',
    'browser-harness/tests/studio-ui-v59.test.mjs',
    'browser-harness/tests/universe-model.test.mjs',
})

def preservation_expectations_public_reader_20261113(historical, tc21, public_reader, root=ROOT):
    """Apply all three exact layers, then check every original-map file once."""
    expected = apply_public_reader_transitions_20261113(
        apply_tc21_transitions_20261111(
            apply_historical_transitions_20261111(historical), tc21), public_reader)
    expected = apply_inline_figure_transition(apply_project_shift_transition(apply_r62_transition(apply_r61_transition(apply_r60_transition(apply_r59_transition(apply_r58_transition(apply_r56_transition(apply_r55_transition(apply_r54_transition(apply_r53_transition(apply_r52_transition(apply_r50_transition(apply_r49_transition(apply_r48_transition(apply_r47_transition(apply_r46_transition(apply_r45_transition(apply_r44_transition(apply_r43_transition(apply_r41_transition(apply_r40_transition(apply_eb56_rhofile_transition(apply_oeminfo_batch_transition(apply_eb16_printer_transition(apply_xamarin80_transition(apply_emdk13_et51ce_transition(apply_dw73_suspend_transition(apply_stagenow32_lki_transition(apply_emdk73_barcode_transition(apply_oemconfig135_transition(apply_original_media_transition(apply_rfid82_transition(apply_cradle74_transition(apply_licensing81_transition(apply_ocr112_transition(apply_rs6100_transition(apply_rfid_bank_transition(apply_et40_result_transition(apply_dw15_faq_transition(apply_eb_listener_transition(apply_tc78_proxy_transition(apply_sam_sample_transition(apply_keystroke_startup_transition(apply_intent_receiver_transition(apply_rfid_reporting_transition(apply_stagenow_target_transition(apply_emdk_scan_lifecycle_transition(apply_soft_scan_trigger_transition(apply_emdk_setup_transition(apply_oem_table_transition(apply_table_transition(expected))))))))))))))))))))))))))))))))))))))))))))))))))))
    expected = apply_priority_web_transition(expected)
    expected = apply_editorial_review_transition(expected)
    expected = apply_integrated_report_transition(expected)
    expected = apply_final_report_transition(expected)
    expected = apply_preview_report_transition(expected)
    expected = apply_customer_readme_transition(expected)
    expected = apply_customer_walkthrough_routing_transition(expected)
    expected = apply_harness_v059_transition(expected)
    expected = apply_harness_v060_transition(expected)
    expected = apply_harness_v061_transition(expected)
    expected = apply_harness_v062_transition(expected)
    expected = apply_harness_v063_transition(expected)
    expected = apply_harness_v064_transition(expected)
    expected = apply_harness_v065_transition(expected)
    expected = apply_harness_v066_transition(expected)
    expected = apply_harness_v100_transition(expected)
    expected = apply_harness_v101_transition(expected)
    expected = apply_harness_v102_transition(expected)
    expected = apply_harness_v110_transition(expected)
    expected = apply_harness_v120_transition(expected)
    expected = apply_harness_v121_transition(expected)
    expected = apply_harness_v122_transition(expected)
    seen = {entry['path'] for rows in (historical, tc21, public_reader) for entry in rows} | {path for path, _, _ in PRIORITY_WEB_TRANSITIONS} | {path for path, _, _ in FINAL_REPORT_TRANSITIONS_20261209} | {path for path, _, _ in PREVIEW_REPORT_TRANSITIONS_20261209} | {path for path, _, _ in CUSTOMER_README_TRANSITIONS_20261209} | {path for path, _, _ in CUSTOMER_WALKTHROUGH_ROUTING_TRANSITIONS_20261209} | {path for path, _, _ in HARNESS_V059_TRANSITIONS_20261223} | {path for path, _, _ in HARNESS_V060_TRANSITIONS_20261223} | {path for path, _, _ in HARNESS_V061_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V062_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V063_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V064_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V065_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V066_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V100_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V101_TRANSITIONS_20261225} | {path for path, _, _ in HARNESS_V102_TRANSITIONS_20261226} | {path for path, _, _ in HARNESS_V110_TRANSITIONS_20261227} | {path for path, _, _ in HARNESS_V120_TRANSITIONS_20261227} | {path for path, _, _ in HARNESS_V121_TRANSITIONS_20261229} | {path for path, _, _ in HARNESS_V122_TRANSITIONS_20261229}
    for path, wanted in expected.items():
        raw = (root / path).read_bytes()
        actual = hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()
        if actual != wanted:
            label = 'Transition after mismatch: ' if path in seen else 'Preserved baseline mismatch: '
            raise ValueError(label + path)
    return expected


def preservation_expectations_20261111(transitions, root=ROOT):
    """Compatibility entry point verifies the explicitly dated current tree."""
    return preservation_expectations_public_reader_20261113(
        transitions, TRANSITIONS_TC21_20261111, TRANSITIONS_PUBLIC_READER_20261113, root)


class Elements(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.tags, self.ids, self.links, self.text = [], [], [], []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        if tag == 'a':
            self.links.append(attrs.get('href', ''))

    def handle_data(self, data):
        self.text.append(data)


class EHSLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.raw = (ROOT / INPUT).read_bytes()
        self.question_raw = (ROOT / QUESTIONS).read_bytes()
        self.data = json.loads(self.raw)
        self.questions = json.loads(self.question_raw)

    def copy_inputs(self, root, questions_only=False):
        for relative in ((QUESTIONS,) if questions_only else (INPUT, QUESTIONS)):
            target = root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / relative, target)

    def output_state(self, root):
        return {name: ((root / OUTPUT / name).read_bytes(), (root / OUTPUT / name).stat().st_mtime_ns)
                for name in NAMES if (root / OUTPUT / name).is_file()}

    def cli(self, root, *flags):
        return subprocess.run([sys.executable, *(['-O'] if sys.flags.optimize else []), '-B', str(SCRIPT), '--root', str(root), *flags], capture_output=True, timeout=10)

    def test_exact_frozen_raw_canonical_pins_and_question_projection(self):
        self.assertEqual(digest(self.raw), EVIDENCE_SHA)
        self.assertEqual(digest(self.question_raw), QUESTIONS_SHA)
        self.assertEqual(builder.INPUT_SHA256, EVIDENCE_SHA)
        self.assertEqual(builder.QUESTION_SHA256, QUESTIONS_SHA)
        self.assertEqual(builder.CONTENT_SHA256, CONTENT_SHA)
        self.assertEqual(builder.QUESTION_CONTENT_SHA256, QUESTION_CONTENT_SHA)
        self.assertEqual(digest(builder.canonical(self.data)), CONTENT_SHA)
        self.assertEqual(digest(builder.canonical(self.questions)), QUESTION_CONTENT_SHA)
        builder.validate_evidence(self.data)
        builder.validate_questions(self.questions)
        expected = [{'record_id': q['record_id'], 'source_url': q['provenance']['source_url'], 'question': q['question'], 'basis': q['question_basis']} for q in self.data['questions']]
        self.assertEqual(self.questions['cases'], expected)
        self.assertEqual(self.data['question_input_sha256'], QUESTIONS_SHA)
        self.assertEqual(tuple(q['record_id'] for q in self.data['questions']), IDS)
        self.assertEqual(self.questions['data_role'], 'QUESTION_ONLY_EXAMINED_NOT_HELD_OUT')
        for case in self.questions['cases']:
            self.assertEqual(set(case), {'record_id', 'source_url', 'question', 'basis'})
        first = json.dumps(self.questions['cases'][0])
        self.assertNotIn('TC55', first)
        self.assertNotIn('KitKat', first)
        for excluded in ['proposed_note', 'reply_receipts', 'official_sources', 'checklist', 'comment-']:
            self.assertNotIn(excluded, self.question_raw.decode())

    def test_every_nested_semantic_node_is_closed(self):
        count = 0
        for source, validator in ((self.data, builder.validate_evidence), (self.questions, builder.validate_questions)):
            for path, value in nodes(source):
                changed = copy.deepcopy(source)
                replacement = mutated(value)
                if path:
                    at(changed, path[:-1])[path[-1]] = replacement
                else:
                    changed = replacement
                with self.subTest(path=path, kind=type(value).__name__):
                    with self.assertRaises(ValueError):
                        validator(changed)
                count += 1
        self.assertGreater(count, 700)

    def test_every_nested_container_rejects_removal_and_wrong_types(self):
        for source, validator in ((self.data, builder.validate_evidence), (self.questions, builder.validate_questions)):
            for path, value in nodes(source):
                if type(value) not in (dict, list):
                    continue
                replacements = [None, False, 'wrong-type']
                if value:
                    removed = copy.deepcopy(value)
                    if type(value) is dict:
                        del removed[next(iter(removed))]
                    else:
                        removed.pop()
                    replacements.append(removed)
                for replacement in replacements:
                    changed = copy.deepcopy(source)
                    if path:
                        at(changed, path[:-1])[path[-1]] = replacement
                    else:
                        changed = replacement
                    with self.subTest(path=path, replacement=type(replacement).__name__):
                        with self.assertRaises(ValueError):
                            validator(changed)

    def test_booleans_never_satisfy_integer_contracts(self):
        # Bypass only the immutable semantic pin to test defensive field logic.
        paths = [('schema_version',)] + [('counts', key) for key in self.data['counts']]
        paths += [('questions', 0, 'provenance', 'archive_member_bytes'),
                  ('questions', 0, 'provenance', 'media', 'question_inline_images'),
                  ('official_sources', 0, 'http_status'), ('official_sources', 0, 'capture_bytes'),
                  ('questions', 0, 'provenance', 'question_span', 'normalized_text_chars')]
        with patch.object(builder, 'reviewed_content'):
            for path in paths:
                changed = copy.deepcopy(self.data)
                at(changed, path[:-1])[path[-1]] = True
                with self.subTest(path=path), self.assertRaises(ValueError):
                    builder.validate_evidence(changed)
        with self.assertRaises(ValueError):
            builder.bounded_int(False)

    def test_explicit_identity_joins_and_statuses_reject_drift(self):
        changes = [
            (('questions', 1, 'record_id'), IDS[0]),
            (('official_sources', 1, 'source_id'), 'ehs28-settings'),
            (('official_sources', 0, 'sections', 1, 'receipt_id'), 'ehs28-settings#configfilelocation'),
            (('official_sources', 0, 'sections', 0, 'url'), builder.EB + '#prerequisites'),
            (('shared_revision_groups', 0, 'question_ids'), [IDS[0]]),
            (('shared_revision_groups', 0, 'before', 0, 'receipt_ids'), ['missing']),
            (('shared_revision_groups', 0, 'proposed_note', 'checklist', 0, 'receipt_ids'), ['missing']),
            (('shared_revision_groups', 0, 'proposed_note', 'checklist', 1, 'id'), 'EHS-INTENT-1'),
            (('shared_revision_groups', 0, 'insertions', 0, 'source_receipt_id'), 'missing'),
            (('shared_revision_groups', 0, 'insertions', 1, 'canonical_content_ref'), 'copy'),
            (('shared_revision_groups', 0, 'insertions', 0, 'new_heading_anchor'), 'already-published'),
            (('question_to_revision_mapping', 0, 'shared_revision_group_id'), 'missing'),
            (('question_to_revision_mapping', 0, 'primary_checklist_items'), ['missing']),
            (('future_diagnostic_checkpoints', 0, 'question_ids'), ['missing']),
            (('future_diagnostic_checkpoints', 0, 'execution'), 'PASS'),
            (('maintainer_questions', 0, 'status'), 'SENT'),
            (('verification_state', 'evaluation_admission'), 'ADMITTED'),
            (('questions', 0, 'author_followup_context', 0, 'source_fragment'), 'missing'),
            (('questions', 0, 'other_reply_boundary', 'used_as_official_authority'), True),
        ]
        with patch.object(builder, 'reviewed_content'):
            for path, replacement in changes:
                changed = copy.deepcopy(self.data)
                at(changed, path[:-1])[path[-1]] = replacement
                with self.subTest(path=path), self.assertRaises(ValueError):
                    builder.validate_evidence(changed)

    def test_raw_drift_and_repin_cannot_bypass_canonical_pin(self):
        for questions in (False, True):
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root)
                target = root / (QUESTIONS if questions else INPUT)
                raw = target.read_bytes() + b' '
                target.write_bytes(raw)
                with self.assertRaises(ValueError):
                    builder.build(root)
                changed = copy.deepcopy(self.questions if questions else self.data)
                changed['collection_id'] += '-changed'
                raw = (json.dumps(changed) + '\n').encode()
                target.write_bytes(raw)
                with patch.object(builder, 'QUESTION_SHA256' if questions else 'INPUT_SHA256', digest(raw)):
                    with self.assertRaises(ValueError):
                        builder.build(root, questions_only=questions)
                self.assertFalse((root / OUTPUT).exists())

    def test_duplicate_nonfinite_and_utf8_only_json(self):
        candidates = [b'{"schema_version":1,"schema_version":1}', b'{"x":NaN}', b'{"x":Infinity}', b'{"x":-Infinity}', b'{"x":1e999}', b'{broken', b'\xff\xfe', self.question_raw.decode().encode('utf-16'), self.question_raw.decode().encode('utf-32')]
        for raw in candidates:
            with self.subTest(prefix=raw[:20]), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root, questions_only=True)
                (root / QUESTIONS).write_bytes(raw)
                with patch.object(builder, 'QUESTION_SHA256', digest(raw)), self.assertRaises(ValueError):
                    builder.build(root, questions_only=True)
                self.assertFalse((root / OUTPUT).exists())
        for raw in [b'{"a":{"x":1,"x":2}}', b'{"a":[{"x":1,"x":2}]}']:
            with self.assertRaises(ValueError):
                builder.decode(raw)

    def test_question_only_absent_evidence_and_forbidden_reads_stats(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root, questions_only=True)
            forbidden = lambda p: p.name == INPUT.name or p.name in ('captures', 'design-packet-v2', 'author', 'select')
            with forbid_file_access(forbidden), no_database_or_network():
                self.assertEqual(builder.build(root, questions_only=True), ('ehs-lifecycle-questions.json',))
                self.assertEqual(builder.build(root, questions_only=True, check=True), ('ehs-lifecycle-questions.json',))
            self.assertEqual(list((root / OUTPUT).iterdir()), [root / OUTPUT / NAMES[2]])
            self.assertEqual((root / OUTPUT / NAMES[2]).read_bytes(), self.question_raw)
            result = self.cli(root, '--questions-only', '--check')
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertFalse((root / INPUT).exists())

    def test_full_build_question_first_projection_and_digest_join(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            seen = []
            original = builder.read_pinned
            def read(*args):
                seen.append(args[1])
                return original(*args)
            with patch.object(builder, 'read_pinned', side_effect=read):
                builder.build(root)
            self.assertEqual(seen, [QUESTIONS, INPUT])
            before = self.output_state(root)
            q = copy.deepcopy(self.questions)
            q['cases'][0]['question'] += ' unmatched'
            with patch.object(builder, 'read_pinned', side_effect=[(self.question_raw, q), (self.raw, self.data)]):
                with self.assertRaisesRegex(ValueError, 'Question/evidence mismatch'):
                    builder.build(root)
            self.assertEqual(before, self.output_state(root))

    def test_determinism_check_mode_and_cli(self):
        self.assertEqual(set(builder.build(ROOT, check=True)), set(NAMES))
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            with no_database_or_network():
                builder.build(root)
                first = {n: (root / OUTPUT / n).read_bytes() for n in NAMES}
                builder.build(root)
                self.assertEqual(first, {n: (root / OUTPUT / n).read_bytes() for n in NAMES})
                state = self.output_state(root)
                builder.build(root, check=True)
                self.assertEqual(state, self.output_state(root))
            for flags in [('--check',), ('--questions-only', '--check')]:
                result = self.cli(root, *flags)
                self.assertEqual(result.returncode, 0, result.stderr)
            self.assertFalse(list(root.rglob('*.tmp-*')))

    def test_check_missing_and_stale_outputs_never_writes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            with self.assertRaises(ValueError):
                builder.build(root, check=True)
            self.assertFalse((root / OUTPUT).exists())
            builder.build(root)
            for name in NAMES:
                target = root / OUTPUT / name
                original = target.read_bytes()
                target.write_bytes(b'stale\n')
                state = self.output_state(root)
                with self.assertRaises(ValueError):
                    builder.build(root, check=True)
                self.assertEqual(state, self.output_state(root))
                target.unlink()
                state = self.output_state(root)
                with self.assertRaises(ValueError):
                    builder.build(root, check=True)
                self.assertEqual(state, self.output_state(root))
                target.write_bytes(original)

    def test_root_missing_traversal_and_symlink_ancestors(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / 'root'
            root.mkdir()
            self.copy_inputs(root)
            alias = base / 'alias'
            alias.symlink_to(root, target_is_directory=True)
            bad_roots = [base / 'missing', alias, alias / 'child', root / '..' / 'root']
            ordinary = base / 'ordinary'
            ordinary.write_bytes(b'file')
            bad_roots.append(ordinary)
            for bad in bad_roots:
                with self.subTest(root=bad), self.assertRaises(ValueError):
                    builder.build(bad)
            self.assertFalse((root / OUTPUT).exists())

    def test_input_symlink_hardlink_fifo_directory_and_oversize(self):
        for relative in (INPUT, QUESTIONS):
            for kind in ('symlink', 'hardlink', 'fifo', 'directory', 'oversize', 'missing'):
                with self.subTest(path=relative, kind=kind), tempfile.TemporaryDirectory() as temp:
                    root = Path(temp)
                    self.copy_inputs(root)
                    target = root / relative
                    saved = root / 'saved'
                    saved.write_bytes(target.read_bytes())
                    target.unlink()
                    if kind == 'symlink':
                        target.symlink_to(saved)
                    elif kind == 'hardlink':
                        os.link(saved, target)
                    elif kind == 'fifo':
                        os.mkfifo(target)
                    elif kind == 'directory':
                        target.mkdir()
                    elif kind == 'oversize':
                        target.write_bytes(b'x' * (LIMIT + 1))
                    with self.assertRaises(ValueError):
                        builder.build(root)
                    self.assertFalse((root / OUTPUT).exists())
                    self.assertIn(saved.read_bytes(), (self.raw, self.question_raw))

    def test_input_and_output_parent_symlinks(self):
        for relative in (INPUT.parent, OUTPUT):
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root)
                parent = root / relative
                saved = root / 'saved'
                if parent.exists():
                    parent.rename(saved)
                else:
                    parent.parent.mkdir(parents=True, exist_ok=True)
                    saved.mkdir()
                parent.symlink_to(saved, target_is_directory=True)
                before = {p.name: p.read_bytes() for p in saved.iterdir() if p.is_file()}
                with self.assertRaises(ValueError):
                    builder.build(root)
                self.assertEqual(before, {p.name: p.read_bytes() for p in saved.iterdir() if p.is_file()})

    def test_late_unsafe_output_does_not_replace_earlier_outputs(self):
        for kind in ('symlink', 'hardlink', 'fifo', 'directory', 'oversize'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root)
                builder.build(root)
                earlier = [root / OUTPUT / NAMES[2], root / OUTPUT / NAMES[1]]
                for p in earlier:
                    p.write_bytes(b'existing bytes must survive\n')
                before = [(p.read_bytes(), p.stat().st_mtime_ns) for p in earlier]
                target = root / OUTPUT / NAMES[0]
                saved = root / 'unrelated'
                saved.write_bytes(b'untouched unrelated\n')
                target.unlink()
                if kind == 'symlink':
                    target.symlink_to(saved)
                elif kind == 'hardlink':
                    os.link(saved, target)
                elif kind == 'fifo':
                    os.mkfifo(target)
                elif kind == 'directory':
                    target.mkdir()
                else:
                    target.write_bytes(b'x' * (LIMIT + 1))
                for check in (False, True):
                    with self.assertRaises(ValueError):
                        builder.build(root, check=check)
                    self.assertEqual(before, [(p.read_bytes(), p.stat().st_mtime_ns) for p in earlier])
                self.assertEqual(saved.read_bytes(), b'untouched unrelated\n')
                self.assertFalse(list(root.rglob('*.tmp-*')))

    def test_generated_size_and_encoding_fail_before_replacement(self):
        for text in ('x' * (LIMIT + 1) + '\n', 'missing newline', '\ud800\n'):
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root)
                builder.build(root)
                before = self.output_state(root)
                with patch.object(builder, 'render', return_value=text), self.assertRaises((ValueError, UnicodeError)):
                    builder.build(root)
                self.assertEqual(before, self.output_state(root))

    def test_readback_failure_and_temporary_cleanup(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            original = builder.read_at
            generated_reads = 0
            def read(fd, name):
                nonlocal generated_reads
                result = original(fd, name)
                if name == 'ehs-lifecycle-questions.json' and result == self.question_raw:
                    generated_reads += 1
                    if generated_reads == 2:  # input read, then first output readback
                        return b'corrupted readback\n'
                return result
            with patch.object(builder, 'read_at', side_effect=read), self.assertRaisesRegex(ValueError, 'readback'):
                builder.build(root)
            self.assertFalse(list(root.rglob('*.tmp-*')))
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            with patch.object(builder.os, 'replace', side_effect=OSError('simulated replacement failure')), self.assertRaises(ValueError):
                builder.build(root)
            self.assertFalse(list(root.rglob('*.tmp-*')))

    def test_fixed_helpers_are_not_mutated_or_old_builders_used(self):
        helpers = builder._helpers
        snapshot = {key: value for key, value in vars(helpers).items() if key.isupper()}
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            with patch.object(helpers, 'render', side_effect=AssertionError('old renderer')), patch.object(helpers, 'validate_evidence', side_effect=AssertionError('old validator')), no_database_or_network():
                builder.build(root)
            self.assertEqual(snapshot, {key: value for key, value in vars(helpers).items() if key.isupper()})

    def test_grouped_structure_stable_anchors_and_exact_hrefs(self):
        text = builder.render(self.data)
        doc = Elements(text)
        self.assertEqual(len(doc.ids), len(set(doc.ids)))
        self.assertEqual(sum(t == 'article' and 'question-card' in a.get('class', '').split() for t, a in doc.tags), 2)
        self.assertEqual(sum(t == 'article' and 'shared-revision-group' in a.get('class', '').split() for t, a in doc.tags), 1)
        self.assertEqual(sum(t == 'article' for t, _ in doc.tags), 3)
        self.assertEqual(sum(t == 'h1' for t, _ in doc.tags), 1)
        expected = ['question-user-mode-link', 'question-managed-reboot', 'ehs-configuration-lifecycle']
        expected += ['ehs-lifecycle-' + s for s in ('before', 'after', 'insertions', 'checks', 'limits', 'sources')]
        for anchor in expected:
            self.assertEqual(doc.ids.count(anchor), 1)
        for href in doc.links:
            if href.startswith('#'):
                self.assertIn(href[1:], doc.ids)
            elif href.startswith('https://'):
                self.assertIn(href, builder.ALLOWED_URLS)
            else:
                self.assertIn(href, ('/', '/batch-review/', '/documentation-proposals/device-readiness/', ROUTE + 'evidence.json', ROUTE + 'question-only.json'))
        external = {u for u in doc.links if u.startswith('https://')}
        self.assertEqual(external, builder.ALLOWED_URLS)
        for tag, attrs in doc.tags:
            self.assertFalse(any(key.startswith('on') for key in attrs))
            self.assertNotIn(tag, ('script', 'iframe', 'form', 'object', 'embed', 'img'))
            if tag == 'link':
                self.assertEqual(attrs.get('href'), '/mobile-evidence/style.css')
        pointer = text.split('id="INSERT-EB-POINTER"', 1)[1].split('</div>', 1)[0]
        self.assertIn('href="#ehs-lifecycle-after"', pointer)
        self.assertIn('href="' + builder.EHS + '#linkremoval"', pointer)
        self.assertIn('proposal not applied', pointer)
        self.assertIn('NOT_ASSIGNED_AWAITING_MAINTAINER', text)

    def test_all_editorial_text_mapping_limits_and_source_cautions_visible(self):
        text = builder.render(self.data)
        visible = ''.join(Elements(text).text)
        group = self.data['shared_revision_groups'][0]
        for item in group['proposed_note']['checklist']:
            self.assertEqual(visible.count(item['text']), 1)
            self.assertEqual(text.count('id="' + item['id'] + '"'), 1)
        required = [self.data['scope'], self.data['publication_boundary'], self.data['receipt_normalization'], group['need'], group['editorial_diagnosis'], group['rationale'], group['proposed_note']['lead']]
        required += [a['annotation'] for a in group['before']] + self.data['applicability_limits']
        for q in self.data['questions']:
            required += [q['question'], q['question_basis'], q['other_reply_boundary']['summary']] + q['unknowns']
            required += [f['summary'] for f in q['author_followup_context']]
            required += [v[k] for v in q['reported_context'] for k in ('label', 'value', 'basis')]
        for mapping in self.data['question_to_revision_mapping']:
            required += [mapping['how_it_helps'], mapping['still_unknown']]
        for check in self.data['future_diagnostic_checkpoints']:
            required += [check[k] for k in ('condition', 'next_check', 'evidence_needed')]
            self.assertEqual(check['execution'], 'NOT_RUN')
            self.assertIn('id="' + check['id'] + '"', text)
        for q in self.data['maintainer_questions']:
            required.append(q['question'])
            self.assertEqual(q['status'], 'NOT_SENT')
        for insertion in group['insertions']:
            required.append(insertion['position'])
        required += [group['insertions'][1]['proposed_text'], group['insertions'][1]['proposed_link']['target_state']]
        for source in self.data['official_sources']:
            required.append(source['capture_sha256'])
            for receipt in source['sections']:
                required += [receipt['section_sha256'], receipt['range_semantics']]
                if 'excluded_content' in receipt:
                    required.append(receipt['excluded_content'])
        for phrase in required:
            with self.subTest(phrase=phrase[:60]):
                self.assertIn(phrase, visible)
        self.assertIn('bounded EGM-derived review adaptation', visible)
        self.assertIn('not held out', visible)
        self.assertIn('NOT_ADMITTED', visible)
        self.assertIn('UNKNOWN', visible)
        self.assertIn('NOT_ESTABLISHED', visible)
        self.assertIn('143-group / 2,854-record', visible)
        self.assertIn('13 cases', visible)

    def test_html_escapes_text_and_url_allowlist_fails_closed(self):
        changed = copy.deepcopy(self.data)
        payload = '<script>alert("x")</script>&"'
        changed['questions'][0]['question'] = payload
        changed['shared_revision_groups'][0]['proposed_note']['checklist'][0]['text'] = payload
        text = builder.render(changed)
        self.assertIn(html.escape(payload, quote=True), text)
        self.assertNotIn('<script>', text)
        self.assertIn('&lt;link&gt;', builder.render(self.data))
        for url in ('javascript:alert(1)', 'https://evil.invalid/', builder.EHS + '#unreviewed'):
            with self.assertRaises(ValueError):
                builder.link(url, 'label')
        changed = copy.deepcopy(self.data)
        changed['official_sources'][0]['url'] = 'https://evil.invalid/'
        with self.assertRaises(ValueError):
            builder.render(changed)

    def test_fixed_read_only_runtime_bytes_headers_and_home_link(self):
        forbidden = lambda p: ('documentation-proposals' in p.parts or 'captures' in p.parts or p.name in ('REVIEW_MANIFEST.json', 'build_ehs_lifecycle.py', 'EHS_LIFECYCLE.md'))
        with no_database_or_network(), forbid_file_access(forbidden):
            app = vercel_runtime.create_vercel_app(values(branch='main', environment='production'))
            with TestClient(app) as client:
                home = client.get('/case-review/')
                self.assertEqual(home.content.count(('href="' + ROUTE + '"').encode()), 1)
                for route, name, content_type in ROUTES:
                    response = client.get(route)
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.content, (ROOT / OUTPUT / name).read_bytes())
                    self.assertTrue(response.headers['content-type'].startswith(content_type))
                    self.assertLessEqual(len(response.content), LIMIT)
                    for key, value in SECURITY_HEADERS.items():
                        self.assertEqual(response.headers[key], value)
                    for method in ('POST', 'PUT', 'PATCH', 'DELETE'):
                        self.assertEqual(client.request(method, route, content=b'not allowed').status_code, 404)
                self.assertEqual(client.post('/api/analyses', json={}).status_code, 403)
                self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)

    def test_private_capture_input_builder_and_traversal_paths_return_404(self):
        paths = ['/captures/ehs28-settings.html', '/captures/eb18-ehs.html', '/captures/resume-00122.github-capture.json',
                 '/documentation-proposals/ehs-lifecycle.json', '/documentation-proposals/ehs-lifecycle-questions.json',
                 '/documentation-proposals/EHS_LIFECYCLE.md', '/tools/build_ehs_lifecycle.py', '/REVIEW_MANIFEST.json',
                 '/research-platform/documentation-proposals/ehs-lifecycle.json', '/api/ehs-lifecycle',
                 ROUTE + 'captures/ehs28-settings.html', ROUTE + '../ehs-lifecycle.json',
                 '/documentation-proposals/%2e%2e/REVIEW_MANIFEST.json', '/frontend/mobile-evidence/ehs-lifecycle.json',
                 '/design-packet-v2/MANIFEST.json', '/author/report.md', '/select/report.json']
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            for path in paths:
                with self.subTest(path=path):
                    self.assertEqual(client.get(path).status_code, 404)
            normal = client.get(ROUTE).content
            self.assertEqual(client.get(ROUTE + '?path=/etc/passwd&url=https://evil.invalid/').content, normal)

    def test_review_manifest_exact_inventory_sorted_format(self):
        path = PLATFORM / 'REVIEW_MANIFEST.json'
        raw = path.read_bytes()
        manifest = json.loads(raw)
        actual = {p.relative_to(PLATFORM).as_posix(): digest(p.read_bytes()) for p in PLATFORM.rglob('*') if p.is_file() and p.name != 'REVIEW_MANIFEST.json' and '__pycache__' not in p.parts and '.pytest_cache' not in p.parts}
        self.assertEqual(manifest, actual)
        self.assertEqual(len(manifest), 779 + len(PROJECT_SHIFT_FILES) + len(PRIORITY_EXPORT_FILES) + len(EDITORIAL_REVIEW_FILES) + len(INTEGRATED_REPORT_FILES_20261130) + len(EXPORT_RECONCILIATION_FILES_20261203) + len(FINAL_REPORT_PLATFORM_ADDITIONS_20261209) + len(HARNESS_V065_PLATFORM_ADDITIONS_20261224) + len(HARNESS_V066_PLATFORM_ADDITIONS_20261224) + len(HARNESS_V100_PLATFORM_ADDITIONS_20261224) + len(HARNESS_V101_PLATFORM_ADDITIONS_20261225) + len(HARNESS_V102_PLATFORM_ADDITIONS_20261226) + len(HARNESS_V110_PLATFORM_ADDITIONS_20261227) + len(HARNESS_V120_PLATFORM_ADDITIONS_20261227) + len(HARNESS_V121_PLATFORM_ADDITIONS_20261229) + len(HARNESS_V122_PLATFORM_ADDITIONS_20261229))
        self.assertTrue({x.removeprefix("research-platform/") for x in PRIORITY_EXPORT_FILES | EDITORIAL_REVIEW_FILES | INTEGRATED_REPORT_FILES_20261130 | EXPORT_RECONCILIATION_FILES_20261203 | FINAL_REPORT_PLATFORM_ADDITIONS_20261209 | HARNESS_V065_PLATFORM_ADDITIONS_20261224 | HARNESS_V066_PLATFORM_ADDITIONS_20261224 | HARNESS_V100_PLATFORM_ADDITIONS_20261224 | HARNESS_V101_PLATFORM_ADDITIONS_20261225 | HARNESS_V102_PLATFORM_ADDITIONS_20261226 | HARNESS_V110_PLATFORM_ADDITIONS_20261227 | HARNESS_V120_PLATFORM_ADDITIONS_20261227 | HARNESS_V121_PLATFORM_ADDITIONS_20261229 | HARNESS_V122_PLATFORM_ADDITIONS_20261229} <= set(manifest))
        self.assertEqual(raw, (json.dumps(manifest, sort_keys=True, indent=2) + '\n').encode())
        self.assertNotIn('REVIEW_MANIFEST.json', manifest)

    def test_347_original_blobs_and_dated_369_file_inventory(self):
        self.assertEqual(len(BASELINE_BLOBS), 347)
        for relative, expected in preservation_expectations_20261111(TRANSITIONS_20261111).items():
            raw = (ROOT / relative).read_bytes()
            actual = hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()
            with self.subTest(path=relative):
                self.assertEqual(actual, expected)
        files = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file() and '__pycache__' not in p.parts and '.pytest_cache' not in p.parts and '.git' not in p.parts}
        self.assertTrue(PROJECT_SHIFT_FILES <= files)
        self.assertTrue(PRIORITY_EXPORT_FILES <= files)
        self.assertTrue(EDITORIAL_REVIEW_FILES <= files)
        self.assertTrue(INTEGRATED_REPORT_FILES_20261130 <= files)
        self.assertTrue(EXPORT_RECONCILIATION_FILES_20261203 <= files)
        self.assertTrue((FINAL_REPORT_ADDITIONS_20261209 - HARNESS_V059_REMOVALS_20261223) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V059_REMOVALS_20261223))
        self.assertTrue(RECONCILIATION_ADDITIONS_20261209 <= files)
        self.assertTrue((HARNESS_V059_ADDITIONS_20261223 - HARNESS_V060_REMOVALS_20261223) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V060_REMOVALS_20261223))
        self.assertTrue((HARNESS_V060_ADDITIONS_20261223 - HARNESS_V061_REMOVALS_20261224) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V061_REMOVALS_20261224))
        self.assertTrue((HARNESS_V061_ADDITIONS_20261224 - HARNESS_V062_REMOVALS_20261224) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V062_REMOVALS_20261224))
        self.assertTrue((HARNESS_V062_ADDITIONS_20261224 - HARNESS_V063_REMOVALS_20261224) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V063_REMOVALS_20261224))
        self.assertTrue((HARNESS_V063_ADDITIONS_20261224 - HARNESS_V064_REMOVALS_20261224) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V064_REMOVALS_20261224))
        self.assertTrue((HARNESS_V064_ADDITIONS_20261224 - HARNESS_V065_REMOVALS_20261224) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V065_REMOVALS_20261224))
        self.assertTrue((HARNESS_V065_ADDITIONS_20261224 - HARNESS_V066_REMOVALS_20261224) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V066_REMOVALS_20261224))
        self.assertTrue((HARNESS_V066_ADDITIONS_20261224 - HARNESS_V100_REMOVALS_20261224) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V100_REMOVALS_20261224))
        self.assertTrue((HARNESS_V100_ADDITIONS_20261224 - HARNESS_V101_REMOVALS_20261225) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V101_REMOVALS_20261225))
        self.assertTrue((HARNESS_V101_ADDITIONS_20261225 - HARNESS_V102_REMOVALS_20261226) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V102_REMOVALS_20261226))
        self.assertTrue((HARNESS_V102_ADDITIONS_20261226 - HARNESS_V110_REMOVALS_20261227) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V110_REMOVALS_20261227))
        self.assertTrue((HARNESS_V110_ADDITIONS_20261227 - HARNESS_V120_REMOVALS_20261227) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V120_REMOVALS_20261227))
        self.assertTrue((HARNESS_V120_ADDITIONS_20261227 - HARNESS_V121_REMOVALS_20261229) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V121_REMOVALS_20261229))
        self.assertTrue((HARNESS_V121_ADDITIONS_20261229 - HARNESS_V122_REMOVALS_20261229) <= files)
        self.assertTrue(files.isdisjoint(HARNESS_V122_REMOVALS_20261229))
        self.assertTrue(HARNESS_V122_ADDITIONS_20261229 <= files)
        validate_r62_inventory(files - PROJECT_SHIFT_FILES - PRIORITY_EXPORT_FILES - EDITORIAL_REVIEW_FILES - INTEGRATED_REPORT_FILES_20261130 - EXPORT_RECONCILIATION_FILES_20261203 - (FINAL_REPORT_ADDITIONS_20261209 - HARNESS_V059_REMOVALS_20261223) - RECONCILIATION_ADDITIONS_20261209 - (HARNESS_V059_ADDITIONS_20261223 - HARNESS_V060_REMOVALS_20261223) - (HARNESS_V060_ADDITIONS_20261223 - HARNESS_V061_REMOVALS_20261224) - (HARNESS_V061_ADDITIONS_20261224 - HARNESS_V062_REMOVALS_20261224) - (HARNESS_V062_ADDITIONS_20261224 - HARNESS_V063_REMOVALS_20261224) - (HARNESS_V063_ADDITIONS_20261224 - HARNESS_V064_REMOVALS_20261224) - (HARNESS_V064_ADDITIONS_20261224 - HARNESS_V065_REMOVALS_20261224) - (HARNESS_V065_ADDITIONS_20261224 - HARNESS_V066_REMOVALS_20261224) - (HARNESS_V066_ADDITIONS_20261224 - HARNESS_V100_REMOVALS_20261224) - (HARNESS_V100_ADDITIONS_20261224 - HARNESS_V101_REMOVALS_20261225) - (HARNESS_V101_ADDITIONS_20261225 - HARNESS_V102_REMOVALS_20261226) - (HARNESS_V102_ADDITIONS_20261226 - HARNESS_V110_REMOVALS_20261227) - (HARNESS_V110_ADDITIONS_20261227 - HARNESS_V120_REMOVALS_20261227) - (HARNESS_V120_ADDITIONS_20261227 - HARNESS_V121_REMOVALS_20261229) - (HARNESS_V121_ADDITIONS_20261229 - HARNESS_V122_REMOVALS_20261229) - HARNESS_V122_ADDITIONS_20261229)
        self.assertEqual(len(files), 836 + len(PROJECT_SHIFT_FILES) + len(PRIORITY_EXPORT_FILES) + len(EDITORIAL_REVIEW_FILES) + len(INTEGRATED_REPORT_FILES_20261130) + len(EXPORT_RECONCILIATION_FILES_20261203) + len(FINAL_REPORT_ADDITIONS_20261209 - HARNESS_V059_REMOVALS_20261223) + len(RECONCILIATION_ADDITIONS_20261209) + len(HARNESS_V059_ADDITIONS_20261223 - HARNESS_V060_REMOVALS_20261223) + len(HARNESS_V060_ADDITIONS_20261223 - HARNESS_V061_REMOVALS_20261224) + len(HARNESS_V061_ADDITIONS_20261224 - HARNESS_V062_REMOVALS_20261224) + len(HARNESS_V062_ADDITIONS_20261224 - HARNESS_V063_REMOVALS_20261224) + len(HARNESS_V063_ADDITIONS_20261224 - HARNESS_V064_REMOVALS_20261224) + len(HARNESS_V064_ADDITIONS_20261224 - HARNESS_V065_REMOVALS_20261224) + len(HARNESS_V065_ADDITIONS_20261224 - HARNESS_V066_REMOVALS_20261224) + len(HARNESS_V066_ADDITIONS_20261224 - HARNESS_V100_REMOVALS_20261224) + len(HARNESS_V100_ADDITIONS_20261224 - HARNESS_V101_REMOVALS_20261225) + len(HARNESS_V101_ADDITIONS_20261225 - HARNESS_V102_REMOVALS_20261226) + len(HARNESS_V102_ADDITIONS_20261226 - HARNESS_V110_REMOVALS_20261227) + len(HARNESS_V110_ADDITIONS_20261227 - HARNESS_V120_REMOVALS_20261227) + len(HARNESS_V120_ADDITIONS_20261227 - HARNESS_V121_REMOVALS_20261229) + len(HARNESS_V121_ADDITIONS_20261229 - HARNESS_V122_REMOVALS_20261229) + len(HARNESS_V122_ADDITIONS_20261229))


CHANGE_SCOPE = {
    'research-platform/documentation-proposals/ehs-lifecycle.json',
    'research-platform/documentation-proposals/ehs-lifecycle-questions.json',
    'research-platform/documentation-proposals/EHS_LIFECYCLE.md',
    'research-platform/tools/build_ehs_lifecycle.py',
    'research-platform/tests/test_ehs_lifecycle.py',
    'research-platform/frontend/mobile-evidence/ehs-lifecycle.html',
    'research-platform/frontend/mobile-evidence/ehs-lifecycle.json',
    'research-platform/frontend/mobile-evidence/ehs-lifecycle-questions.json',
    'research-platform/backend/mobile_evidence.py',
    'research-platform/REVIEW_MANIFEST.json',
}
# Fixed pre-increment Git blob identities, not read from workspace context or the
# mutable review manifest. Excludes exactly the two authorized changed files.
BASELINE_BLOBS = {
    ".github/workflows/demo-tests.yml": "24d855ba157e0d7ef75b18155064d736c3fafc08",
    ".github/workflows/mobile-evidence-tests.yml": "66043d7b292c6d983d3d350d7e24c4a8bf950ca1",
    ".github/workflows/research-platform-tests.yml": "40cf1e7870b7fdfa91d7bfae6d2eac4e8d25ae1b",
    ".gitignore": "05a96be3f995b0d94b02bd7a55b38a1f75c1d632",
    "README.md": "a56c692aabc442e3d87ae4549ee8ac726a5871af",
    "STATUS.md": "390bafdcbb28e4f3382f58b947b7f4f602c41397",
    "demo-release-manifest.json": "fdc9ea1f7e6439e2c08f531b257f7b9891e0a939",
    "demo/app.mjs": "250243e05aa8662ee40179c920ec13cf9aaa11d1",
    "demo/catalog.mjs": "edc22ffa9d112bcf63c1f824f822a2c3d169a0f3",
    "demo/core.mjs": "acd034516cf353f69e6a68bba247a56ab1943f2d",
    "demo/index.html": "fd6602f22632eefbcfafe4a0f42be66a529da7e7",
    "demo/project-review.mjs": "f546be1a01fa911486b5c2e208819e2adc897fe9",
    "demo/project-ui.mjs": "4cfb316e35b13184717a5684ad058ae8281bc43c",
    "demo/release.json": "efa3cdb17e2951e56ea97b94f192f6d88444ea5e",
    "demo/styles.css": "37f1e099a3bb5f3262f892df4200507b1c88782f",
    "demo/vercel.json": "ebb86d92b3707ceb86e8e26671b660960f4aadbd",
    "demo/walkthrough.mjs": "33227e791e8c2f57e45b9c09c244ccece2e2f5f9",
    "docs/demo-preview.md": "8b0826ce55a23c3ee278ec4bf6fb896437c02f3c",
    "evaluation/development_probe_catalog.json": "44a038a642077c9669279af9433281fb8e9d5161",
    "evaluation/pilot-case-contract.json": "3360b456f95a431b5a6ee70a610b906087136799",
    "evaluation/public-source-review-protocol.md": "ba2fef7daf6b60f2626dd831e34b0fc7a273989c",
    "evaluation/validate_pilot_contract.py": "614bec17229e83db85bd40de1c3b354cc3b32c71",
    "experiments/source-chain/check_source_chain.py": "6ac31264743789a3cdfe82033a7492a0383d9470",
    "experiments/source-chain/live_source_chain_results.json": "cf984eafa5213214ffb6947583e6dad936f81747",
    "prototype/compatibility/context_check.py": "c935024e324a495cfa071dfcf654359b7f4a9ed5",
    "prototype/diagnostic/flow_test_results.json": "d44f9512d22617a9778f7b919987029e8c918610",
    "prototype/diagnostic/index.html": "2b4a7eb0f017d0e9f7752e563cb979af060cba5e",
    "prototype/diagnostic/test_flow.cjs": "c1474116c43d2e304320705e954020ad8cae674a",
    "prototype/retrieval/README.md": "c2a98429ed568c2f33a3ddf4b92f77300c2e54db",
    "prototype/retrieval/V2-NOTES.md": "7b57e011f0b95b6d9f4acdc4e596b5c8ccd1ca2a",
    "prototype/retrieval/audit_v2.py": "e6c222a2d5a311d337964538deb7a5503d138bf7",
    "prototype/retrieval/comparison_v0.json": "988ebb7bc29dd1d7895a8efc22e2cc3ac343ea16",
    "prototype/retrieval/comparison_v1.json": "cb767257ce43b2498a02ff319273bdea7dac0ee2",
    "prototype/retrieval/comparison_v2.json": "98dec8c2e3c11817aee904ab3b8ea7baaa92ac78",
    "prototype/retrieval/retrieve.py": "8067875468f2460b50f129317b607b940a7eefa3",
    "prototype/retrieval/retrieve_v0.py": "3e84d157e7c51c9254ea71ee97673ddeccce6f90",
    "prototype/retrieval/retrieve_v2.py": "88394cedac7355586db167156d7da3730cfeb5eb",
    "prototype/retrieval/run_comparison.py": "3a8e58de752ff370165964e800d97eb9d4d93213",
    "prototype/retrieval/run_v2.py": "b773263841cd8320d0ad5788648e286431419f77",
    "prototype/retrieval/test_retrieve.py": "082b72ee8cf9f6d1ed809f1d9536b9de7a4a05ea",
    "prototype/retrieval/test_retrieve_v2.py": "33595d057e6691aa5194702d3b605606ffd65d69",
    "research-platform/.gitignore": "23579b81ec19789601630b6e2def6953efd30ffe",
    "research-platform/DEMO_ACCEPTANCE.md": "348857c746a127e32bc3eb5946917f0ae2688341",
    "research-platform/DEMO_CAPABILITIES.json": "93cac11175d9a03bd223eceb6842af4cc1c8103e",
    "research-platform/DEMO_CONTRACT.md": "e38e4268499e19e0274873c5db796c551d677e7e",
    "research-platform/DEMO_TOUR.md": "be8fd7f61bf1722da528461b51c08ec04a498d97",
    "research-platform/DESIGN.md": "a09cd5d7fa015e1f538ba8e6a3b52799483278ad",
    "research-platform/FORUM_CASE_CHANGE.txt": "47420e57493b46b2cf7cff7a74c0db1b16988aaa",
    "research-platform/FORUM_MIRROR_IMPORT.json": "caa9f4d7deb4e4a3212aabeb94d19764eb81343b",
    "research-platform/INTERACTIVE_DEMO_V2.md": "6b2f5072731145b09d02de8ae9a6c6e6beb63b46",
    "research-platform/MOBILE_EVIDENCE_VIEW.md": "b329da789293f9302e7d37a6b5559cd3c880719b",
    "research-platform/ORIGINAL_PAGE_DEMO.md": "fdc1e896de70ed63a0248a071dafc04f53e2eb0e",
    "research-platform/README.md": "4551f81aba5859f9de675136e401b51cfe64504b",
    "research-platform/SOURCE_REVIEW_CHANGE.md": "6ebb4a392ab54f802f31a1df699bd3e012f2be51",
    "research-platform/V2_ACCEPTANCE.md": "8d7489390dd61c42109215228809859f33da74c3",
    "research-platform/app.py": "c398d36fc84f60c08f0d16021c7bde49c3c1ec35",
    "research-platform/backend/__init__.py": "ec51db0cbc2631fd8f9633cc225a37e858650646",
    "research-platform/backend/app.py": "e209c152f46fefcebf7bdfba85cd8a76e112419c",
    "research-platform/backend/contracts.py": "ff831aa46c7dff863186a2c82b273615ad83e3a9",
    "research-platform/backend/evidence.py": "70ea4be6e8edcb47a59cd0d98523072253365556",
    "research-platform/backend/forum_case.py": "1288df065e8770d7ea459a1673066488cccb6275",
    "research-platform/backend/postgres_schema.py": "f9c22b6a86746c77ba358c54bd7e49c7740111e7",
    "research-platform/backend/postgres_store.py": "f86c0e2024c0ed3d0cf0865ddfc140756ae22b56",
    "research-platform/backend/preview_config.py": "1fbcf19e98bc1c6e1f4cc8bf47be55b3d7410bc9",
    "research-platform/backend/public_demo.py": "cb3047f3c0ed355646b8f24d8c27c5780a90abd8",
    "research-platform/backend/runtime_diagnostics.py": "179415fb953cbc1f64702d0dc0e800bc098578cd",
    "research-platform/backend/source_review.py": "8022e2db7cb39cd5dddecca7bf2d281a549a72ff",
    "research-platform/backend/source_review_data.json": "8b3e6e43f18d89a3e1b019e502b002b6809c4c82",
    "research-platform/backend/storage.py": "f6a7c48b7f7c53dd9b351bb2fc7ae4377378db59",
    "research-platform/backend/store.py": "2fc4119e016fb0e8c1919c20d03fb045930612be",
    "research-platform/backend/vercel_preview.py": "1e4e513d6aabcbb7ecbcb91c04fd8ae122db6d19",
    "research-platform/backend/vercel_runtime.py": "e0c15c0aa493fe23679510a96546b6534c35ca0c",
    "research-platform/batch-review/README.md": "e0f72a04ac0887478f923900a55e06070cc3b9ef",
    "research-platform/batch-review/aggregate.json": "f8151a362152432f77e6b6f65d735060645d5b66",
    "research-platform/data/PROVENANCE.md": "d1826a0b9d23ce66539c3e655cd59eb76faa256c",
    "research-platform/data/seed.json": "4f3268d62b4a6b1b22ddb984d1d39948fcba1982",
    "research-platform/documentation-proposals/ANDROID_INTEGRATION.md": "6df6a016f45f9bc14f36f067e5af1e5db655e88a",
    "research-platform/documentation-proposals/DEVICE_READINESS.md": "a1b3cebc866b407c5282c6d2c3ceba868f63eb67",
    "research-platform/documentation-proposals/additional-cases.json": "97012b97000bfefc7b3351f88a195b5ae42f887b",
    "research-platform/documentation-proposals/android-integration-questions.json": "f3d92b85f7255ec204f35da9d77a9dedecedc0b9",
    "research-platform/documentation-proposals/android-integration.json": "6256b8d183361b185970ae4346a2468cda357f47",
    "research-platform/documentation-proposals/device-readiness-questions.json": "cc8d8a865507077d1c5a14660865ee37e773ee5a",
    "research-platform/documentation-proposals/device-readiness.json": "d5de0e94a7f9df7d4dccece23e477a5e6facb9d0",
    "research-platform/documentation-proposals/enterprise-browser-listener.json": "3b98223f420fe12482b56d478937a74e8bdb4225",
    "research-platform/documentation-proposals/proposals.json": "4bc79205713b2d722c52d2b1f58261d1399bc696",
    "research-platform/frontend/app.js": "f4c6672425161efd4c499ce6ecca07830bf51364",
    "research-platform/frontend/app.test.js": "71098786be037b15e1ad6f20f59d6b340581168e",
    "research-platform/frontend/batch-review.test.js": "66543127f659559ba70df3067ff5d27e151f091a",
    "research-platform/frontend/batch-review/app.js": "2d5238ad9c8ca4d70fbd844bd8323d66948964f0",
    "research-platform/frontend/batch-review/data.json": "f8151a362152432f77e6b6f65d735060645d5b66",
    "research-platform/frontend/batch-review/index.html": "34bd92b8796ea8a4999e9f15a5a3e27397adb8a1",
    "research-platform/frontend/batch-review/style.css": "95856de7e2b6638c18202df601767083521f685b",
    "research-platform/frontend/concept-demo.css": "6be76efdd79264e475fe3dfc2791a81a941656b8",
    "research-platform/frontend/concept-demo.js": "13cfec4fe98bac7af5c7e5234843d8c93ccd4e3e",
    "research-platform/frontend/concept-demo.test.js": "39bb350f273e13b08a8b593c4d7116e3980cb1f7",
    "research-platform/frontend/index.html": "34b1664e098659d5d5ee5ec805b95e491d89565b",
    "research-platform/frontend/interactive-integration.test.js": "b55d3236f72bdaa45fb8c826ec224adaa161bac8",
    "research-platform/frontend/meeting-demo.test.js": "aae6039e703d1df3ff0ca330446752a861fc2261",
    "research-platform/frontend/mobile-evidence/android-integration-questions.json": "f3d92b85f7255ec204f35da9d77a9dedecedc0b9",
    "research-platform/frontend/mobile-evidence/android-integration.html": "b2fd2c0f55b6251de1fc8f7db28d92727eeecf21",
    "research-platform/frontend/mobile-evidence/android-integration.json": "6256b8d183361b185970ae4346a2468cda357f47",
    "research-platform/frontend/mobile-evidence/datawedge-comparison.css": "7e707b2bae0eedd16f901a97cff0728d3b04d10f",
    "research-platform/frontend/mobile-evidence/datawedge-comparison.html": "15102d2918f2ac62ad47bbf26d2e6f0c5ed18285",
    "research-platform/frontend/mobile-evidence/device-readiness-questions.json": "cc8d8a865507077d1c5a14660865ee37e773ee5a",
    "research-platform/frontend/mobile-evidence/device-readiness.html": "8e5724522b81bf42d1e89d42530ab9bd84fde2f0",
    "research-platform/frontend/mobile-evidence/device-readiness.json": "d5de0e94a7f9df7d4dccece23e477a5e6facb9d0",
    "research-platform/frontend/mobile-evidence/documentation-proposals.html": "11e87f0449e19dfdf68591fd85f466951c54b450",
    "research-platform/frontend/mobile-evidence/enterprise-browser-listener.html": "509287ed0dd232074f0794c9b8cf995e7cbc44b5",
    "research-platform/frontend/mobile-evidence/enterprise-browser-listener.json": "e0ca5d8f628ec40700119470b04d5ec38f8c27ae",
    "research-platform/frontend/mobile-evidence/index.html": "90f592e2d9f52c327ffbcf1451006fe952509b3a",
    "research-platform/frontend/mobile-evidence/method-analysis.css": "6f8e156cec794b54c5359c4a89e63df0994bd062",
    "research-platform/frontend/mobile-evidence/method-analysis.html": "152729b71f3f17d510357fee6370b386dc8e4f14",
    "research-platform/frontend/mobile-evidence/method-analysis.json": "5683a3c9822d7c6d803a16accfc5f3d7324eabcf",
    "research-platform/frontend/mobile-evidence/question-only.json": "aef8dab5a2a1ed166c64179e0654ac3d1069a07e",
    "research-platform/frontend/mobile-evidence/research-cases.html": "5b5c01710e1433d2578d810bcb2cce6f39f32340",
    "research-platform/frontend/mobile-evidence/research-cases.json": "c9dbd97b9e70969059846babc7811948afd5e99e",
    "research-platform/frontend/mobile-evidence/research-questions.json": "cb3a9262b4fb0c781085ed56927bce041a2d3da0",
    "research-platform/frontend/mobile-evidence/scanner-state.html": "48385ec45dab4043cbe48c781bdde484d4e5032e",
    "research-platform/frontend/mobile-evidence/style.css": "ce56852f70b442f4036d82ca43573583b7d590d4",
    "research-platform/frontend/mobile-evidence/tc26-comparison.css": "f346b506941b9f5750bdabea5aab774fdc5383b0",
    "research-platform/frontend/mobile-evidence/tc26-comparison.html": "67c42fa6542dfc1ce73354d999ef09c622a2c21e",
    "research-platform/frontend/mobile-evidence/tc75-pair.css": "0324ba97e3d36741011b2cfea65a9f564c98a4ea",
    "research-platform/frontend/mobile-evidence/tc75-pair.html": "c3e8d5b04c24bc3cf7a0e43ae524ce24dee729ff",
    "research-platform/frontend/mobile-evidence/tc75-pair.json": "957017d3c8557e5ca26d5427f8eee113877a5383",
    "research-platform/frontend/original-overlay-dom.test.js": "abf551c327ec2b7504d998815cc0a0e5d71e74e9",
    "research-platform/frontend/original-overlay.test.js": "862b4d8c212516fb92b7d4dc910e774b0e394ee2",
    "research-platform/frontend/original/asset-manifest.json": "2f9d3f0e15d92b88854bcec8f2e641dbda17a606",
    "research-platform/frontend/original/assets/embedded/221005bbd8b21ab877cf0cf52e33eef0455d76d14ebba8f0cf2e6249f896baa3.svg": "414903ae91787f349fcaacc53874b0d8dd682c73",
    "research-platform/frontend/original/assets/embedded/41cfd45a7062d2cc4c0031a6eadc3ff691acb47a1e1648b27374fc687ddad0c6.svg": "97e9a0b7874779114116f4dbfc1c31baae6a62c2",
    "research-platform/frontend/original/assets/embedded/455eb3b5f502961018a7194384509b60840d1b7f90f47600738ddb4962088644.svg": "921819c88affdcf3e43fefed644f515a6238f6d3",
    "research-platform/frontend/original/assets/embedded/5325df9508f0c0864210ed96954c41eae5c15b75090e7f28bab0309ca3c290a9.svg": "efc6563e678d7fdad279354bee06d4f906f299e5",
    "research-platform/frontend/original/assets/embedded/5c42300d9666c915c749605eaa20507c87590b0ec5bff753078a1c8a7ea87062.svg": "e21ab2f9badb4433bb99791de2a9d36c0e88a7c1",
    "research-platform/frontend/original/assets/embedded/7fd21054cc632f4b68fa9f2ef7c61f12846d0e85164525388e03416e5ecc6809.svg": "09ad7a33da988b94a93b866b74b504980f30e19a",
    "research-platform/frontend/original/assets/embedded/85799e7e345142a6765601c74265c3b65f910fe9fd2687ae3dd9c9099adffa2f.svg": "b1a56251d70ab6a9498966762a6aca69e593a04d",
    "research-platform/frontend/original/assets/embedded/8c66db7153e51bf96d8c5db8e5cae83333235462e3bcae23056459634f68a149.svg": "f9bac9083431b94102eaccffbe73c14f1a6635dc",
    "research-platform/frontend/original/assets/embedded/8d3e6aa602c021fdc00abd86b1d1e26fb6abfdab961700815aab136b629acd18.svg": "2da19587ea2a19d0df1a5bf6d6bbc0df513ce348",
    "research-platform/frontend/original/assets/embedded/9a86e6a5a485e2e7992be17ee909c7ef37bbcb43c56b038209ce5b7231e26df3.svg": "8b305384cd9c99a061c801197f2149bf3f074226",
    "research-platform/frontend/original/assets/embedded/9f2ecd651790a2e969feae8f2a4b231ed9e25f36fab430f4481bd81e7777a9e9.svg": "6d280d5b64a961e9462fb2cdee99a036835dce70",
    "research-platform/frontend/original/assets/embedded/a8da0eca82a747f98da93aea04e8d343b1892741cd374386858ba20c218e3689.svg": "cac2011524d80c732624c6c640b919b471517a7c",
    "research-platform/frontend/original/assets/embedded/b12144f24861f41beb388778ce89675e92ef0a7597ad773b451741ffda7e0250.svg": "9f15924d8dc7055a1ff7c96c5a67cdcbcabfb07a",
    "research-platform/frontend/original/assets/embedded/c19154d540ef20483ce288ffe85070c27ade50cefbfd129805802cd2393947f4.svg": "3d9b8dafd823d4e1a42b7200b2fdec15cf76ce4c",
    "research-platform/frontend/original/assets/embedded/c2e6a4e2b41d04280bc4bd31f599e830d1671abd6dd75c24bec656c557e7ab46.svg": "48aa6680b289a8b1e9986fc4ac7d1add16598a5c",
    "research-platform/frontend/original/assets/embedded/c3b7bf17392809d5cb14fee530164e932e38f658966f9e4fe2c7ea492599756e.svg": "29490d239b3404cb702c7e1639dfbb45bf3c84da",
    "research-platform/frontend/original/assets/embedded/d804ae7dab0518dda43ed5dad7f64027c7ac4cc2ac1f74d5a8d063bb36f166ca.svg": "ac7b7886b9f76eebe84699e0bebe0d526f3de03a",
    "research-platform/frontend/original/assets/embedded/dac0c9564e2cbaa56f95431b8342dbf2d65e2f752781c0be087ed8d75024fdbe.svg": "2326c3e535b84191f89be1101687da44c5c2da54",
    "research-platform/frontend/original/assets/embedded/e43bc54f5c2d09311c4e5ff94be074bd45d512984472079bb1f3bca8136ae8fe.svg": "be321edb8384e5b173f461e425217149ab6fa42f",
    "research-platform/frontend/original/assets/embedded/eddc3b8a27167d772e3a057d05dd7c05ed94c7ab569f6832569c5a3add55ce18.svg": "af38b11d287c93a8bdf5f696137057bedb2404b8",
    "research-platform/frontend/original/assets/embedded/edf2dc4112dd69e7d48fedd1623ebcdf4c1790ba630d9d7189e0a163f27c1fca.svg": "bedf8d2090cd6d65a8d4cc8b31881899f0b54d3d",
    "research-platform/frontend/original/assets/embedded/f0fd19a491415ca5cca84e9c91e29c85bf038bf0100862f330b00f7e82187807.svg": "40446f10a167c9122a6fb05587e3fe19c4dbe2af",
    "research-platform/frontend/original/assets/embedded/f54ba065e03174f3e4ab77706fda9812a50e6b00034cecb79c5d7ad45c1d91cc.svg": "71111f21d3c86d86fcd3b046abb4bfcf3bb5f4ea",
    "research-platform/frontend/original/assets/embedded/f5790913fb6267876ffa93908d7bf0146b0c49dc73b27cfcce65fe3c7a43f7e7.svg": "6a6fcc09facba0638bdbfa6702afe2de1d3c0073",
    "research-platform/frontend/original/assets/embedded/f5e3160ddfae0d5c4f9bcabe80193f0f18886c58138a855163f3afbfbb8a87ab.svg": "cf63e617eecf95dddbf79350e72dcff4153550d9",
    "research-platform/frontend/original/assets/embedded/ff31b118a9f37fd346422ceb63b716ae26baf3bd187d583e1258ec15a33ef006.svg": "5d4ab9dd6fe61f49d60a62b812f9584711dee023",
    "research-platform/frontend/original/assets/favicon.ico": "38b8fc024ac390c175f4babc09257c1175d16327",
    "research-platform/frontend/original/assets/home/css/bootstrap.min.css": "aa0387d4ce233058dea3b0509bc28b04065008df",
    "research-platform/frontend/original/assets/home/css/style.css": "8fda52792ec057deef5b355e68253bf09f42a610",
    "research-platform/frontend/original/assets/home/css/uikit.min.css": "47b68b0965ffe1e8941517f9e842e6e828f7cb33",
    "research-platform/frontend/original/assets/home/fonts/ProximaNova-Bold.woff2": "6464c660c2b3cbb95576b64fcb178bc36de8858c",
    "research-platform/frontend/original/assets/home/fonts/ProximaNova-Regular.woff2": "1689db4bf7b6df642888a67a82dcf96642202f79",
    "research-platform/frontend/original/assets/home/fonts/ProximaNova-Semibold.woff2": "008d54d453b649df43bcee6ebc74115fc75d90d6",
    "research-platform/frontend/original/assets/home/images/admin-icon.svg": "447a8fc256fe8c4fb446bb05fba7c0d6b31683ec",
    "research-platform/frontend/original/assets/home/images/barcode-scanners.jpg": "79ba789fc959c3ecfd34b28b86ec1911224aa7e2",
    "research-platform/frontend/original/assets/home/images/dev-icon.svg": "5f5066f3c52b80222a490832865b3795c1c501a7",
    "research-platform/frontend/original/assets/home/images/logo.png": "d7943363051161c56a28a95a37e242f19266e0eb",
    "research-platform/frontend/original/assets/home/images/mobile-computers.jpg": "aac698534497b54d4feeeff2985dec054cdf3621",
    "research-platform/frontend/original/assets/home/images/nws2.jpg": "948053f85fe0cbc33defd0110b29f1e815478a31",
    "research-platform/frontend/original/assets/home/images/nws4.jpg": "dd1a48570d06300ec425eefcca3e888baf4dbaf1",
    "research-platform/frontend/original/assets/home/images/partner-laptop.jpg": "718fbaf3e1658013f4995a8fbbf09f5dcc54baee",
    "research-platform/frontend/original/assets/home/images/partner-whiteboard.jpg": "8050fc702db65206773dcf1a105a2d7483379826",
    "research-platform/frontend/original/assets/home/images/partner.jpg": "ea5998a1f8388f5080b87aa7f588052dc4e85d05",
    "research-platform/frontend/original/assets/home/images/printers.jpg": "48b4813b895671ed3090eb5fe5a8b42fe9d9e4b4",
    "research-platform/frontend/original/assets/home/images/productivity-icon.svg": "abcaef00abc65c8afa7bcb6714bec129d1c4f698",
    "research-platform/frontend/original/assets/home/images/rfid.jpg": "37e8bec277a01d1ef02824a1a68fdc0a9186ed73",
    "research-platform/frontend/original/assets/home/images/solutions.png": "e91365d7cbe11832f40315408f114b7a03c3cba2",
    "research-platform/frontend/original/assets/home/images/tc5x-tools.jpg": "6ea5cdfda6233a9e3e0eb920b9a13f3c4ac6122a",
    "research-platform/frontend/original/enhancement/bootstrap.js": "e3d2109af769789e9c8b25b0bc8e399dcdf549e0",
    "research-platform/frontend/original/enhancement/overlay.css": "2f0e0da8e536acef4208a51dafd1857c26a48597",
    "research-platform/frontend/original/enhancement/overlay.js": "886e53fa0ab582f56244cbea3c7485dfeac0c0c9",
    "research-platform/frontend/original/forum/assets/027d75092127c3b9.css": "287dd7eded03edc80f810b3d5b7e259871faea3b",
    "research-platform/frontend/original/forum/assets/0380029e580a2bed.css": "18b8f1435ff2a29cc2d3ce501fff9e60a76b880d",
    "research-platform/frontend/original/forum/assets/06b7a693d638d9eb.css": "17bf2e3f35c0d0474dddf01319ebfcf9a15a113a",
    "research-platform/frontend/original/forum/assets/126874fd926336c6.css": "d3ae86654840010fd4762b733ef94443c113160d",
    "research-platform/frontend/original/forum/assets/150b027d44009ec6.css": "1d6c21cc27bca2063f72989ebbc67623948a52b7",
    "research-platform/frontend/original/forum/assets/1674c6a613c3d132.svg": "581051604e0ddfa0e2ad3f938b6d66f5722a9158",
    "research-platform/frontend/original/forum/assets/17f2f5a952320b90.svg": "2507b2c530fc843b578da4e893773830885eff0e",
    "research-platform/frontend/original/forum/assets/1d82ec205472fc2c.css": "c0bb232d454da2c9e8456e5395cd41822af279c0",
    "research-platform/frontend/original/forum/assets/22ee3458aaf5fe35.css": "3509f08785b7035259cc3517c48ea18831710e60",
    "research-platform/frontend/original/forum/assets/25725f7b464f2095.css": "4e23d3df36dc101a6f1a94ec5c256241be832f33",
    "research-platform/frontend/original/forum/assets/316f617dbbcbd21a.css": "0cca558402ff415e65f08aa8be872feba1a3176a",
    "research-platform/frontend/original/forum/assets/35627a67ae321386.css": "0b4a5a8712af2d4df7bcd090a1d65fe8550f04f1",
    "research-platform/frontend/original/forum/assets/3fc25d7ffe7225b0.woff": "2b70b84ec3c4cae56e333594fef8d30147f3270a",
    "research-platform/frontend/original/forum/assets/409479bfe847af1f.css": "0307a6de8a8dda90a196b880ed35f82d2e955072",
    "research-platform/frontend/original/forum/assets/4731b91015c29946.woff": "f4166410f72cd0cf22849f4daa8e33e2ca19a56b",
    "research-platform/frontend/original/forum/assets/48597ba57daee857.css": "5c0a88c1faec8c7a403333a96ba5b68c2211453b",
    "research-platform/frontend/original/forum/assets/49f89ca98d143e9e.svg": "de031d06459c0e1ef8e22d538c3100d09a2c57ce",
    "research-platform/frontend/original/forum/assets/4ba36da1db445fe6.css": "057815fd9bacd84eadfa02405b947e10b54f0792",
    "research-platform/frontend/original/forum/assets/524f7feb70a1cd77.svg": "29536867623d3ba2b99ff2627e795b7bfad2f365",
    "research-platform/frontend/original/forum/assets/591cb99639b6db3c.css": "3c6d5c80e0cf1351e09f2b8b348dfd2171443a2d",
    "research-platform/frontend/original/forum/assets/596009323ea6e41f.css": "e2b53c1ed25b1152149a5e577b1c942dbd6ebb91",
    "research-platform/frontend/original/forum/assets/5bf62c8b556013d5.css": "16776e86d41aeb3f6a3a3df66ab4f98d22738ddc",
    "research-platform/frontend/original/forum/assets/5d3623cc8781a0a1.css": "ac954a1e61b2223d3690db6941cb9c454d024acd",
    "research-platform/frontend/original/forum/assets/5e30078cafc7e5a2.css": "784422c879dc50c24e32c5af4ef83318d4673fb4",
    "research-platform/frontend/original/forum/assets/5f538d7136201338.css": "b01c6af797cbecf9810ef5efcce29713562223e0",
    "research-platform/frontend/original/forum/assets/632db4ade4cc5d3e.woff": "6bae86511d67805ba87845629611264c3b16a121",
    "research-platform/frontend/original/forum/assets/639231c3ee718188.css": "b9f8c90898e9baaf116ec7417fad0724737ab983",
    "research-platform/frontend/original/forum/assets/641182f07c456edd.svg": "2507b2c530fc843b578da4e893773830885eff0e",
    "research-platform/frontend/original/forum/assets/64e435057d735a7d.css": "5e97da7e0fb476facc3876677278298e30b2d658",
    "research-platform/frontend/original/forum/assets/651a3a51eddd223c.css": "4bd24b14067cc278ed604c891cbbbfe0b5ce1278",
    "research-platform/frontend/original/forum/assets/65a0479675151b84.css": "3229b105331461c1866432b03bbb482ccd35955d",
    "research-platform/frontend/original/forum/assets/6af688be2940ff87.svg": "6ac8ccc2369c187ede68eb4c67fedb6dcbc8a97e",
    "research-platform/frontend/original/forum/assets/6b05804558013c71.svg": "ed3b22933770680e1a477f138cc4e4d32fec2058",
    "research-platform/frontend/original/forum/assets/6ced87bc72b0bfb0.css": "4e4582ce31f42650cf3db04fc9a33bcb18d18936",
    "research-platform/frontend/original/forum/assets/6dd1a7395c702d80.css": "4811a491bcc8516e864436e78cc818d147795f58",
    "research-platform/frontend/original/forum/assets/6ebf6911117ff7df.css": "5c6d35659e0bec01766df04f10f5c9738a6b2338",
    "research-platform/frontend/original/forum/assets/709a2849052cf7c8.svg": "2507b2c530fc843b578da4e893773830885eff0e",
    "research-platform/frontend/original/forum/assets/7101f31dbb28fa40.css": "37e058cc4887b4deace915c45491884d07251c11",
    "research-platform/frontend/original/forum/assets/787e1ef347843bc0.css": "741e5c4462387d40ea9c84a260df10331e0e8d57",
    "research-platform/frontend/original/forum/assets/7c97a44b1d16e5ce.css": "c46bec38f597215e2800a53d209def7ea55536f0",
    "research-platform/frontend/original/forum/assets/7eae41874d192cb8.css": "6923f66f0192d0716dd5ae5de66ae3e23e5a1aa2",
    "research-platform/frontend/original/forum/assets/80c96946a6b7be89.css": "8e096aada0dbd10030af9fed3168ac1eef4f2f58",
    "research-platform/frontend/original/forum/assets/83041aa44f6e75bb.css": "6fd96e19dd4cd30071aa316d9cc10608dce8371e",
    "research-platform/frontend/original/forum/assets/854c13938ca4e7ad.css": "801a9ee7aaf278e8c9767224dac439460999f4da",
    "research-platform/frontend/original/forum/assets/8553b9aedec188c0.ico": "38b8fc024ac390c175f4babc09257c1175d16327",
    "research-platform/frontend/original/forum/assets/86b42b4ed89447a9.css": "ce50efccc378182f204904315b43961625573912",
    "research-platform/frontend/original/forum/assets/870369032d549823.css": "da85efe0049bb5a691e964bc9fa4b3586c096b70",
    "research-platform/frontend/original/forum/assets/887b40c42c895725.css": "1b2630cd82f258b4c32867122c166e8ee2ef57d8",
    "research-platform/frontend/original/forum/assets/8c1817d97c62968d.svg": "150fc98b9e650c80ff69dbaeef9378be9a3ca46f",
    "research-platform/frontend/original/forum/assets/8faaf16c82561e27.svg": "2507b2c530fc843b578da4e893773830885eff0e",
    "research-platform/frontend/original/forum/assets/968f86cb67d0202d.css": "a9b34bbf3b7b40279e9645c068cf398deeef1e45",
    "research-platform/frontend/original/forum/assets/9944878ba401c3fb.css": "5f9513c2d4d0f5245a9cdf6a0c9da7a2be451734",
    "research-platform/frontend/original/forum/assets/9a6e983fcfed393f.css": "fa883da4df191c22ffaf26ac9da51decb0372f94",
    "research-platform/frontend/original/forum/assets/a18384139691a375.css": "1de57304a081429bf1afc8b2a43c6c81de536d69",
    "research-platform/frontend/original/forum/assets/a8688c6f31ca6c4b.css": "d5443c44b549077b931fcdb02759740b700a166e",
    "research-platform/frontend/original/forum/assets/ad7042b799f61e0b.css": "51479aeb2f668bba83385997846f93e8fb62aa45",
    "research-platform/frontend/original/forum/assets/b1af7929319cbd5f.css": "518ef5de206888d5bbb9c739a5b9908a402e55d3",
    "research-platform/frontend/original/forum/assets/b4b7bf945f295410.css": "2d644b1bbaa14b05603c89c2388b437586338803",
    "research-platform/frontend/original/forum/assets/b578bb3f7b11c915.svg": "a38abb66306eb0c305e584532797db3428705f83",
    "research-platform/frontend/original/forum/assets/b994293816ed3d2c.css": "965707f46181a764b849295e00b2ae4c0dd158e3",
    "research-platform/frontend/original/forum/assets/b998db916018b419.svg": "6cd34248654bd6257cbb567c71a3f663540b20e1",
    "research-platform/frontend/original/forum/assets/bcf64935278a405b.css": "9e868778a5345d760824bf12046769b4cf8e33fd",
    "research-platform/frontend/original/forum/assets/bf468a180f84c363.css": "b7aa0e313f241e22e80a239726b4b6cbcfdcf939",
    "research-platform/frontend/original/forum/assets/c0db7355a238b521.css": "bf2da6baf5667411904c5d720ea6d7df1fbe63d9",
    "research-platform/frontend/original/forum/assets/c5c8838235bc3713.css": "17c1071587dfade8eb021d45b96d884be9ecd09b",
    "research-platform/frontend/original/forum/assets/cb0c21a18634a32a.css": "1c0c3a15a74ec7cbc3010cb859b33f15ee3de9a0",
    "research-platform/frontend/original/forum/assets/d299884b0014def0.css": "69368e2c800f83d825ba77104f8d8cec919cbab5",
    "research-platform/frontend/original/forum/assets/d3fe99bcdf9ff995.svg": "3586f3886d5624c856a5cbed5b2088871b9ec144",
    "research-platform/frontend/original/forum/assets/db6039b33475a4ef.css": "3d84464e0dfa875008d9e25726bacf7a6e3ba94e",
    "research-platform/frontend/original/forum/assets/dfa618a3ffc66fd9.svg": "be27274f7f96e7d5de43c6f67b6d187d641759a3",
    "research-platform/frontend/original/forum/assets/dfcb16eb9cc9a8a3.css": "4b905eb5450defff3c82cc0ece176d01288f0aaf",
    "research-platform/frontend/original/forum/assets/e08fb3a11d3afc94.css": "ca5a6f64bb3ddbb19446c105de631b2d2a3894e8",
    "research-platform/frontend/original/forum/assets/e0c18dcb03da7878.css": "02f9770831c3598ea190d02c5316d85856611a75",
    "research-platform/frontend/original/forum/assets/e0de9af4d3991645.svg": "c65b24b515f70db2e22f45f3b59dcd47970eb0ae",
    "research-platform/frontend/original/forum/assets/e132b28b4c192631.css": "e96a95d7ac4b63ccc4445bfb781d0a36391e03be",
    "research-platform/frontend/original/forum/assets/e53abc86d782e955.woff": "8973cb88d182f9a69e34c2d34578c9c183691c68",
    "research-platform/frontend/original/forum/assets/e558beabf7ab2fa7.css": "01a4969ce1e1a87d57a84eeafc25e3abe79d32d7",
    "research-platform/frontend/original/forum/assets/ebee825af1c61fd5.css": "ce92e00cf0a7dbe92eb237e20ea19ae6cc705fe4",
    "research-platform/frontend/original/forum/assets/eff483423892fbd8.css": "cd191aeb9ee9fa9c6bfece0fbe0313b9eed45ab1",
    "research-platform/frontend/original/forum/assets/f1dddd1cbd2d91cb.css": "21259cff53498fcb5c043901a8ebc10f4327e088",
    "research-platform/frontend/original/forum/assets/f1ee0251a91a89cb.woff": "723dc5c1e185fa9424d2757ab1995992e9863f5d",
    "research-platform/frontend/original/forum/assets/f85c59a29bf489e0.woff": "68e4895d356ce2fc8e98616d193f71d8bd76abd3",
    "research-platform/frontend/original/forum/assets/fa4f8c7272b6ab93.css": "1f7f8b0e86e42586c8545a7ed0f55bb7f465ecf5",
    "research-platform/frontend/original/forum/index.html": "6756c2b4a0f82c5e582b34912aa9ba94eed4e825",
    "research-platform/frontend/original/forum/snapshot.css": "3513018bc4c6d08490f88cdd11f884db2f9be458",
    "research-platform/frontend/original/index.html": "704e91e5d2540c7139d75c1b47ab2f24fe22a95e",
    "research-platform/frontend/original/snapshot.css": "1d04abed4abe4aa083761ce5fe7ea5a2e6b61e72",
    "research-platform/frontend/review-workspace.css": "7804f621fd725923a83a7ad9fff6c9bc4b29b1c2",
    "research-platform/frontend/review-workspace.js": "4e6bb1798c9ad9172e679fefa65b83606ff6ba55",
    "research-platform/frontend/review-workspace.test.js": "2df97ec2405dbded3aa4ce8edde557c2be8791a8",
    "research-platform/frontend/style.css": "aa8863d3366f9a0848f71d0be4d0610e351e360c",
    "research-platform/method-comparison/tc75-pair.json": "de2f9ddfe00c571a9905517a9af1df31b88475d9",
    "research-platform/migrations/001_initial.sql": "2f4ee1e1b3832f6c5c5f5984c7d229492d8fcb96",
    "research-platform/original-demo-evidence/ENHANCEMENT.md": "ab4f0a4034dbeb1d0e5b52aacebd6b7baa1133fb",
    "research-platform/original-demo-evidence/LOCAL_VERIFICATION.json": "6c59419fc42cb5afbe8b66902c926e1ecc315b82",
    "research-platform/original-demo-evidence/acquisition.json": "6a4904ca8406e46006b013e59c1f739ede164ba6",
    "research-platform/original-demo-evidence/transformations.json": "0f30bf685a66779eaeadf67870eae4816cf6a3bd",
    "research-platform/requirements.lock": "8ae75997a7ef8993a4a242d8b36d72562e397ffd",
    "research-platform/requirements.txt": "f04d0b61e0d148da432f6ad2e0cfed5fd3f32359",
    "research-platform/research-cases/README.md": "a8bc16e2fdfd35a9cf845fd9ea7227f372d81bba",
    "research-platform/research-cases/scanner-state-question.json": "cb3a9262b4fb0c781085ed56927bce041a2d3da0",
    "research-platform/research-cases/scanner-state.json": "2cf28b8f36e98e7596e5952a827baf7b59c7e379",
    "research-platform/run_local.py": "d28fb39332a136ed4053683102b74327553edf5c",
    "research-platform/scripts/migrate_postgres.py": "f63b4582f5ae1e828f22ee71a38e4e6cebf8f5ad",
    "research-platform/tests/forum_case_fixture.json": "34ffb6159f5eb337e571f311a9f34356058e390e",
    "research-platform/tests/test_additional_case_comparison.py": "f6cf456e28a0b56703120ec046eaa622fe5cffe4",
    "research-platform/tests/test_android_integration.py": "39503c836eb5475fe2eeb789517784d94a41f103",
    "research-platform/tests/test_backend.py": "17e9c350d99cde1e46b9e2db8b1d663677e5de5a",
    "research-platform/tests/test_batch_review.py": "ef7970b7960dc42225ec7f627f10322c67e4cd34",
    "research-platform/tests/test_broadcast_proposal_integration.py": "8c582c21f9fc8687ba8761451677338ea5396987",
    "research-platform/tests/test_combined_site_candidate.py": "f65f67f706e9ddff97e261895b0614bf8dcafd9e",
    "research-platform/tests/test_datawedge_comparison.py": "5654a4af75f9fb53f3e984d1500d7658869c7f3b",
    "research-platform/tests/test_datawedge_context.py": "1d24262669a33efc5726a3347f8f162eddfe13c1",
    "research-platform/tests/test_device_readiness.py": "3f32253a2f50a1541d7965737a1dd66a9b1f465e",
    "research-platform/tests/test_documentation_proposals.py": "f60168f85c7f193b87a3f855d8c3ddbcabb45976",
    "research-platform/tests/test_ehs_proposal_integration.py": "eb40153376769147828530509c140680aecd718d",
    "research-platform/tests/test_emdk_before_after.py": "16b01fe0ef9c7ec22ed1f5d8cdf21190b9d6a337",
    "research-platform/tests/test_emdk_proposal_integration.py": "92dacc0d394683a534027f11930dba61e83db322",
    "research-platform/tests/test_enterprise_browser_listener.py": "71e84f14928112d73f7e263c0873ba94cddecfa2",
    "research-platform/tests/test_forum_case.py": "8e242326db8170d64ec0c62071632b897a3fe419",
    "research-platform/tests/test_interactive_demo.py": "8176ee70c8bc4a82ebb3c033a4d76f6432384f1b",
    "research-platform/tests/test_local_http_verifier.py": "8bc56720872e48a58baf10b7f36bb4ce8733d6c3",
    "research-platform/tests/test_main_forum_runtime.py": "fa420e3a7cf880b4a78577d36d39c28e19bd75a3",
    "research-platform/tests/test_meeting_demo.py": "1ae655fb059ad94d5f0ad99e10091c51b22e5407",
    "research-platform/tests/test_method_analysis.py": "8b95c4746050f84ccb39abb52f1854f4d2abb6a4",
    "research-platform/tests/test_mobile_evidence_build.py": "e6dd09983bb08b8a3d15769f1889d00ceccff984",
    "research-platform/tests/test_mobile_evidence_view.py": "fc64bf00fe250770b39ab57596a30bd80fd32151",
    "research-platform/tests/test_original_snapshot.py": "82701f30a023fb20d349efb08430a044fbe47f65",
    "research-platform/tests/test_postgres_contract.py": "5ed419c11796b56d7577f8d3b9cddd2dfd02d89a",
    "research-platform/tests/test_postgres_integration.py": "2fe68b3525993bf31cca04b6581fa93942589f13",
    "research-platform/tests/test_preview_preparation.py": "e8ff51bcde90e5f9d181a960332117e818b8159b",
    "research-platform/tests/test_public_demo.py": "29aa3986353fbea87875ae6064040360a873476f",
    "research-platform/tests/test_real_seed.py": "dd48335ddf646d2e7fcf4f09c35b86877b7dfadb",
    "research-platform/tests/test_runtime_diagnostics.py": "42c88f205977e1047eed5ff972fa259fde1d0b73",
    "research-platform/tests/test_scanner_state_case.py": "4ac86fbfa02583602d3764f2b4abf33dfd297b84",
    "research-platform/tests/test_scoped_review_preview.py": "01dcdf2a080b4b18252affd2bd8b9e80abd7697e",
    "research-platform/tests/test_source_context_preview.py": "ca5587367c3ead3da6fc468b92e23d02eb033a7a",
    "research-platform/tests/test_source_review.py": "9e8303dca9876516c77f8629e3980c8002a703a3",
    "research-platform/tests/test_tc26_comparison.py": "ba3717036681a6c886e470c03eb6e32338a91770",
    "research-platform/tests/test_tc26_context.py": "374b720b65644d17b147e9297b5cf174d050d2ba",
    "research-platform/tests/test_tc75_pair.py": "61a0d39ef4eabd06588ea6428ddd0dda52d9001e",
    "research-platform/tests/test_vercel_entrypoint.py": "9c2b8921155186cf7bd03eba2576ad1336cf9f42",
    "research-platform/tests/test_workflow_coverage.py": "e5b364333e1fac3aa1013f60570d76106f85dbf9",
    "research-platform/tests/verify_local_http.py": "fb40670aab58eedebb08887a8f7545b1e59d83a1",
    "research-platform/tests/web_forum_case_fixture.json": "c7450e063acfc5a0553681758b462d9e433dec42",
    "research-platform/tools/build_android_integration.py": "543ddc011b4fdf2834557b463c5249341060f203",
    "research-platform/tools/build_batch_review.py": "0a7860bcc4ba2c9f9ee5a0e2ee586b14ea8ff170",
    "research-platform/tools/build_device_readiness.py": "8cda1d6f48da0f7faaee7d0ce28d433d6f9a4136",
    "research-platform/tools/build_documentation_proposals.py": "6ed087da078441eca854d29c467475c9cf6575ab",
    "research-platform/tools/build_enterprise_browser_listener.py": "e8afca51067b5b03291bff32bf5f06eb2acfc632",
    "research-platform/tools/build_method_analysis.py": "af42d25143fa170e9928b5727d9e228ee6cecd5d",
    "research-platform/tools/build_mobile_evidence.py": "f73b85eabeb8615229ee3c2305466e81731824fb",
    "research-platform/tools/build_scanner_state_case.py": "93ac837a9550eb82c12c6c0d1e7fe00a6268a817",
    "research-platform/tools/build_tc75_pair.py": "3c2ae7a93eb39b198bae419e2656018ed7ae8499",
    "research/2026-10-18-compatibility-evidence-boundary.md": "7b39213d986c34c9ee7dea866f8659657408b4a0",
    "research/2026-10-18-public-source-check.md": "9dcf9d0147a9fff48887f6841b1c7a15f9d3c657",
    "research/DOC-001-profile0-instruction-ambiguity.md": "0feb4b9ffc5322ae720310e27e48f0bf77d3ec6f",
    "research/amazon-official-pr-references.md": "9e989f52fab80b3af5ae58d3f6fa309fc89b49e4",
    "research/mobile-software-evidence-20261106/MANIFEST.json": "7d76d966fa772cfb1fa672063f5f47ff6fcce33d",
    "research/mobile-software-evidence-20261106/PUBLICATION_SCOPE.md": "69f1a25bc1c49b6d8ae506ad84d02fd23d6f6042",
    "research/mobile-software-evidence-20261106/README.md": "f2dcf563a729f1043137c41ac22e80860f05a1b0",
    "research/mobile-software-evidence-20261106/dataset.json": "68abe739f4d91118e54ab2592abfa1d4352fca82",
    "research/mobile-software-evidence-20261106/question-only.json": "aef8dab5a2a1ed166c64179e0654ac3d1069a07e",
    "research/mobile-software-evidence-20261106/sources.json": "70c11ddd6b90ab9c868ab7b2a9dced1aa4c7c518",
    "research/mobile-software-evidence-20261106/tests/test_mobile_evidence.py": "d64b3775771b96181e69309057b58a5256d8dde0",
    "research/mobile-software-evidence-20261106/validate.py": "c3f365b5d9bdb47750324b329b78ccb1273ea599",
    "tests/demo.test.mjs": "5bc143d77ab79cb75d77abcb67b21fc346bab588",
    "tests/project-review.test.mjs": "f8979c40b94732bfaaefd2c6de60bead879f62b3",
    "tests/walkthrough.test.mjs": "57abe1183b22a9d8b030a9fd66372679a0557761"
}


class PreservationTransitionTests20261111(unittest.TestCase):
    def test_dated_transition_rejects_malformed_or_unapproved_entries(self):
        changes = (
            ('wrong algorithm', {'algorithm': 'sha256'}, 'Wrong transition algorithm'),
            ('wrong release', {'release': 'unreviewed-release'}, 'Wrong transition release'),
            ('wrong baseline', {'baseline': '0' * 40}, 'Wrong transition baseline'),
            ('wrong reason', {'reason': 'unreviewed change'}, 'Wrong transition reason'),
            ('orphan', {'path': 'research-platform/unlisted-20261111.txt'}, 'Orphan transition path'),
            ('unapproved existing', {'path': next(path for path in BASELINE_BLOBS if path not in
                {entry['path'] for entry in TRANSITIONS_20261111})}, 'Unapproved transition path'),
            ('broken before', {'before': '0' * 40}, 'Broken transition before chain'),
            ('no-op', {'after': TRANSITIONS_20261111[0]['before']}, 'No-op transition'),
            ('malformed digest', {'after': 'not-a-digest'}, 'Invalid transition digest'),
            ('boolean digest', {'after': True}, 'Transition fields must be strings'),
            ('unknown field', {'unreviewed': 'extra'}, 'Unknown or missing transition fields'),
        )
        for label, change, message in changes:
            with self.subTest(case=label):
                ledger = copy.deepcopy(list(TRANSITIONS_20261111))
                ledger[0].update(change)
                with self.assertRaisesRegex(ValueError, message):
                    preservation_expectations_20261111(ledger)
        for label, mutate, message in (
            ('duplicate', lambda rows: rows.append(copy.deepcopy(rows[0])), 'Duplicate transition path'),
            ('missing entry', lambda rows: rows.pop(), 'Exact transition targets and order required'),
            ('missing field', lambda rows: rows[0].pop('reason'), 'Unknown or missing transition fields'),
        ):
            with self.subTest(case=label):
                ledger = copy.deepcopy(list(TRANSITIONS_20261111))
                mutate(ledger)
                with self.assertRaisesRegex(ValueError, message):
                    preservation_expectations_20261111(ledger)
        if len(TRANSITIONS_20261111) > 1:
            with self.assertRaisesRegex(ValueError, 'Exact transition targets and order required'):
                preservation_expectations_20261111(list(reversed(TRANSITIONS_20261111)))
        with self.assertRaisesRegex(ValueError, 'ledger must be a tuple or list'):
            preservation_expectations_20261111({})

    def test_dated_transition_requires_the_actual_after_bytes(self):
        ledger = copy.deepcopy(list(TRANSITIONS_20261111))
        # A well-formed but wrong digest cannot authorize the current file bytes.
        first = ledger[0]['after']
        wrong = ('1' if first[0] != '1' else '2') + first[1:]
        if wrong == ledger[0]['before']:
            wrong = ('3' if first[0] != '3' else '4') + first[1:]
        ledger[0]['after'] = wrong
        with self.assertRaisesRegex(ValueError, 'Transition after mismatch'):
            preservation_expectations_20261111(ledger)

    def test_dated_transition_rejects_unlisted_baseline_changes(self):
        protected = next(path for path in BASELINE_BLOBS if path not in
                         {entry['path'] for entry in TRANSITIONS_20261111})
        target = ROOT / protected
        original_read = Path.read_bytes

        def changed_read(path):
            raw = original_read(path)
            return raw + b'\nUNREVIEWED' if path == target else raw

        with patch.object(Path, 'read_bytes', new=changed_read):
            with self.assertRaisesRegex(ValueError, 'Preserved baseline mismatch'):
                preservation_expectations_20261111(TRANSITIONS_20261111)

    def test_dated_transition_preserves_the_original_map_and_exact_scope(self):
        original = dict(BASELINE_BLOBS)
        evolved = apply_historical_transitions_20261111(TRANSITIONS_20261111)
        self.assertEqual(BASELINE_BLOBS, original)
        self.assertEqual(len(original), 347)
        self.assertEqual(set(evolved), set(original))
        self.assertEqual({path for path in original if original[path] != evolved[path]},
                         {entry['path'] for entry in TRANSITIONS_20261111})


# This is a separate dated addition list. CHANGE_SCOPE below remains the exact
# historical EHS release scope, not a new blanket exemption for existing files.
ADDITIONS_20261111 = (
    'research-platform/method-comparison/instant-pro-observations-20261111.json',
    'research-platform/frontend/mobile-evidence/method-observations.json',
)


def validate_inventory_20261111(files, additions=ADDITIONS_20261111):
    allowed = (
        'research-platform/method-comparison/instant-pro-observations-20261111.json',
        'research-platform/frontend/mobile-evidence/method-observations.json',
    )
    if type(additions) is not tuple or additions != allowed:
        raise ValueError('Exact dated additions required')
    historical = set(BASELINE_BLOBS) | CHANGE_SCOPE
    if len(historical) != 357 or set(additions) & historical:
        raise ValueError('Historical inventory changed')
    expected = historical | set(additions)
    if set(files) != expected or len(files) != 359:
        raise ValueError('Unlisted addition or missing repository file')


class PreservationInventoryTests20261111(unittest.TestCase):
    def test_exact_two_additions_keep_the_historical_scope_separate(self):
        files = set(BASELINE_BLOBS) | CHANGE_SCOPE | set(ADDITIONS_20261111)
        validate_inventory_20261111(files)
        self.assertEqual(len(CHANGE_SCOPE), 10)
        self.assertEqual(len(set(BASELINE_BLOBS) | CHANGE_SCOPE), 357)
        self.assertEqual(len(files), 359)

    def test_unlisted_additions_deletions_or_changed_addition_list_fail(self):
        files = set(BASELINE_BLOBS) | CHANGE_SCOPE | set(ADDITIONS_20261111)
        for changed in (files | {'unlisted.txt'}, files - {ADDITIONS_20261111[0]},
                        files - {next(iter(BASELINE_BLOBS))},
                        (files - {ADDITIONS_20261111[0]}) | {'replacement.json'}):
            with self.assertRaisesRegex(ValueError, 'Unlisted addition or missing'):
                validate_inventory_20261111(changed)
        for additions in ((), ADDITIONS_20261111 + (ADDITIONS_20261111[0],),
                          tuple(reversed(ADDITIONS_20261111)),
                          ADDITIONS_20261111 + ('unlisted.txt',)):
            with self.assertRaisesRegex(ValueError, 'Exact dated additions required'):
                validate_inventory_20261111(files, additions)



class TC21PreservationTests20261111(unittest.TestCase):
    def test_pure_layers_do_not_read_and_current_wrapper_reads_each_file_once(self):
        with patch.object(Path, 'read_bytes', side_effect=AssertionError('Pure helper read disk')):
            historical = apply_historical_transitions_20261111(TRANSITIONS_20261111)
            current = apply_public_reader_transitions_20261113(
                apply_tc21_transitions_20261111(historical, TRANSITIONS_TC21_20261111),
                TRANSITIONS_PUBLIC_READER_20261113)
        reads = []
        original_read = Path.read_bytes
        def observe(path):
            reads.append(path)
            return original_read(path)
        with patch.object(Path, 'read_bytes', new=observe):
            self.assertEqual(preservation_expectations_20261111(TRANSITIONS_20261111), apply_harness_v122_transition(apply_harness_v121_transition(apply_harness_v120_transition(apply_harness_v110_transition(apply_harness_v102_transition(apply_harness_v101_transition(apply_harness_v100_transition(apply_harness_v066_transition(apply_harness_v065_transition(apply_harness_v064_transition(apply_harness_v063_transition(apply_harness_v062_transition(apply_harness_v061_transition(apply_harness_v060_transition(apply_harness_v059_transition(apply_customer_walkthrough_routing_transition(apply_customer_readme_transition(apply_preview_report_transition(apply_final_report_transition(apply_integrated_report_transition(apply_editorial_review_transition(apply_priority_web_transition(apply_inline_figure_transition(apply_project_shift_transition(apply_r62_transition(apply_r61_transition(apply_r60_transition(apply_r59_transition(apply_r58_transition(apply_r56_transition(apply_r55_transition(apply_r54_transition(apply_r53_transition(apply_r52_transition(apply_r50_transition(apply_r49_transition(apply_r48_transition(apply_r47_transition(apply_r46_transition(apply_r45_transition(apply_r44_transition(apply_r43_transition(apply_r41_transition(apply_r40_transition(apply_eb56_rhofile_transition(apply_oeminfo_batch_transition(apply_eb16_printer_transition(apply_xamarin80_transition(apply_emdk13_et51ce_transition(apply_dw73_suspend_transition(apply_stagenow32_lki_transition(apply_emdk73_barcode_transition(apply_oemconfig135_transition(apply_original_media_transition(apply_rfid82_transition(apply_cradle74_transition(apply_licensing81_transition(apply_ocr112_transition(apply_rs6100_transition(apply_rfid_bank_transition(apply_et40_result_transition(apply_dw15_faq_transition(apply_eb_listener_transition(apply_tc78_proxy_transition(apply_sam_sample_transition(apply_keystroke_startup_transition(apply_intent_receiver_transition(apply_rfid_reporting_transition(apply_stagenow_target_transition(apply_emdk_scan_lifecycle_transition(apply_soft_scan_trigger_transition(apply_emdk_setup_transition(apply_oem_table_transition(apply_table_transition(current)))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))
        self.assertEqual(len(reads), len(BASELINE_BLOBS))
        self.assertEqual(set(reads), {ROOT / path for path in BASELINE_BLOBS})
        rows = copy.deepcopy(list(TRANSITIONS_TC21_20261111))
        authorized = {r['path'] for r in rows}
        rows[0]['path'] = next(p for p in BASELINE_BLOBS if p not in authorized)
        with self.assertRaisesRegex(ValueError, 'Unapproved transition path'):
            preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, rows, TRANSITIONS_PUBLIC_READER_20261113)

    def test_current_exact_union_and_actual_bytes(self):
        original = dict(BASELINE_BLOBS)
        current = preservation_expectations_20261111(TRANSITIONS_20261111)
        self.assertEqual(BASELINE_BLOBS, original)
        self.assertEqual(set(current), set(original))
        self.assertEqual({p for p in original if current[p] != original[p]},
                         {r['path'] for r in TRANSITIONS_20261111 + TRANSITIONS_TC21_20261111 + TRANSITIONS_PUBLIC_READER_20261113} | {path for path, _, _ in ORIGINAL_MEDIA_TRANSITIONS} | {'.github/workflows/research-platform-tests.yml'} | {path for path, _, _ in FINAL_REPORT_TRANSITIONS_20261209} | {path for path, _, _ in PREVIEW_REPORT_TRANSITIONS_20261209} | {path for path, _, _ in CUSTOMER_README_TRANSITIONS_20261209} | {path for path, _, _ in CUSTOMER_WALKTHROUGH_ROUTING_TRANSITIONS_20261209} | {path for path, _, _ in HARNESS_V059_TRANSITIONS_20261223} | {path for path, _, _ in HARNESS_V060_TRANSITIONS_20261223} | {path for path, _, _ in HARNESS_V061_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V062_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V063_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V064_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V065_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V066_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V100_TRANSITIONS_20261224} | {path for path, _, _ in HARNESS_V101_TRANSITIONS_20261225} | {path for path, _, _ in HARNESS_V102_TRANSITIONS_20261226} | {path for path, _, _ in HARNESS_V110_TRANSITIONS_20261227} | {path for path, _, _ in HARNESS_V120_TRANSITIONS_20261227} | {path for path, _, _ in HARNESS_V121_TRANSITIONS_20261229} | {path for path, _, _ in HARNESS_V122_TRANSITIONS_20261229})

    def test_second_layer_metadata_and_chain_mutations(self):
        changes = ({'algorithm': 'sha256'}, {'release': 'wrong'}, {'baseline': '0' * 40},
                   {'reason': 'wrong'}, {'path': 'unlisted'}, {'before': '0' * 40},
                   {'after': 'bad'}, {'after': True}, {'extra': 'field'},
                   {'after': TRANSITIONS_TC21_20261111[0]['before']})
        for change in changes:
            with self.subTest(change=change):
                rows = copy.deepcopy(list(TRANSITIONS_TC21_20261111))
                rows[0].update(change)
                with self.assertRaises(ValueError):
                    preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, rows, TRANSITIONS_PUBLIC_READER_20261113)
        for rows in ({}, [], list(reversed(TRANSITIONS_TC21_20261111)),
                     list(TRANSITIONS_TC21_20261111[:-1]),
                     list(TRANSITIONS_TC21_20261111) + [TRANSITIONS_TC21_20261111[0]]):
            with self.assertRaises(ValueError):
                preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, rows, TRANSITIONS_PUBLIC_READER_20261113)
        rows = copy.deepcopy(list(TRANSITIONS_TC21_20261111))
        rows[0].pop('reason')
        with self.assertRaises(ValueError):
            preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, rows, TRANSITIONS_PUBLIC_READER_20261113)

    def test_second_layer_wrong_after_and_changed_disk(self):
        rows = copy.deepcopy(list(TRANSITIONS_TC21_20261111))
        rows[0]['after'] = '0' * 40
        with self.assertRaisesRegex(ValueError, 'Transition after mismatch'):
            preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, rows, TRANSITIONS_PUBLIC_READER_20261113)
        target = ROOT / TRANSITIONS_TC21_20261111[0]['path']
        original_read = Path.read_bytes
        def changed_read(path):
            raw = original_read(path)
            return raw + b'UNREVIEWED' if path == target else raw
        with patch.object(Path, 'read_bytes', new=changed_read):
            with self.assertRaisesRegex(ValueError, 'Transition after mismatch'):
                preservation_expectations_20261111(TRANSITIONS_20261111)

    def test_historical_after_cannot_break_second_layer_before(self):
        rows = copy.deepcopy(list(TRANSITIONS_20261111))
        overlap = {r['path'] for r in TRANSITIONS_TC21_20261111}
        entry = next(r for r in rows if r['path'] in overlap)
        entry['after'] = '0' * 40
        with self.assertRaisesRegex(ValueError, 'Broken transition before chain'):
            preservation_expectations_20261111(rows)



ADDITIONS_TC21_20261111 = (
    'research-platform/documentation-proposals/tc21-receiver-profile.json',
    'research-platform/tests/test_tc21_receiver_profile.py',
)


def validate_inventory_tc21_20261111(files, additions=ADDITIONS_TC21_20261111):
    allowed = (
        'research-platform/documentation-proposals/tc21-receiver-profile.json',
        'research-platform/tests/test_tc21_receiver_profile.py',
    )
    if type(additions) is not tuple or additions != allowed:
        raise ValueError('Exact TC21 additions required')
    historical = set(BASELINE_BLOBS) | CHANGE_SCOPE | set(ADDITIONS_20261111)
    if set(additions) & historical:
        raise ValueError('TC21 additions overlap historical inventory')
    if len(files) != 361 or len(set(files)) != 361 or not set(additions) <= set(files):
        raise ValueError('Exact distinct TC21 inventory required')
    validate_inventory_20261111(set(files) - set(additions))


class TC21InventoryTests20261111(unittest.TestCase):
    def test_inventory_layer_is_exact(self):
        files = set(BASELINE_BLOBS) | CHANGE_SCOPE | set(ADDITIONS_20261111) | set(ADDITIONS_TC21_20261111)
        validate_inventory_tc21_20261111(files)
        for rows in (files - {ADDITIONS_TC21_20261111[0]}, files | {'unlisted'},
                     list(files) + [ADDITIONS_TC21_20261111[0]],
                     (files - {ADDITIONS_TC21_20261111[0]}) | {'promoted'},
                     (files - {next(iter(BASELINE_BLOBS))}) | {'unlisted'}):
            with self.assertRaises(ValueError):
                validate_inventory_tc21_20261111(rows)
        for additions in ((), list(ADDITIONS_TC21_20261111),
                          tuple(reversed(ADDITIONS_TC21_20261111)), ADDITIONS_20261111,
                          ADDITIONS_TC21_20261111 + ('unlisted',)):
            with self.assertRaises(ValueError):
                validate_inventory_tc21_20261111(files, additions)



class PublicReaderPreservationTests20261113(unittest.TestCase):
    def test_third_layer_is_pure_and_preserves_exact_map_scope(self):
        original = dict(BASELINE_BLOBS)
        with patch.object(Path, 'read_bytes', side_effect=AssertionError('Pure helper read disk')):
            second = apply_tc21_transitions_20261111(
                apply_historical_transitions_20261111(TRANSITIONS_20261111), TRANSITIONS_TC21_20261111)
            saved_second = dict(second)
            current = apply_public_reader_transitions_20261113(second, TRANSITIONS_PUBLIC_READER_20261113)
        self.assertEqual(BASELINE_BLOBS, original)
        self.assertEqual(second, saved_second)
        self.assertEqual(set(current), set(original))
        self.assertEqual({path for path in second if second[path] != current[path]},
                         {row['path'] for row in TRANSITIONS_PUBLIC_READER_20261113})
        self.assertNotIn(str(Path(__file__).relative_to(ROOT)), current)

    def test_third_layer_rejects_malformed_or_unapproved_entries(self):
        allowed = {row['path'] for row in TRANSITIONS_PUBLIC_READER_20261113}
        changes = (
            ({'algorithm': 'sha256'}, 'Wrong transition algorithm'),
            ({'release': 'wrong'}, 'Wrong transition release'),
            ({'baseline': '0' * 40}, 'Wrong transition baseline'),
            ({'reason': 'wrong'}, 'Wrong transition reason'),
            ({'path': 'unlisted'}, 'Orphan transition path'),
            ({'path': next(path for path in BASELINE_BLOBS if path not in allowed)}, 'Unapproved transition path'),
            ({'before': '0' * 40}, 'Broken transition before chain'),
            ({'after': 'bad'}, 'Invalid transition digest'),
            ({'after': True}, 'Transition fields must be strings'),
            ({'extra': 'field'}, 'Unknown or missing transition fields'),
            ({'after': TRANSITIONS_PUBLIC_READER_20261113[0]['before']}, 'No-op transition'),
        )
        for change, message in changes:
            with self.subTest(change=change):
                rows = copy.deepcopy(list(TRANSITIONS_PUBLIC_READER_20261113))
                rows[0].update(change)
                with self.assertRaisesRegex(ValueError, message):
                    preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, TRANSITIONS_TC21_20261111, rows)
        for rows in ({}, [], list(reversed(TRANSITIONS_PUBLIC_READER_20261113)),
                     list(TRANSITIONS_PUBLIC_READER_20261113[:-1]),
                     list(TRANSITIONS_PUBLIC_READER_20261113) + [TRANSITIONS_PUBLIC_READER_20261113[0]]):
            with self.assertRaises(ValueError):
                preservation_expectations_public_reader_20261113(
                    TRANSITIONS_20261111, TRANSITIONS_TC21_20261111, rows)
        rows = copy.deepcopy(list(TRANSITIONS_PUBLIC_READER_20261113))
        rows[0].pop('reason')
        with self.assertRaisesRegex(ValueError, 'Unknown or missing transition fields'):
            preservation_expectations_public_reader_20261113(
                TRANSITIONS_20261111, TRANSITIONS_TC21_20261111, rows)

    def test_wrong_after_and_each_changed_file_fail_at_the_exact_target(self):
        for entry in TRANSITIONS_PUBLIC_READER_20261113:
            with self.subTest(path=entry['path'], mutation='after digest'):
                rows = copy.deepcopy(list(TRANSITIONS_PUBLIC_READER_20261113))
                next(row for row in rows if row['path'] == entry['path'])['after'] = '0' * 40
                with self.assertRaises(ValueError) as raised:
                    preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, TRANSITIONS_TC21_20261111, rows)
                self.assertEqual(str(raised.exception), 'Transition after mismatch: ' + entry['path'])
            target = ROOT / entry['path']
            original_read = Path.read_bytes
            def changed_read(path):
                raw = original_read(path)
                return raw + b'UNREVIEWED' if path == target else raw
            with self.subTest(path=entry['path'], mutation='actual bytes'), patch.object(Path, 'read_bytes', new=changed_read):
                with self.assertRaises(ValueError) as raised:
                    preservation_expectations_20261111(TRANSITIONS_20261111)
                self.assertEqual(str(raised.exception), 'Transition after mismatch: ' + entry['path'])

    def test_prior_after_cannot_break_third_layer_before(self):
        rows = copy.deepcopy(list(TRANSITIONS_TC21_20261111))
        overlap = {row['path'] for row in TRANSITIONS_PUBLIC_READER_20261113}
        next(row for row in rows if row['path'] in overlap)['after'] = '0' * 40
        with self.assertRaisesRegex(ValueError, 'Broken transition before chain'):
            preservation_expectations_public_reader_20261113(
                TRANSITIONS_20261111, rows, TRANSITIONS_PUBLIC_READER_20261113)

    def test_untouched_file_mutation_is_not_a_transition(self):
        allowed = {row['path'] for row in
                   TRANSITIONS_20261111 + TRANSITIONS_TC21_20261111 + TRANSITIONS_PUBLIC_READER_20261113}
        protected = next(path for path in BASELINE_BLOBS if path not in allowed)
        target = ROOT / protected
        original_read = Path.read_bytes
        def changed_read(path):
            raw = original_read(path)
            return raw + b'UNREVIEWED' if path == target else raw
        with patch.object(Path, 'read_bytes', new=changed_read):
            with self.assertRaises(ValueError) as raised:
                preservation_expectations_20261111(TRANSITIONS_20261111)
        self.assertEqual(str(raised.exception), 'Preserved baseline mismatch: ' + protected)


# These eight additions belong only to the 20261113 reader increment.
# Both 20261111 inventory layers and the original CHANGE_SCOPE remain unchanged.
ADDITIONS_PUBLIC_READER_20261113 = ('research-platform/backend/document_reader.py',
 'research-platform/frontend/document-reader.test.js',
 'research-platform/frontend/document-reader/engine.js',
 'research-platform/frontend/document-reader/fixture.js',
 'research-platform/frontend/document-reader/index.html',
 'research-platform/frontend/document-reader/page.js',
 'research-platform/frontend/document-reader/style.css',
 'research-platform/tests/test_document_reader.py')


def validate_inventory_public_reader_20261113(files, additions=ADDITIONS_PUBLIC_READER_20261113):
    allowed = ('research-platform/backend/document_reader.py',
 'research-platform/frontend/document-reader.test.js',
 'research-platform/frontend/document-reader/engine.js',
 'research-platform/frontend/document-reader/fixture.js',
 'research-platform/frontend/document-reader/index.html',
 'research-platform/frontend/document-reader/page.js',
 'research-platform/frontend/document-reader/style.css',
 'research-platform/tests/test_document_reader.py')
    if type(additions) is not tuple or additions != allowed:
        raise ValueError('Exact public-reader additions required')
    historical = set(BASELINE_BLOBS) | CHANGE_SCOPE | set(ADDITIONS_20261111) | set(ADDITIONS_TC21_20261111)
    if set(additions) & historical:
        raise ValueError('Public-reader additions overlap historical inventory')
    if len(files) != 369 or len(set(files)) != 369 or not set(additions) <= set(files):
        raise ValueError('Exact distinct public-reader inventory required')
    validate_inventory_tc21_20261111(set(files) - set(additions))


class PublicReaderInventoryTests20261113(unittest.TestCase):
    def test_inventory_adds_exactly_eight_files_to_the_unchanged_361_file_layer(self):
        historical = set(BASELINE_BLOBS) | CHANGE_SCOPE | set(ADDITIONS_20261111) | set(ADDITIONS_TC21_20261111)
        validate_inventory_tc21_20261111(historical)
        self.assertEqual(len(historical), 361)
        files = historical | set(ADDITIONS_PUBLIC_READER_20261113)
        validate_inventory_public_reader_20261113(files)
        self.assertEqual(len(files), 369)
        for rows in (files - {ADDITIONS_PUBLIC_READER_20261113[0]}, files | {'unlisted'},
                     list(files) + [ADDITIONS_PUBLIC_READER_20261113[0]],
                     (files - {ADDITIONS_PUBLIC_READER_20261113[0]}) | {'promoted'},
                     (files - {next(iter(BASELINE_BLOBS))}) | {'unlisted'},
                     files | {'baseline/research-platform/backend/app.py'}):
            with self.assertRaises(ValueError):
                validate_inventory_public_reader_20261113(rows)
        for additions in ((), list(ADDITIONS_PUBLIC_READER_20261113),
                          tuple(reversed(ADDITIONS_PUBLIC_READER_20261113)), ADDITIONS_TC21_20261111,
                          ADDITIONS_PUBLIC_READER_20261113 + ('unlisted',)):
            with self.assertRaises(ValueError):
                validate_inventory_public_reader_20261113(files, additions)


if __name__ == '__main__':
    unittest.main()

TABLE_FILES = ('research-platform/frontend/document-reader/table-data.json', 'research-platform/frontend/document-reader/zebra-cases.csv', 'research-platform/frontend/document-reader/zebra-cases.xlsx', 'research-platform/tests/test_case_table.py', 'research-platform/scripts/build_case_exports.py')
def validate_table_inventory(files):
    if len(files) != 374 or len(set(files)) != 374 or not set(TABLE_FILES) <= set(files):
        raise ValueError('Exact table inventory required')
    validate_inventory_public_reader_20261113(set(files) - set(TABLE_FILES))

class TablePreservationTests(unittest.TestCase):
 def test_table_layer_exact_before_after_and_inventory(self):
  previous=apply_public_reader_transitions_20261113(apply_tc21_transitions_20261111(apply_historical_transitions_20261111(TRANSITIONS_20261111),TRANSITIONS_TC21_20261111),TRANSITIONS_PUBLIC_READER_20261113)
  before=dict(previous);current=apply_table_transition(previous);self.assertEqual(previous,before)
  self.assertEqual({k for k in current if current[k]!=previous[k]},{e['path'] for e in TABLE_TRANSITIONS})
  with self.assertRaises(ValueError):apply_table_transition(previous,())
  for entry in TABLE_TRANSITIONS:
   altered=dict(previous);altered[entry['path']]='0'*40
   with self.assertRaises(ValueError):apply_table_transition(altered)
  historical=set(BASELINE_BLOBS)|CHANGE_SCOPE|set(ADDITIONS_20261111)|set(ADDITIONS_TC21_20261111)|set(ADDITIONS_PUBLIC_READER_20261113)
  current=historical|set(TABLE_FILES);validate_table_inventory(current)
  for invalid in [current-{TABLE_FILES[0]},current|{'unlisted'},list(current)+[TABLE_FILES[0]]]:
   with self.assertRaises(ValueError):validate_table_inventory(invalid)

OEM_TABLE_FILES = {'research-platform/frontend/document-reader/methods.html', 'research-platform/frontend/document-reader/oeminfo-stagenow_access_mgr.png', 'research-platform/frontend/document-reader/oeminfo-oeminfo_coding.jpg'}
def validate_oem_table_inventory(files):
 if len(files)!=377 or len(set(files))!=377 or not OEM_TABLE_FILES <= set(files): raise ValueError('Exact OEM table inventory required')
 validate_table_inventory(set(files)-OEM_TABLE_FILES)

EHS_FULL_FILES = {'research-platform/frontend/document-reader/ehs28-d21d6a9e761f47bf.png', 'research-platform/tests/test_scanner11_full.py', 'research-platform/frontend/document-reader/ehs28-71d8d2ccb1be57da.png', 'research-platform/frontend/document-reader/ehs28-2f492bb5a783a060.png', 'research-platform/frontend/document-reader/ehs28-4aff5646c8485a17.png', 'research-platform/frontend/document-reader/eb18-ehs_applications.png', 'research-platform/frontend/document-reader/ehs28-811824b28332a761.png', 'research-platform/frontend/document-reader/ehs28-5a4bb2b5c270aa04.png', 'research-platform/frontend/document-reader/ehs28-53da274acffe9cef.png', 'research-platform/frontend/document-reader/ehs28-ed548c8663e4292a.png', 'research-platform/frontend/document-reader/ehs28-11751a368384e8d8.png', 'research-platform/frontend/document-reader/ehs28-87e8416f4cc54790.png', 'research-platform/frontend/document-reader/ehs28-style.css', 'research-platform/frontend/document-reader/ehs28-c6a3e6f926b59ca6.png', 'research-platform/frontend/document-reader/ehs28-5777cc69756e9f9a.png', 'research-platform/frontend/document-reader/ehs28-d047fd3cfc2e9cb2.png', 'research-platform/documentation-proposals/sc13-assets.json', 'research-platform/frontend/document-reader/ehs28-dc5de4d73dc3e51f.png', 'research-platform/frontend/document-reader/ehs28-6bc2469b8fd95113.png', 'research-platform/frontend/document-reader/eb18-ehs_kiosk.png', 'research-platform/frontend/document-reader/ehs28-08edc687b7afb70f.png', 'research-platform/frontend/document-reader/ehs28-92418c84d9f8ad84.png', 'research-platform/documentation-proposals/eb18-assets.json', 'research-platform/frontend/document-reader/ehs28-36d01782afe696c5.png', 'research-platform/frontend/document-reader/ehs28-af044e2f13724c9c.png', 'research-platform/frontend/document-reader/ehs28-1f9352ff639a615d.png', 'research-platform/frontend/document-reader/sc13-setconfig_nested.jpg', 'research-platform/frontend/document-reader/ehs28-5a3ea28d08bc7606.png', 'research-platform/frontend/document-reader/ehs28-76f9ea82d1e81725.png', 'research-platform/documentation-proposals/si11-source-provenance.json', 'research-platform/frontend/document-reader/ehs28-1a8b6ffaff66bcc6.png', 'research-platform/frontend/document-reader/ehs28-31e36940058fab90.png', 'research-platform/frontend/document-reader/sc13-original.html', 'research-platform/frontend/document-reader/ehs28-e5a8e21e77d86511.png', 'research-platform/frontend/document-reader/ehs28-bc12f723da85ba84.png', 'research-platform/frontend/document-reader/ehs28-3214b1d850fbee22.png', 'research-platform/frontend/document-reader/ehs28-83169ea8afd40ad9.png', 'research-platform/frontend/document-reader/ehs28-ea6597af1183bb0f.png', 'research-platform/frontend/document-reader/ehs28-afbb00a95100dc1a.png', 'research-platform/frontend/document-reader/ehs28-3048946e9b15dbf8.png', 'research-platform/frontend/document-reader/ehs28-20522257f0a14acd.png', 'research-platform/frontend/document-reader/eb18-revised.html', 'research-platform/frontend/document-reader/ehs28-37f5a348b71925ba.png', 'research-platform/frontend/document-reader/ehs28-a5b62dc4a19698a7.png', 'research-platform/documentation-proposals/ehs28-source-provenance.json', 'research-platform/frontend/document-reader/ehs28-revised.html', 'research-platform/frontend/document-reader/sc13-revised.html', 'research-platform/frontend/document-reader/ehs28-aa4f7cba7ed98e7f.png', 'research-platform/frontend/document-reader/ehs28-4a31843e12ac790a.png', 'research-platform/frontend/document-reader/ehs28-4e0aec49f99e94cb.png', 'research-platform/frontend/document-reader/si11-revised.html', 'research-platform/frontend/document-reader/ehs28-bd671a77721c3f2d.png', 'research-platform/frontend/document-reader/ehs28-6121303ede8c85ff.png', 'research-platform/frontend/document-reader/ehs28-original.html', 'research-platform/frontend/document-reader/si11-original.html', 'research-platform/documentation-proposals/eb18-source-provenance.json', 'research-platform/documentation-proposals/ehs28-assets.json', 'research-platform/frontend/document-reader/ehs28-203e0dce336ba5c7.png', 'research-platform/frontend/document-reader/ehs28-060c66f2b9f26c4a.png', 'research-platform/frontend/document-reader/eb18-original.html', 'research-platform/documentation-proposals/sc13-source-provenance.json', 'research-platform/frontend/document-reader/sc13-nested_bundles_labelled.png', 'research-platform/frontend/document-reader/ehs28-456caba3a2676e5a.png', 'research-platform/frontend/document-reader/ehs28-d47d4aa455d3f647.png', 'research-platform/frontend/document-reader/ehs28-6924306acb371722.png', 'research-platform/frontend/document-reader/ehs28-5abf3ad0bc58b0ae.png'}
_prior_oem_inventory = validate_oem_table_inventory
def validate_oem_table_inventory(files):
 if len(files)!=443 or len(set(files))!=443 or not EHS_FULL_FILES <= set(files): raise ValueError('Exact EHS inventory required')
 _prior_oem_inventory(set(files)-EHS_FULL_FILES)


EMDK_SETUP_FILES = frozenset((
    'research-platform/frontend/document-reader/emdk-setup9/assets/Mac_install_01.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/Mac_install_02.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/Mac_install_03.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/Mac_install_04.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/emdk-x_5_vs2019.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/mac_uninstall.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/remove-package-win.jpg',
    'research-platform/frontend/document-reader/emdk-setup9/assets/setup_01.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/setup_02.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/setup_03.png',
    'research-platform/frontend/document-reader/emdk-setup9/assets/setup_05.png',
    'research-platform/frontend/document-reader/emdk-setup9/clean.html',
    'research-platform/frontend/document-reader/emdk-setup9/index.html',
    'research-platform/frontend/document-reader/emdk-setup9/original.html',
    'research-platform/frontend/document-reader/emdk-setup9/provenance.md',
    'research-platform/frontend/document-reader/emdk-setup9/review.css',
    'research-platform/tests/test_emdk_setup_candidate.py',
))


def validate_emdk_setup_inventory(files):
    if len(files) != 460 or len(set(files)) != 460 or not EMDK_SETUP_FILES <= set(files):
        raise ValueError('Exact EMDK Setup inventory required')
    validate_oem_table_inventory(set(files) - EMDK_SETUP_FILES)


SOFT_SCAN_TRIGGER_FILES = frozenset(('research-platform/frontend/document-reader/soft-scan-trigger15/clean.html', 'research-platform/frontend/document-reader/soft-scan-trigger15/index.html', 'research-platform/frontend/document-reader/soft-scan-trigger15/original.html', 'research-platform/frontend/document-reader/soft-scan-trigger15/provenance.html', 'research-platform/frontend/document-reader/soft-scan-trigger15/review.css', 'research-platform/tests/test_soft_scan_trigger_candidate.py'))

def validate_soft_scan_trigger_inventory(files):
    if len(files) != 466 or len(set(files)) != 466 or not SOFT_SCAN_TRIGGER_FILES <= set(files):
        raise ValueError('Exact Soft Scan Trigger inventory required')
    validate_emdk_setup_inventory(set(files) - SOFT_SCAN_TRIGGER_FILES)


EMDK_SCANNING_LIFECYCLE_FILES = frozenset(('research-platform/frontend/document-reader/emdk-scanning11/assets/home_screen.png', 'research-platform/frontend/document-reader/emdk-scanning11/assets/status_idle.png', 'research-platform/frontend/document-reader/emdk-scanning11/assets/status_scanning.png', 'research-platform/frontend/document-reader/emdk-scanning11/clean.html', 'research-platform/frontend/document-reader/emdk-scanning11/index.html', 'research-platform/frontend/document-reader/emdk-scanning11/original.html', 'research-platform/frontend/document-reader/emdk-scanning11/provenance.html', 'research-platform/frontend/document-reader/emdk-scanning11/review.css'))

def validate_emdk_scan_lifecycle_inventory(files):
    if len(files) != 474 or len(set(files)) != 474 or not EMDK_SCANNING_LIFECYCLE_FILES <= set(files):
        raise ValueError('Exact EMDK scanning lifecycle inventory required')
    validate_soft_scan_trigger_inventory(set(files) - EMDK_SCANNING_LIFECYCLE_FILES)


STAGENOW_TARGET_FILES = frozenset(('research-platform/frontend/document-reader/stagenow-filemgr54/clean.html', 'research-platform/frontend/document-reader/stagenow-filemgr54/index.html', 'research-platform/frontend/document-reader/stagenow-filemgr54/original.html', 'research-platform/frontend/document-reader/stagenow-filemgr54/provenance.html', 'research-platform/frontend/document-reader/stagenow-filemgr54/review.css'))

def validate_stagenow_target_inventory(files):
    if len(files) != 479 or len(set(files)) != 479 or not STAGENOW_TARGET_FILES <= set(files):
        raise ValueError('Exact StageNow Target URI inventory required')
    validate_emdk_scan_lifecycle_inventory(set(files) - STAGENOW_TARGET_FILES)


RFID_REPORTING_FILES = frozenset(('research-platform/frontend/document-reader/datawedge-rfid15/assets/nested_bundles_labelled.png', 'research-platform/frontend/document-reader/datawedge-rfid15/assets/setconfig_nested.jpg', 'research-platform/frontend/document-reader/datawedge-rfid15/clean.html', 'research-platform/frontend/document-reader/datawedge-rfid15/index.html', 'research-platform/frontend/document-reader/datawedge-rfid15/original.html', 'research-platform/frontend/document-reader/datawedge-rfid15/provenance.html', 'research-platform/frontend/document-reader/datawedge-rfid15/review.css'))

def validate_rfid_reporting_inventory(files):
    if len(files) != 486 or len(set(files)) != 486 or not RFID_REPORTING_FILES <= set(files):
        raise ValueError('Exact RFID reporting inventory required')
    validate_stagenow_target_inventory(set(files) - RFID_REPORTING_FILES)


INTENT_RECEIVER_FILES = frozenset(('research-platform/frontend/document-reader/datawedge-intent15/assets/app_signature.png', 'research-platform/frontend/document-reader/datawedge-intent15/assets/component_info.png', 'research-platform/frontend/document-reader/datawedge-intent15/assets/component_info_list.png', 'research-platform/frontend/document-reader/datawedge-intent15/assets/content_provider.png', 'research-platform/frontend/document-reader/datawedge-intent15/assets/intent_output.png', 'research-platform/frontend/document-reader/datawedge-intent15/assets/new_component.png', 'research-platform/frontend/document-reader/datawedge-intent15/assets/select_app.png', 'research-platform/frontend/document-reader/datawedge-intent15/clean.html', 'research-platform/frontend/document-reader/datawedge-intent15/index.html', 'research-platform/frontend/document-reader/datawedge-intent15/original.html', 'research-platform/frontend/document-reader/datawedge-intent15/provenance.html', 'research-platform/frontend/document-reader/datawedge-intent15/review.css'))

def validate_intent_receiver_inventory(files):
    if len(files) != 498 or len(set(files)) != 498 or not INTENT_RECEIVER_FILES <= set(files):
        raise ValueError('Exact Intent receiver inventory required')
    validate_rfid_reporting_inventory(set(files) - INTENT_RECEIVER_FILES)


KEYSTROKE_STARTUP_FILES = frozenset(('research-platform/frontend/document-reader/datawedge-keystroke13/assets/data-formatting-ordering.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/digital-link.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_6.7_data_formatting_and_ordering.jpg', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_6.7_data_separating.jpg', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_advanced_data_formatting.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_enter_string_tab.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_find_string.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_plus.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_string.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_string_2.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_2.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_3.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_new_action.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_rules.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/dw_keystroke_tap_advanced_data_formatting.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/gs1-data-format-1.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/gs1-data-format-2.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/keystroke_output.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/send-tokens.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/separator.jpg', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/token-separator.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/token_order.jpg', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/token_selector.jpg', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/workflow-data-separator.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/assets/workflow-specific.png', 'research-platform/frontend/document-reader/datawedge-keystroke13/clean.html', 'research-platform/frontend/document-reader/datawedge-keystroke13/index.html', 'research-platform/frontend/document-reader/datawedge-keystroke13/original.html', 'research-platform/frontend/document-reader/datawedge-keystroke13/provenance.html', 'research-platform/frontend/document-reader/datawedge-keystroke13/review.css'))

def validate_keystroke_startup_inventory(files):
    if len(files) != 529 or len(set(files)) != 529 or not KEYSTROKE_STARTUP_FILES <= set(files):
        raise ValueError('Exact Keystroke startup inventory required')
    validate_intent_receiver_inventory(set(files) - KEYSTROKE_STARTUP_FILES)


SAM_SAMPLE_FILES = frozenset(('research-platform/frontend/document-reader/emdk-xamarin-sam7/assets/SamSample1.png', 'research-platform/frontend/document-reader/emdk-xamarin-sam7/assets/logo.png', 'research-platform/frontend/document-reader/emdk-xamarin-sam7/clean.html', 'research-platform/frontend/document-reader/emdk-xamarin-sam7/index.html', 'research-platform/frontend/document-reader/emdk-xamarin-sam7/original.html', 'research-platform/frontend/document-reader/emdk-xamarin-sam7/provenance.html', 'research-platform/frontend/document-reader/emdk-xamarin-sam7/review.css', 'research-platform/tests/test_sam_review.py'))

def validate_sam_sample_inventory(files):
    if len(files) != 537 or len(set(files)) != 537 or not SAM_SAMPLE_FILES <= set(files):
        raise ValueError("Exact SAM sample inventory required")
    validate_keystroke_startup_inventory(set(files) - SAM_SAMPLE_FILES)


TC78_PROXY_FILES = frozenset(('research-platform/frontend/document-reader/stagenow-wifi511/clean.html', 'research-platform/frontend/document-reader/stagenow-wifi511/index.html', 'research-platform/frontend/document-reader/stagenow-wifi511/original.html', 'research-platform/frontend/document-reader/stagenow-wifi511/provenance.html', 'research-platform/frontend/document-reader/stagenow-wifi511/review.css', 'research-platform/tests/test_tc78_review.py'))

def validate_tc78_proxy_inventory(files):
    if len(files) != 543 or len(set(files)) != 543 or not TC78_PROXY_FILES <= set(files):
        raise ValueError("Exact TC78 proxy inventory required")
    validate_sam_sample_inventory(set(files) - TC78_PROXY_FILES)


EB_LISTENER_FILES = frozenset(('research-platform/frontend/document-reader/eb-intent30/clean.html', 'research-platform/frontend/document-reader/eb-intent30/index.html', 'research-platform/frontend/document-reader/eb-intent30/original.html', 'research-platform/frontend/document-reader/eb-intent30/provenance.html', 'research-platform/frontend/document-reader/eb-intent30/review.css', 'research-platform/tests/test_eb_listener.py'))

def validate_eb_listener_inventory(files):
    if len(files) != 549 or len(set(files)) != 549 or not EB_LISTENER_FILES <= set(files):
        raise ValueError("Exact EB listener inventory required")
    validate_tc78_proxy_inventory(set(files) - EB_LISTENER_FILES)


DW15_FAQ_FILES = frozenset(('research-platform/frontend/document-reader/dw15-faq/assets/version_selector.png', 'research-platform/frontend/document-reader/dw15-faq/clean.html', 'research-platform/frontend/document-reader/dw15-faq/index.html', 'research-platform/frontend/document-reader/dw15-faq/original.html', 'research-platform/frontend/document-reader/dw15-faq/provenance.html', 'research-platform/frontend/document-reader/dw15-faq/review.css', 'research-platform/tests/test_dw15_faq_release.py'))

def validate_dw15_faq_inventory(files):
    if len(files) != 556 or len(set(files)) != 556 or not DW15_FAQ_FILES <= set(files):
        raise ValueError("Exact DataWedge FAQ inventory required")
    validate_eb_listener_inventory(set(files) - DW15_FAQ_FILES)


ET40_RESULT_FILES = frozenset(('research-platform/frontend/document-reader/dw11-result/clean.html', 'research-platform/frontend/document-reader/dw11-result/index.html', 'research-platform/frontend/document-reader/dw11-result/original.html', 'research-platform/frontend/document-reader/dw11-result/provenance.html', 'research-platform/frontend/document-reader/dw11-result/review.css', 'research-platform/tests/test_et40_result_release.py'))

def validate_et40_result_inventory(files):
    if len(files) != 562 or len(set(files)) != 562 or not ET40_RESULT_FILES <= set(files):
        raise ValueError("Exact ET40 Result Codes inventory required")
    validate_dw15_faq_inventory(set(files) - ET40_RESULT_FILES)


RFID_BANK_FILES = frozenset(('research-platform/frontend/document-reader/dw14-rfid/assets/profile-rwdemo.jpg', 'research-platform/frontend/document-reader/dw14-rfid/assets/rfid-input.jpg', 'research-platform/frontend/document-reader/dw14-rfid/clean.html', 'research-platform/frontend/document-reader/dw14-rfid/index.html', 'research-platform/frontend/document-reader/dw14-rfid/original.html', 'research-platform/frontend/document-reader/dw14-rfid/provenance.html', 'research-platform/frontend/document-reader/dw14-rfid/review.css', 'research-platform/tests/test_rfid_bank_release.py'))

def validate_rfid_bank_inventory(files):
    if len(files) != 570 or len(set(files)) != 570 or not RFID_BANK_FILES <= set(files):
        raise ValueError("Exact RFID bank inventory required")
    validate_et40_result_inventory(set(files) - RFID_BANK_FILES)


RS6100_FILES = frozenset(('research-platform/frontend/document-reader/emdk11-rs6100/clean.html', 'research-platform/frontend/document-reader/emdk11-rs6100/index.html', 'research-platform/frontend/document-reader/emdk11-rs6100/original.html', 'research-platform/frontend/document-reader/emdk11-rs6100/provenance.html', 'research-platform/frontend/document-reader/emdk11-rs6100/review.css', 'research-platform/tests/test_rs6100_release.py'))

def validate_rs6100_inventory(files):
    if len(files) != 576 or len(set(files)) != 576 or not RS6100_FILES <= set(files):
        raise ValueError("Exact RS6100 inventory required")
    validate_rfid_bank_inventory(set(files) - RS6100_FILES)


OCR112_FILES = frozenset(('research-platform/frontend/document-reader/dw112-workflow/assets/free-form-capture-params.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/free-form-capture.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/id-doc-params.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/id-icon.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/license-plate-icon.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/license-plate-params.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/license-plate.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/meter-icon.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/meter-params.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/meter.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/ocr-feedback-params.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/tin-icon.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/tin-params.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/tin.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/vin-icon.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/vin-params.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/vin.png', 'research-platform/frontend/document-reader/dw112-workflow/assets/workflow-input.png', 'research-platform/frontend/document-reader/dw112-workflow/clean.html', 'research-platform/frontend/document-reader/dw112-workflow/index.html', 'research-platform/frontend/document-reader/dw112-workflow/original.html', 'research-platform/frontend/document-reader/dw112-workflow/provenance.html', 'research-platform/frontend/document-reader/dw112-workflow/review.css', 'research-platform/tests/test_ocr112_release.py'))

def validate_ocr112_inventory(files):
    if len(files) != 600 or len(set(files)) != 600 or not OCR112_FILES <= set(files):
        raise ValueError("Exact OCR112 inventory required")
    validate_rs6100_inventory(set(files) - OCR112_FILES)


LICENSE81_FILES = frozenset(('research-platform/frontend/document-reader/dw81-licensing/assets/license_required.png', 'research-platform/frontend/document-reader/dw81-licensing/clean.html', 'research-platform/frontend/document-reader/dw81-licensing/index.html', 'research-platform/frontend/document-reader/dw81-licensing/original.html', 'research-platform/frontend/document-reader/dw81-licensing/provenance.html', 'research-platform/frontend/document-reader/dw81-licensing/review.css', 'research-platform/tests/test_licensing81_release.py'))

def validate_licensing81_inventory(files):
    if len(files) != 607 or len(set(files)) != 607 or not LICENSE81_FILES <= set(files):
        raise ValueError("Exact DataWedge 8.1 Licensing inventory required")
    validate_ocr112_inventory(set(files) - LICENSE81_FILES)


CRADLE74_FILES = frozenset(('research-platform/frontend/document-reader/emdk74-cradle/clean.html', 'research-platform/frontend/document-reader/emdk74-cradle/index.html', 'research-platform/frontend/document-reader/emdk74-cradle/original.html', 'research-platform/frontend/document-reader/emdk74-cradle/provenance.html', 'research-platform/frontend/document-reader/emdk74-cradle/review.css', 'research-platform/tests/test_cradle74_release.py'))

def validate_cradle74_inventory(files):
    if len(files) != 613 or len(set(files)) != 613 or not CRADLE74_FILES <= set(files):
        raise ValueError("Exact EC30 cradle inventory required")
    validate_licensing81_inventory(set(files) - CRADLE74_FILES)


RFID82_FILES = frozenset(('research-platform/frontend/document-reader/dw82-rfid/assets/profile-rwdemo.jpg', 'research-platform/frontend/document-reader/dw82-rfid/clean.html', 'research-platform/frontend/document-reader/dw82-rfid/index.html', 'research-platform/frontend/document-reader/dw82-rfid/original.html', 'research-platform/frontend/document-reader/dw82-rfid/provenance.html', 'research-platform/frontend/document-reader/dw82-rfid/review.css', 'research-platform/tests/test_rfid82_release.py'))

def validate_rfid82_inventory(files):
    if len(files) != 620 or len(set(files)) != 620 or not RFID82_FILES <= set(files):
        raise ValueError("Exact RFID 8.2 inventory required")
    validate_cradle74_inventory(set(files) - RFID82_FILES)


OEMCONFIG135_FILES = frozenset(('research-platform/frontend/document-reader/oemconfig135-power/clean.html', 'research-platform/frontend/document-reader/oemconfig135-power/index.html', 'research-platform/frontend/document-reader/oemconfig135-power/original.html', 'research-platform/frontend/document-reader/oemconfig135-power/provenance.html', 'research-platform/frontend/document-reader/oemconfig135-power/review.css', 'research-platform/tests/test_oemconfig135_release.py'))

def validate_oemconfig135_inventory(files):
    if len(files) != 626 or len(set(files)) != 626 or not OEMCONFIG135_FILES <= set(files):
        raise ValueError("Exact OEMConfig 13.5 inventory required")
    validate_rfid82_inventory(set(files) - OEMCONFIG135_FILES)


EMDK73_BARCODE_FILES = frozenset(('research-platform/frontend/document-reader/emdk73-barcode/assets/Barcode.jpg', 'research-platform/frontend/document-reader/emdk73-barcode/assets/Barcode_data-review.png', 'research-platform/frontend/document-reader/emdk73-barcode/assets/Barcode_scanner_list.jpg', 'research-platform/frontend/document-reader/emdk73-barcode/clean.html', 'research-platform/frontend/document-reader/emdk73-barcode/index.html', 'research-platform/frontend/document-reader/emdk73-barcode/original.html', 'research-platform/frontend/document-reader/emdk73-barcode/provenance.html', 'research-platform/frontend/document-reader/emdk73-barcode/review.css', 'research-platform/tests/test_emdk73_barcode_release.py'))

def validate_emdk73_barcode_inventory(files):
    if len(files) != 635 or len(set(files)) != 635 or not EMDK73_BARCODE_FILES <= set(files):
        raise ValueError("Exact EMDK 7.3 barcode inventory required")
    validate_oemconfig135_inventory(set(files) - EMDK73_BARCODE_FILES)


STAGENOW32_LKI_FILES = frozenset(('research-platform/frontend/document-reader/stagenow32-lki/clean.html', 'research-platform/frontend/document-reader/stagenow32-lki/index.html', 'research-platform/frontend/document-reader/stagenow32-lki/original.html', 'research-platform/frontend/document-reader/stagenow32-lki/provenance.html', 'research-platform/frontend/document-reader/stagenow32-lki/review.css', 'research-platform/tests/test_stagenow32_lki_release.py'))

def validate_stagenow32_lki_inventory(files):
    if len(files) != 641 or len(set(files)) != 641 or not STAGENOW32_LKI_FILES <= set(files):
        raise ValueError("Exact StageNow 3.2 LKI inventory required")
    validate_emdk73_barcode_inventory(set(files) - STAGENOW32_LKI_FILES)


DW73_SUSPEND_FILES = frozenset(('research-platform/frontend/document-reader/dw73-suspend/clean.html', 'research-platform/frontend/document-reader/dw73-suspend/index.html', 'research-platform/frontend/document-reader/dw73-suspend/original.html', 'research-platform/frontend/document-reader/dw73-suspend/provenance.html', 'research-platform/frontend/document-reader/dw73-suspend/review.css', 'research-platform/tests/test_dw73_suspend_release.py'))

def validate_dw73_suspend_inventory(files):
    if len(files) != 647 or len(set(files)) != 647 or not DW73_SUSPEND_FILES <= set(files):
        raise ValueError("Exact DW7.3 suspend inventory required")
    validate_stagenow32_lki_inventory(set(files) - DW73_SUSPEND_FILES)


EMDK13_ET51CE_FILES = frozenset(('research-platform/frontend/document-reader/emdk13-et51ce/clean.html', 'research-platform/frontend/document-reader/emdk13-et51ce/index.html', 'research-platform/frontend/document-reader/emdk13-et51ce/original.html', 'research-platform/frontend/document-reader/emdk13-et51ce/provenance.html', 'research-platform/frontend/document-reader/emdk13-et51ce/review.css', 'research-platform/tests/test_emdk13_et51ce_release.py'))

def validate_emdk13_et51ce_inventory(files):
    if len(files) != 653 or len(set(files)) != 653 or not EMDK13_ET51CE_FILES <= set(files):
        raise ValueError("Exact EMDK13 ET51CE inventory required")
    validate_dw73_suspend_inventory(set(files) - EMDK13_ET51CE_FILES)


XAMARIN80_FILES = frozenset(('research-platform/frontend/document-reader/xamarin80-uimgr/assets/mx131_activity.png', 'research-platform/frontend/document-reader/xamarin80-uimgr/clean.html', 'research-platform/frontend/document-reader/xamarin80-uimgr/index.html', 'research-platform/frontend/document-reader/xamarin80-uimgr/original.html', 'research-platform/frontend/document-reader/xamarin80-uimgr/provenance.html', 'research-platform/frontend/document-reader/xamarin80-uimgr/review.css', 'research-platform/tests/test_xamarin80_maui_release.py'))

def validate_xamarin80_inventory(files):
    if len(files) != 660 or len(set(files)) != 660 or not XAMARIN80_FILES <= set(files):
        raise ValueError("Exact Xamarin 8 inventory required")
    validate_emdk13_et51ce_inventory(set(files) - XAMARIN80_FILES)


EB16_PRINTER_FILES = frozenset(('research-platform/frontend/document-reader/eb16-printer/assets/camera_source.png', 'research-platform/frontend/document-reader/eb16-printer/assets/right-click_view_source.png', 'research-platform/frontend/document-reader/eb16-printer/clean.html', 'research-platform/frontend/document-reader/eb16-printer/index.html', 'research-platform/frontend/document-reader/eb16-printer/original.html', 'research-platform/frontend/document-reader/eb16-printer/provenance.html', 'research-platform/frontend/document-reader/eb16-printer/review.css', 'research-platform/tests/test_eb16_printer_release.py'))

def validate_eb16_printer_inventory(files):
    if len(files) != 668 or len(set(files)) != 668 or not EB16_PRINTER_FILES <= set(files):
        raise ValueError("Exact EB16 printer inventory required")
    validate_xamarin80_inventory(set(files) - EB16_PRINTER_FILES)


OEMINFO_BATCH_FILES = frozenset(('research-platform/frontend/document-reader/oeminfo-properties/clean.html', 'research-platform/frontend/document-reader/oeminfo-properties/index.html', 'research-platform/frontend/document-reader/oeminfo-properties/original.html', 'research-platform/frontend/document-reader/oeminfo-properties/provenance.html', 'research-platform/frontend/document-reader/oeminfo-properties/review.css', 'research-platform/tests/test_oeminfo_shared_batch.py'))

def validate_oeminfo_batch_inventory(files):
    if len(files) != 674 or len(set(files)) != 674 or not OEMINFO_BATCH_FILES <= set(files):
        raise ValueError("Exact OEMinfo batch inventory required")
    validate_eb16_printer_inventory(set(files) - OEMINFO_BATCH_FILES)


EB56_RHOFILE_FILES = frozenset(('research-platform/frontend/document-reader/eb56-rhofile/clean.html', 'research-platform/frontend/document-reader/eb56-rhofile/index.html', 'research-platform/frontend/document-reader/eb56-rhofile/original.html', 'research-platform/frontend/document-reader/eb56-rhofile/provenance.html', 'research-platform/frontend/document-reader/eb56-rhofile/review.css', 'research-platform/tests/test_eb56_rhofile_release.py'))

def validate_eb56_rhofile_inventory(files):
    if len(files) != 680 or len(set(files)) != 680 or not EB56_RHOFILE_FILES <= set(files):
        raise ValueError("Exact EB56 RhoFile inventory required")
    validate_oeminfo_batch_inventory(set(files) - EB56_RHOFILE_FILES)


R40_FILES = frozenset(('research-platform/frontend/document-reader/dw15-switch-profile/clean.html', 'research-platform/frontend/document-reader/dw15-switch-profile/index.html', 'research-platform/frontend/document-reader/dw15-switch-profile/original.html', 'research-platform/frontend/document-reader/dw15-switch-profile/review.css', 'research-platform/tests/test_workstreams_release.py'))

def validate_r40_inventory(files):
    if len(files) != 685 or len(set(files)) != 685 or not R40_FILES <= set(files):
        raise ValueError("Exact R40 inventory required")
    validate_eb56_rhofile_inventory(set(files) - R40_FILES)


R41_FILES = frozenset(('research-platform/frontend/document-reader/stagenow522-nav/assets/mx131_activity.png', 'research-platform/frontend/document-reader/stagenow522-nav/clean.html', 'research-platform/frontend/document-reader/stagenow522-nav/index.html', 'research-platform/frontend/document-reader/stagenow522-nav/original.html', 'research-platform/frontend/document-reader/stagenow522-nav/review.css', 'research-platform/tests/test_stage522_release.py'))

def validate_r41_inventory(files):
    if len(files) != 691 or len(set(files)) != 691 or not R41_FILES <= set(files):
        raise ValueError("Exact R41 inventory required")
    validate_r40_inventory(set(files) - R41_FILES)


R43_FILES = frozenset(('research-platform/frontend/document-reader/eb17-buttonbar/clean.html', 'research-platform/frontend/document-reader/eb17-buttonbar/index.html', 'research-platform/frontend/document-reader/eb17-buttonbar/original.html', 'research-platform/frontend/document-reader/eb17-buttonbar/provenance.html', 'research-platform/frontend/document-reader/eb17-buttonbar/review.css', 'research-platform/tests/test_eb17_buttonbar_release.py'))

def validate_r43_inventory(files):
    if len(files) != 697 or len(set(files)) != 697 or not R43_FILES <= set(files):
        raise ValueError("Exact EB56 RhoFile inventory required")
    validate_r41_inventory(set(files) - R43_FILES)


R44_FILES = frozenset(('research-platform/frontend/document-reader/ehs40-wireless/assets/homePrompt.png', 'research-platform/frontend/document-reader/ehs40-wireless/clean.html', 'research-platform/frontend/document-reader/ehs40-wireless/index.html', 'research-platform/frontend/document-reader/ehs40-wireless/original.html', 'research-platform/frontend/document-reader/ehs40-wireless/provenance.html', 'research-platform/frontend/document-reader/ehs40-wireless/review.css', 'research-platform/tests/test_ehs40_wireless_release.py'))

def validate_r44_inventory(files):
    if len(files) != 704 or len(set(files)) != 704 or not R44_FILES <= set(files):
        raise ValueError("Exact EHS 4.0 Wireless inventory required")
    validate_r43_inventory(set(files) - R44_FILES)


R45_FILES = frozenset(('research-platform/frontend/document-reader/xamarin70-scanner/clean.html', 'research-platform/frontend/document-reader/xamarin70-scanner/index.html', 'research-platform/frontend/document-reader/xamarin70-scanner/original.html', 'research-platform/frontend/document-reader/xamarin70-scanner/provenance.html', 'research-platform/frontend/document-reader/xamarin70-scanner/review.css', 'research-platform/tests/test_xamarin70_scanner_release.py'))

def validate_r45_inventory(files):
    if len(files) != 710 or len(set(files)) != 710 or not R45_FILES <= set(files):
        raise ValueError("Exact Xamarin 7.0 scanner inventory required")
    validate_r44_inventory(set(files) - R45_FILES)


R46_FILES = frozenset(('research-platform/frontend/document-reader/rfid-xamarin-trigger/clean.html', 'research-platform/frontend/document-reader/rfid-xamarin-trigger/index.html', 'research-platform/frontend/document-reader/rfid-xamarin-trigger/original.html', 'research-platform/frontend/document-reader/rfid-xamarin-trigger/provenance.html', 'research-platform/frontend/document-reader/rfid-xamarin-trigger/review.css', 'research-platform/tests/test_r46_dual_release.py', 'research-platform/frontend/document-reader/sc13-multiplugin-clean.html', 'research-platform/frontend/document-reader/sc13-multiplugin-evidence.html'))

def validate_r46_inventory(files):
    if len(files) != 718 or len(set(files)) != 718 or not R46_FILES <= set(files):
        raise ValueError("Exact R46 forum batch inventory required")
    validate_r45_inventory(set(files) - R46_FILES)


R47_FILES = frozenset(('research-platform/frontend/document-reader/sc13-wt5400-clean.html', 'research-platform/frontend/document-reader/sc13-wt5400-evidence.html', 'research-platform/tests/test_r47_decoder.py'))

def validate_r47_inventory(files):
    if len(files) != 721 or len(set(files)) != 721 or not R47_FILES <= set(files):
        raise ValueError("Exact R47 inventory required")
    validate_r46_inventory(set(files) - R47_FILES)


R48_FILES = frozenset(('research-platform/frontend/document-reader/dw15-profiles-list/clean.html', 'research-platform/frontend/document-reader/dw15-profiles-list/index.html', 'research-platform/frontend/document-reader/dw15-profiles-list/original.html', 'research-platform/frontend/document-reader/dw15-profiles-list/provenance.html', 'research-platform/frontend/document-reader/dw15-profiles-list/review.css', 'research-platform/tests/test_r48_profiles_list.py'))

def validate_r48_inventory(files):
    if len(files) != 727 or len(set(files)) != 727 or not R48_FILES <= set(files):
        raise ValueError("Exact R48 inventory required")
    validate_r47_inventory(set(files) - R48_FILES)


R49_FILES = frozenset(('research-platform/frontend/document-reader/emdk70-dependency/assets/browse_repos_01.png', 'research-platform/frontend/document-reader/emdk70-dependency/assets/gradle_01.png', 'research-platform/frontend/document-reader/emdk70-dependency/assets/install_plugin_01.png', 'research-platform/frontend/document-reader/emdk70-dependency/assets/install_plugin_02.png', 'research-platform/frontend/document-reader/emdk70-dependency/assets/install_plugin_03.png', 'research-platform/frontend/document-reader/emdk70-dependency/assets/install_plugin_05.png', 'research-platform/frontend/document-reader/emdk70-dependency/assets/uninstall_02.png', 'research-platform/frontend/document-reader/emdk70-dependency/assets/uninstall_03.png', 'research-platform/frontend/document-reader/emdk70-dependency/clean.html', 'research-platform/frontend/document-reader/emdk70-dependency/index.html', 'research-platform/frontend/document-reader/emdk70-dependency/original.html', 'research-platform/frontend/document-reader/emdk70-dependency/provenance.html', 'research-platform/frontend/document-reader/emdk70-dependency/review.css', 'research-platform/tests/test_r49_dependency.py'))

def validate_r49_inventory(files):
    if len(files) != 741 or len(set(files)) != 741 or not R49_FILES <= set(files):
        raise ValueError("Exact R49 inventory required")
    validate_r48_inventory(set(files) - R49_FILES)


R50_FILES = frozenset(('research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_02.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_03.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_04.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_06.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_01.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_02.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_03.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_05.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_06.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_07.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_08.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_09.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_10.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_11.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/assets/sn5_12.png', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/clean.html', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/index.html', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/original.html', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/provenance.html', 'research-platform/frontend/document-reader/stagenow56-smartprofiles/review.css', 'research-platform/tests/test_r50_stagenow56.py'))

def validate_r50_inventory(files):
    if len(files) != 762 or len(set(files)) != 762 or not R50_FILES <= set(files):
        raise ValueError("Exact R50 inventory required")
    validate_r49_inventory(set(files) - R50_FILES)


R51_FILES = frozenset(("research-platform/tests/test_r51_emdk_variant.py",))

def validate_r51_inventory(files):
    if len(files) != 763 or len(set(files)) != 763 or not R51_FILES <= set(files):
        raise ValueError("Exact R51 inventory required")
    validate_r50_inventory(set(files) - R51_FILES)


R52_FILES = frozenset(['research-platform/frontend/document-reader/eb34-battery/assets/indicator-1.png', 'research-platform/frontend/document-reader/eb34-battery/assets/indicator-2.png', 'research-platform/frontend/document-reader/eb34-battery/assets/indicator-3.png', 'research-platform/frontend/document-reader/eb34-battery/assets/indicator-4.png', 'research-platform/frontend/document-reader/eb34-battery/clean.html', 'research-platform/frontend/document-reader/eb34-battery/index.html', 'research-platform/frontend/document-reader/eb34-battery/original.html', 'research-platform/frontend/document-reader/eb34-battery/provenance.html', 'research-platform/frontend/document-reader/eb34-battery/review.css', 'research-platform/tests/test_eb34_revision.py'])

def validate_r52_inventory(files):
    if len(files) != 773 or len(set(files)) != 773 or not R52_FILES <= set(files):
        raise ValueError("Exact R52 inventory required")
    validate_r51_inventory(set(files) - R52_FILES)


R53_FILES=frozenset(['research-platform/frontend/document-reader/ehs8-settings/assets/settings-scope.png', 'research-platform/frontend/document-reader/ehs8-settings/clean.html', 'research-platform/frontend/document-reader/ehs8-settings/index.html', 'research-platform/frontend/document-reader/ehs8-settings/original.html', 'research-platform/frontend/document-reader/ehs8-settings/provenance.html', 'research-platform/frontend/document-reader/ehs8-settings/review.css', 'research-platform/tests/test_ehs8_revision.py'])

def validate_r53_inventory(files):
    if len(files) != 780 or len(set(files)) != 780 or not R53_FILES <= set(files):
        raise ValueError("Exact R53 inventory required")
    validate_r52_inventory(set(files)-R53_FILES)


R54_FILES=frozenset(['research-platform/frontend/document-reader/dw82-gs1-intent/clean.html', 'research-platform/frontend/document-reader/dw82-gs1-intent/index.html', 'research-platform/frontend/document-reader/dw82-gs1-intent/original.html', 'research-platform/frontend/document-reader/dw82-gs1-intent/provenance.html', 'research-platform/frontend/document-reader/dw82-gs1-intent/review.css', 'research-platform/tests/test_dw82_gs1_revision.py'])

def validate_r54_inventory(files):
    if len(files) != 786 or len(set(files)) != 786 or not R54_FILES <= set(files):
        raise ValueError("Exact R54 inventory required")
    validate_r53_inventory(set(files)-R54_FILES)


R55_FILES=frozenset(['research-platform/frontend/document-reader/eb33-featuredemo/assets/feature-demo-barcode.png', 'research-platform/frontend/document-reader/eb33-featuredemo/clean.html', 'research-platform/frontend/document-reader/eb33-featuredemo/index.html', 'research-platform/frontend/document-reader/eb33-featuredemo/original.html', 'research-platform/frontend/document-reader/eb33-featuredemo/provenance.html', 'research-platform/frontend/document-reader/eb33-featuredemo/review.css', 'research-platform/tests/test_eb33_featuredemo_revision.py'])

def validate_r55_inventory(files):
    if len(files) != 793 or len(set(files)) != 793 or not R55_FILES <= set(files):
        raise ValueError("Exact R55 inventory required")
    validate_r54_inventory(set(files)-R55_FILES)


R56_FILES=frozenset(['research-platform/frontend/document-reader/stagenow58-dsd/assets/csp-library-review.png', 'research-platform/frontend/document-reader/stagenow58-dsd/clean.html', 'research-platform/frontend/document-reader/stagenow58-dsd/index.html', 'research-platform/frontend/document-reader/stagenow58-dsd/original.html', 'research-platform/frontend/document-reader/stagenow58-dsd/provenance.html', 'research-platform/frontend/document-reader/stagenow58-dsd/review.css', 'research-platform/tests/test_stagenow58_dsd_revision.py'])

def validate_r56_inventory(files):
    if len(files) != 800 or len(set(files)) != 800 or not R56_FILES <= set(files):
        raise ValueError("Exact R56 inventory required")
    validate_r55_inventory(set(files)-R56_FILES)


R58_FILES=frozenset(['research-platform/frontend/document-reader/dw113-launcher/assets/dw-profile-diagram.png', 'research-platform/frontend/document-reader/dw113-launcher/clean.html', 'research-platform/frontend/document-reader/dw113-launcher/index.html', 'research-platform/frontend/document-reader/dw113-launcher/original.html', 'research-platform/frontend/document-reader/dw113-launcher/provenance.html', 'research-platform/frontend/document-reader/dw113-launcher/review.css', 'research-platform/tests/test_dw113_launcher_revision.py'])

def validate_r58_inventory(files):
    if len(files) != 807 or len(set(files)) != 807 or not R58_FILES <= set(files):
        raise ValueError("Exact R58 inventory required")
    validate_r56_inventory(set(files)-R58_FILES)


R59_FILES=frozenset(['research-platform/frontend/document-reader/mx154-filemgr/clean.html', 'research-platform/frontend/document-reader/mx154-filemgr/index.html', 'research-platform/frontend/document-reader/mx154-filemgr/original.html', 'research-platform/frontend/document-reader/mx154-filemgr/provenance.html', 'research-platform/frontend/document-reader/mx154-filemgr/review.css', 'research-platform/tests/test_mx154_filemgr_revision.py'])

def validate_r59_inventory(files):
    if len(files) != 813 or len(set(files)) != 813 or not R59_FILES <= set(files):
        raise ValueError("Exact R59 inventory required")
    validate_r58_inventory(set(files)-R59_FILES)


R60_FILES=frozenset(['research-platform/frontend/document-reader/eb56-api-runtime/clean.html', 'research-platform/frontend/document-reader/eb56-api-runtime/index.html', 'research-platform/frontend/document-reader/eb56-api-runtime/original.html', 'research-platform/frontend/document-reader/eb56-api-runtime/provenance.html', 'research-platform/frontend/document-reader/eb56-api-runtime/review.css', 'research-platform/tests/test_eb56_api_runtime.py'])

def validate_r60_inventory(files):
    if len(files) != 819 or len(set(files)) != 819 or not R60_FILES <= set(files):
        raise ValueError("Exact R60 inventory required")
    validate_r59_inventory(set(files)-R60_FILES)


R61_FILES=frozenset(['research-platform/frontend/document-reader/dw62-intent-receiver/assets/intent-output.png', 'research-platform/frontend/document-reader/dw62-intent-receiver/clean.html', 'research-platform/frontend/document-reader/dw62-intent-receiver/index.html', 'research-platform/frontend/document-reader/dw62-intent-receiver/original.html', 'research-platform/frontend/document-reader/dw62-intent-receiver/provenance.html', 'research-platform/frontend/document-reader/dw62-intent-receiver/review.css', 'research-platform/tests/test_dw62_receiver_manifest.py'])

def validate_r61_inventory(files):
    if len(files) != 826 or len(set(files)) != 826 or not R61_FILES <= set(files):
        raise ValueError("Exact R61 inventory required")
    validate_r60_inventory(set(files)-R61_FILES)


PROJECT_SHIFT_FILES = frozenset(
    "research-platform/frontend/document-reader/" + f
    for f in ("project-shift.html", "project-shift.css", "project-shift-comparison.svg")
) | {"research-platform/design-assets/project-shift-comparison.drawio"}

PRIORITY_EXPORT_FILES = frozenset("research-platform/frontend/document-reader/" + f for f in ("priority-cases.csv", "priority-cases.xlsx"))
EDITORIAL_REVIEW_FILES = frozenset("research-platform/frontend/document-reader/" + f for f in ("coverage-review.html", "coverage-review.css", "review-queue.html", "review-queue.js"))
INTEGRATED_REPORT_FILES_20261130 = frozenset("research-platform/frontend/document-reader/" + f for f in ("integrated-findings-20261130.html", "integrated-findings-20261130.css", "Zebra_Integrated_Findings_20261130.pdf"))
EXPORT_RECONCILIATION_FILES_20261203 = frozenset(("research-platform/scripts/review-decisions.json", "research-platform/tests/test_integrated_report_transition_20261130.py", "research-platform/tests/test_reviewed_export_candidate.py"))

FINAL_REPORT_ADDITIONS_20261209 = frozenset((
    '.editorconfig',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/config.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.github/workflows/browser-harness-tests.yml',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'LICENSE',
    'PRIVACY.md',
    'SECURITY.md',
    'browser-harness/DESIGN.md',
    'browser-harness/README.md',
    'browser-harness/cws-release/CWS_SUBMISSION_GUIDE.md',
    'browser-harness/cws-release/PRIVACY_POLICY.md',
    'browser-harness/cws-release/SHA256SUMS',
    'browser-harness/cws-release/privacy-policy.html',
    'browser-harness/cws-release/store-assets/icon-128.png',
    'browser-harness/cws-release/store-assets/promo-marquee-1400x560.png',
    'browser-harness/cws-release/store-assets/promo-small-440x280.png',
    'browser-harness/cws-release/store-assets/screenshot-1-console-topology-1280x800.png',
    'browser-harness/cws-release/store-assets/screenshot-2-zero-url-scout-1280x800.png',
    'browser-harness/cws-release/store-assets/screenshot-3-analytics-charts-1280x800.png',
    'browser-harness/cws-release/store-assets/screenshot-4-outcome-b-cases-1280x800.png',
    'browser-harness/cws-release/store-assets/screenshot-5-quote-provenance-1280x800.png',
    'browser-harness/cws-release/techdocs-research-harness-v0.56.0-cws.zip',
    'browser-harness/deliverables/Zebra_Customer_Findings_and_Cost_Report.md',
    'browser-harness/deliverables/Zebra_EMC_Client_Matrix.csv',
    'browser-harness/deliverables/Zebra_EMC_Client_Workbook.xlsx',
    'browser-harness/deliverables/Zebra_EMC_MultiAgent_Report.md',
    'browser-harness/deliverables/Zebra_EMC_Run_Audit.json',
    'browser-harness/deliverables/e2e_acceptance_receipt.json',
    'browser-harness/extension/agent-handoff.js',
    'browser-harness/extension/agent-orchestrator.mjs',
    'browser-harness/extension/agent-response.js',
    'browser-harness/extension/background.js',
    'browser-harness/extension/backup-verify.js',
    'browser-harness/extension/batch-export.js',
    'browser-harness/extension/batch-plan.js',
    'browser-harness/extension/batch-xlsx.js',
    'browser-harness/extension/browser-review.js',
    'browser-harness/extension/campus-connection.mjs',
    'browser-harness/extension/campus-model-provider.mjs',
    'browser-harness/extension/campus-review-ui.mjs',
    'browser-harness/extension/capture-discovery.js',
    'browser-harness/extension/case-restore.js',
    'browser-harness/extension/case-review-gate.mjs',
    'browser-harness/extension/claim-evidence-gate.mjs',
    'browser-harness/extension/claim-scope-skills.mjs',
    'browser-harness/extension/classic-harness.html',
    'browser-harness/extension/client-export.js',
    'browser-harness/extension/connected-agent.js',
    'browser-harness/extension/console-ui.mjs',
    'browser-harness/extension/console.css',
    'browser-harness/extension/contract-fields.js',
    'browser-harness/extension/core.js',
    'browser-harness/extension/corpus-import.js',
    'browser-harness/extension/correction-review.mjs',
    'browser-harness/extension/domain-skills.mjs',
    'browser-harness/extension/evidence-followup.mjs',
    'browser-harness/extension/evidence-label.js',
    'browser-harness/extension/example-attachment.js',
    'browser-harness/extension/followup-section-selection.mjs',
    'browser-harness/extension/followup-source-routing.mjs',
    'browser-harness/extension/forum-author-intake.mjs',
    'browser-harness/extension/forum-author-store.mjs',
    'browser-harness/extension/forum-author-ui.mjs',
    'browser-harness/extension/forum-case-route.mjs',
    'browser-harness/extension/fresh-correction-review.mjs',
    'browser-harness/extension/guided-agent.js',
    'browser-harness/extension/guided-corpus.js',
    'browser-harness/extension/guided-inventory.js',
    'browser-harness/extension/guided-workflow.js',
    'browser-harness/extension/guided.css',
    'browser-harness/extension/guided.html',
    'browser-harness/extension/guided.js',
    'browser-harness/extension/harness-exporter.mjs',
    'browser-harness/extension/harness-run-store.mjs',
    'browser-harness/extension/harness-ui.js',
    'browser-harness/extension/harness.html',
    'browser-harness/extension/harness.js',
    'browser-harness/extension/human-trial-page.js',
    'browser-harness/extension/human-trial.html',
    'browser-harness/extension/human-trial.js',
    'browser-harness/extension/icons/icon-128.png',
    'browser-harness/extension/icons/icon-16.png',
    'browser-harness/extension/icons/icon-32.png',
    'browser-harness/extension/icons/icon-48.png',
    'browser-harness/extension/intent-section-selection.mjs',
    'browser-harness/extension/json-equivalence.mjs',
    'browser-harness/extension/lifecycle-review.js',
    'browser-harness/extension/llm-provider.mjs',
    'browser-harness/extension/local-research-plan.mjs',
    'browser-harness/extension/local-retrieval.js',
    'browser-harness/extension/manifest.json',
    'browser-harness/extension/model-run-store.mjs',
    'browser-harness/extension/official-document-intake.mjs',
    'browser-harness/extension/official-document-store.mjs',
    'browser-harness/extension/official-document-ui.mjs',
    'browser-harness/extension/panel-ui.js',
    'browser-harness/extension/panel.css',
    'browser-harness/extension/panel.html',
    'browser-harness/extension/panel.js',
    'browser-harness/extension/pattern-report.mjs',
    'browser-harness/extension/pattern-review.js',
    'browser-harness/extension/public-capture-corpus.js',
    'browser-harness/extension/public-document-queue-ui.mjs',
    'browser-harness/extension/public-document-queue.mjs',
    'browser-harness/extension/quote-review-page.js',
    'browser-harness/extension/quote-review.html',
    'browser-harness/extension/quote-review.js',
    'browser-harness/extension/reported-version-timeline.mjs',
    'browser-harness/extension/research-portfolio.mjs',
    'browser-harness/extension/research-timeline.mjs',
    'browser-harness/extension/research-workflow-plan.mjs',
    'browser-harness/extension/research-workflow-runner.mjs',
    'browser-harness/extension/result-contract-review.mjs',
    'browser-harness/extension/result-contract-samples.json',
    'browser-harness/extension/result-contract-ui.mjs',
    'browser-harness/extension/result-contract.html',
    'browser-harness/extension/result-source-intake.mjs',
    'browser-harness/extension/review-archive.js',
    'browser-harness/extension/review-disposition.js',
    'browser-harness/extension/review-html.js',
    'browser-harness/extension/review-manifest-store.mjs',
    'browser-harness/extension/review-report-bridge.mjs',
    'browser-harness/extension/review-report-ui.mjs',
    'browser-harness/extension/review-report.html',
    'browser-harness/extension/sample-public-pack.mjs',
    'browser-harness/extension/section-locator.js',
    'browser-harness/extension/semantic-review.mjs',
    'browser-harness/extension/source-batch-admission.mjs',
    'browser-harness/extension/source-intake-store.mjs',
    'browser-harness/extension/techdocs-scout.mjs',
    'browser-harness/extension/unknown-review.js',
    'browser-harness/extension/version-audit-store.mjs',
    'browser-harness/extension/version-label-audit.mjs',
    'browser-harness/extension/version-lifecycle.js',
    'browser-harness/extension/workspace-capacity-ui.mjs',
    'browser-harness/extension/workspace-capacity.mjs',
    'browser-harness/extension/workspace-case-builder.mjs',
    'browser-harness/extension/workspace-ledger.mjs',
    'browser-harness/extension/writer-cross-case.mjs',
    'browser-harness/extension/writer-report-csv.mjs',
    'browser-harness/extension/writer-report-export.mjs',
    'browser-harness/extension/writer-starter.js',
    'browser-harness/scripts/build_cws_release.py',
    'browser-harness/scripts/build_final_vercel_portal.py',
    'browser-harness/tests/agent-orchestrator.test.mjs',
    'browser-harness/tests/baseline-compat.test.mjs',
    'browser-harness/tests/cws-pure.test.mjs',
    'browser-harness/tests/domain-skills.test.mjs',
    'browser-harness/tests/e2e_chrome_campus.py',
    'browser-harness/tests/harness-exporter.test.mjs',
    'browser-harness/tests/llm-provider.test.mjs',
    'browser-harness/tests/techdocs-scout.test.mjs',
    'browser-harness/tests/test-helpers.mjs',
    'docs/assets/hero-banner-dark.svg',
    'docs/assets/hero-banner-light.svg',
    'docs/assets/vercel-live-audit.png',
    'docs/assets/vercel-portal-hero.png',
    'research-platform/frontend/document-reader/Zebra_Final_Findings_20261207.pdf',
    'research-platform/frontend/document-reader/harness-analytics-outcome-b.png',
    'research-platform/frontend/document-reader/harness-console-topology.png',
    'research-platform/frontend/document-reader/privacy-policy.html',
    'research-platform/frontend/document-reader/prospective-harness-matrix.csv',
    'research-platform/frontend/document-reader/prospective-harness-workbook.xlsx',
))
RECONCILIATION_ADDITIONS_20261209 = frozenset(("research-platform/tests/historical_readme_20261110.md",))
FINAL_REPORT_PLATFORM_ADDITIONS_20261209 = frozenset(p for p in FINAL_REPORT_ADDITIONS_20261209 | RECONCILIATION_ADDITIONS_20261209 if p.startswith("research-platform/"))

R62_FILES=frozenset(['research-platform/frontend/document-reader/ehs40-settings-access/assets/prefs_1.png', 'research-platform/frontend/document-reader/ehs40-settings-access/assets/prefs_2.png', 'research-platform/frontend/document-reader/ehs40-settings-access/assets/prefs_3.png', 'research-platform/frontend/document-reader/ehs40-settings-access/assets/prefs_admin_menu.png', 'research-platform/frontend/document-reader/ehs40-settings-access/clean.html', 'research-platform/frontend/document-reader/ehs40-settings-access/index.html', 'research-platform/frontend/document-reader/ehs40-settings-access/original.html', 'research-platform/frontend/document-reader/ehs40-settings-access/provenance.html', 'research-platform/frontend/document-reader/ehs40-settings-access/review.css', 'research-platform/tests/test_ehs40_settings_access.py'])

def validate_r62_inventory(files):
    if len(files) != 836 or len(set(files)) != 836 or not R62_FILES <= set(files):
        raise ValueError("Exact R62 inventory required")
    validate_r61_inventory(set(files)-R62_FILES)
