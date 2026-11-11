"""One fixed public editorial case, with original datasets and articles preserved."""
import copy
import hashlib
from html.parser import HTMLParser
import importlib.util
import json
from pathlib import Path
import re
import shutil
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import mobile_evidence, vercel_runtime
from backend.app import SECURITY_HEADERS
from test_mobile_evidence_view import no_database_or_network, values

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('eb_builder', ROOT / 'research-platform/tools/build_enterprise_browser_listener.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
OLD_ARTICLES = {'ZF-5fa823583b6e52d5': '87f73dfd0fbb59afcf2042cce8730c6eeea739b7bd28176982f87747bad519f6', 'ZF-16e8ae12dd7704f0': 'e4ff8bb83e10cb5c1b3032634bf6f8df2c0226f1c2bc6dc3820292a513c1e356', 'ZF-2d4d077ffd880919': '1562b9d7968085b194951f82f92ffe4ca006df06b5c5867522c0607afb04744f', 'ZF-b0ecae85e7c986ea': 'd974af6890a0055e47b91ba3a09f015ef3c8b56c7a1b6a351a639662db86c5ae', 'ZF-bcf0e6c203210172': 'e0a1338c898f65c15f504d8c0bb654de8ce00dc6fb8359d1c03625ecfe47e1dd', 'ZF-9654d98532d21b1d': 'cc18df5bf72eae6978d4af2eff3bf3959f68b9a516ae4d542a6126751da9ebc2', 'ZF-d19627eb162c4aee': '0c1be9cfb1c3ef1cb31b135d34c16c9a4328e9a1aa0d9c5d1590373a3a2c2654'}
FROZEN_FILES = {'research-platform/data/seed.json': '32948fbae07a16ab2c9088202894a98c64cedec1719a8afa22508444d9ae1408', 'research/mobile-software-evidence-20261106/dataset.json': 'a71b673727c7f053b122148110780cbc4ba4543cfc89cd1d31a8c09606e0f69d', 'research/mobile-software-evidence-20261106/question-only.json': '5264d6bdf89f4bf61f6bae4b094061e42668e2d908abdfef16271cfb5980d4d7', 'research/mobile-software-evidence-20261106/sources.json': '28c4949f60dc968a9f040394996cf77e3cddfac806901a579c36d08ee9073680', 'research-platform/frontend/mobile-evidence/method-analysis.html': '0b410651dd2b6f128619adaf381031ca81063b09fdb8a565c1ff34b71ce34e1f', 'research-platform/frontend/mobile-evidence/method-analysis.json': '71733c39d07d76135a0134814f6974f31bb29ca768a1d476f967894795fbbf55', 'research-platform/documentation-proposals/proposals.json': '854151740a0c08691e2033d17794b985a33c4be4750b3b2d405da98d5b104334', 'research-platform/documentation-proposals/additional-cases.json': '340a6431233a23438641b43b517076d141dced63f320b0acfeed922e30d57636'}


# Exact dated evolution from reviewed main 41f2a6e4b016ac9bd98987be5d30291f14066aa9.
# SHA-256 and Git blob SHA-1 are deliberately not interchangeable.
# The historical map below/above is retained verbatim; no baseline refresh.
TRANSITIONS_20261111 = (
    {
        'algorithm': 'sha256',
        'release': 'saved-ui-mode-observations-20261111',
        'baseline': '41f2a6e4b016ac9bd98987be5d30291f14066aa9',
        'path': 'research-platform/frontend/mobile-evidence/method-analysis.html',
        'before': '0b410651dd2b6f128619adaf381031ca81063b09fdb8a565c1ff34b71ce34e1f',
        'after': '7a36a7fca16070e3693bc3abc01761bf8c6278acd154391861ae5e378c6204ce',
        'reason': 'Present the complete dated saved inputs, responses and caveats.',
    },
)


def preservation_expectations_20261111(transitions, root=ROOT):
    """Apply only this dated, exact release transition; never refresh a baseline."""
    expected = dict(FROZEN_FILES)
    allowed = (
        ('research-platform/frontend/mobile-evidence/method-analysis.html', 'Present the complete dated saved inputs, responses and caveats.'),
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
        if entry['algorithm'] != 'sha256':
            raise ValueError('Wrong transition algorithm')
        if entry['release'] != 'saved-ui-mode-observations-20261111':
            raise ValueError('Wrong transition release')
        if entry['baseline'] != '41f2a6e4b016ac9bd98987be5d30291f14066aa9':
            raise ValueError('Wrong transition baseline')
        if entry['reason'] != dict(allowed)[path]:
            raise ValueError('Wrong transition reason')
        for key in ('before', 'after'):
            value = entry[key]
            if len(value) != 64 or any(c not in '0123456789abcdef' for c in value):
                raise ValueError('Invalid transition digest')
        if entry['before'] != expected[path]:
            raise ValueError('Broken transition before chain')
        if entry['after'] == entry['before']:
            raise ValueError('No-op transition')
        expected[path] = entry['after']
    if tuple(entry['path'] for entry in transitions) != tuple(path for path, _ in allowed):
        raise ValueError('Exact transition targets and order required')
    # Actual-byte validation covers every original entry, including paths that
    # have no transition. No preserved file is skipped or repinned from disk.
    for path, wanted in expected.items():
        raw = (root / path).read_bytes()
        actual = hashlib.sha256(raw).hexdigest()
        if actual != wanted:
            label = 'Transition after mismatch: ' if path in seen else 'Preserved baseline mismatch: '
            raise ValueError(label + path)
    return expected


class Elements(HTMLParser):
    def __init__(self, text):
        super().__init__(); self.tags=[];self.ids=[];self.links=[];self.feed(text)
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs);self.tags.append((tag,attrs))
        if 'id' in attrs:self.ids.append(attrs['id'])
        if tag=='a':self.links.append(attrs['href'])

class EnterpriseBrowserProposalTests(unittest.TestCase):
    def setUp(self):
        self.data=builder.read_input(ROOT)

    def invalid(self, mutate):
        data=copy.deepcopy(self.data);mutate(data)
        with self.assertRaises((ValueError,TypeError,KeyError)):builder.validate(data)

    def test_generated_outputs_exact_deterministic_and_bounded(self):
        builder.build(ROOT,check=True)
        a=builder.outputs(ROOT);self.assertEqual(a,builder.outputs(ROOT))
        for name,raw in a.items():
            self.assertEqual((ROOT/builder.OUTPUT/name).read_bytes(),raw)
            self.assertTrue(raw.endswith(b'\n'));self.assertLess(len(raw),256*1024)
        projection=json.loads(a['enterprise-browser-listener.json'])
        self.assertEqual(set(projection),{'schema_version','reviewed_input_sha256','proposal'})
        self.assertEqual(projection['proposal'],self.data)
        self.assertEqual(projection['reviewed_input_sha256'],hashlib.sha256((ROOT/builder.INPUT).read_bytes()).hexdigest())

    def test_all_status_promotions_rejected(self):
        for key in ('dataset_admitted','model_input','root_cause_verified'):
            self.invalid(lambda d:d['status'].update({key:True}))
            self.invalid(lambda d:d['status'].update({key:0}))
        for key in ('model_run','device_run','reader_evaluation','sdk_execution','official_documentation_edit','zebra_approval'):
            self.invalid(lambda d:d['status'].update({key:'PASS'}))
        self.invalid(lambda d:d.update(context_basis='DEVICE_VERIFIED'))
        self.invalid(lambda d:d['provenance'].update(live_forum_status='VERIFIED'))
        self.invalid(lambda d:d['provenance'].update(question_origin='LIVE_FORUM'))
        self.invalid(lambda d:d['provenance'].update(question_selection_sha256='0'*64))

    def test_source_and_version_joins_rejected(self):
        for mutate in [lambda d:d['sources'].reverse(),lambda d:d['sources'].append(d['sources'][0]),lambda d:d['sources'][0].update(url='https://example.org/'),lambda d:d['sources'][0].update(version='Enterprise Browser 3.0.6.0'),lambda d:d['sources'][0].update(http_status=True),lambda d:d['sources'][0].update(capture_sha256='0'*64),lambda d:d['sources'][0].update(capture_bytes=False),lambda d:d['sources'][0].update(exact_installed_patch_verified=True),lambda d:d['sources'][0].update(historical_revision_verified=True),lambda d:d['annotations'][0].update(source_id='DW-OUTPUT'),lambda d:d['annotations'][0].update(fragment='unreviewed'),lambda d:d['proposal'].update(source_id='DW-OUTPUT'),lambda d:d['reported_context'].update(Android='13')]:
            self.invalid(mutate)

    def test_content_drift_unknown_fields_and_type_substitution_rejected(self):
        for mutate in [lambda d:d.update(schema_version=True),lambda d:d.update(private_note='do not expose'),lambda d:d['sources'][0].update(private_note='do not expose'),lambda d:d['status'].update(other=True),lambda d:d['proposal'].update(signature='startListening()'),lambda d:d['proposal']['paragraphs'].__setitem__(0,'A proven fix.'),lambda d:d['diagnostic_stages'].reverse(),lambda d:d['diagnostic_stages'][0].update(other='ignored'),lambda d:d['limits'].pop()]:
            self.invalid(mutate)

    def test_quotes_short_exact_and_canonical_page_bounded(self):
        counts={}
        for note in self.data['annotations']:
            page=builder.SOURCE_URLS[note['source_id']].split('#')[0]
            counts[page]=counts.get(page,0)+len(note['quote'].split())
        self.assertTrue(all(x<=25 for x in counts.values()))
        self.assertEqual([x['quote'] for x in self.data['annotations']],['EB.Intent.startListening()','0 - Disabled (default)','Broadcast Intent'])
        self.invalid(lambda d:d['annotations'][0].update(quote='word '*26))
        self.invalid(lambda d:d['annotations'][0].update(quote='Different short text'))

    def test_duplicate_and_nonfinite_json_rejected(self):
        for raw in ['{"a":1,"a":2}','{"a":NaN}','{"a":Infinity}','{"a":-Infinity}']:
            with self.assertRaises(ValueError):json.loads(raw,object_pairs_hook=builder.unique_object,parse_constant=builder.reject_constant)

    def test_invalid_input_preserves_outputs(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);inp=root/builder.INPUT;inp.parent.mkdir(parents=True);inp.write_text('{}')
            out=root/builder.OUTPUT;out.mkdir(parents=True)
            for name in ('enterprise-browser-listener.html','enterprise-browser-listener.json'):(out/name).write_bytes(b'PRESERVE')
            with self.assertRaisesRegex(ValueError,'digest mismatch'):builder.build(root)
            self.assertTrue(all((out/name).read_bytes()==b'PRESERVE' for name in ('enterprise-browser-listener.html','enterprise-browser-listener.json')))

    def test_symlink_ancestors_members_and_outputs_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            parent=Path(temp);real=parent/'real';real.mkdir();alias=parent/'alias';alias.symlink_to(real,target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.fixed_path(alias/'nested',builder.INPUT)
            (real/'research-platform').symlink_to(ROOT/'research-platform',target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.read_input(real)
            with self.assertRaisesRegex(ValueError,'Symlink'):builder.fixed_path(real,builder.OUTPUT/'enterprise-browser-listener.html')
            with self.assertRaisesRegex(ValueError,'Invalid fixed path'):builder.fixed_path(real,'../escape')
            with self.assertRaisesRegex(ValueError,'Invalid fixed path'):builder.fixed_path(real,'/absolute')

    def test_oversized_input_and_nonregular_output_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);inp=root/builder.INPUT;inp.parent.mkdir(parents=True);inp.write_bytes(b'x'*(32768+1))
            with self.assertRaisesRegex(ValueError,'oversized'):builder.read_input(root)
            shutil.copyfile(ROOT/builder.INPUT,inp)
            out=root/builder.OUTPUT;out.mkdir(parents=True);(out/'enterprise-browser-listener.html').write_bytes(b'PRESERVE');(out/'enterprise-browser-listener.json').mkdir()
            with self.assertRaisesRegex(ValueError,'not a regular file'):builder.build(root)
            self.assertEqual((out/'enterprise-browser-listener.html').read_bytes(),b'PRESERVE')

    def test_render_escapes_text_and_source_titles(self):
        data=copy.deepcopy(self.data);attack='<script>alert("x")</script>&'
        data['title']=data['question_summary']=attack;data['proposal']['signature']=attack;data['annotations'][0]['quote']=attack;data['diagnostic_stages'][0]['observation']=attack;data['sources'][0]['title']=attack
        text=builder.render(data);self.assertNotIn(attack,text);self.assertIn('&lt;script&gt;',text)
        self.assertNotIn('script',[tag for tag,_ in Elements(text).tags])
        with self.assertRaisesRegex(ValueError,'allowlist'):builder.link('javascript:alert(1)','bad')

    def test_html_navigation_and_no_active_or_private_content(self):
        text=builder.render(self.data);parsed=Elements(text)
        self.assertEqual(len(parsed.ids),len(set(parsed.ids)))
        for href in parsed.links:
            if href.startswith('#'):self.assertIn(href[1:],parsed.ids)
            elif href.startswith('http'):self.assertIn(href,builder.ALLOWED_URLS)
        self.assertNotIn('script',[tag for tag,_ in parsed.tags]);self.assertNotIn('form',[tag for tag,_ in parsed.tags]);self.assertNotIn('iframe',[tag for tag,_ in parsed.tags])
        self.assertTrue(all(not any(k.startswith('on') or k=='style' for k in attrs) for _,attrs in parsed.tags))
        for forbidden in ('Filip','Huysmans','source-evidence','PRIVATE_DEVELOPMENT_REVIEW_PACKET','forum-topic__body','Fireflies'):
            self.assertNotIn(forbidden,text);self.assertNotIn(forbidden,json.dumps(self.data))
        for phrase in ('403','category entries are optional','not a runnable replacement','current post, replies and outcome were not verified'):
            self.assertIn(phrase,text)
        self.assertIn('already examined research material',text)

    def test_previous_seven_articles_and_frozen_inputs_unchanged(self):
        text=(ROOT/'research-platform/frontend/mobile-evidence/documentation-proposals.html').read_text()
        articles={m.group(1):hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>',text,re.S)}
        from test_tc21_receiver_profile import assert_collection
        assert_collection(self, articles)
        self.assertEqual({k: v for k, v in articles.items() if k != 'ZF-152088f63120d0f2'},OLD_ARTICLES)
        self.assertEqual(text.count('href="'+builder.ROUTE+'"'),1)
        for path,digest in preservation_expectations_20261111(TRANSITIONS_20261111).items():self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),digest,path)

    def test_readonly_routes_bytes_headers_and_catalog_preserved(self):
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
            for route,name,media in [(builder.ROUTE,'enterprise-browser-listener.html','text/html'),(builder.ROUTE+'evidence.json','enterprise-browser-listener.json','application/json')]:
                response=client.get(route);self.assertEqual(response.status_code,200);self.assertEqual(response.content,(ROOT/builder.OUTPUT/name).read_bytes());self.assertTrue(response.headers['content-type'].startswith(media))
                for key,value in SECURITY_HEADERS.items():
                    if key!='Content-Security-Policy':self.assertEqual(response.headers[key],value)
                self.assertIn("script-src 'self'",response.headers['content-security-policy'])
                for method in ('HEAD','OPTIONS','TRACE','CONNECT','POST','PUT','PATCH','DELETE'):self.assertEqual(client.request(method,route).status_code,404)
            self.assertEqual(len(client.get('/api/cases').json()['cases']),7)
            self.assertEqual(client.post('/api/analyses',json={}).status_code,403)
            for route in ('/research-platform/documentation-proposals/enterprise-browser-listener.json',builder.ROUTE+'archive-selection.json',builder.ROUTE+'EB-API.html',builder.ROUTE+'source-evidence/',builder.ROUTE+'../.env'):
                self.assertEqual(client.get(route).status_code,404)

    def test_wrong_host_and_missing_new_assets_fail_closed(self):
        with no_database_or_network(),TestClient(vercel_runtime.create_vercel_app(values(host='wrong.example',branch='main',environment='production'))) as client:
            self.assertEqual(client.get('/api/health').status_code,503);self.assertEqual(client.get(builder.ROUTE).status_code,404)
        original=mobile_evidence._read_original_file
        for missing in ('enterprise-browser-listener.html','enterprise-browser-listener.json'):
            def read(directory,parts,limit):
                if parts==[missing]:raise OSError('fixture missing asset')
                return original(directory,parts,limit)
            with no_database_or_network(),patch.object(mobile_evidence,'_read_original_file',side_effect=read),TestClient(vercel_runtime.create_vercel_app(values(branch='main',environment='production'))) as client:
                self.assertEqual(client.get('/api/health').status_code,503);self.assertEqual(client.get(builder.ROUTE).status_code,404)


class PreservationTransitionTests20261111(unittest.TestCase):
    def test_dated_transition_rejects_malformed_or_unapproved_entries(self):
        changes = (
            ('wrong algorithm', {'algorithm': 'git-blob-sha1'}, 'Wrong transition algorithm'),
            ('wrong release', {'release': 'unreviewed-release'}, 'Wrong transition release'),
            ('wrong baseline', {'baseline': '0' * 40}, 'Wrong transition baseline'),
            ('wrong reason', {'reason': 'unreviewed change'}, 'Wrong transition reason'),
            ('orphan', {'path': 'research-platform/unlisted-20261111.txt'}, 'Orphan transition path'),
            ('unapproved existing', {'path': next(path for path in FROZEN_FILES if path not in
                {entry['path'] for entry in TRANSITIONS_20261111})}, 'Unapproved transition path'),
            ('broken before', {'before': '0' * 64}, 'Broken transition before chain'),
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
        protected = next(path for path in FROZEN_FILES if path not in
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
        original = dict(FROZEN_FILES)
        evolved = preservation_expectations_20261111(TRANSITIONS_20261111)
        self.assertEqual(FROZEN_FILES, original)
        self.assertEqual(len(original), 8)
        self.assertEqual(set(evolved), set(original))
        self.assertEqual({path for path in original if original[path] != evolved[path]},
                         {entry['path'] for entry in TRANSITIONS_20261111})

if __name__=='__main__':unittest.main()
