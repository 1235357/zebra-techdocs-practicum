"""Bounded TC21 supplement: semantic validation, preservation and local IO guards."""
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import unittest
from unittest.mock import patch
from test_documentation_proposals import builder, Parser, ROOT

OLD_SEVEN = {'ZF-5fa823583b6e52d5': '87f73dfd0fbb59afcf2042cce8730c6eeea739b7bd28176982f87747bad519f6', 'ZF-16e8ae12dd7704f0': 'e4ff8bb83e10cb5c1b3032634bf6f8df2c0226f1c2bc6dc3820292a513c1e356', 'ZF-2d4d077ffd880919': '1562b9d7968085b194951f82f92ffe4ca006df06b5c5867522c0607afb04744f', 'ZF-b0ecae85e7c986ea': 'd974af6890a0055e47b91ba3a09f015ef3c8b56c7a1b6a351a639662db86c5ae', 'ZF-bcf0e6c203210172': 'e0a1338c898f65c15f504d8c0bb654de8ce00dc6fb8359d1c03625ecfe47e1dd', 'ZF-9654d98532d21b1d': 'cc18df5bf72eae6978d4af2eff3bf3959f68b9a516ae4d542a6126751da9ebc2', 'ZF-d19627eb162c4aee': '0c1be9cfb1c3ef1cb31b135d34c16c9a4328e9a1aa0d9c5d1590373a3a2c2654'}
TC21_ARTICLE_SHA256 = '7e4497ac86c96875e71903d375bc9e0d670c52cc2cbc95758824e455960557af'


def assert_collection(test, articles):
    test.assertEqual(list(articles), list(OLD_SEVEN) + [builder.TC21_CASE_ID])
    test.assertEqual({k: articles[k] for k in OLD_SEVEN}, OLD_SEVEN)
    test.assertEqual(articles[builder.TC21_CASE_ID], TC21_ARTICLE_SHA256)


class TC21ReceiverProfileTests(unittest.TestCase):
    def setUp(self):
        self.data = builder.read_tc21()

    def fixture(self):
        temp = tempfile.TemporaryDirectory(); self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        for rel in (builder.INPUT, builder.ADDITIONAL_INPUT, builder.TC21_INPUT):
            path = root / rel; path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / rel, path)
        return root

    def invalid_semantic(self, mutate):
        data = copy.deepcopy(self.data); mutate(data)
        with self.assertRaises(ValueError):
            builder.validate_tc21_semantics(data)

    def test_raw_canonical_and_exact_schema_pins(self):
        builder.validate_tc21(self.data)
        self.assertEqual(hashlib.sha256((ROOT / builder.TC21_INPUT).read_bytes()).hexdigest(), builder.TC21_SHA256)
        self.assertEqual(builder.TC21_SHA256, 'b8bc76a5ed4b5d142b05de8da4a5029199c66261421deb558f803de6b24bc04a')
        for rel, digest in [(builder.INPUT, builder.INPUT_SHA256), (builder.ADDITIONAL_INPUT, builder.ADDITIONAL_SHA256)]:
            self.assertEqual(hashlib.sha256((ROOT / rel).read_bytes()).hexdigest(), digest)
        data = copy.deepcopy(self.data); data['reported_problem'] += ' Unreviewed prose.'
        builder.validate_tc21_semantics(data)
        with self.assertRaisesRegex(ValueError, 'reviewed content'):
            builder.validate_tc21(data)

    def test_every_object_field_list_and_scalar_boundary_without_hash(self):
        # Walk all levels, not just the root. Every fixed leaf is independently checked.
        def walk(value, path=()):
            yield path, value
            if type(value) is dict:
                for key, item in value.items(): yield from walk(item, path + (key,))
            elif type(value) is list:
                for key, item in enumerate(value): yield from walk(item, path + (key,))
        def replace(path, replacement):
            data = copy.deepcopy(self.data)
            if not path: return replacement
            parent = data
            for key in path[:-1]: parent = parent[key]
            parent[path[-1]] = replacement
            return data
        for path, value in walk(self.data):
            if type(value) is dict:
                mutations = [[], {**value, 'extra': 'not allowed'}, {k:v for k,v in value.items() if k != next(iter(value))}]
            elif type(value) is list:
                mutations = [{}, value[:-1], value + [value[0]]]
            elif type(value) is bool:
                mutations = [not value, 0, 'false', None]
            elif type(value) is int:
                mutations = [True, 1.0, 0, 2, '1']
            else:
                mutations = ['', ' ', None, [], 1, 'é' * 4097]
            for replacement in mutations:
                with self.subTest(path=path, replacement_type=type(replacement).__name__):
                    with self.assertRaises(ValueError): builder.validate_tc21_semantics(replace(path, replacement))
            # Exact identities, dates, digests, placements and joins are separately closed.
            spec = builder.TC21_SCHEMA
            for key in path: spec = spec[key]
            if type(value) is str and spec is not None:
                with self.subTest(fixed_path=path):
                    with self.assertRaises(ValueError): builder.validate_tc21_semantics(replace(path, value + 'x'))

    def test_sources_order_and_quote_budget_fail_semantically(self):
        for key in ('sources', 'annotations'):
            self.invalid_semantic(lambda d: d[key].reverse())
        self.invalid_semantic(lambda d: d['annotations'][0].update(original_excerpt='word ' * 26))
        self.invalid_semantic(lambda d: d['source'].update(live_original_check='HTTP_200_VERIFIED'))
        self.invalid_semantic(lambda d: d['revision'].update(fragment='pluginconfigbundle'))

    def test_exact_eight_articles_ids_links_and_limits(self):
        page = builder.render_html(builder.read_input(), builder.read_additional(), self.data)
        articles = {m[1]: hashlib.sha256(m[0].encode('utf-8')).hexdigest() for m in re.finditer(r'<article class="case" id="([^"]+)".*?</article>', page, re.S)}
        assert_collection(self, articles)
        parsed = Parser(page); ids = [a['id'] for _, a in parsed.elements if 'id' in a]
        self.assertEqual(len(ids), len(set(ids)))
        article = re.search(r'<article class="case" id="' + builder.TC21_CASE_ID + r'".*?</article>', page, re.S)[0]
        local = {'#case-index', '/mobile-evidence/#case-index', '#ZF-2d4d077ffd880919', '#tc21-proposal-' + builder.TC21_CASE_ID}
        for tag, attrs in Parser(article).elements:
            self.assertNotIn(tag, ('script','iframe','form','img'))
            self.assertFalse(any(k.startswith('on') for k in attrs))
            if tag == 'a': self.assertIn(attrs['href'], builder.TC21_ALLOWED_URLS | local)
        for tag, attrs in parsed.elements:
            if tag == 'a' and attrs['href'].startswith('#'): self.assertIn(attrs['href'][1:], ids)
        for token in ('HTTP 403', 'NOT_RUN', 'NOT_APPLIED', 'NONE', '8.2.60', 'Android 13/API 33', 'plugin_configbundle', 'Original official excerpt:', 'Proposed insertion, not applied:', 'Grammarly review was not run'):
            self.assertIn(token, article)
        for token in ('forum-topic__body', '/workspace/', 'source-inputs/', 'Fireflies', 'PRIVATE_DEVELOPMENT'):
            self.assertNotIn(token, article)
        self.assertLess(len(page.encode('utf-8')), 256 * 1024)

    def test_escape_boundary_and_unreviewed_link_rejection(self):
        attack = '<img src=x onerror="bad()"><script>x</script>&'
        data = copy.deepcopy(self.data)
        data['title'] = attack; data['reported_problem'] = attack
        data['revision']['text'] = attack; data['secondary_revision']['text'] = attack
        data['annotations'][0]['original_excerpt'] = attack; data['limits'][0] = attack
        page = builder.render_tc21(data)
        self.assertNotIn(attack, page); self.assertIn('&lt;img', page)
        self.assertFalse(any(tag in ('img','script') for tag,_ in Parser(page).elements))
        for mutate in (lambda d:d['source'].update(url='javascript:bad()'), lambda d:d['sources'][0].update(url='https://example.com/'), lambda d:d['related_case'].update(href='https://example.com/')):
            data = copy.deepcopy(self.data); mutate(data)
            with self.assertRaises(ValueError): builder.render_tc21(data)

    def test_temp_root_determinism_and_no_default_root_fallback(self):
        root = self.fixture()
        with patch.object(builder, 'read_tc21', wraps=builder.read_tc21) as reader:
            builder.build(root); reader.assert_called_once_with(root)
        output = root / builder.OUTPUT; before = output.read_bytes()
        builder.build(root); self.assertEqual(output.read_bytes(), before); builder.build(root, check=True)
        (root / builder.TC21_INPUT).unlink()
        with self.assertRaises(ValueError): builder.build(root)
        self.assertEqual(output.read_bytes(), before)

    def test_strict_decode_duplicate_nonfinite_invalid_utf8_and_json(self):
        root = self.fixture(); path = root / builder.TC21_INPUT
        for raw in (b'{"x":1,"x":2}', b'{"x":NaN}', b'{"x":Infinity}', b'{"x":-Infinity}', b'\xff', b'{', b'[]'):
            path.write_bytes(raw)
            with patch.object(builder, 'TC21_SHA256', hashlib.sha256(raw).hexdigest()):
                with self.assertRaises(ValueError): builder.read_tc21(root)
        path.write_bytes((ROOT / builder.TC21_INPUT).read_bytes() + b' ')
        with self.assertRaisesRegex(ValueError,'digest'): builder.read_tc21(root)

    def test_input_oversize_nonregular_and_symlink_preflight(self):
        root = self.fixture(); path = root / builder.TC21_INPUT
        path.write_bytes(b'x' * (65536 + 1))
        with self.assertRaisesRegex(ValueError,'oversized'): builder.read_tc21(root)
        path.unlink(); path.mkdir()
        with self.assertRaises(ValueError): builder.read_tc21(root)
        path.rmdir(); os.mkfifo(path)
        with self.assertRaises(ValueError): builder.read_tc21(root)
        path.unlink(); path.symlink_to('/dev/null')
        with self.assertRaisesRegex(ValueError,'Symlink'): builder.read_tc21(root)
        path.unlink(); path.symlink_to(ROOT / builder.TC21_INPUT)
        with self.assertRaisesRegex(ValueError,'Symlink'): builder.read_tc21(root)
        with tempfile.TemporaryDirectory() as other:
            link = Path(other) / 'root'; link.symlink_to(root, target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'Symlink'): builder.read_tc21(link)
        # An input directory component is checked too, before opening any file.
        path.unlink(); parent=path.parent; parent.rename(parent.with_name('saved'))
        parent.symlink_to(parent.with_name('saved'), target_is_directory=True)
        with self.assertRaisesRegex(ValueError,'Symlink'): builder.read_tc21(root)

    def test_output_oversize_directory_fifo_symlink_and_unchanged_failures(self):
        root = self.fixture(); builder.build(root); target = root / builder.OUTPUT
        target.write_bytes(b'x' * (256 * 1024 + 1)); before = target.read_bytes()
        for check in (False, True):
            with self.assertRaisesRegex(ValueError,'Oversized existing output'): builder.build(root, check=check)
            self.assertEqual(target.read_bytes(), before)
        target.unlink(); target.mkdir()
        with self.assertRaises(ValueError): builder.build(root)
        target.rmdir(); os.mkfifo(target)
        with self.assertRaises(ValueError): builder.build(root)
        target.unlink(); target.symlink_to(ROOT / builder.OUTPUT)
        with self.assertRaisesRegex(ValueError,'Symlink'): builder.build(root)
        target.unlink(); target.write_bytes(b'stale')
        with self.assertRaisesRegex(ValueError,'stale'): builder.build(root, check=True)
        self.assertEqual(target.read_bytes(), b'stale')
        (root / builder.TC21_INPUT).write_bytes(b'{}')
        for check in (False,True):
            with self.assertRaises(ValueError): builder.build(root, check=check)
            self.assertEqual(target.read_bytes(), b'stale')

    def test_full_renderer_validates_all_three_inputs(self):
        for key in ('status','source'):
            data = copy.deepcopy(self.data); data[key] = {}
            with self.assertRaises(ValueError): builder.render_html(builder.read_input(), builder.read_additional(), data)

    def test_both_collection_transition_records_reject_mutation(self):
        import test_combined_site_candidate as combined
        import test_method_analysis as method
        for module in (combined, method):
            record = module.TC21_TRANSITION_20261111
            self.assertEqual(module.validate_tc21_transition_20261111(record), record['after'])
            for key in record:
                changed = dict(record); changed[key] += 'x'
                with self.subTest(module=module.__name__, key=key):
                    with self.assertRaises(ValueError): module.validate_tc21_transition_20261111(changed)
            for changed in ([], {}, {**record, 'extra': 'no'}):
                with self.assertRaises(ValueError): module.validate_tc21_transition_20261111(changed)


if __name__ == '__main__': unittest.main()
