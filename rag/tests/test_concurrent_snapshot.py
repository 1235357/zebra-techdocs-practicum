"""Overlapping synthetic requests finish in reverse order with reused IDs."""
from concurrent.futures import ThreadPoolExecutor
import json
from threading import Event
import unittest

from rag import FixtureAdapter, RagEngine
from rag.tests.helpers import document, fixture_corpus, fixture_run_context, response


class ConcurrentSnapshotTests(unittest.TestCase):
    def test_overlapping_requests_bind_text_url_version_hash_and_input_independently(self):
        original = document(text='Alpha is the original synthetic passage.')
        original['url'] = 'https://example.invalid/original'
        original['document_version'] = 'original-document'
        replacement = document(text='Alpha is the replacement synthetic passage.')
        replacement['url'] = 'https://example.invalid/replacement'
        replacement['document_version'] = 'replacement-document'
        corpus_a, corpus_b = fixture_corpus([original]), fixture_corpus([replacement])
        engine = RagEngine(corpus_a)
        case = fixture_run_context()
        started, release = Event(), Event()

        def delayed_fixture(request):
            started.set()
            if not release.wait(timeout=5):
                raise TimeoutError('Synthetic scheduling timeout')
            return response(quote=original['text'])

        with ThreadPoolExecutor(max_workers=1) as executor:
            pending_a = executor.submit(engine.answer, 'alpha', {}, run_context=case,
                                        adapter=FixtureAdapter(delayed_fixture))
            try:
                self.assertTrue(started.wait(timeout=3), 'First request did not reach its callback.')
                engine.corpus = corpus_b
                output_b = engine.answer('alpha', {}, run_context=case,
                                         adapter=FixtureAdapter(lambda request: response(quote=replacement['text'])))
            finally:
                release.set()
            output_a = pending_a.result(timeout=3)

        self.assertNotEqual(output_a['run']['run_id'], output_b['run']['run_id'])
        self.assertNotEqual(output_a['retrieval']['retrieval_id'], output_b['retrieval']['retrieval_id'])
        for output, corpus, source in ((output_a, corpus_a, original), (output_b, corpus_b, replacement)):
            with self.subTest(source=source['document_version']):
                self.assertEqual(output['execution']['fixture_check'], 'PASS')
                self.assertEqual(output['execution']['status'], 'NOT_RUN')
                self.assertFalse(output['execution']['invoked'])
                self.assertEqual(output['run']['settings']['corpus_sha256'], corpus.sha256)
                self.assertEqual(output['run']['settings']['source_content_sha256'], {'doc-a': source['content_sha256']})
                user = json.loads(json.loads(output['run']['input'])[1]['content'])
                self.assertEqual(user['evidence'][0]['text'], source['text'])
                detail = output['citation_details'][0]
                for field in ('url', 'document_version', 'content_sha256'):
                    self.assertEqual(detail[field], source[field])
                self.assertEqual(detail['quote'], source['text'])
        self.assertEqual(engine.corpus.sha256, corpus_b.sha256)
