"""Localized EMDK source comparison; engineering checks, not reader/device tests."""
import copy
import hashlib
import re
import unittest
from unittest.mock import patch
from test_documentation_proposals import builder, Parser
from test_emdk_proposal_integration import CID, digest


class EmdkBeforeAfterTests(unittest.TestCase):
    def data(self):
        return builder.read_input()

    def test_original_proposal_and_all_noncomparison_fields_remain_pinned(self):
        case=self.data()['cases'][4]
        original={k:v for k,v in case.items() if k!='comparison_presentation'}
        original['documentation_annotations']=[]
        self.assertEqual(digest(original),builder.EMDK_CASE_SHA256)
        self.assertEqual(case['grammarly_review'],'EXACT_SAVED_TEXT_RECOVERED')
        self.assertEqual(case['comparison_presentation']['language_review'],'GRAMMARLY_REVIEWED_EXACT_READBACK')
        self.assertEqual(case['comparison_presentation']['language_scope'],
                         'NEW_ANNOTATIONS_LOCATION_LABELS_AND_COMPARISON_COPY_ONLY; EXISTING_PROPOSAL_REVIEW_UNCHANGED')
        self.assertEqual(self.data()['language_review']['emdk_scope'],
                         'RECOVERED_PROPOSAL_PROSE_ONLY_NOT_SOURCE_METADATA_OR_TECHNICAL_APPROVAL')

    def test_language_readback_hash_matches_all_new_editorial_copy(self):
        case=self.data()['cases'][4];p=case['comparison_presentation'];notes=case['documentation_annotations']
        text='\n\n'.join([p[k] for k in ('before_heading','after_heading','placement_label','source_scope')]+[n['editorial_note'] for n in notes]+[n['location'] for n in notes])+'\n'
        self.assertEqual(hashlib.sha256(text.encode()).hexdigest(),p['language_review_sha256'])
        self.assertEqual(p['language_review_sha256'],'00e47683c9950cbf5525a460cf9818c986b0ea689604cce93a5db6ef64732f82')
        self.assertIn('separate explanations for the runtime and plug-in',text)

    def test_three_exact_excerpts_and_canonical_page_quote_budget(self):
        data=self.data();case=data['cases'][4];notes=case['documentation_annotations']
        self.assertEqual([n['original_excerpt'] for n in notes],[
            "compileOnly 'com.symbol:emdk:x.x.x'",
            'versions 11.0 and 13.0 are functionally identical and interchangeable',
            'Requires EMDK for Android plug-in 14.0.0'])
        sources={s['id']:s for s in data['sources']};words={}
        for n in notes:
            url=sources[n['source_id']]['url'].split('#',1)[0]
            words[url]=words.get(url,0)+len(n['original_excerpt'].split())
        self.assertEqual(sorted(words.values()),[2,15])
        self.assertTrue(all(n<=25 for n in words.values()))
        self.assertEqual(len(words),2)

    def test_before_and_after_have_clear_order_target_and_limits(self):
        data=self.data();case=data['cases'][4];html=builder.render_html(data)
        before='Before: current documentation';after='After: proposed addition (not applied)'
        self.assertEqual(html.count(before),1);self.assertEqual(html.count(after),1)
        self.assertLess(html.index(before),html.index(after))
        self.assertLess(html.index('annotations-'+CID),html.index('proposed_insertion-'+CID))
        fifth=builder.render_case(case,data,5)
        for text in ['Proposed insertion location','step 1(c)',
                     '11 November 2026','connects existing explanations',
                     'does not report a reproduced software error or an applied documentation change',
                     'Keep this dependency example','Keep the official runtime note unchanged',
                     'Keep this release requirement unchanged']:
            self.assertIn(text,fifth)
        self.assertIn(builder.blocks(case['proposed_insertion']),fifth)
        self.assertEqual(fifth.count('class="document-card"'),7)

    def test_comparison_has_no_unreviewed_fields(self):
        data=self.data();case=data['cases'][4]
        self.assertEqual(digest({'annotations':case['documentation_annotations'],
                                'presentation':case['comparison_presentation']}),builder.EMDK_COMPARISON_SHA256)
        for field in case['comparison_presentation']:
            bad=self.data();bad['cases'][4]['comparison_presentation'][field]+=' altered'
            with self.subTest(field=field),self.assertRaises(ValueError):builder.render_html(bad)
        for change in [{},None,'not a map',{'language_review':'APPROVED'}]:
            bad=self.data();bad['cases'][4]['comparison_presentation']=change
            with self.subTest(value=change),self.assertRaises((ValueError,TypeError,KeyError)):builder.render_html(bad)
        bad=self.data();bad['cases'][4]['comparison_presentation']['extra']='not reviewed'
        with self.assertRaises(ValueError):builder.render_html(bad)

    def test_each_annotation_field_and_identity_is_exactly_bound(self):
        for i,note in enumerate(self.data()['cases'][4]['documentation_annotations']):
            for key in note:
                bad=self.data();bad['cases'][4]['documentation_annotations'][i][key]+=' changed'
                with self.subTest(index=i,field=key),self.assertRaises((ValueError,KeyError)):builder.render_html(bad)
        for operation in ['reverse','clear','duplicate','extra']:
            bad=self.data();notes=bad['cases'][4]['documentation_annotations']
            if operation=='reverse':notes.reverse()
            elif operation=='clear':notes.clear()
            elif operation=='duplicate':notes.append(copy.deepcopy(notes[0]))
            else:notes[0]['unreviewed']='value'
            with self.subTest(operation=operation),self.assertRaises(ValueError):builder.render_html(bad)

    def test_canonical_budget_does_not_reset_at_about_fragments(self):
        bad=self.data();case=bad['cases'][4]
        case['documentation_annotations'][1]['original_excerpt']='word '*13
        case['documentation_annotations'][2]['original_excerpt']='word '*13
        # Even updating the reviewed digest cannot silently evade the canonical-page cap.
        pin=digest({'annotations':case['documentation_annotations'],'presentation':case['comparison_presentation']})
        with patch.object(builder,'EMDK_COMPARISON_SHA256',pin),self.assertRaisesRegex(ValueError,'canonical-page'):
            builder.render_html(bad)

    def test_renderer_escapes_new_presentation_and_annotations(self):
        data=self.data();case=data['cases'][4];attack='<img src=x onerror="bad()"> &'
        for field in ['before_heading','after_heading','placement_label','source_scope']:
            case['comparison_presentation'][field]=attack
        for note in case['documentation_annotations']:
            for field in ['location','original_excerpt','editorial_note']:note[field]=attack
        case['target_placement']=attack
        html=builder.render_case(case,data,5)
        self.assertNotIn(attack,html);self.assertIn('&lt;img',html)
        self.assertFalse(any(tag in ('img','script') for tag,_ in Parser(html).elements))

    def test_no_double_fragment_or_new_source_destination(self):
        data=self.data();html=builder.render_case(data['cases'][4],data,5)
        for tag,attrs in Parser(html).elements:
            if tag=='a' and attrs['href'].startswith('https://'):
                self.assertLessEqual(attrs['href'].count('#'),1)
                self.assertIn(attrs['href'],builder.ALLOWED_URLS)
        self.assertEqual(len(data['cases']),5);self.assertEqual(len(data['sources']),17)
        self.assertEqual(data['counts']['model_runs'],0);self.assertEqual(data['counts']['device_runs'],0)
