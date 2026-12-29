"""Two pinned editorial proposals: independent inputs, bounded build and GET routes.

These are offline software-contract tests, not Android, SDK, reader or model runs.
The frozen baseline is main 3eb5afe16e45188bfc83c89ad7a577215343c3cc.
"""
import builtins
from contextlib import contextmanager
import copy
from datetime import datetime, timedelta
import hashlib
import html
from html.parser import HTMLParser
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from fastapi.testclient import TestClient
from backend import mobile_evidence, vercel_runtime
from backend.app import SECURITY_HEADERS
from backend.contracts import StartupError
from test_mobile_evidence_view import no_database_or_network, values


ROOT = Path(__file__).resolve().parents[2]
INPUT = Path('research-platform/documentation-proposals/device-readiness.json')
QUESTIONS = INPUT.with_name('device-readiness-questions.json')
OUTPUT = Path('research-platform/frontend/mobile-evidence')
SCRIPT = ROOT / 'research-platform/tools/build_device_readiness.py'
ROUTE = '/documentation-proposals/device-readiness/'
ROUTES = (
    (ROUTE, 'device-readiness.html', 'text/html'),
    (ROUTE + 'evidence.json', 'device-readiness.json', 'application/json'),
    (ROUTE + 'question-only.json', 'device-readiness-questions.json', 'application/json'),
)
NAMES = tuple(name for _, name, _ in ROUTES)
EVIDENCE_SHA = '6f9cb600104dcba0df813a72fc40d66919dac8f5c7a898c0d1511bd9f2d437f5'
QUESTIONS_SHA = '0b023c992755677c6345a7946fb1f58075dc1c6778f6b7fe1c1023feba59202e'
IDS = ('ZF-2197faef96fad785', 'ZF-30bbafae7c7d2b60')
SLUGS = ('oeminfo-uri-authorization', 'mx-startup-readiness')
LIMIT = 256 * 1024
spec = importlib.util.spec_from_file_location('device_readiness_builder', SCRIPT)
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def nodes(value, path=()):
    """Yield every container and leaf, so nested closure is actually exercised."""
    yield path, value
    if isinstance(value, dict):
        for key, child in value.items():
            yield from nodes(child, path + (key,))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from nodes(child, path + (index,))


def at(value, path):
    for key in path:
        value = value[key]
    return value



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
)


def apply_historical_transitions_20261111(transitions):
    """Apply only this dated, exact release transition; never refresh a baseline."""
    expected = dict(FROZEN_BASELINE_BLOBS)
    allowed = (
        ('research-platform/tools/build_method_analysis.py', 'Validate and render the dated saved UI-mode observations.'),
        ('research-platform/frontend/mobile-evidence/method-analysis.html', 'Present the complete dated saved inputs, responses and caveats.'),
        ('research-platform/frontend/mobile-evidence/method-analysis.css', 'Style complete observation text and responsive native expanders.'),
        ('research-platform/tests/test_method_analysis.py', 'Verify the dated observation contract and preserved historical layer.'),
        ('research-platform/tests/test_enterprise_browser_listener.py', 'Evolve the earlier method HTML preservation guard explicitly.'),
        ('research-platform/tests/test_scanner_state_case.py', 'Consume the validated method HTML transition in the scanner-state preservation check.'),
        ('research-platform/tests/test_android_integration.py', 'Evolve the Android preservation guard after its dependencies.'),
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
  'reason': 'Add the bounded TC21 receiver/profile supplement and preserve prior evidence.'})


def apply_tc21_transitions_20261111(expected, transitions):
    """Validate the fixed second layer without reading any actual file bytes."""
    expected = dict(expected)
    allowed = ('research-platform/tools/build_documentation_proposals.py', 'research-platform/frontend/mobile-evidence/documentation-proposals.html', 'research-platform/tests/test_documentation_proposals.py', 'research-platform/tests/test_additional_case_comparison.py', 'research-platform/tests/test_broadcast_proposal_integration.py', 'research-platform/tests/test_ehs_proposal_integration.py', 'research-platform/tests/test_emdk_proposal_integration.py', 'research-platform/tests/test_enterprise_browser_listener.py', 'research-platform/tests/test_scanner_state_case.py', 'research-platform/tests/test_combined_site_candidate.py', 'research-platform/tests/test_method_analysis.py', 'research-platform/tests/test_tc75_pair.py', 'research-platform/tests/test_android_integration.py')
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
  'reason': 'Extend the Android preservation guard with the explicit public-reader transition.'})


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
  'Extend the Android preservation guard with the explicit public-reader transition.'))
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



TABLE_TRANSITIONS = ({'path': 'research-platform/backend/app.py', 'before': '420b53ef83479a768da875059a25b39a67af1c39', 'after': 'f311c2767f5861fd8a24f6eae325b3a356441938', 'baseline': '5e9a702c7b9a041d2eb91eff5b22bab02e618b27', 'reason': 'Table homepage bounded static export routes and downstream preservation layer.'}, {'path': 'research-platform/tests/test_android_integration.py', 'before': '868ef3ea6e1f34a78f2b7fcb61709404262e237a', 'after': 'a9e16fa7fe06947216f8cd249080e53718d86303', 'baseline': '5e9a702c7b9a041d2eb91eff5b22bab02e618b27', 'reason': 'Table homepage bounded static export routes and downstream preservation layer.'})
def apply_table_transition(expected, entries=TABLE_TRANSITIONS):
    if entries != TABLE_TRANSITIONS:
        raise ValueError('Exact table transitions required')
    result = dict(expected)
    for entry in entries:
        if result.get(entry['path']) != entry['before']:
            raise ValueError('Transition after mismatch: ' + entry['path'])
        result[entry['path']] = entry['after']
    return result


OEM_TABLE_TRANSITIONS = ({'path': 'research-platform/backend/app.py', 'before': 'f311c2767f5861fd8a24f6eae325b3a356441938', 'after': '693427e98363351f1c57482ee95bb3d92654f79a'}, {'path': 'research-platform/tests/test_android_integration.py', 'before': 'a9e16fa7fe06947216f8cd249080e53718d86303', 'after': '4208c06ba9a0902103bbe11610084fe3ff342b4f'})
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
)


def apply_emdk_setup_transition(expected):
    """Keep previous releases pinned while validating the EMDK Setup delta."""
    result = dict(expected)
    for path, before, after in EMDK_SETUP_TRANSITIONS:
        if result.get(path) != before:
            raise ValueError('EMDK Setup transition mismatch: ' + path)
        result[path] = after
    return result


SOFT_SCAN_TRIGGER_TRANSITIONS = (('research-platform/backend/app.py', 'e5b82b299481d4fd76855ede41fc69102b702550', '7fe7451519648615b1895c53e56fcb91f56468db'), ('research-platform/tests/test_android_integration.py', '8e471cb9b1d5370b8e1914552e6df82044e27ad5', '5154b6092909d1a48cb327886bbf5a3b802fcbfd'))
 

EMDK_SCAN_LIFECYCLE_TRANSITIONS = (('research-platform/backend/app.py', '7fe7451519648615b1895c53e56fcb91f56468db', '7a4fe59ed900b4dc32a247146609d3704b86ca50'), ('research-platform/tests/test_android_integration.py', '5154b6092909d1a48cb327886bbf5a3b802fcbfd', 'a59506f388ad0a54e4ccdf44e5e7818f4c6e8b62'))
  
STAGENOW_TARGET_TRANSITIONS = (('research-platform/backend/app.py', '7a4fe59ed900b4dc32a247146609d3704b86ca50', '5ac70cbe101a5d9d49f3c1fda85188f59b744d84'), ('research-platform/tests/test_android_integration.py', 'a59506f388ad0a54e4ccdf44e5e7818f4c6e8b62', '30ce4a1fbf971fd3e1ec787ef4f6976a75ec789b'))
  
RFID_REPORTING_TRANSITIONS = (('research-platform/backend/app.py', '5ac70cbe101a5d9d49f3c1fda85188f59b744d84', '95c860f401cd3851fc763ba4c0a1cf8b02ebe072'), ('research-platform/tests/test_android_integration.py', '30ce4a1fbf971fd3e1ec787ef4f6976a75ec789b', '0f40de2aaf4554dce3e31e54428832012dbd7c8c'))
  
INTENT_RECEIVER_TRANSITIONS = (('research-platform/backend/app.py', '95c860f401cd3851fc763ba4c0a1cf8b02ebe072', '368653a673194494b6e3081e04ac761b963d408a'), ('research-platform/tests/test_android_integration.py', '0f40de2aaf4554dce3e31e54428832012dbd7c8c', '0a5963727a11865ec3509428c0a121e7097a9cb6'))
  
KEYSTROKE_STARTUP_TRANSITIONS = (('research-platform/backend/app.py', '368653a673194494b6e3081e04ac761b963d408a', 'b6dd88560691b13a7558c662d069935629f453c2'), ('research-platform/tests/test_android_integration.py', '0a5963727a11865ec3509428c0a121e7097a9cb6', 'f1eac2601179b26732ca4af046cc2a63a57abb44'))
  
SAM_SAMPLE_TRANSITIONS = (('research-platform/backend/app.py', 'b6dd88560691b13a7558c662d069935629f453c2', 'a7c27a2b3059db507f2ba274d6b51abef4b562be'), ('research-platform/tests/test_android_integration.py', 'f1eac2601179b26732ca4af046cc2a63a57abb44', '2750171fed807d176dfd9c8cede506d39977cf7d'))

TC78_PROXY_TRANSITIONS = (('research-platform/backend/app.py', 'a7c27a2b3059db507f2ba274d6b51abef4b562be', '0cc245c86f057693c069e60d20af5669041d368a'), ('research-platform/tests/test_android_integration.py', '2750171fed807d176dfd9c8cede506d39977cf7d', '83fb74f57e174aff197ddcd1e4b31d53cc072a55'))

EB_LISTENER_TRANSITIONS = (('research-platform/backend/app.py', '0cc245c86f057693c069e60d20af5669041d368a', '40d9ef120c19e7b7b917e8c4c5c00a013461a932'), ('research-platform/tests/test_android_integration.py', '83fb74f57e174aff197ddcd1e4b31d53cc072a55', '7dec91fe806fb3e3b8b9eeb0ebc47de84380bdc5'))

DW15_FAQ_TRANSITIONS = (('research-platform/backend/app.py', '40d9ef120c19e7b7b917e8c4c5c00a013461a932', '2174b5ac92bfacb3f889a3ed5e0f270060456a9c'), ('research-platform/tests/test_android_integration.py', '7dec91fe806fb3e3b8b9eeb0ebc47de84380bdc5', '8689491409c957a24393059faeda84d143af6d27'))

ET40_RESULT_TRANSITIONS = (('research-platform/backend/app.py', '2174b5ac92bfacb3f889a3ed5e0f270060456a9c', 'd50e90a25198a53e3ac3582a3f9b3f45ac25129d'), ('research-platform/tests/test_android_integration.py', '8689491409c957a24393059faeda84d143af6d27', '7b918fd467811558b3e58ddfa00f454a2ccaea84'))

RFID_BANK_TRANSITIONS = (('research-platform/backend/app.py', 'd50e90a25198a53e3ac3582a3f9b3f45ac25129d', 'f245f4f4cd1a46ce242414a82c222763b6c8dcb1'), ('research-platform/tests/test_android_integration.py', '7b918fd467811558b3e58ddfa00f454a2ccaea84', 'e7ea53a66f9a082177f8c7322de3a9a786072e8f'))

RS6100_TRANSITIONS = (('research-platform/backend/app.py', 'f245f4f4cd1a46ce242414a82c222763b6c8dcb1', 'abcc7122dd0ed07bd327e4d2f5288e2002b2fbad'), ('research-platform/tests/test_android_integration.py', 'e7ea53a66f9a082177f8c7322de3a9a786072e8f', '98cae2a3a05ee011c8647254f3c5e4222a611584'))

OCR112_TRANSITIONS = (('research-platform/backend/app.py', 'abcc7122dd0ed07bd327e4d2f5288e2002b2fbad', '2af146bd5238e3afceec4036307c47ee02562513'), ('research-platform/tests/test_android_integration.py', '98cae2a3a05ee011c8647254f3c5e4222a611584', '68dd35425a62da9cf7ec87ab980326d058e56e31'))

LICENSE81_TRANSITIONS = (('research-platform/backend/app.py', '2af146bd5238e3afceec4036307c47ee02562513', '92818441a8ade85ece0bfa0f264282fb6ff7d20c'), ('research-platform/tests/test_android_integration.py', '68dd35425a62da9cf7ec87ab980326d058e56e31', '16666f1d7020b7a7bf009529e384873a6abcf8f5'))

CRADLE74_TRANSITIONS = (('research-platform/backend/app.py', '92818441a8ade85ece0bfa0f264282fb6ff7d20c', '233f8bd667590380dd336dbba79927e27f6c1a16'), ('research-platform/tests/test_android_integration.py', '16666f1d7020b7a7bf009529e384873a6abcf8f5', '6a7242f24db7ba5d909b60c265273f322584c692'))

RFID82_TRANSITIONS = (('research-platform/backend/app.py', '233f8bd667590380dd336dbba79927e27f6c1a16', 'a35f5fea30bd966cd2d28c26b9400eeffc75499b'), ('research-platform/tests/test_android_integration.py', '6a7242f24db7ba5d909b60c265273f322584c692', '3f6bd673d0b29ab6ac60f2e1e85ab29369c0bb10'))

ORIGINAL_MEDIA_TRANSITIONS = (('research-platform/frontend/original/assets/home/images/nws2.jpg', '948053f85fe0cbc33defd0110b29f1e815478a31', '2d76116bea1ef1954b7bd34bade57ac657b5685c'), ('research-platform/frontend/original/asset-manifest.json', '2f9d3f0e15d92b88854bcec8f2e641dbda17a606', '669483cb775a30d09e9d3abc97cb22ae85a2c8dd'), ('research-platform/tests/test_android_integration.py', '3f6bd673d0b29ab6ac60f2e1e85ab29369c0bb10', 'c72180cbc81fdf04db455f0d7caed188d150bc15'))

OEMCONFIG135_TRANSITIONS = (('research-platform/backend/app.py', 'a35f5fea30bd966cd2d28c26b9400eeffc75499b', 'd75853608960801d357df8e66aa48acd40015846'), ('research-platform/tests/test_android_integration.py', 'c72180cbc81fdf04db455f0d7caed188d150bc15', '991f06f5914aa8eb02a19c4fe82cd196d7791ee9'))

EMDK73_BARCODE_TRANSITIONS = (('research-platform/backend/app.py', 'd75853608960801d357df8e66aa48acd40015846', 'd8baa4eec1f3849a0e84619b05e9ad79eccca279'), ('research-platform/tests/test_android_integration.py', '991f06f5914aa8eb02a19c4fe82cd196d7791ee9', 'eff63fc9bb867fa7f0868f3f97ab0dd6f432e9da'))

STAGENOW32_LKI_TRANSITIONS = (('research-platform/backend/app.py', 'd8baa4eec1f3849a0e84619b05e9ad79eccca279', '389b9640ea63b8185997d045e41f3f6673862410'), ('research-platform/tests/test_android_integration.py', 'eff63fc9bb867fa7f0868f3f97ab0dd6f432e9da', '936b1e70c3e84b723b0d6a4168231112ffb7391b'))

DW73_SUSPEND_TRANSITIONS = (('research-platform/backend/app.py', '389b9640ea63b8185997d045e41f3f6673862410', '09f76300d3523755141a75cf764f326329e80bf3'), ('research-platform/tests/test_android_integration.py', '936b1e70c3e84b723b0d6a4168231112ffb7391b', '58557ca86345f5a0e24b53e26428e83d9b468cc0'))

EMDK13_ET51CE_TRANSITIONS = (('research-platform/backend/app.py', '09f76300d3523755141a75cf764f326329e80bf3', '1717f9c131ea0b0f1f22051a59cd9caf7bf7fc91'), ('research-platform/tests/test_android_integration.py', '58557ca86345f5a0e24b53e26428e83d9b468cc0', 'dc2ac0873cb93170d0db450323d3ad7ab0711510'))

XAMARIN80_TRANSITIONS = (('research-platform/backend/app.py', '1717f9c131ea0b0f1f22051a59cd9caf7bf7fc91', '0c53b6c89b27f907d1c1d7bfdf01760891ea0799'), ('research-platform/tests/test_android_integration.py', 'dc2ac0873cb93170d0db450323d3ad7ab0711510', '8fe50988e81b9c4a508927183059fd3bd57a4f17'))

EB16_PRINTER_TRANSITIONS = (('research-platform/backend/app.py', '0c53b6c89b27f907d1c1d7bfdf01760891ea0799', '86261a36d0cc2587af661d217d4ed9da3d69ecae'), ('research-platform/tests/test_android_integration.py', '8fe50988e81b9c4a508927183059fd3bd57a4f17', 'd843acd48564ee001e2e9c4fa5fa839798f0d4c0'))

OEMINFO_BATCH_TRANSITIONS = (('research-platform/backend/app.py', '86261a36d0cc2587af661d217d4ed9da3d69ecae', '3d27f09bc992381c17f9ccaba81147cdf7e4e4ab'), ('research-platform/tests/test_android_integration.py', 'd843acd48564ee001e2e9c4fa5fa839798f0d4c0', '6a21e6ac26dd4ef0fd7e2ece16bc44c59d2b06c9'))

EB56_RHOFILE_TRANSITIONS = (('research-platform/backend/app.py', '3d27f09bc992381c17f9ccaba81147cdf7e4e4ab', 'e8f487f5388b3931d728896fd7fd7231c0d1451e'), ('research-platform/tests/test_android_integration.py', '6a21e6ac26dd4ef0fd7e2ece16bc44c59d2b06c9', '956844e4896301ca848289ea16b1d71c5ebbdd21'))

R40_TRANSITIONS = (('research-platform/backend/app.py', 'e8f487f5388b3931d728896fd7fd7231c0d1451e', 'a667bd5394c7ef526a44d925ffc15f4a9396bf0a'), ('research-platform/tests/test_android_integration.py', '956844e4896301ca848289ea16b1d71c5ebbdd21', 'fff283f76710cf4e5cbbe0bf1181f52ca26ef60f'))

R41_TRANSITIONS = (('research-platform/backend/app.py', 'a667bd5394c7ef526a44d925ffc15f4a9396bf0a', 'a64c8cb273492285e9a8d6520812dea41e477c03'), ('research-platform/tests/test_android_integration.py', 'fff283f76710cf4e5cbbe0bf1181f52ca26ef60f', '694c3762bc363b2c827e8742b6a683e8ab9f647b'))

R43_TRANSITIONS = (('research-platform/backend/app.py', 'a64c8cb273492285e9a8d6520812dea41e477c03', '6b117a49d21ab5164ecb37a7daa4a11eab032308'), ('research-platform/tests/test_android_integration.py', '694c3762bc363b2c827e8742b6a683e8ab9f647b', '39aac8d3dfe70eced43613e1c27066edd98c0031'))

R44_TRANSITIONS = (('research-platform/backend/app.py', '6b117a49d21ab5164ecb37a7daa4a11eab032308', '8035dbbe15c0dc9165c05df721fc0f1257103237'), ('research-platform/tests/test_android_integration.py', '39aac8d3dfe70eced43613e1c27066edd98c0031', 'fb0af4ca83df8b942e628c582d8f089cfac1425c'))

R45_TRANSITIONS = (('research-platform/backend/app.py', '8035dbbe15c0dc9165c05df721fc0f1257103237', '272c072d9eaf6ff7a3969cebbb4238e27e19509c'), ('research-platform/tests/test_android_integration.py', 'fb0af4ca83df8b942e628c582d8f089cfac1425c', 'e7d40c9490c5de4a296c4582ca04e4000765434c'))

R46_TRANSITIONS = (('research-platform/backend/app.py', '272c072d9eaf6ff7a3969cebbb4238e27e19509c', 'b718731b300de6e4846ef5a522ce0e65d158746f'), ('research-platform/tests/test_android_integration.py', 'e7d40c9490c5de4a296c4582ca04e4000765434c', 'f49dacc351856116be885a2d9e81f7bd7e9431ea'))

R47_TRANSITIONS = (('research-platform/backend/app.py', 'b718731b300de6e4846ef5a522ce0e65d158746f', '603b01f306079c264842cf9faa84c056271cb874'), ('research-platform/tests/test_android_integration.py', 'f49dacc351856116be885a2d9e81f7bd7e9431ea', 'dbf59822b93aa3025ef32988cb9eb0487d28df86'))

R48_TRANSITIONS = (('research-platform/backend/app.py', '603b01f306079c264842cf9faa84c056271cb874', '7116d030a0cc04245e16cc3ed8c04288b29a24dc'), ('research-platform/tests/test_android_integration.py', 'dbf59822b93aa3025ef32988cb9eb0487d28df86', 'c710b5eee9f4447dde0ce0af772d0817a50aa419'))

R49_TRANSITIONS = (('research-platform/backend/app.py', '7116d030a0cc04245e16cc3ed8c04288b29a24dc', '3168a0f746aa50fc2afd0d06814b98f716552d0c'), ('research-platform/tests/test_android_integration.py', 'c710b5eee9f4447dde0ce0af772d0817a50aa419', 'c5ec3a473c47e3ec417d8c1636b67b80f41371e6'))

R50_TRANSITIONS = (('research-platform/backend/app.py', '3168a0f746aa50fc2afd0d06814b98f716552d0c', 'e01fe5f3ecc45677e5821da639d89c9b930ed3cb'), ('research-platform/tests/test_android_integration.py', 'c5ec3a473c47e3ec417d8c1636b67b80f41371e6', 'ce523930d9afd1274bf47672cfe2237d9a5782c7'))

def apply_inline_figure_transition(expected):
    updated = dict(expected)
    for name, before, after in (
        ('research-platform/backend/app.py', '3fea67ce67737f9cc0560266db92e5de06730900', 'e4b3a0e9a80384e5689270b00995ee39cec577dd'),
        ('research-platform/tests/test_android_integration.py', 'c3c5596689fa9c4d031a5afde92c037a1e878df7', '024ea82d689a653ce9f017eb2fd47e5bca59bacc'),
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
    return updated


def apply_r62_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'cd2d8107bdb813cc7405c7e7f6a0a504cbbeddc4', '5fbb5235d7116afd5e449d8731dfa7b13d53698e'), ('research-platform/tests/test_android_integration.py', '5c3b2c04b3ab94c9ff4adde0815be826d2c599dd', 'f739f9f60881f292a6bd1c5233ef47b8d485f45e')):
        if updated.get(name) != before:
            raise ValueError("R62 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r61_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '0ecb44863bed897eab59d90c04bef5e2e547bd11', 'cd2d8107bdb813cc7405c7e7f6a0a504cbbeddc4'), ('research-platform/tests/test_android_integration.py', 'b73f8e70bbd31b19b22231838ed50c2b9876e23d', '5c3b2c04b3ab94c9ff4adde0815be826d2c599dd')):
        if updated.get(name) != before:
            raise ValueError("R61 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r60_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'a76de12561c5a41a2c2d33b36c2596dc2c5273fc', '0ecb44863bed897eab59d90c04bef5e2e547bd11'), ('research-platform/tests/test_android_integration.py', 'dfa7473cc1cacaa0f5743b76835830813bb01428', 'b73f8e70bbd31b19b22231838ed50c2b9876e23d')):
        if updated.get(name) != before:
            raise ValueError("R60 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r59_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '9b43545fcce48e490368297016794c45c2762832', 'a76de12561c5a41a2c2d33b36c2596dc2c5273fc'), ('research-platform/tests/test_android_integration.py', '819988248b1d002c2fcdd0dde16972e585fd58a0', 'dfa7473cc1cacaa0f5743b76835830813bb01428')):
        if updated.get(name) != before:
            raise ValueError("R59 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r58_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'e4c1acf9db13db4edc1ab963754a9068627c4741', '9b43545fcce48e490368297016794c45c2762832'), ('research-platform/tests/test_android_integration.py', 'aed4aaf0f3a743a2bf5fe78ed649fd4c564b4119', '819988248b1d002c2fcdd0dde16972e585fd58a0')):
        if updated.get(name) != before:
            raise ValueError("R58 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r56_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'ae6453c6baa74f7071ce9e54362080c5c2a8feec', 'e4c1acf9db13db4edc1ab963754a9068627c4741'), ('research-platform/tests/test_android_integration.py', 'efb7d37c90c6545c54dbc03b05fe9c29a91a17ac', 'aed4aaf0f3a743a2bf5fe78ed649fd4c564b4119')):
        if updated.get(name) != before:
            raise ValueError("R56 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r55_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '7f196b7390bccceafa80d85ac1b1ce9917795897', 'ae6453c6baa74f7071ce9e54362080c5c2a8feec'), ('research-platform/tests/test_android_integration.py', 'd3cb5bf60995c702971915233a89ff2afaa53669', 'efb7d37c90c6545c54dbc03b05fe9c29a91a17ac')):
        if updated.get(name) != before:
            raise ValueError("R55 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r54_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', '5cfe3d8c47365ae16f4025a86b7c7e5634b1cc60', '7f196b7390bccceafa80d85ac1b1ce9917795897'), ('research-platform/tests/test_android_integration.py', '24efae962c170162bca23f919215d69ebaabbc73', 'd3cb5bf60995c702971915233a89ff2afaa53669')):
        if updated.get(name) != before:
            raise ValueError("R54 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r53_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'e687d14147b86eba82f7dc20444e3c09be5a00be', '5cfe3d8c47365ae16f4025a86b7c7e5634b1cc60'), ('research-platform/tests/test_android_integration.py', '357d05468a173af8a6c72ad9e9031f4a5c57ba80', '24efae962c170162bca23f919215d69ebaabbc73')):
        if updated.get(name) != before:
            raise ValueError("R53 transition mismatch: " + name)
        updated[name] = after
    return updated

def apply_r52_transition(expected):
    updated = dict(expected)
    for name, before, after in (('research-platform/backend/app.py', 'e01fe5f3ecc45677e5821da639d89c9b930ed3cb', 'e687d14147b86eba82f7dc20444e3c09be5a00be'), ('research-platform/tests/test_android_integration.py', 'ce523930d9afd1274bf47672cfe2237d9a5782c7', '357d05468a173af8a6c72ad9e9031f4a5c57ba80')):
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

EDITORIAL_REVIEW_TRANSITIONS = (('research-platform/backend/app.py', '7c48168e4f328feac0c2dcd850c491ba40a69c40', '3d1fc69db49b9ebb5b567aa14c735d1b608ffcb6'), ('research-platform/tests/test_android_integration.py', '2c789089f79085e3d9c383bb6256edb2e2ef4a7a', '174a470921802840035f44fe5e6048d71bdf0593'))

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
INTEGRATED_REPORT_TRANSITIONS_20261130 = (('research-platform/backend/app.py', '3d1fc69db49b9ebb5b567aa14c735d1b608ffcb6', '192e04575911f6a1b7467df44768496d89ad3067'), ('research-platform/tests/test_android_integration.py', '174a470921802840035f44fe5e6048d71bdf0593', '795c3133c8e7a76c5d9330a7a86abaccd9bf7032'))

def apply_integrated_report_transition(expected):
    result = dict(expected)
    for path, before, after in INTEGRATED_REPORT_TRANSITIONS_20261130:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Dec 9, 2026: reviewed exact main 25c1fec routes and root release documentation;
# original receipts and all earlier transitions remain unchanged.
FINAL_REPORT_TRANSITIONS_20261209 = (('README.md', 'a56c692aabc442e3d87ae4549ee8ac726a5871af', 'a6802617cf0ecdad024a37fff0196749f6238f7d'), ('STATUS.md', '390bafdcbb28e4f3382f58b947b7f4f602c41397', '9748278c8eb1c67bbabd4a3b84334c3f169dba63'), ('research-platform/backend/app.py', '192e04575911f6a1b7467df44768496d89ad3067', 'bfad7c8f502004d20102253dd0a20893903d8c73'), ('research-platform/tests/test_android_integration.py', '795c3133c8e7a76c5d9330a7a86abaccd9bf7032', 'b3f754edea52fa1a29d0007d0fd5890318776881'), ('research-platform/tests/test_broadcast_proposal_integration.py', '1156abe801178ad320f58f922c851283a2c633ce', '15a6a71bfd569dcbde2733fdebc539887cf2fbf2'), ('research-platform/tests/test_method_analysis.py', '6b07805e3d57331f500726d6f7c099883fdb83f7', '5edddbbf71d5ee02aa8437ade4bc5a0e2b7db9fb'))

def apply_final_report_transition(expected):
    result = dict(expected)
    for path, before, after in FINAL_REPORT_TRANSITIONS_20261209:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Prospective integration of private PR #60; separate from PR #61 receipt.
PREVIEW_REPORT_TRANSITIONS_20261209 = (('research-platform/backend/vercel_runtime.py', '1973507a1b837b2b23d621ab6b6223ec3900d75b', '9fe0de0f79ec2e7f007181698402b0d84f70fde8'), ('research-platform/tests/test_android_integration.py', 'b3f754edea52fa1a29d0007d0fd5890318776881', '868ce073411264504f5cbf61cce9e0036a088f39'))

def apply_preview_report_transition(expected):
    result = dict(expected)
    for path, before, after in PREVIEW_REPORT_TRANSITIONS_20261209:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Prospective customer-first README revision; all prior receipts remain immutable.
CUSTOMER_README_TRANSITIONS_20261209 = (('README.md', 'a6802617cf0ecdad024a37fff0196749f6238f7d', '68a21e947dd63e021ce8b4bd9e719e0bf0073f13'), ('research-platform/tests/test_android_integration.py', '868ce073411264504f5cbf61cce9e0036a088f39', 'b64418bdedfb0c7c01d45c4647dbf006f262852f'))

def apply_customer_readme_transition(expected):
    result = dict(expected)
    for path, before, after in CUSTOMER_README_TRANSITIONS_20261209:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact read-only customer preview route and verification; prior layers remain immutable.
CUSTOMER_WALKTHROUGH_ROUTING_TRANSITIONS_20261209 = (('research-platform/backend/vercel_runtime.py', '9fe0de0f79ec2e7f007181698402b0d84f70fde8', '915440fea2473dc21691bafcebbf37b2501e6173'), ('research-platform/tests/test_android_integration.py', 'b64418bdedfb0c7c01d45c4647dbf006f262852f', 'e6c4286115fea0527136a587d8dbb62c28dfc9d5'))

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
)

def apply_harness_v061_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V061_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.62.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V062_TRANSITIONS_20261224 = (
    ('README.md', '724b0403d6656915714cbb61aaa9ce793ee69a5f', '0b1f84576ab6eaf6ce89f705882001abe6be8776'),
    ('STATUS.md', '706a2e634fd3710d69df391df445ee0556a13dc7', '30bdc42fd65a68c84169618360d0c34a6a37826a'),
    ('research-platform/tests/test_android_integration.py', '7dfd4d099bc5f9420e216c61fd4538e46d8ce7ec', '4bd919558bd18108fc0325d61911ed5d9742c62f'),
)

def apply_harness_v062_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V062_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.63.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V063_TRANSITIONS_20261224 = (
    ('README.md', '0b1f84576ab6eaf6ce89f705882001abe6be8776', '0d905f506a00edb42892e60c7f1bb2641418a649'),
    ('STATUS.md', '30bdc42fd65a68c84169618360d0c34a6a37826a', '0add96dc9890f2a13d0e429501fba02e2e4813cc'),
    ('research-platform/tests/test_android_integration.py', '4bd919558bd18108fc0325d61911ed5d9742c62f', '5e9c285dbe0df3376f15077bf1d36c49a9c3c5d5'),
)

def apply_harness_v063_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V063_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.64.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V064_TRANSITIONS_20261224 = (
    ('README.md', '0d905f506a00edb42892e60c7f1bb2641418a649', '98330e0bf31b516b481c1e22071db11c633b7091'),
    ('STATUS.md', '0add96dc9890f2a13d0e429501fba02e2e4813cc', 'c0cd5806cef6fab8d0699c33e95a4bc5d90023fc'),
    ('research-platform/tests/test_android_integration.py', '5e9c285dbe0df3376f15077bf1d36c49a9c3c5d5', 'efec84c2272a4f4f982dc457b8a727ca40ebc35b'),
)

def apply_harness_v064_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V064_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.65.0 Zebra TechDocs Assistant release transitions; prior layers remain immutable.
HARNESS_V065_TRANSITIONS_20261224 = (
    ('README.md', '98330e0bf31b516b481c1e22071db11c633b7091', '89625f8f6377d6737712e23730e1fe2b31562763'),
    ('STATUS.md', 'c0cd5806cef6fab8d0699c33e95a4bc5d90023fc', '54fef55144d475ca86bb4954f74f070f211dfe8a'),
    ('research-platform/backend/app.py', 'bfad7c8f502004d20102253dd0a20893903d8c73', '8005d7e534c6407a9d3a0eedac0601a1664b8ec6'),
    ('research-platform/tests/test_android_integration.py', 'efec84c2272a4f4f982dc457b8a727ca40ebc35b', 'e04d473c147cf56490d80294664e477280174d2c'),
)

def apply_harness_v065_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V065_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v0.66.0 Zebra TechDocs Assistant & Flagship Report Portal release transitions; prior layers remain immutable.
HARNESS_V066_TRANSITIONS_20261224 = (
    ('README.md', '89625f8f6377d6737712e23730e1fe2b31562763', 'ec6b47bcf0e5ccf646e5c2b3039f300391eea768'),
    ('STATUS.md', '54fef55144d475ca86bb4954f74f070f211dfe8a', '35027e203d10d770b0d7088a1b1bd4119f4c48e5'),
    ('research-platform/backend/app.py', '8005d7e534c6407a9d3a0eedac0601a1664b8ec6', '2b44c6a82836014a549d6e79dc6922487d9d7198'),
    ('research-platform/tests/test_android_integration.py', 'e04d473c147cf56490d80294664e477280174d2c', '40d8216dc1f6fdcbbb8d8bff9a7da82a71c6bb52'),
)

def apply_harness_v066_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V066_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v1.0.0 Zebra TechDocs Assistant & Flagship Report Portal release transitions; prior layers remain immutable.
# Note for ship-v100: append 'browser-harness/docs/CODE-LEDGER-v1.0.0.json' to HARNESS_V100_ADDITIONS_20261224 once gf-accept-v100 writes it.
HARNESS_V100_TRANSITIONS_20261224 = (
    ('README.md', 'ec6b47bcf0e5ccf646e5c2b3039f300391eea768', '671b80ebe1bef90c6471168378cc73b7be5a1bda'),
    ('STATUS.md', '35027e203d10d770b0d7088a1b1bd4119f4c48e5', 'b2f13d186afa4c65848ec1415b2d18f4fe185bba'),
    ('research-platform/backend/app.py', '2b44c6a82836014a549d6e79dc6922487d9d7198', 'd1910e4f4869d6f6bc0b76bf5849429e7f6551d6'),
    ('research-platform/tests/test_android_integration.py', '40d8216dc1f6fdcbbb8d8bff9a7da82a71c6bb52', '4f387613440e7494ba5725314b6c3d77ae59f901'),
)

def apply_harness_v100_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V100_TRANSITIONS_20261224:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v1.0.1 Zebra TechDocs Assistant & 682-thread full-census portal release transitions; prior layers remain immutable.
HARNESS_V101_TRANSITIONS_20261225 = (
    ('README.md', '671b80ebe1bef90c6471168378cc73b7be5a1bda', '4c839ef712871d28fec78d12d1cecc621cd92e80'),
    ('STATUS.md', 'b2f13d186afa4c65848ec1415b2d18f4fe185bba', '61053d375750ad834cf82a5e896fb4a4e377ba9e'),
    ('research-platform/backend/app.py', 'd1910e4f4869d6f6bc0b76bf5849429e7f6551d6', '1baf556ee4a0c66ed9bf81963df4f396796bdad6'),
    ('research-platform/tests/test_android_integration.py', '4f387613440e7494ba5725314b6c3d77ae59f901', 'e5fb77b47b4241bad8a129f0e9e77682e38202c0'),
)

def apply_harness_v101_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V101_TRANSITIONS_20261225:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v1.0.2 Zebra TechDocs Assistant & deduplicated 157/5,149 live-conflict release transitions; prior layers remain immutable.
HARNESS_V102_TRANSITIONS_20261226 = (
    ('README.md', '4c839ef712871d28fec78d12d1cecc621cd92e80', 'e6ff5da54355337d6702fd046b8148327d1d3e45'),
    ('STATUS.md', '61053d375750ad834cf82a5e896fb4a4e377ba9e', '98b65d3fd6e957103788da6c5add2cec63fc5495'),
    ('research-platform/tests/test_android_integration.py', 'e5fb77b47b4241bad8a129f0e9e77682e38202c0', '842e0b6400065b7ff86d867fc46cc1d173004661'),
)

def apply_harness_v102_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V102_TRANSITIONS_20261226:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v1.1.0 Zebra TechDocs Assistant & 14-portal/180-page live audit release transitions; prior layers remain immutable.
HARNESS_V110_TRANSITIONS_20261227 = (
    ('README.md', 'e6ff5da54355337d6702fd046b8148327d1d3e45', '32592c237390bd9824c6db7d1f4fcf574bcec1fa'),
    ('STATUS.md', '98b65d3fd6e957103788da6c5add2cec63fc5495', '6f8b700ba6ff0b37dda3ade152692d778aac8bb6'),
    ('research-platform/tests/test_android_integration.py', '842e0b6400065b7ff86d867fc46cc1d173004661', '4ee226f566799c8a5424c15fd3a8825fc33e3796'),
)

def apply_harness_v110_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V110_TRANSITIONS_20261227:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v1.2.0 Zebra TechDocs Assistant & complete 14-portal/180-page live audit release transitions; prior layers remain immutable.
HARNESS_V120_TRANSITIONS_20261227 = (
    ('README.md', '32592c237390bd9824c6db7d1f4fcf574bcec1fa', '9b96017b29126344ec5bc1fbcc1e623b205d736f'),
    ('STATUS.md', '6f8b700ba6ff0b37dda3ade152692d778aac8bb6', 'e4797ff86d521a604948552051766bb8c29a2fa4'),
    ('research-platform/backend/app.py', '1baf556ee4a0c66ed9bf81963df4f396796bdad6', 'b64bd1f6510b977dd122c4f517c5da516d490419'),
    ('research-platform/tests/test_android_integration.py', '4ee226f566799c8a5424c15fd3a8825fc33e3796', '9bc425e937d4f95fe4eb392e59292bfdd1dad20a'),
)

def apply_harness_v120_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V120_TRANSITIONS_20261227:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v1.2.1 TechDocs & Support Audit Assistant release transitions; prior layers remain immutable.
HARNESS_V121_TRANSITIONS_20261229 = (
    ('README.md', '9b96017b29126344ec5bc1fbcc1e623b205d736f', 'bd56b627333a1639acfa42a5c40b54bd52d73bfe'),
    ('STATUS.md', 'e4797ff86d521a604948552051766bb8c29a2fa4', 'e6d7a3ad92694e610348c38cba18c107c2dd6d58'),
    ('research-platform/tests/test_android_integration.py', '9bc425e937d4f95fe4eb392e59292bfdd1dad20a', 'dcee14812d2810d50b0c619a1d0cf866555b06a6'),
)

def apply_harness_v121_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V121_TRANSITIONS_20261229:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

# Exact v1.2.2 pstack first-click MV3 gesture fix, honest readiness, hub exclusion & unslop release transitions; prior layers remain immutable.
HARNESS_V122_TRANSITIONS_20261229 = (
    ('README.md', 'bd56b627333a1639acfa42a5c40b54bd52d73bfe', '2c74e0e5929ba5f4d8c37e168d00b9b309656ec5'),
    ('STATUS.md', 'e6d7a3ad92694e610348c38cba18c107c2dd6d58', '022b0e724f08204e8d8ba4c1a50b83e2c8138c19'),
    ('research-platform/tests/test_android_integration.py', 'dcee14812d2810d50b0c619a1d0cf866555b06a6', '2db72876c18ca52ecb9bdd30da504e1d7d08e7fe'),
)

def apply_harness_v122_transition(expected):
    result = dict(expected)
    for path, before, after in HARNESS_V122_TRANSITIONS_20261229:
        if result.get(path) != before:
            raise ValueError('Transition after mismatch: ' + path)
        result[path] = after
    return result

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
        self.tags, self.ids, self.links = [], [], []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        if tag == 'a':
            self.links.append(attrs.get('href', ''))


@contextmanager
def forbid_file_access(forbidden):
    """Observe path and descriptor-relative reads without real external I/O.

    Capturing descriptors from os.open covers the production asset reader without
    relying on /proc, realpath, or filesystem access outside the test fixtures.
    """
    real_open, real_io_open = builtins.open, io.open
    real_os_open, real_stat, real_lstat = os.open, os.stat, os.lstat
    descriptors = {}

    def inspect(path, dir_fd=None):
        if isinstance(path, int):
            return None
        path = Path(os.fsdecode(path))
        if not path.is_absolute():
            path = descriptors.get(dir_fd, Path.cwd()) / path
        if forbidden(path):
            raise AssertionError('Forbidden file access: ' + str(path))
        return path

    def opened(path, *args, **kwargs):
        inspect(path)
        return real_open(path, *args, **kwargs)

    def io_opened(path, *args, **kwargs):
        inspect(path)
        return real_io_open(path, *args, **kwargs)

    def os_opened(path, *args, **kwargs):
        checked = inspect(path, kwargs.get('dir_fd'))
        fd = real_os_open(path, *args, **kwargs)
        if checked is not None:
            descriptors[fd] = checked
        return fd

    def stated(path, *args, **kwargs):
        inspect(path, kwargs.get('dir_fd'))
        return real_stat(path, *args, **kwargs)

    def lstated(path, *args, **kwargs):
        inspect(path, kwargs.get('dir_fd'))
        return real_lstat(path, *args, **kwargs)

    with patch('builtins.open', side_effect=opened), patch('io.open', side_effect=io_opened), \
            patch('os.open', side_effect=os_opened), patch('os.stat', side_effect=stated), \
            patch('os.lstat', side_effect=lstated):
        yield


class DeviceReadinessTests(unittest.TestCase):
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

    def invalid(self, mutate, questions=False):
        data = copy.deepcopy(self.questions if questions else self.data)
        mutate(data)
        with self.assertRaises(ValueError):
            (builder.validate_questions if questions else builder.validate_evidence)(data)

    def output_state(self, root):
        return {name: ((root / OUTPUT / name).read_bytes(),
                       (root / OUTPUT / name).stat().st_mtime_ns)
                for name in NAMES if (root / OUTPUT / name).is_file()}

    def cli(self, root, *flags):
        return subprocess.run(
            [sys.executable, *(['-O'] if sys.flags.optimize else []), '-B', str(SCRIPT),
             '--root', str(root), *flags], capture_output=True, timeout=10)

    def test_independent_exact_input_pins_and_projection(self):
        self.assertEqual(digest(self.raw), EVIDENCE_SHA)
        self.assertEqual(digest(self.question_raw), QUESTIONS_SHA)
        self.assertEqual(builder.INPUT_SHA256, EVIDENCE_SHA)
        self.assertEqual(builder.QUESTION_SHA256, QUESTIONS_SHA)
        builder.validate_evidence(self.data)
        builder.validate_questions(self.questions)
        self.assertEqual(self.data['question_input_sha256'], QUESTIONS_SHA)
        self.assertEqual(self.data['counts'], {
            'new_editorial_cases': 2, 'official_references': 6,
            'new_verified_answers': 0, 'device_runs': 0, 'new_model_evaluations': 0})
        self.assertEqual(tuple(r['record_id'] for r in self.data['records']), IDS)
        self.assertEqual(tuple(r['slug'] for r in self.data['records']), SLUGS)
        self.assertEqual(self.questions['data_role'], 'QUESTION_ONLY_EXAMINED_NOT_HELD_OUT')
        self.assertEqual(set(self.questions), {'schema_version', 'collection_id', 'data_role', 'cases'})
        for question, record in zip(self.questions['cases'], self.data['records']):
            expected = {key: record[key] for key in
                        ('record_id', 'question', 'reported_context', 'context_basis')}
            expected['source_url'] = record['provenance']['source_url']
            self.assertEqual(question, expected)
            self.assertEqual(set(question), set(expected))
            self.assertTrue(record['reported_context'])
        unknown = {item['label']: item['value'] for item in self.questions['cases'][1]['reported_context']
                   if item['basis'] == 'NOT_ESTABLISHED_BY_ORIGINAL_QUESTION'}
        self.assertEqual(unknown, dict.fromkeys(
            ('Actual MX version', 'Actual OSx version', 'Exact OS build and patch', 'Installed StageNow client version', 'How MX readiness was measured'),
            'UNKNOWN'))

    def test_deterministic_outputs_and_read_only_check(self):
        self.assertEqual(set(builder.build(ROOT, check=True)), set(NAMES))
        self.assertEqual(set(builder.build(ROOT, check=True, questions_only=True)), {NAMES[2]})
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            self.assertEqual(set(builder.build(root)), set(NAMES))
            first = {name: (root / OUTPUT / name).read_bytes() for name in NAMES}
            builder.build(root)
            self.assertEqual(first, {name: (root / OUTPUT / name).read_bytes() for name in NAMES})
            previous = self.output_state(root)
            builder.build(root, check=True)
            self.assertEqual(previous, self.output_state(root))
            for name, raw in first.items():
                self.assertEqual(raw, (ROOT / OUTPUT / name).read_bytes(), name)
                self.assertTrue(raw.endswith(b'\n'), name)
                self.assertLessEqual(len(raw), LIMIT, name)
                raw.decode('utf-8')
            self.assertEqual(first[NAMES[1]], self.raw)
            self.assertEqual(first[NAMES[2]], self.question_raw)

    def test_questions_only_does_not_stat_read_or_render_full_evidence(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root, questions_only=True)
            self.assertFalse((root / INPUT).exists())
            out = root / OUTPUT
            out.mkdir(parents=True)
            for name in NAMES[:2]:
                (out / name).write_bytes(b'UNTOUCHED full-record output')
            previous = self.output_state(root)
            forbidden_names = {INPUT.name, NAMES[0]}
            with forbid_file_access(lambda path: path.name in forbidden_names), \
                    patch.object(builder, 'render', side_effect=AssertionError('Full evidence rendered')):
                self.assertEqual(set(builder.build(root, questions_only=True)), {NAMES[2]})
                self.assertEqual(set(builder.build(root, check=True, questions_only=True)), {NAMES[2]})
            after = self.output_state(root)
            self.assertEqual({name: after[name] for name in NAMES[:2]}, previous)
            self.assertEqual(after[NAMES[2]][0], self.question_raw)

    def test_cli_modes_and_stale_checks_preserve_outputs(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root, questions_only=True)
            for flags in (('--questions-only',), ('--questions-only', '--check')):
                result = self.cli(root, *flags)
                self.assertEqual(result.returncode, 0, result.stderr.decode())
            self.assertEqual({p.name for p in (root / OUTPUT).iterdir()}, {NAMES[2]})
            self.copy_inputs(root)
            for flags in ((), ('--check',)):
                result = self.cli(root, *flags)
                self.assertEqual(result.returncode, 0, result.stderr.decode())
            for name in NAMES:
                path = root / OUTPUT / name
                original = path.read_bytes()
                path.write_bytes(original + b'STALE')
                before = self.output_state(root)
                with self.assertRaises(ValueError):
                    builder.build(root, check=True)
                self.assertEqual(before, self.output_state(root))
                result = self.cli(root, '--check')
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(before, self.output_state(root))
                path.unlink()
                with self.assertRaises(ValueError):
                    builder.build(root, check=True)
                self.assertFalse(path.exists())
                path.write_bytes(original)

    def test_clean_root_check_and_invalid_input_never_create_output_directories(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            before = sorted(str(path.relative_to(root)) for path in root.rglob('*'))
            for questions_only in (False, True):
                with self.subTest(questions_only=questions_only), self.assertRaises(ValueError):
                    builder.build(root, check=True, questions_only=questions_only)
                self.assertFalse((root / OUTPUT).exists())
                self.assertEqual(before, sorted(str(path.relative_to(root)) for path in root.rglob('*')))
            (root / INPUT).write_bytes(b'{}')
            with self.assertRaises(ValueError):
                builder.build(root)
            self.assertFalse((root / OUTPUT).exists())
            self.assertEqual(before, sorted(str(path.relative_to(root)) for path in root.rglob('*')))

    def test_every_nested_object_is_closed_and_every_required_key_is_required(self):
        for questions, original in ((False, self.data), (True, self.questions)):
            for path, value in nodes(original):
                if not isinstance(value, dict):
                    continue
                with self.subTest(questions=questions, path=path, change='extra'):
                    self.invalid(lambda data: at(data, path).update(unreviewed_private_field='NO'), questions)
                for key in value:
                    with self.subTest(questions=questions, path=path, missing=key):
                        self.invalid(lambda data: at(data, path).pop(key), questions)

    def test_pinned_text_types_order_and_cardinality_cannot_drift(self):
        for questions, original in ((False, self.data), (True, self.questions)):
            for path, value in nodes(original):
                if not path:
                    continue
                if isinstance(value, str):
                    replacements = (value + ' UNREVIEWED', '', None)
                elif type(value) is int:
                    replacements = (True, float(value), -1, None)
                elif isinstance(value, list):
                    replacements = (None, [], value + value[:1])
                    if len(value) > 1:
                        replacements += (list(reversed(value)),)
                else:
                    continue
                for replacement in replacements:
                    with self.subTest(questions=questions, path=path, replacement=type(replacement).__name__):
                        self.invalid(lambda data: at(data, path[:-1]).__setitem__(path[-1], replacement), questions)

    def test_unsupported_status_promotions_and_answer_leakage_are_rejected(self):
        for index, record in enumerate(self.data['records']):
            for key, value in record['status'].items():
                if isinstance(value, bool):
                    self.assertIs(value, False)
                else:
                    self.assertIn(value, ('NOT_RUN', 'NOT_APPLIED', 'NOT_ADMITTED', 'NONE'))
                for replacement in ((True, 0, None) if isinstance(value, bool) else ('PASS', 'VERIFIED', None)):
                    with self.subTest(index=index, key=key, replacement=replacement):
                        self.invalid(lambda data: data['records'][index]['status'].__setitem__(key, replacement))
            for checkpoint in record['checkpoints']:
                self.assertEqual(checkpoint['execution'], 'NOT_RUN')
            for field in ('answer', 'reply', 'proposal', 'sources', 'status', 'checkpoints'):
                self.invalid(lambda data: data['cases'][index].update({field: 'not permitted'}), True)
        for mutation in (
                lambda data: data.update(data_role='HELD_OUT'),
                lambda data: data['cases'][0].update(question=self.data['records'][0]['proposal']['paragraphs'][0]),
                lambda data: data['cases'][1]['reported_context'][5].update(value='TC52')):
            self.invalid(mutation, True)

    def test_exact_sources_receipts_and_local_cross_reference_joins(self):
        all_urls = []
        for index, record in enumerate(self.data['records']):
            provenance = record['provenance']
            self.assertEqual(provenance['archive_commit'], '0e3372ca06aa23b511c6e10e32cd0ec73b885b00')
            self.assertEqual(provenance['archive_retrieval'], ('GITHUB_CONNECTOR_SUCCESS_BASE64_DECODED_AND_GIT_BLOB_VERIFIED', 'PINNED_GITHUB_CAPTURE_REUSED_AND_BYTE_VERIFIED')[index])
            self.assertEqual(provenance['live_forum_status'], 'HTTP_403_CURRENT_CONTENT_UNVERIFIED')
            self.assertEqual(provenance['container'], 'div.forum-topic__body')
            sources = {source['id']: source for source in record['sources']}
            self.assertEqual(len(sources), (4, 2)[index])
            sections = set()
            for source in sources.values():
                all_urls.append(source['url'])
                parsed = urlsplit(source['url'])
                self.assertEqual(parsed.scheme, 'https')
                self.assertIn(parsed.hostname, ('techdocs.zebra.com', 'developer.android.com'))
                self.assertFalse(parsed.query or parsed.fragment or parsed.username or parsed.password)
                self.assertIs(type(source['http_status']), int)
                self.assertEqual(source['http_status'], 200)
                self.assertIs(type(source['capture_bytes']), int)
                self.assertGreater(source['capture_bytes'], 0)
                self.assertLessEqual(source['capture_bytes'], 8 * 1024 * 1024)
                self.assertRegex(source['capture_sha256'], r'^[0-9a-f]{64}$')
                timestamp = datetime.fromisoformat(source['retrieved_at_utc'].replace('Z', '+00:00'))
                self.assertEqual(timestamp.utcoffset(), timedelta(0))
                for section in source['section_urls']:
                    self.assertTrue(section.startswith(source['url'] + '#'))
                    self.assertTrue(urlsplit(section).fragment)
                    self.assertNotIn(section, sections)
                    sections.add(section)
            for before in record['before']:
                self.assertEqual(set(before), {'source_id', 'section_url', 'annotation'})
                self.assertIn(before['section_url'], sources[before['source_id']]['section_urls'])
            proposal = record['proposal']
            self.assertIn(proposal['target_section_url'], sources[proposal['target_source_id']]['section_urls'])
            for link in proposal['cross_links']:
                self.assertIn(link['url'], sections)
        self.assertEqual(len(all_urls), 6)
        self.assertEqual(len(set(all_urls)), 6)
        encoded_method = self.data['records'][0]['sources'][2]['section_urls'][0]
        self.assertIn('%20', encoded_method)
        self.assertNotIn(' ', encoded_method)
        for mutation in (
                lambda d: d['records'][0]['before'][0].update(source_id='STAGENOW50-CLIENT'),
                lambda d: d['records'][0]['before'][0].update(section_url=d['records'][1]['before'][0]['section_url']),
                lambda d: d['records'][1]['proposal'].update(target_source_id='OEMINFO-CONSUME'),
                lambda d: d['records'][0]['proposal']['cross_links'][0].update(url=encoded_method.replace('%20', ' ')),
                lambda d: d['records'][0]['sources'][0]['section_urls'].append('https://example.org/#unreviewed'),
                lambda d: d.update(question_input_sha256='0' * 64)):
            self.invalid(mutation)

    def test_unsafe_urls_and_fragment_drift_rejected(self):
        original_url = self.data['records'][0]['sources'][0]['url']
        for url in ('javascript:alert(1)', 'data:text/html,evil', '//techdocs.zebra.com/',
                    original_url.replace('https:', 'http:'), original_url + '?token=private',
                    original_url.replace('https://', 'https://user:password@'),
                    original_url.replace('techdocs.zebra.com', 'techdocs.zebra.com.evil.example')):
            with self.subTest(url=url):
                self.invalid(lambda data: data['records'][0]['sources'][0].update(url=url))
                self.invalid(lambda data: data['records'][0]['proposal']['cross_links'][0].update(url=url))
                data = copy.deepcopy(self.data)
                data['records'][0]['proposal']['cross_links'][0]['url'] = url
                with self.assertRaises(ValueError):
                    builder.render(data)

    def test_duplicate_keys_nonfinite_and_malformed_json_rejected_by_build(self):
        # Re-pin only raw bytes here to test parsing rather than merely the raw
        # digest. Exact semantic content pins and all production constants remain.
        for relative, original, constant in ((INPUT, self.raw, 'INPUT_SHA256'),
                                            (QUESTIONS, self.question_raw, 'QUESTION_SHA256')):
            duplicate = original.replace(b'{', b'{"schema_version": 1,', 1)
            nested_duplicate = original.replace(b'"record_id":', b'"record_id": "' + IDS[0].encode() + b'", "record_id":', 1)
            malformed = [duplicate, nested_duplicate, b'[]', b'null', b'{', b'\xff']
            malformed += [original.replace(b'"schema_version": 1', b'"schema_version": ' + value, 1)
                          for value in (b'NaN', b'Infinity', b'-Infinity')]
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root)
                builder.build(root)
                for raw in malformed:
                    with self.subTest(input=relative.name, raw=raw[:24]):
                        (root / relative).write_bytes(raw)
                        before = self.output_state(root)
                        with patch.object(builder, constant, digest(raw)), self.assertRaises(ValueError):
                            builder.build(root, questions_only=relative == QUESTIONS)
                        self.assertEqual(before, self.output_state(root))

    def test_bad_inputs_and_raw_digest_drift_preserve_existing_outputs(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            builder.build(root)
            for relative, original in ((INPUT, self.raw), (QUESTIONS, self.question_raw)):
                for raw in (original + b' ', b'{}', b'x' * (LIMIT + 1)):
                    with self.subTest(input=relative.name, size=len(raw)):
                        (root / relative).write_bytes(raw)
                        before = self.output_state(root)
                        for check in (False, True):
                            with self.assertRaises(ValueError):
                                builder.build(root, check=check)
                        self.assertEqual(before, self.output_state(root))
                (root / relative).unlink()
                with self.assertRaises(ValueError):
                    builder.build(root)
                (root / relative).write_bytes(original)

    def test_utf16_utf32_bom_and_invalid_utf8_rejected_even_if_raw_repinned(self):
        for relative, original, constant in ((INPUT, self.raw, 'INPUT_SHA256'),
                                            (QUESTIONS, self.question_raw, 'QUESTION_SHA256')):
            variants = [original.decode().encode(codec) for codec in
                        ('utf-16', 'utf-16-le', 'utf-16-be', 'utf-32', 'utf-32-le', 'utf-32-be')]
            variants += [b'\xef\xbb\xbf' + original, original.replace(b'question', b'\xffquestion', 1)]
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root)
                builder.build(root)
                previous = self.output_state(root)
                for raw in variants:
                    with self.subTest(input=relative.name, prefix=raw[:12]):
                        (root / relative).write_bytes(raw)
                        with patch.object(builder, constant, digest(raw)), self.assertRaises(ValueError):
                            builder.build(root, questions_only=relative == QUESTIONS)
                        self.assertEqual(previous, self.output_state(root))

    def test_raw_repin_cannot_override_canonical_closure_at_any_leaf(self):
        for relative, original, constant in ((INPUT, self.data, 'INPUT_SHA256'),
                                            (QUESTIONS, self.questions, 'QUESTION_SHA256')):
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                self.copy_inputs(root)
                builder.build(root)
                previous = self.output_state(root)
                for path, value in nodes(original):
                    if not path or isinstance(value, (dict, list)):
                        continue
                    data = copy.deepcopy(original)
                    at(data, path[:-1])[path[-1]] = 'UNREVIEWED'
                    raw = json.dumps(data, ensure_ascii=False).encode() + b'\n'
                    (root / relative).write_bytes(raw)
                    with self.subTest(input=relative.name, path=path), \
                            patch.object(builder, constant, digest(raw)), self.assertRaises(ValueError):
                        builder.build(root, questions_only=relative == QUESTIONS)
                    self.assertEqual(previous, self.output_state(root))

    def test_helper_import_has_no_evidence_access_and_does_not_mutate_helper_globals(self):
        forbidden = {'documentation-proposals', 'mobile-evidence', 'data', 'captures'}
        with forbid_file_access(lambda path: bool(forbidden & set(path.parts))), no_database_or_network():
            imported_spec = importlib.util.spec_from_file_location('fresh_device_readiness_builder', SCRIPT)
            imported = importlib.util.module_from_spec(imported_spec)
            imported_spec.loader.exec_module(imported)
        self.assertEqual(imported._HELPER_PATH, SCRIPT.with_name('build_android_integration.py'))
        self.assertEqual(imported._helpers.COLLECTION, 'android-integration-20261111')
        self.assertEqual(imported._helpers.INPUT_SHA256,
                         'cbea96344b50bffaa7c545ddf79141477427180e6717bbf8b50e22380c6f1701')
        self.assertEqual(imported._helpers.QUESTION_SHA256,
                         'd9db864d6513850e0b5eae83c4d9b7c6c09ac7d647e81bc4c6b8ff23fc29a1a2')
        self.assertEqual(imported._helpers.LIMIT, LIMIT)
        self.assertNotEqual(imported.COLLECTION, imported._helpers.COLLECTION)

    def test_question_projection_is_read_first_and_cross_file_equality_is_independent(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            calls = []
            original = builder.read_pinned

            def observed(root, path, expected, validator):
                calls.append(path)
                return original(root, path, expected, validator)

            with patch.object(builder, 'read_pinned', side_effect=observed):
                builder.build(root)
            self.assertEqual(calls, [QUESTIONS, INPUT])
            previous = self.output_state(root)

            def mismatched(root, path, expected, validator):
                raw, data = original(root, path, expected, validator)
                if path == QUESTIONS:
                    data['cases'][0]['question'] = 'DIFFERENT'
                return raw, data

            with patch.object(builder, 'read_pinned', side_effect=mismatched), self.assertRaises(ValueError):
                builder.build(root)
            self.assertEqual(previous, self.output_state(root))

    def test_generated_output_bound_and_all_destinations_before_any_replace(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            builder.build(root)
            previous = self.output_state(root)
            for invalid in ('x' * LIMIT + '\n', 'missing final newline', '\ud800\n'):
                with patch.object(builder, 'render', return_value=invalid), self.assertRaises(ValueError):
                    builder.build(root)
                self.assertEqual(previous, self.output_state(root))
            # Generation order is questions, evidence, then HTML. A bad final
            # destination must not replace either earlier existing file.
            last = root / OUTPUT / NAMES[0]
            last.unlink()
            last.mkdir()
            previous = self.output_state(root)
            with patch.object(builder.os, 'replace', side_effect=AssertionError('Premature replace')), \
                    self.assertRaises(ValueError):
                builder.build(root)
            self.assertEqual(previous, self.output_state(root))

    def test_atomic_replace_cleanup_and_independent_readback(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            builder.build(root)
            previous = self.output_state(root)
            with patch.object(builder.os, 'replace', side_effect=OSError('Fixture replace failure')), \
                    self.assertRaises(ValueError):
                builder.build(root)
            self.assertEqual(previous, self.output_state(root))
            self.assertEqual({p.name for p in (root / OUTPUT).iterdir()}, set(NAMES))
            original = builder.read_at
            reads = []

            def corrupted_readback(fd, name):
                raw = original(fd, name)
                reads.append(name)
                if name == NAMES[2] and reads.count(name) == 3:
                    return b'INDEPENDENT READBACK MISMATCH\n'
                return raw

            # Question input, preflight output, independent post-replace read.
            with patch.object(builder, 'read_at', side_effect=corrupted_readback), \
                    self.assertRaisesRegex(ValueError, 'readback'):
                builder.build(root)
            self.assertEqual(reads.count(NAMES[2]), 3)
            self.assertEqual({p.name for p in (root / OUTPUT).iterdir()}, set(NAMES))

    def test_all_original_prose_visible_with_two_articles_twelve_sections_and_literal_anchors(self):
        rendered = builder.render(self.data)
        parsed = Elements(rendered)
        self.assertEqual(sum(tag == 'article' for tag, _ in parsed.tags), 2)
        sections = [attrs for tag, attrs in parsed.tags
                    if tag == 'section' and attrs.get('class') == 'case-section']
        self.assertEqual(len(sections), 12)
        for section in sections:
            self.assertEqual(section['aria-labelledby'], 'heading-' + section['id'])
            self.assertIn(section['aria-labelledby'], parsed.ids)
        anchors = []
        for record in self.data['records']:
            prose = [record['question'], record['context_basis'], record['provenance']['reply_boundary']]
            prose += [v for entry in record['reported_context'] for v in entry.values()]
            prose += [entry['annotation'] for entry in record['before']]
            prose += record['proposal']['paragraphs']
            prose += [record['proposal'][key] for key in ('title', 'placement', 'basis', 'change_boundary')]
            prose += record['limits'] + record['maintainer_questions']
            prose += [v for entry in record['checkpoints'] for v in entry.values()]
            prose += [entry['version_scope'] for entry in record['sources']]
            for value in prose:
                self.assertIn(html.escape(value, quote=True), rendered)
            anchors += [url for source in record['sources'] for url in source['section_urls']]
        self.assertEqual(len(anchors), 16)
        self.assertEqual(len(set(anchors)), 16)
        self.assertTrue(set(anchors) <= set(parsed.links))
        self.assertEqual(builder.ALLOWED_URLS, {url for url in parsed.links if url.startswith('https://')})
        self.assertNotIn('version-matched', rendered)
        self.assertIn('Installed component versions remain unresolved.', rendered)
        self.assertIn('not the reported installed StageNow or MX version', rendered)
        self.assertIn('not an inventory of installed software', rendered)
        for token in ('captures/', '/tmp/', 'file://', 'localhost', 'transfer-file', 'customer.xlsx'):
            self.assertNotIn(token, rendered)
        question_keys = {key for path, value in nodes(self.questions)
                         if isinstance(value, dict) for key in value}
        self.assertFalse(question_keys & {'proposal', 'sources', 'status', 'reply_boundary', 'answer', 'rubric', 'checkpoints'})

    def test_symlink_root_ancestors_inputs_and_outputs_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / 'real'
            root.mkdir()
            self.copy_inputs(root)
            builder.build(root)
            alias = base / 'alias'
            alias.symlink_to(root, target_is_directory=True)
            for candidate in (alias, alias / 'missing-child'):
                with self.assertRaises(ValueError):
                    builder.build(candidate)
            for relative in (INPUT, QUESTIONS, *(OUTPUT / name for name in NAMES)):
                target = root / relative
                raw = target.read_bytes()
                external = base / 'external-fixture'
                external.write_bytes(raw)
                target.unlink()
                target.symlink_to(external)
                with self.subTest(path=str(relative)), self.assertRaises(ValueError):
                    builder.build(root)
                self.assertEqual(external.read_bytes(), raw)
                target.unlink()
                target.write_bytes(raw)
            for relative in (INPUT.parent, OUTPUT):
                directory = root / relative
                moved = base / ('moved-' + directory.name)
                directory.rename(moved)
                directory.symlink_to(moved, target_is_directory=True)
                with self.subTest(parent=str(relative)), self.assertRaises(ValueError):
                    builder.build(root)
                directory.unlink()
                moved.rename(directory)

    def test_hardlinked_inputs_and_output_targets_are_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / 'root'
            root.mkdir()
            self.copy_inputs(root)
            builder.build(root)
            for relative in (INPUT, QUESTIONS, *(OUTPUT / name for name in NAMES)):
                target = root / relative
                raw = target.read_bytes()
                external = base / 'hardlink-fixture'
                os.link(target, external)
                with self.subTest(path=str(relative)), self.assertRaises(ValueError):
                    builder.build(root)
                self.assertEqual(target.read_bytes(), raw)
                self.assertEqual(external.read_bytes(), raw)
                external.unlink()

    def test_traversal_root_is_rejected_without_outside_writes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            (root / 'child').mkdir()
            with self.assertRaises(ValueError):
                builder.build(root / 'child' / '..')
            self.assertFalse((root / OUTPUT).exists())

    def test_nonregular_inputs_and_all_output_paths_checked_before_writing(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            builder.build(root)
            for relative in (INPUT, QUESTIONS, *(OUTPUT / name for name in NAMES)):
                target = root / relative
                raw = target.read_bytes()
                target.unlink()
                target.mkdir()
                before = self.output_state(root)
                with self.subTest(path=str(relative)), self.assertRaises(ValueError):
                    builder.build(root)
                self.assertEqual(before, self.output_state(root))
                target.rmdir()
                target.write_bytes(raw)

    @unittest.skipUnless(hasattr(os, 'mkfifo'), 'POSIX FIFO fixture unavailable')
    def test_fifo_inputs_and_outputs_fail_without_blocking(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            builder.build(root)
            for relative in (INPUT, QUESTIONS, *(OUTPUT / name for name in NAMES)):
                target = root / relative
                raw = target.read_bytes()
                target.unlink()
                os.mkfifo(target)
                with self.subTest(path=str(relative)):
                    result = self.cli(root)
                    self.assertNotEqual(result.returncode, 0)
                target.unlink()
                target.write_bytes(raw)

    def test_oversized_existing_output_fails_check_without_rewriting(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.copy_inputs(root)
            builder.build(root)
            for name in NAMES:
                target = root / OUTPUT / name
                original = target.read_bytes()
                target.write_bytes(b'x' * (LIMIT + 1))
                before = self.output_state(root)
                with self.subTest(name=name), self.assertRaises(ValueError):
                    builder.build(root, check=True)
                self.assertEqual(before, self.output_state(root))
                target.write_bytes(original)

    def test_render_escapes_source_derived_text_in_multiple_contexts(self):
        paths = [('title',), ('records', 0, 'title'), ('records', 0, 'question'),
                 ('records', 0, 'reported_context', 0, 'value'),
                 ('records', 0, 'before', 0, 'annotation'),
                 ('records', 0, 'proposal', 'paragraphs', 0),
                 ('records', 0, 'proposal', 'cross_links', 0, 'label'),
                 ('records', 0, 'checkpoints', 0, 'next_check'),
                 ('records', 0, 'sources', 0, 'title'), ('records', 0, 'limits', 0)]
        for index, path in enumerate(paths):
            data = copy.deepcopy(self.data)
            attack = '<img src=x onerror="attack(' + str(index) + ')">&\' </script>'
            at(data, path[:-1])[path[-1]] = attack
            with self.subTest(path=path):
                rendered = builder.render(data)
                self.assertNotIn(attack, rendered)
                self.assertIn(html.escape(attack, quote=True), rendered)
                self.assertFalse(any(tag in ('script', 'img') for tag, _ in Elements(rendered).tags))

    def test_semantic_html_exact_anchors_links_and_public_boundaries(self):
        rendered = builder.render(self.data)
        parsed = Elements(rendered)
        self.assertEqual(len(parsed.ids), len(set(parsed.ids)))
        self.assertTrue(any(tag == 'html' and attrs.get('lang') for tag, attrs in parsed.tags))
        self.assertTrue(any(tag == 'meta' and attrs.get('name') == 'viewport' for tag, attrs in parsed.tags))
        self.assertTrue(any(tag == 'a' and 'skip' in attrs.get('class', '') for tag, attrs in parsed.tags))
        self.assertTrue(any(tag == 'main' for tag, _ in parsed.tags))
        self.assertTrue(any(tag == 'h1' for tag, _ in parsed.tags))
        self.assertTrue(any(tag == 'nav' for tag, _ in parsed.tags))
        required_ids = {slug + suffix for slug in SLUGS for suffix in
                        ('', '-reported', '-before', '-after', '-checks', '-limits', '-sources')}
        self.assertTrue(required_ids <= set(parsed.ids))
        for anchor in required_ids:
            self.assertIn('#' + anchor, parsed.links)
        allowed_urls = set()
        for record in self.data['records']:
            allowed_urls.update(record['provenance'][key] for key in ('source_url', 'archive_url'))
            for source in record['sources']:
                allowed_urls.add(source['url'])
                allowed_urls.update(source['section_urls'])
            self.assertIn(record['proposal']['target_section_url'], parsed.links)
            for link in record['proposal']['cross_links']:
                self.assertIn(link['url'], parsed.links)
        for href in parsed.links:
            if href.startswith('#'):
                self.assertIn(href[1:], parsed.ids)
            elif href.startswith('https://'):
                self.assertIn(href, allowed_urls)
            else:
                self.assertTrue(href.startswith('/') and not href.startswith('//'), href)
        stylesheets = [attrs.get('href') for tag, attrs in parsed.tags
                       if tag == 'link' and attrs.get('rel') == 'stylesheet']
        self.assertEqual(stylesheets, ['/mobile-evidence/style.css'])
        for tag, attrs in parsed.tags:
            self.assertNotIn(tag, ('script', 'iframe', 'form', 'object', 'embed'))
            self.assertFalse(any(key.lower().startswith('on') or key == 'style' for key in attrs))
            if 'src' in attrs:
                self.assertTrue(attrs['src'].startswith('/') and not attrs['src'].startswith('//'))
        for token in ('NOT_RUN', 'NOT_APPLIED', 'NOT_ADMITTED', '9.0.1.894', '5.0', '10.4', 'build_serial', 'wifi_mac', '403'):
            self.assertIn(token, rendered)
        for token in ('/workspace/', 'raw-captures/', 'private-captures/', 'SOURCE_REVIEW_INPUTS',
                      'ARCHITECTURE_READINESS', 'screening_row_sha256', 'PRIVATE_DEVELOPMENT'):
            self.assertNotIn(token, rendered)

    def test_all_frozen_baseline_blobs_except_two_permitted_files_unchanged(self):
        self.assertEqual(len(FROZEN_BASELINE_BLOBS), 339)
        for relative, expected in preservation_expectations_20261111(TRANSITIONS_20261111).items():
            with self.subTest(path=relative):
                raw = (ROOT / relative).read_bytes()
                actual = hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()
                self.assertEqual(actual, expected)

    def test_old_catalog_counts_and_dated_planning_snapshot_unchanged(self):
        seed = json.loads((ROOT / 'research-platform/data/seed.json').read_bytes())
        # Five seed cases plus two unchanged public adapters make seven API cases.
        self.assertEqual(len(seed['cases']), 5)
        snapshot = json.loads((ROOT / 'research-platform/frontend/batch-review/data.json').read_bytes())
        self.assertEqual(len(snapshot['batches']), 143)
        self.assertEqual(snapshot['totals']['records'], 2854)
        self.assertEqual(snapshot['totals']['public_proposals'], 9)
        self.assertEqual(snapshot['totals']['preliminary_artifacts'], 50)
        self.assertEqual(snapshot['totals']['integrated_preliminary'], 34)
        self.assertEqual(snapshot['totals']['standalone_preliminary'], 16)
        previous_ids = set()
        for relative in ('research-platform/documentation-proposals/proposals.json',
                         'research-platform/documentation-proposals/additional-cases.json'):
            previous = json.loads((ROOT / relative).read_bytes())
            for case in previous['cases']:
                previous_ids.add(case.get('record_id', case.get('id')))
        for relative in ('research-platform/frontend/mobile-evidence/enterprise-browser-listener.json',
                         'research-platform/frontend/mobile-evidence/research-cases.json',
                         'research-platform/documentation-proposals/android-integration.json'):
            previous_ids.update(value for _, value in nodes(json.loads((ROOT / relative).read_bytes()))
                                if isinstance(value, str) and value.startswith('ZF-'))
        self.assertEqual(len(previous_ids), 11)
        self.assertTrue(set(IDS).isdisjoint(previous_ids))

    def test_production_get_routes_headers_and_home_navigation_without_private_reads(self):
        for route in ROUTES:
            self.assertEqual(mobile_evidence.REPORT_FILES.count(route), 1)
        private_names = {'documentation-proposals', 'raw-captures', 'private-captures',
                         'staged-public', 'source-evidence', 'private-inputs'}
        with no_database_or_network(), forbid_file_access(lambda path: bool(private_names & set(path.parts))), \
                TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            self.assertEqual(client.get('/api/health').json(),
                             {'status': 'ok', 'mode': 'PUBLIC_READ_ONLY', 'persistentStorage': False})
            self.assertEqual(client.get('/case-review/').text.count('href="' + ROUTE + '"'), 1)
            for route, name, media in ROUTES:
                response = client.get(route)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.content, (ROOT / OUTPUT / name).read_bytes())
                self.assertTrue(response.headers['content-type'].startswith(media))
                for key, value in SECURITY_HEADERS.items():
                    self.assertEqual(response.headers[key], value)
                for method in ('HEAD', 'OPTIONS', 'TRACE', 'CONNECT', 'POST', 'PUT', 'PATCH', 'DELETE'):
                    self.assertEqual(client.request(method, route).status_code, 404)
            self.assertEqual(len(client.get('/api/cases').json()['cases']), 7)
            for record_id in IDS:
                self.assertEqual(client.get('/api/cases/' + record_id).status_code, 404)
            self.assertEqual(client.post('/api/analyses', json={}).status_code, 403)

    def test_customer_walkthrough_preview_matches_public_reader_and_never_uses_database(self):
        branch = 'dev/customer-no-install-walkthrough-20261209'
        with no_database_or_network(), TestClient(vercel_runtime.create_vercel_app(
                values(branch=branch, environment='preview'))) as client:
            self.assertEqual(client.get('/api/health').json(),
                             {'status': 'ok', 'mode': 'PUBLIC_READ_ONLY', 'persistentStorage': False})
            response = client.get('/')
            self.assertEqual(response.status_code, 200)
            self.assertIn('not fifty threads.', response.text)
            self.assertIn('>pattern<', response.text)
            self.assertIn('Turn this exact audit workflow into a browser assistant', response.text)
            self.assertEqual(client.post('/api/analyses', json={}).status_code, 403)
        with no_database_or_network(), patch.object(mobile_evidence, '_report_assets',
                side_effect=AssertionError('Untrusted host read report assets')), TestClient(
                vercel_runtime.create_vercel_app(values(host='wrong.example', branch=branch, environment='preview'))) as client:
            self.assertEqual(client.get('/api/health').status_code, 503)

    def test_guessed_raw_private_and_traversal_routes_not_served(self):
        paths = ('/' + str(INPUT), '/' + str(QUESTIONS), ROUTE + 'device-readiness.json',
                 ROUTE + 'source-evidence/', ROUTE + 'forum-00295.html', ROUTE + 'forum-00778.html',
                 ROUTE + 'SOURCE_REVIEW_INPUTS.json', ROUTE + 'README.md', ROUTE + '../.env',
                 ROUTE + '%2e%2e/.env', '/mobile-evidence/device-readiness.html',
                 '/mobile-evidence/device-readiness.json', '/raw-captures/oeminfo.html',
                 '/private-captures/stagenow50.html', '/staged-public/device-readiness.json')
        with no_database_or_network(), \
                TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
            for path in paths:
                self.assertEqual(client.get(path).status_code, 404, path)

    def test_wrong_host_and_missing_new_assets_fail_closed(self):
        with no_database_or_network(), patch.object(mobile_evidence, '_report_assets',
                side_effect=AssertionError('Untrusted host read report assets')), \
                TestClient(vercel_runtime.create_vercel_app(
                    values(host='wrong.example', branch='main', environment='production'))) as client:
            self.assertEqual(client.get('/api/health').status_code, 503)
            for route, _, _ in ROUTES:
                self.assertEqual(client.get(route).status_code, 404)
        original = mobile_evidence._read_original_file
        for missing in NAMES:
            def read(directory, parts, limit):
                if parts == [missing]:
                    raise OSError('Missing new fixed asset fixture')
                return original(directory, parts, limit)
            with self.subTest(missing=missing), no_database_or_network(), \
                    patch.object(mobile_evidence, '_read_original_file', side_effect=read), \
                    TestClient(vercel_runtime.create_vercel_app(values(branch='main', environment='production'))) as client:
                self.assertEqual(client.get('/api/health').status_code, 503)
                for route, _, _ in ROUTES:
                    self.assertEqual(client.get(route).status_code, 404)

    def test_new_runtime_assets_reject_symlinks_nonregular_and_oversize(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            assets = root / 'frontend/mobile-evidence'
            assets.mkdir(parents=True)
            for _, name, _ in mobile_evidence.REPORT_FILES:
                (assets / name).write_bytes(b'bounded fixture')
            with patch.object(mobile_evidence, 'ROOT', root):
                self.assertTrue({route for route, _, _ in ROUTES} <= set(mobile_evidence._report_assets()))
                for name in NAMES:
                    target = assets / name
                    target.write_bytes(b'x' * (LIMIT + 1))
                    with self.subTest(name=name, invalid='oversize'), self.assertRaises(StartupError):
                        mobile_evidence._report_assets()
                    target.unlink()
                    target.symlink_to(ROOT / OUTPUT / name)
                    with self.subTest(name=name, invalid='symlink'), self.assertRaises(StartupError):
                        mobile_evidence._report_assets()
                    target.unlink()
                    target.mkdir()
                    with self.subTest(name=name, invalid='directory'), self.assertRaises(StartupError):
                        mobile_evidence._report_assets()
                    target.rmdir()
                    target.write_bytes(b'bounded fixture')


# Frozen main 3eb5afe16e45188bfc83c89ad7a577215343c3cc, tree
# a13a4a6fb2e1ed2cfe1ea70983b81f3a296cbf23. Only the two explicitly
# parent-owned modifications are excluded. Never refresh to hide an edit.
FROZEN_BASELINE_BLOBS = {'.github/workflows/demo-tests.yml': '24d855ba157e0d7ef75b18155064d736c3fafc08',
 '.github/workflows/mobile-evidence-tests.yml': '66043d7b292c6d983d3d350d7e24c4a8bf950ca1',
 '.github/workflows/research-platform-tests.yml': '40cf1e7870b7fdfa91d7bfae6d2eac4e8d25ae1b',
 '.gitignore': '05a96be3f995b0d94b02bd7a55b38a1f75c1d632',
 'README.md': 'a56c692aabc442e3d87ae4549ee8ac726a5871af',
 'STATUS.md': '390bafdcbb28e4f3382f58b947b7f4f602c41397',
 'demo-release-manifest.json': 'fdc9ea1f7e6439e2c08f531b257f7b9891e0a939',
 'demo/app.mjs': '250243e05aa8662ee40179c920ec13cf9aaa11d1',
 'demo/catalog.mjs': 'edc22ffa9d112bcf63c1f824f822a2c3d169a0f3',
 'demo/core.mjs': 'acd034516cf353f69e6a68bba247a56ab1943f2d',
 'demo/index.html': 'fd6602f22632eefbcfafe4a0f42be66a529da7e7',
 'demo/project-review.mjs': 'f546be1a01fa911486b5c2e208819e2adc897fe9',
 'demo/project-ui.mjs': '4cfb316e35b13184717a5684ad058ae8281bc43c',
 'demo/release.json': 'efa3cdb17e2951e56ea97b94f192f6d88444ea5e',
 'demo/styles.css': '37f1e099a3bb5f3262f892df4200507b1c88782f',
 'demo/vercel.json': 'ebb86d92b3707ceb86e8e26671b660960f4aadbd',
 'demo/walkthrough.mjs': '33227e791e8c2f57e45b9c09c244ccece2e2f5f9',
 'docs/demo-preview.md': '8b0826ce55a23c3ee278ec4bf6fb896437c02f3c',
 'evaluation/development_probe_catalog.json': '44a038a642077c9669279af9433281fb8e9d5161',
 'evaluation/pilot-case-contract.json': '3360b456f95a431b5a6ee70a610b906087136799',
 'evaluation/public-source-review-protocol.md': 'ba2fef7daf6b60f2626dd831e34b0fc7a273989c',
 'evaluation/validate_pilot_contract.py': '614bec17229e83db85bd40de1c3b354cc3b32c71',
 'experiments/source-chain/check_source_chain.py': '6ac31264743789a3cdfe82033a7492a0383d9470',
 'experiments/source-chain/live_source_chain_results.json': 'cf984eafa5213214ffb6947583e6dad936f81747',
 'prototype/compatibility/context_check.py': 'c935024e324a495cfa071dfcf654359b7f4a9ed5',
 'prototype/diagnostic/flow_test_results.json': 'd44f9512d22617a9778f7b919987029e8c918610',
 'prototype/diagnostic/index.html': '2b4a7eb0f017d0e9f7752e563cb979af060cba5e',
 'prototype/diagnostic/test_flow.cjs': 'c1474116c43d2e304320705e954020ad8cae674a',
 'prototype/retrieval/README.md': 'c2a98429ed568c2f33a3ddf4b92f77300c2e54db',
 'prototype/retrieval/V2-NOTES.md': '7b57e011f0b95b6d9f4acdc4e596b5c8ccd1ca2a',
 'prototype/retrieval/audit_v2.py': 'e6c222a2d5a311d337964538deb7a5503d138bf7',
 'prototype/retrieval/comparison_v0.json': '988ebb7bc29dd1d7895a8efc22e2cc3ac343ea16',
 'prototype/retrieval/comparison_v1.json': 'cb767257ce43b2498a02ff319273bdea7dac0ee2',
 'prototype/retrieval/comparison_v2.json': '98dec8c2e3c11817aee904ab3b8ea7baaa92ac78',
 'prototype/retrieval/retrieve.py': '8067875468f2460b50f129317b607b940a7eefa3',
 'prototype/retrieval/retrieve_v0.py': '3e84d157e7c51c9254ea71ee97673ddeccce6f90',
 'prototype/retrieval/retrieve_v2.py': '88394cedac7355586db167156d7da3730cfeb5eb',
 'prototype/retrieval/run_comparison.py': '3a8e58de752ff370165964e800d97eb9d4d93213',
 'prototype/retrieval/run_v2.py': 'b773263841cd8320d0ad5788648e286431419f77',
 'prototype/retrieval/test_retrieve.py': '082b72ee8cf9f6d1ed809f1d9536b9de7a4a05ea',
 'prototype/retrieval/test_retrieve_v2.py': '33595d057e6691aa5194702d3b605606ffd65d69',
 'research-platform/.gitignore': '23579b81ec19789601630b6e2def6953efd30ffe',
 'research-platform/DEMO_ACCEPTANCE.md': '348857c746a127e32bc3eb5946917f0ae2688341',
 'research-platform/DEMO_CAPABILITIES.json': '93cac11175d9a03bd223eceb6842af4cc1c8103e',
 'research-platform/DEMO_CONTRACT.md': 'e38e4268499e19e0274873c5db796c551d677e7e',
 'research-platform/DEMO_TOUR.md': 'be8fd7f61bf1722da528461b51c08ec04a498d97',
 'research-platform/DESIGN.md': 'a09cd5d7fa015e1f538ba8e6a3b52799483278ad',
 'research-platform/FORUM_CASE_CHANGE.txt': '47420e57493b46b2cf7cff7a74c0db1b16988aaa',
 'research-platform/FORUM_MIRROR_IMPORT.json': 'caa9f4d7deb4e4a3212aabeb94d19764eb81343b',
 'research-platform/INTERACTIVE_DEMO_V2.md': '6b2f5072731145b09d02de8ae9a6c6e6beb63b46',
 'research-platform/MOBILE_EVIDENCE_VIEW.md': 'b329da789293f9302e7d37a6b5559cd3c880719b',
 'research-platform/ORIGINAL_PAGE_DEMO.md': 'fdc1e896de70ed63a0248a071dafc04f53e2eb0e',
 'research-platform/README.md': '4551f81aba5859f9de675136e401b51cfe64504b',
 'research-platform/SOURCE_REVIEW_CHANGE.md': '6ebb4a392ab54f802f31a1df699bd3e012f2be51',
 'research-platform/V2_ACCEPTANCE.md': '8d7489390dd61c42109215228809859f33da74c3',
 'research-platform/app.py': 'c398d36fc84f60c08f0d16021c7bde49c3c1ec35',
 'research-platform/backend/__init__.py': 'ec51db0cbc2631fd8f9633cc225a37e858650646',
 'research-platform/backend/app.py': 'e209c152f46fefcebf7bdfba85cd8a76e112419c',
 'research-platform/backend/contracts.py': 'ff831aa46c7dff863186a2c82b273615ad83e3a9',
 'research-platform/backend/evidence.py': '70ea4be6e8edcb47a59cd0d98523072253365556',
 'research-platform/backend/forum_case.py': '1288df065e8770d7ea459a1673066488cccb6275',
 'research-platform/backend/postgres_schema.py': 'f9c22b6a86746c77ba358c54bd7e49c7740111e7',
 'research-platform/backend/postgres_store.py': 'f86c0e2024c0ed3d0cf0865ddfc140756ae22b56',
 'research-platform/backend/preview_config.py': '1fbcf19e98bc1c6e1f4cc8bf47be55b3d7410bc9',
 'research-platform/backend/public_demo.py': 'cb3047f3c0ed355646b8f24d8c27c5780a90abd8',
 'research-platform/backend/runtime_diagnostics.py': '179415fb953cbc1f64702d0dc0e800bc098578cd',
 'research-platform/backend/source_review.py': '8022e2db7cb39cd5dddecca7bf2d281a549a72ff',
 'research-platform/backend/source_review_data.json': '8b3e6e43f18d89a3e1b019e502b002b6809c4c82',
 'research-platform/backend/storage.py': 'f6a7c48b7f7c53dd9b351bb2fc7ae4377378db59',
 'research-platform/backend/store.py': '2fc4119e016fb0e8c1919c20d03fb045930612be',
 'research-platform/backend/vercel_preview.py': '1e4e513d6aabcbb7ecbcb91c04fd8ae122db6d19',
 'research-platform/backend/vercel_runtime.py': 'e0c15c0aa493fe23679510a96546b6534c35ca0c',
 'research-platform/batch-review/README.md': 'e0f72a04ac0887478f923900a55e06070cc3b9ef',
 'research-platform/batch-review/aggregate.json': 'f8151a362152432f77e6b6f65d735060645d5b66',
 'research-platform/data/PROVENANCE.md': 'd1826a0b9d23ce66539c3e655cd59eb76faa256c',
 'research-platform/data/seed.json': '4f3268d62b4a6b1b22ddb984d1d39948fcba1982',
 'research-platform/documentation-proposals/ANDROID_INTEGRATION.md': '6df6a016f45f9bc14f36f067e5af1e5db655e88a',
 'research-platform/documentation-proposals/additional-cases.json': '97012b97000bfefc7b3351f88a195b5ae42f887b',
 'research-platform/documentation-proposals/android-integration-questions.json': 'f3d92b85f7255ec204f35da9d77a9dedecedc0b9',
 'research-platform/documentation-proposals/android-integration.json': '6256b8d183361b185970ae4346a2468cda357f47',
 'research-platform/documentation-proposals/enterprise-browser-listener.json': '3b98223f420fe12482b56d478937a74e8bdb4225',
 'research-platform/documentation-proposals/proposals.json': '4bc79205713b2d722c52d2b1f58261d1399bc696',
 'research-platform/frontend/app.js': 'f4c6672425161efd4c499ce6ecca07830bf51364',
 'research-platform/frontend/app.test.js': '71098786be037b15e1ad6f20f59d6b340581168e',
 'research-platform/frontend/batch-review.test.js': '66543127f659559ba70df3067ff5d27e151f091a',
 'research-platform/frontend/batch-review/app.js': '2d5238ad9c8ca4d70fbd844bd8323d66948964f0',
 'research-platform/frontend/batch-review/data.json': 'f8151a362152432f77e6b6f65d735060645d5b66',
 'research-platform/frontend/batch-review/index.html': '34bd92b8796ea8a4999e9f15a5a3e27397adb8a1',
 'research-platform/frontend/batch-review/style.css': '95856de7e2b6638c18202df601767083521f685b',
 'research-platform/frontend/concept-demo.css': '6be76efdd79264e475fe3dfc2791a81a941656b8',
 'research-platform/frontend/concept-demo.js': '13cfec4fe98bac7af5c7e5234843d8c93ccd4e3e',
 'research-platform/frontend/concept-demo.test.js': '39bb350f273e13b08a8b593c4d7116e3980cb1f7',
 'research-platform/frontend/index.html': '34b1664e098659d5d5ee5ec805b95e491d89565b',
 'research-platform/frontend/interactive-integration.test.js': 'b55d3236f72bdaa45fb8c826ec224adaa161bac8',
 'research-platform/frontend/meeting-demo.test.js': 'aae6039e703d1df3ff0ca330446752a861fc2261',
 'research-platform/frontend/mobile-evidence/android-integration-questions.json': 'f3d92b85f7255ec204f35da9d77a9dedecedc0b9',
 'research-platform/frontend/mobile-evidence/android-integration.html': 'b2fd2c0f55b6251de1fc8f7db28d92727eeecf21',
 'research-platform/frontend/mobile-evidence/android-integration.json': '6256b8d183361b185970ae4346a2468cda357f47',
 'research-platform/frontend/mobile-evidence/datawedge-comparison.css': '7e707b2bae0eedd16f901a97cff0728d3b04d10f',
 'research-platform/frontend/mobile-evidence/datawedge-comparison.html': '15102d2918f2ac62ad47bbf26d2e6f0c5ed18285',
 'research-platform/frontend/mobile-evidence/documentation-proposals.html': '11e87f0449e19dfdf68591fd85f466951c54b450',
 'research-platform/frontend/mobile-evidence/enterprise-browser-listener.html': '509287ed0dd232074f0794c9b8cf995e7cbc44b5',
 'research-platform/frontend/mobile-evidence/enterprise-browser-listener.json': 'e0ca5d8f628ec40700119470b04d5ec38f8c27ae',
 'research-platform/frontend/mobile-evidence/index.html': '90f592e2d9f52c327ffbcf1451006fe952509b3a',
 'research-platform/frontend/mobile-evidence/method-analysis.css': '6f8e156cec794b54c5359c4a89e63df0994bd062',
 'research-platform/frontend/mobile-evidence/method-analysis.html': '152729b71f3f17d510357fee6370b386dc8e4f14',
 'research-platform/frontend/mobile-evidence/method-analysis.json': '5683a3c9822d7c6d803a16accfc5f3d7324eabcf',
 'research-platform/frontend/mobile-evidence/question-only.json': 'aef8dab5a2a1ed166c64179e0654ac3d1069a07e',
 'research-platform/frontend/mobile-evidence/research-cases.html': '5b5c01710e1433d2578d810bcb2cce6f39f32340',
 'research-platform/frontend/mobile-evidence/research-cases.json': 'c9dbd97b9e70969059846babc7811948afd5e99e',
 'research-platform/frontend/mobile-evidence/research-questions.json': 'cb3a9262b4fb0c781085ed56927bce041a2d3da0',
 'research-platform/frontend/mobile-evidence/scanner-state.html': '48385ec45dab4043cbe48c781bdde484d4e5032e',
 'research-platform/frontend/mobile-evidence/style.css': 'ce56852f70b442f4036d82ca43573583b7d590d4',
 'research-platform/frontend/mobile-evidence/tc26-comparison.css': 'f346b506941b9f5750bdabea5aab774fdc5383b0',
 'research-platform/frontend/mobile-evidence/tc26-comparison.html': '67c42fa6542dfc1ce73354d999ef09c622a2c21e',
 'research-platform/frontend/mobile-evidence/tc75-pair.css': '0324ba97e3d36741011b2cfea65a9f564c98a4ea',
 'research-platform/frontend/mobile-evidence/tc75-pair.html': 'c3e8d5b04c24bc3cf7a0e43ae524ce24dee729ff',
 'research-platform/frontend/mobile-evidence/tc75-pair.json': '957017d3c8557e5ca26d5427f8eee113877a5383',
 'research-platform/frontend/original-overlay-dom.test.js': 'abf551c327ec2b7504d998815cc0a0e5d71e74e9',
 'research-platform/frontend/original-overlay.test.js': '862b4d8c212516fb92b7d4dc910e774b0e394ee2',
 'research-platform/frontend/original/asset-manifest.json': '2f9d3f0e15d92b88854bcec8f2e641dbda17a606',
 'research-platform/frontend/original/assets/embedded/221005bbd8b21ab877cf0cf52e33eef0455d76d14ebba8f0cf2e6249f896baa3.svg': '414903ae91787f349fcaacc53874b0d8dd682c73',
 'research-platform/frontend/original/assets/embedded/41cfd45a7062d2cc4c0031a6eadc3ff691acb47a1e1648b27374fc687ddad0c6.svg': '97e9a0b7874779114116f4dbfc1c31baae6a62c2',
 'research-platform/frontend/original/assets/embedded/455eb3b5f502961018a7194384509b60840d1b7f90f47600738ddb4962088644.svg': '921819c88affdcf3e43fefed644f515a6238f6d3',
 'research-platform/frontend/original/assets/embedded/5325df9508f0c0864210ed96954c41eae5c15b75090e7f28bab0309ca3c290a9.svg': 'efc6563e678d7fdad279354bee06d4f906f299e5',
 'research-platform/frontend/original/assets/embedded/5c42300d9666c915c749605eaa20507c87590b0ec5bff753078a1c8a7ea87062.svg': 'e21ab2f9badb4433bb99791de2a9d36c0e88a7c1',
 'research-platform/frontend/original/assets/embedded/7fd21054cc632f4b68fa9f2ef7c61f12846d0e85164525388e03416e5ecc6809.svg': '09ad7a33da988b94a93b866b74b504980f30e19a',
 'research-platform/frontend/original/assets/embedded/85799e7e345142a6765601c74265c3b65f910fe9fd2687ae3dd9c9099adffa2f.svg': 'b1a56251d70ab6a9498966762a6aca69e593a04d',
 'research-platform/frontend/original/assets/embedded/8c66db7153e51bf96d8c5db8e5cae83333235462e3bcae23056459634f68a149.svg': 'f9bac9083431b94102eaccffbe73c14f1a6635dc',
 'research-platform/frontend/original/assets/embedded/8d3e6aa602c021fdc00abd86b1d1e26fb6abfdab961700815aab136b629acd18.svg': '2da19587ea2a19d0df1a5bf6d6bbc0df513ce348',
 'research-platform/frontend/original/assets/embedded/9a86e6a5a485e2e7992be17ee909c7ef37bbcb43c56b038209ce5b7231e26df3.svg': '8b305384cd9c99a061c801197f2149bf3f074226',
 'research-platform/frontend/original/assets/embedded/9f2ecd651790a2e969feae8f2a4b231ed9e25f36fab430f4481bd81e7777a9e9.svg': '6d280d5b64a961e9462fb2cdee99a036835dce70',
 'research-platform/frontend/original/assets/embedded/a8da0eca82a747f98da93aea04e8d343b1892741cd374386858ba20c218e3689.svg': 'cac2011524d80c732624c6c640b919b471517a7c',
 'research-platform/frontend/original/assets/embedded/b12144f24861f41beb388778ce89675e92ef0a7597ad773b451741ffda7e0250.svg': '9f15924d8dc7055a1ff7c96c5a67cdcbcabfb07a',
 'research-platform/frontend/original/assets/embedded/c19154d540ef20483ce288ffe85070c27ade50cefbfd129805802cd2393947f4.svg': '3d9b8dafd823d4e1a42b7200b2fdec15cf76ce4c',
 'research-platform/frontend/original/assets/embedded/c2e6a4e2b41d04280bc4bd31f599e830d1671abd6dd75c24bec656c557e7ab46.svg': '48aa6680b289a8b1e9986fc4ac7d1add16598a5c',
 'research-platform/frontend/original/assets/embedded/c3b7bf17392809d5cb14fee530164e932e38f658966f9e4fe2c7ea492599756e.svg': '29490d239b3404cb702c7e1639dfbb45bf3c84da',
 'research-platform/frontend/original/assets/embedded/d804ae7dab0518dda43ed5dad7f64027c7ac4cc2ac1f74d5a8d063bb36f166ca.svg': 'ac7b7886b9f76eebe84699e0bebe0d526f3de03a',
 'research-platform/frontend/original/assets/embedded/dac0c9564e2cbaa56f95431b8342dbf2d65e2f752781c0be087ed8d75024fdbe.svg': '2326c3e535b84191f89be1101687da44c5c2da54',
 'research-platform/frontend/original/assets/embedded/e43bc54f5c2d09311c4e5ff94be074bd45d512984472079bb1f3bca8136ae8fe.svg': 'be321edb8384e5b173f461e425217149ab6fa42f',
 'research-platform/frontend/original/assets/embedded/eddc3b8a27167d772e3a057d05dd7c05ed94c7ab569f6832569c5a3add55ce18.svg': 'af38b11d287c93a8bdf5f696137057bedb2404b8',
 'research-platform/frontend/original/assets/embedded/edf2dc4112dd69e7d48fedd1623ebcdf4c1790ba630d9d7189e0a163f27c1fca.svg': 'bedf8d2090cd6d65a8d4cc8b31881899f0b54d3d',
 'research-platform/frontend/original/assets/embedded/f0fd19a491415ca5cca84e9c91e29c85bf038bf0100862f330b00f7e82187807.svg': '40446f10a167c9122a6fb05587e3fe19c4dbe2af',
 'research-platform/frontend/original/assets/embedded/f54ba065e03174f3e4ab77706fda9812a50e6b00034cecb79c5d7ad45c1d91cc.svg': '71111f21d3c86d86fcd3b046abb4bfcf3bb5f4ea',
 'research-platform/frontend/original/assets/embedded/f5790913fb6267876ffa93908d7bf0146b0c49dc73b27cfcce65fe3c7a43f7e7.svg': '6a6fcc09facba0638bdbfa6702afe2de1d3c0073',
 'research-platform/frontend/original/assets/embedded/f5e3160ddfae0d5c4f9bcabe80193f0f18886c58138a855163f3afbfbb8a87ab.svg': 'cf63e617eecf95dddbf79350e72dcff4153550d9',
 'research-platform/frontend/original/assets/embedded/ff31b118a9f37fd346422ceb63b716ae26baf3bd187d583e1258ec15a33ef006.svg': '5d4ab9dd6fe61f49d60a62b812f9584711dee023',
 'research-platform/frontend/original/assets/favicon.ico': '38b8fc024ac390c175f4babc09257c1175d16327',
 'research-platform/frontend/original/assets/home/css/bootstrap.min.css': 'aa0387d4ce233058dea3b0509bc28b04065008df',
 'research-platform/frontend/original/assets/home/css/style.css': '8fda52792ec057deef5b355e68253bf09f42a610',
 'research-platform/frontend/original/assets/home/css/uikit.min.css': '47b68b0965ffe1e8941517f9e842e6e828f7cb33',
 'research-platform/frontend/original/assets/home/fonts/ProximaNova-Bold.woff2': '6464c660c2b3cbb95576b64fcb178bc36de8858c',
 'research-platform/frontend/original/assets/home/fonts/ProximaNova-Regular.woff2': '1689db4bf7b6df642888a67a82dcf96642202f79',
 'research-platform/frontend/original/assets/home/fonts/ProximaNova-Semibold.woff2': '008d54d453b649df43bcee6ebc74115fc75d90d6',
 'research-platform/frontend/original/assets/home/images/admin-icon.svg': '447a8fc256fe8c4fb446bb05fba7c0d6b31683ec',
 'research-platform/frontend/original/assets/home/images/barcode-scanners.jpg': '79ba789fc959c3ecfd34b28b86ec1911224aa7e2',
 'research-platform/frontend/original/assets/home/images/dev-icon.svg': '5f5066f3c52b80222a490832865b3795c1c501a7',
 'research-platform/frontend/original/assets/home/images/logo.png': 'd7943363051161c56a28a95a37e242f19266e0eb',
 'research-platform/frontend/original/assets/home/images/mobile-computers.jpg': 'aac698534497b54d4feeeff2985dec054cdf3621',
 'research-platform/frontend/original/assets/home/images/nws2.jpg': '948053f85fe0cbc33defd0110b29f1e815478a31',
 'research-platform/frontend/original/assets/home/images/nws4.jpg': 'dd1a48570d06300ec425eefcca3e888baf4dbaf1',
 'research-platform/frontend/original/assets/home/images/partner-laptop.jpg': '718fbaf3e1658013f4995a8fbbf09f5dcc54baee',
 'research-platform/frontend/original/assets/home/images/partner-whiteboard.jpg': '8050fc702db65206773dcf1a105a2d7483379826',
 'research-platform/frontend/original/assets/home/images/partner.jpg': 'ea5998a1f8388f5080b87aa7f588052dc4e85d05',
 'research-platform/frontend/original/assets/home/images/printers.jpg': '48b4813b895671ed3090eb5fe5a8b42fe9d9e4b4',
 'research-platform/frontend/original/assets/home/images/productivity-icon.svg': 'abcaef00abc65c8afa7bcb6714bec129d1c4f698',
 'research-platform/frontend/original/assets/home/images/rfid.jpg': '37e8bec277a01d1ef02824a1a68fdc0a9186ed73',
 'research-platform/frontend/original/assets/home/images/solutions.png': 'e91365d7cbe11832f40315408f114b7a03c3cba2',
 'research-platform/frontend/original/assets/home/images/tc5x-tools.jpg': '6ea5cdfda6233a9e3e0eb920b9a13f3c4ac6122a',
 'research-platform/frontend/original/enhancement/bootstrap.js': 'e3d2109af769789e9c8b25b0bc8e399dcdf549e0',
 'research-platform/frontend/original/enhancement/overlay.css': '2f0e0da8e536acef4208a51dafd1857c26a48597',
 'research-platform/frontend/original/enhancement/overlay.js': '886e53fa0ab582f56244cbea3c7485dfeac0c0c9',
 'research-platform/frontend/original/forum/assets/027d75092127c3b9.css': '287dd7eded03edc80f810b3d5b7e259871faea3b',
 'research-platform/frontend/original/forum/assets/0380029e580a2bed.css': '18b8f1435ff2a29cc2d3ce501fff9e60a76b880d',
 'research-platform/frontend/original/forum/assets/06b7a693d638d9eb.css': '17bf2e3f35c0d0474dddf01319ebfcf9a15a113a',
 'research-platform/frontend/original/forum/assets/126874fd926336c6.css': 'd3ae86654840010fd4762b733ef94443c113160d',
 'research-platform/frontend/original/forum/assets/150b027d44009ec6.css': '1d6c21cc27bca2063f72989ebbc67623948a52b7',
 'research-platform/frontend/original/forum/assets/1674c6a613c3d132.svg': '581051604e0ddfa0e2ad3f938b6d66f5722a9158',
 'research-platform/frontend/original/forum/assets/17f2f5a952320b90.svg': '2507b2c530fc843b578da4e893773830885eff0e',
 'research-platform/frontend/original/forum/assets/1d82ec205472fc2c.css': 'c0bb232d454da2c9e8456e5395cd41822af279c0',
 'research-platform/frontend/original/forum/assets/22ee3458aaf5fe35.css': '3509f08785b7035259cc3517c48ea18831710e60',
 'research-platform/frontend/original/forum/assets/25725f7b464f2095.css': '4e23d3df36dc101a6f1a94ec5c256241be832f33',
 'research-platform/frontend/original/forum/assets/316f617dbbcbd21a.css': '0cca558402ff415e65f08aa8be872feba1a3176a',
 'research-platform/frontend/original/forum/assets/35627a67ae321386.css': '0b4a5a8712af2d4df7bcd090a1d65fe8550f04f1',
 'research-platform/frontend/original/forum/assets/3fc25d7ffe7225b0.woff': '2b70b84ec3c4cae56e333594fef8d30147f3270a',
 'research-platform/frontend/original/forum/assets/409479bfe847af1f.css': '0307a6de8a8dda90a196b880ed35f82d2e955072',
 'research-platform/frontend/original/forum/assets/4731b91015c29946.woff': 'f4166410f72cd0cf22849f4daa8e33e2ca19a56b',
 'research-platform/frontend/original/forum/assets/48597ba57daee857.css': '5c0a88c1faec8c7a403333a96ba5b68c2211453b',
 'research-platform/frontend/original/forum/assets/49f89ca98d143e9e.svg': 'de031d06459c0e1ef8e22d538c3100d09a2c57ce',
 'research-platform/frontend/original/forum/assets/4ba36da1db445fe6.css': '057815fd9bacd84eadfa02405b947e10b54f0792',
 'research-platform/frontend/original/forum/assets/524f7feb70a1cd77.svg': '29536867623d3ba2b99ff2627e795b7bfad2f365',
 'research-platform/frontend/original/forum/assets/591cb99639b6db3c.css': '3c6d5c80e0cf1351e09f2b8b348dfd2171443a2d',
 'research-platform/frontend/original/forum/assets/596009323ea6e41f.css': 'e2b53c1ed25b1152149a5e577b1c942dbd6ebb91',
 'research-platform/frontend/original/forum/assets/5bf62c8b556013d5.css': '16776e86d41aeb3f6a3a3df66ab4f98d22738ddc',
 'research-platform/frontend/original/forum/assets/5d3623cc8781a0a1.css': 'ac954a1e61b2223d3690db6941cb9c454d024acd',
 'research-platform/frontend/original/forum/assets/5e30078cafc7e5a2.css': '784422c879dc50c24e32c5af4ef83318d4673fb4',
 'research-platform/frontend/original/forum/assets/5f538d7136201338.css': 'b01c6af797cbecf9810ef5efcce29713562223e0',
 'research-platform/frontend/original/forum/assets/632db4ade4cc5d3e.woff': '6bae86511d67805ba87845629611264c3b16a121',
 'research-platform/frontend/original/forum/assets/639231c3ee718188.css': 'b9f8c90898e9baaf116ec7417fad0724737ab983',
 'research-platform/frontend/original/forum/assets/641182f07c456edd.svg': '2507b2c530fc843b578da4e893773830885eff0e',
 'research-platform/frontend/original/forum/assets/64e435057d735a7d.css': '5e97da7e0fb476facc3876677278298e30b2d658',
 'research-platform/frontend/original/forum/assets/651a3a51eddd223c.css': '4bd24b14067cc278ed604c891cbbbfe0b5ce1278',
 'research-platform/frontend/original/forum/assets/65a0479675151b84.css': '3229b105331461c1866432b03bbb482ccd35955d',
 'research-platform/frontend/original/forum/assets/6af688be2940ff87.svg': '6ac8ccc2369c187ede68eb4c67fedb6dcbc8a97e',
 'research-platform/frontend/original/forum/assets/6b05804558013c71.svg': 'ed3b22933770680e1a477f138cc4e4d32fec2058',
 'research-platform/frontend/original/forum/assets/6ced87bc72b0bfb0.css': '4e4582ce31f42650cf3db04fc9a33bcb18d18936',
 'research-platform/frontend/original/forum/assets/6dd1a7395c702d80.css': '4811a491bcc8516e864436e78cc818d147795f58',
 'research-platform/frontend/original/forum/assets/6ebf6911117ff7df.css': '5c6d35659e0bec01766df04f10f5c9738a6b2338',
 'research-platform/frontend/original/forum/assets/709a2849052cf7c8.svg': '2507b2c530fc843b578da4e893773830885eff0e',
 'research-platform/frontend/original/forum/assets/7101f31dbb28fa40.css': '37e058cc4887b4deace915c45491884d07251c11',
 'research-platform/frontend/original/forum/assets/787e1ef347843bc0.css': '741e5c4462387d40ea9c84a260df10331e0e8d57',
 'research-platform/frontend/original/forum/assets/7c97a44b1d16e5ce.css': 'c46bec38f597215e2800a53d209def7ea55536f0',
 'research-platform/frontend/original/forum/assets/7eae41874d192cb8.css': '6923f66f0192d0716dd5ae5de66ae3e23e5a1aa2',
 'research-platform/frontend/original/forum/assets/80c96946a6b7be89.css': '8e096aada0dbd10030af9fed3168ac1eef4f2f58',
 'research-platform/frontend/original/forum/assets/83041aa44f6e75bb.css': '6fd96e19dd4cd30071aa316d9cc10608dce8371e',
 'research-platform/frontend/original/forum/assets/854c13938ca4e7ad.css': '801a9ee7aaf278e8c9767224dac439460999f4da',
 'research-platform/frontend/original/forum/assets/8553b9aedec188c0.ico': '38b8fc024ac390c175f4babc09257c1175d16327',
 'research-platform/frontend/original/forum/assets/86b42b4ed89447a9.css': 'ce50efccc378182f204904315b43961625573912',
 'research-platform/frontend/original/forum/assets/870369032d549823.css': 'da85efe0049bb5a691e964bc9fa4b3586c096b70',
 'research-platform/frontend/original/forum/assets/887b40c42c895725.css': '1b2630cd82f258b4c32867122c166e8ee2ef57d8',
 'research-platform/frontend/original/forum/assets/8c1817d97c62968d.svg': '150fc98b9e650c80ff69dbaeef9378be9a3ca46f',
 'research-platform/frontend/original/forum/assets/8faaf16c82561e27.svg': '2507b2c530fc843b578da4e893773830885eff0e',
 'research-platform/frontend/original/forum/assets/968f86cb67d0202d.css': 'a9b34bbf3b7b40279e9645c068cf398deeef1e45',
 'research-platform/frontend/original/forum/assets/9944878ba401c3fb.css': '5f9513c2d4d0f5245a9cdf6a0c9da7a2be451734',
 'research-platform/frontend/original/forum/assets/9a6e983fcfed393f.css': 'fa883da4df191c22ffaf26ac9da51decb0372f94',
 'research-platform/frontend/original/forum/assets/a18384139691a375.css': '1de57304a081429bf1afc8b2a43c6c81de536d69',
 'research-platform/frontend/original/forum/assets/a8688c6f31ca6c4b.css': 'd5443c44b549077b931fcdb02759740b700a166e',
 'research-platform/frontend/original/forum/assets/ad7042b799f61e0b.css': '51479aeb2f668bba83385997846f93e8fb62aa45',
 'research-platform/frontend/original/forum/assets/b1af7929319cbd5f.css': '518ef5de206888d5bbb9c739a5b9908a402e55d3',
 'research-platform/frontend/original/forum/assets/b4b7bf945f295410.css': '2d644b1bbaa14b05603c89c2388b437586338803',
 'research-platform/frontend/original/forum/assets/b578bb3f7b11c915.svg': 'a38abb66306eb0c305e584532797db3428705f83',
 'research-platform/frontend/original/forum/assets/b994293816ed3d2c.css': '965707f46181a764b849295e00b2ae4c0dd158e3',
 'research-platform/frontend/original/forum/assets/b998db916018b419.svg': '6cd34248654bd6257cbb567c71a3f663540b20e1',
 'research-platform/frontend/original/forum/assets/bcf64935278a405b.css': '9e868778a5345d760824bf12046769b4cf8e33fd',
 'research-platform/frontend/original/forum/assets/bf468a180f84c363.css': 'b7aa0e313f241e22e80a239726b4b6cbcfdcf939',
 'research-platform/frontend/original/forum/assets/c0db7355a238b521.css': 'bf2da6baf5667411904c5d720ea6d7df1fbe63d9',
 'research-platform/frontend/original/forum/assets/c5c8838235bc3713.css': '17c1071587dfade8eb021d45b96d884be9ecd09b',
 'research-platform/frontend/original/forum/assets/cb0c21a18634a32a.css': '1c0c3a15a74ec7cbc3010cb859b33f15ee3de9a0',
 'research-platform/frontend/original/forum/assets/d299884b0014def0.css': '69368e2c800f83d825ba77104f8d8cec919cbab5',
 'research-platform/frontend/original/forum/assets/d3fe99bcdf9ff995.svg': '3586f3886d5624c856a5cbed5b2088871b9ec144',
 'research-platform/frontend/original/forum/assets/db6039b33475a4ef.css': '3d84464e0dfa875008d9e25726bacf7a6e3ba94e',
 'research-platform/frontend/original/forum/assets/dfa618a3ffc66fd9.svg': 'be27274f7f96e7d5de43c6f67b6d187d641759a3',
 'research-platform/frontend/original/forum/assets/dfcb16eb9cc9a8a3.css': '4b905eb5450defff3c82cc0ece176d01288f0aaf',
 'research-platform/frontend/original/forum/assets/e08fb3a11d3afc94.css': 'ca5a6f64bb3ddbb19446c105de631b2d2a3894e8',
 'research-platform/frontend/original/forum/assets/e0c18dcb03da7878.css': '02f9770831c3598ea190d02c5316d85856611a75',
 'research-platform/frontend/original/forum/assets/e0de9af4d3991645.svg': 'c65b24b515f70db2e22f45f3b59dcd47970eb0ae',
 'research-platform/frontend/original/forum/assets/e132b28b4c192631.css': 'e96a95d7ac4b63ccc4445bfb781d0a36391e03be',
 'research-platform/frontend/original/forum/assets/e53abc86d782e955.woff': '8973cb88d182f9a69e34c2d34578c9c183691c68',
 'research-platform/frontend/original/forum/assets/e558beabf7ab2fa7.css': '01a4969ce1e1a87d57a84eeafc25e3abe79d32d7',
 'research-platform/frontend/original/forum/assets/ebee825af1c61fd5.css': 'ce92e00cf0a7dbe92eb237e20ea19ae6cc705fe4',
 'research-platform/frontend/original/forum/assets/eff483423892fbd8.css': 'cd191aeb9ee9fa9c6bfece0fbe0313b9eed45ab1',
 'research-platform/frontend/original/forum/assets/f1dddd1cbd2d91cb.css': '21259cff53498fcb5c043901a8ebc10f4327e088',
 'research-platform/frontend/original/forum/assets/f1ee0251a91a89cb.woff': '723dc5c1e185fa9424d2757ab1995992e9863f5d',
 'research-platform/frontend/original/forum/assets/f85c59a29bf489e0.woff': '68e4895d356ce2fc8e98616d193f71d8bd76abd3',
 'research-platform/frontend/original/forum/assets/fa4f8c7272b6ab93.css': '1f7f8b0e86e42586c8545a7ed0f55bb7f465ecf5',
 'research-platform/frontend/original/forum/index.html': '6756c2b4a0f82c5e582b34912aa9ba94eed4e825',
 'research-platform/frontend/original/forum/snapshot.css': '3513018bc4c6d08490f88cdd11f884db2f9be458',
 'research-platform/frontend/original/index.html': '704e91e5d2540c7139d75c1b47ab2f24fe22a95e',
 'research-platform/frontend/original/snapshot.css': '1d04abed4abe4aa083761ce5fe7ea5a2e6b61e72',
 'research-platform/frontend/review-workspace.css': '7804f621fd725923a83a7ad9fff6c9bc4b29b1c2',
 'research-platform/frontend/review-workspace.js': '4e6bb1798c9ad9172e679fefa65b83606ff6ba55',
 'research-platform/frontend/review-workspace.test.js': '2df97ec2405dbded3aa4ce8edde557c2be8791a8',
 'research-platform/frontend/style.css': 'aa8863d3366f9a0848f71d0be4d0610e351e360c',
 'research-platform/method-comparison/tc75-pair.json': 'de2f9ddfe00c571a9905517a9af1df31b88475d9',
 'research-platform/migrations/001_initial.sql': '2f4ee1e1b3832f6c5c5f5984c7d229492d8fcb96',
 'research-platform/original-demo-evidence/ENHANCEMENT.md': 'ab4f0a4034dbeb1d0e5b52aacebd6b7baa1133fb',
 'research-platform/original-demo-evidence/LOCAL_VERIFICATION.json': '6c59419fc42cb5afbe8b66902c926e1ecc315b82',
 'research-platform/original-demo-evidence/acquisition.json': '6a4904ca8406e46006b013e59c1f739ede164ba6',
 'research-platform/original-demo-evidence/transformations.json': '0f30bf685a66779eaeadf67870eae4816cf6a3bd',
 'research-platform/requirements.lock': '8ae75997a7ef8993a4a242d8b36d72562e397ffd',
 'research-platform/requirements.txt': 'f04d0b61e0d148da432f6ad2e0cfed5fd3f32359',
 'research-platform/research-cases/README.md': 'a8bc16e2fdfd35a9cf845fd9ea7227f372d81bba',
 'research-platform/research-cases/scanner-state-question.json': 'cb3a9262b4fb0c781085ed56927bce041a2d3da0',
 'research-platform/research-cases/scanner-state.json': '2cf28b8f36e98e7596e5952a827baf7b59c7e379',
 'research-platform/run_local.py': 'd28fb39332a136ed4053683102b74327553edf5c',
 'research-platform/scripts/migrate_postgres.py': 'f63b4582f5ae1e828f22ee71a38e4e6cebf8f5ad',
 'research-platform/tests/forum_case_fixture.json': '34ffb6159f5eb337e571f311a9f34356058e390e',
 'research-platform/tests/test_additional_case_comparison.py': 'f6cf456e28a0b56703120ec046eaa622fe5cffe4',
 'research-platform/tests/test_android_integration.py': '39503c836eb5475fe2eeb789517784d94a41f103',
 'research-platform/tests/test_backend.py': '17e9c350d99cde1e46b9e2db8b1d663677e5de5a',
 'research-platform/tests/test_batch_review.py': 'ef7970b7960dc42225ec7f627f10322c67e4cd34',
 'research-platform/tests/test_broadcast_proposal_integration.py': '8c582c21f9fc8687ba8761451677338ea5396987',
 'research-platform/tests/test_combined_site_candidate.py': 'f65f67f706e9ddff97e261895b0614bf8dcafd9e',
 'research-platform/tests/test_datawedge_comparison.py': '5654a4af75f9fb53f3e984d1500d7658869c7f3b',
 'research-platform/tests/test_datawedge_context.py': '1d24262669a33efc5726a3347f8f162eddfe13c1',
 'research-platform/tests/test_documentation_proposals.py': 'f60168f85c7f193b87a3f855d8c3ddbcabb45976',
 'research-platform/tests/test_ehs_proposal_integration.py': 'eb40153376769147828530509c140680aecd718d',
 'research-platform/tests/test_emdk_before_after.py': '16b01fe0ef9c7ec22ed1f5d8cdf21190b9d6a337',
 'research-platform/tests/test_emdk_proposal_integration.py': '92dacc0d394683a534027f11930dba61e83db322',
 'research-platform/tests/test_enterprise_browser_listener.py': '71e84f14928112d73f7e263c0873ba94cddecfa2',
 'research-platform/tests/test_forum_case.py': '8e242326db8170d64ec0c62071632b897a3fe419',
 'research-platform/tests/test_interactive_demo.py': '8176ee70c8bc4a82ebb3c033a4d76f6432384f1b',
 'research-platform/tests/test_local_http_verifier.py': '8bc56720872e48a58baf10b7f36bb4ce8733d6c3',
 'research-platform/tests/test_main_forum_runtime.py': 'fa420e3a7cf880b4a78577d36d39c28e19bd75a3',
 'research-platform/tests/test_meeting_demo.py': '1ae655fb059ad94d5f0ad99e10091c51b22e5407',
 'research-platform/tests/test_method_analysis.py': '8b95c4746050f84ccb39abb52f1854f4d2abb6a4',
 'research-platform/tests/test_mobile_evidence_build.py': 'e6dd09983bb08b8a3d15769f1889d00ceccff984',
 'research-platform/tests/test_mobile_evidence_view.py': 'fc64bf00fe250770b39ab57596a30bd80fd32151',
 'research-platform/tests/test_original_snapshot.py': '82701f30a023fb20d349efb08430a044fbe47f65',
 'research-platform/tests/test_postgres_contract.py': '5ed419c11796b56d7577f8d3b9cddd2dfd02d89a',
 'research-platform/tests/test_postgres_integration.py': '2fe68b3525993bf31cca04b6581fa93942589f13',
 'research-platform/tests/test_preview_preparation.py': 'e8ff51bcde90e5f9d181a960332117e818b8159b',
 'research-platform/tests/test_public_demo.py': '29aa3986353fbea87875ae6064040360a873476f',
 'research-platform/tests/test_real_seed.py': 'dd48335ddf646d2e7fcf4f09c35b86877b7dfadb',
 'research-platform/tests/test_runtime_diagnostics.py': '42c88f205977e1047eed5ff972fa259fde1d0b73',
 'research-platform/tests/test_scanner_state_case.py': '4ac86fbfa02583602d3764f2b4abf33dfd297b84',
 'research-platform/tests/test_scoped_review_preview.py': '01dcdf2a080b4b18252affd2bd8b9e80abd7697e',
 'research-platform/tests/test_source_context_preview.py': 'ca5587367c3ead3da6fc468b92e23d02eb033a7a',
 'research-platform/tests/test_source_review.py': '9e8303dca9876516c77f8629e3980c8002a703a3',
 'research-platform/tests/test_tc26_comparison.py': 'ba3717036681a6c886e470c03eb6e32338a91770',
 'research-platform/tests/test_tc26_context.py': '374b720b65644d17b147e9297b5cf174d050d2ba',
 'research-platform/tests/test_tc75_pair.py': '61a0d39ef4eabd06588ea6428ddd0dda52d9001e',
 'research-platform/tests/test_vercel_entrypoint.py': '9c2b8921155186cf7bd03eba2576ad1336cf9f42',
 'research-platform/tests/test_workflow_coverage.py': 'e5b364333e1fac3aa1013f60570d76106f85dbf9',
 'research-platform/tests/verify_local_http.py': 'fb40670aab58eedebb08887a8f7545b1e59d83a1',
 'research-platform/tests/web_forum_case_fixture.json': 'c7450e063acfc5a0553681758b462d9e433dec42',
 'research-platform/tools/build_android_integration.py': '543ddc011b4fdf2834557b463c5249341060f203',
 'research-platform/tools/build_batch_review.py': '0a7860bcc4ba2c9f9ee5a0e2ee586b14ea8ff170',
 'research-platform/tools/build_documentation_proposals.py': '6ed087da078441eca854d29c467475c9cf6575ab',
 'research-platform/tools/build_enterprise_browser_listener.py': 'e8afca51067b5b03291bff32bf5f06eb2acfc632',
 'research-platform/tools/build_method_analysis.py': 'af42d25143fa170e9928b5727d9e228ee6cecd5d',
 'research-platform/tools/build_mobile_evidence.py': 'f73b85eabeb8615229ee3c2305466e81731824fb',
 'research-platform/tools/build_scanner_state_case.py': '93ac837a9550eb82c12c6c0d1e7fe00a6268a817',
 'research-platform/tools/build_tc75_pair.py': '3c2ae7a93eb39b198bae419e2656018ed7ae8499',
 'research/2026-10-18-compatibility-evidence-boundary.md': '7b39213d986c34c9ee7dea866f8659657408b4a0',
 'research/2026-10-18-public-source-check.md': '9dcf9d0147a9fff48887f6841b1c7a15f9d3c657',
 'research/DOC-001-profile0-instruction-ambiguity.md': '0feb4b9ffc5322ae720310e27e48f0bf77d3ec6f',
 'research/amazon-official-pr-references.md': '9e989f52fab80b3af5ae58d3f6fa309fc89b49e4',
 'research/mobile-software-evidence-20261106/MANIFEST.json': '7d76d966fa772cfb1fa672063f5f47ff6fcce33d',
 'research/mobile-software-evidence-20261106/PUBLICATION_SCOPE.md': '69f1a25bc1c49b6d8ae506ad84d02fd23d6f6042',
 'research/mobile-software-evidence-20261106/README.md': 'f2dcf563a729f1043137c41ac22e80860f05a1b0',
 'research/mobile-software-evidence-20261106/dataset.json': '68abe739f4d91118e54ab2592abfa1d4352fca82',
 'research/mobile-software-evidence-20261106/question-only.json': 'aef8dab5a2a1ed166c64179e0654ac3d1069a07e',
 'research/mobile-software-evidence-20261106/sources.json': '70c11ddd6b90ab9c868ab7b2a9dced1aa4c7c518',
 'research/mobile-software-evidence-20261106/tests/test_mobile_evidence.py': 'd64b3775771b96181e69309057b58a5256d8dde0',
 'research/mobile-software-evidence-20261106/validate.py': 'c3f365b5d9bdb47750324b329b78ccb1273ea599',
 'tests/demo.test.mjs': '5bc143d77ab79cb75d77abcb67b21fc346bab588',
 'tests/project-review.test.mjs': 'f8979c40b94732bfaaefd2c6de60bead879f62b3',
 'tests/walkthrough.test.mjs': '57abe1183b22a9d8b030a9fd66372679a0557761'}



class PreservationTransitionTests20261111(unittest.TestCase):
    def test_dated_transition_rejects_malformed_or_unapproved_entries(self):
        changes = (
            ('wrong algorithm', {'algorithm': 'sha256'}, 'Wrong transition algorithm'),
            ('wrong release', {'release': 'unreviewed-release'}, 'Wrong transition release'),
            ('wrong baseline', {'baseline': '0' * 40}, 'Wrong transition baseline'),
            ('wrong reason', {'reason': 'unreviewed change'}, 'Wrong transition reason'),
            ('orphan', {'path': 'research-platform/unlisted-20261111.txt'}, 'Orphan transition path'),
            ('unapproved existing', {'path': next(path for path in FROZEN_BASELINE_BLOBS if path not in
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
        protected = next(path for path in FROZEN_BASELINE_BLOBS if path not in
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
        original = dict(FROZEN_BASELINE_BLOBS)
        evolved = apply_historical_transitions_20261111(TRANSITIONS_20261111)
        self.assertEqual(FROZEN_BASELINE_BLOBS, original)
        self.assertEqual(len(original), 339)
        self.assertEqual(set(evolved), set(original))
        self.assertEqual({path for path in original if original[path] != evolved[path]},
                         {entry['path'] for entry in TRANSITIONS_20261111})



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
        self.assertEqual(len(reads), len(FROZEN_BASELINE_BLOBS))
        self.assertEqual(set(reads), {ROOT / path for path in FROZEN_BASELINE_BLOBS})
        rows = copy.deepcopy(list(TRANSITIONS_TC21_20261111))
        authorized = {r['path'] for r in rows}
        rows[0]['path'] = next(p for p in FROZEN_BASELINE_BLOBS if p not in authorized)
        with self.assertRaisesRegex(ValueError, 'Unapproved transition path'):
            preservation_expectations_public_reader_20261113(
                        TRANSITIONS_20261111, rows, TRANSITIONS_PUBLIC_READER_20261113)

    def test_current_exact_union_and_actual_bytes(self):
        original = dict(FROZEN_BASELINE_BLOBS)
        current = preservation_expectations_20261111(TRANSITIONS_20261111)
        self.assertEqual(FROZEN_BASELINE_BLOBS, original)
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



class PublicReaderPreservationTests20261113(unittest.TestCase):
    def test_third_layer_is_pure_and_preserves_exact_map_scope(self):
        original = dict(FROZEN_BASELINE_BLOBS)
        with patch.object(Path, 'read_bytes', side_effect=AssertionError('Pure helper read disk')):
            second = apply_tc21_transitions_20261111(
                apply_historical_transitions_20261111(TRANSITIONS_20261111), TRANSITIONS_TC21_20261111)
            saved_second = dict(second)
            current = apply_public_reader_transitions_20261113(second, TRANSITIONS_PUBLIC_READER_20261113)
        self.assertEqual(FROZEN_BASELINE_BLOBS, original)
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
            ({'path': next(path for path in FROZEN_BASELINE_BLOBS if path not in allowed)}, 'Unapproved transition path'),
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
        protected = next(path for path in FROZEN_BASELINE_BLOBS if path not in allowed)
        target = ROOT / protected
        original_read = Path.read_bytes
        def changed_read(path):
            raw = original_read(path)
            return raw + b'UNREVIEWED' if path == target else raw
        with patch.object(Path, 'read_bytes', new=changed_read):
            with self.assertRaises(ValueError) as raised:
                preservation_expectations_20261111(TRANSITIONS_20261111)
        self.assertEqual(str(raised.exception), 'Preserved baseline mismatch: ' + protected)


if __name__ == '__main__':
    unittest.main()
