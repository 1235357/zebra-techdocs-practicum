"""Request-local orchestration. No network, implicit logging, retry or fallback."""
from datetime import datetime, timezone
import math
import time
import uuid

from .adapters import (CallableAdapter, FixtureAdapter, ModelResponse,
                       NoModelAdapter, build_request, validate_response)
from .retrieval import select
from .schema import (Corpus, RunContext, UNBOUND_CASE_ID, ValidationError,
                     canonical_json, strict_json, module01_applicability_context)


TOOL_ACCESS = 'none granted by rag; external callback access unverified'
_ADAPTER_TYPES = (NoModelAdapter, FixtureAdapter, CallableAdapter)


def _uncertainties(retrieval):
    notes = [f'{i.code}: {i.detail}' for i in retrieval.issues]
    for hit in retrieval.hits:
        doc = hit.document
        notes.extend(f'{doc.evidence_id}: {note}' for note in doc.uncertainty)
        if doc.general_guidance:
            notes.append(f'{doc.evidence_id}: Document-scoped guidance from {doc.document_version}; this does not establish device compatibility.')
    if retrieval.guidance_only:
        notes.append('General-guidance scope only; no device-specific procedure or compatibility conclusion is established.')
    return list(dict.fromkeys(notes))


def _blank_answer(case_id, retrieval, status=None, note=None):
    result_status = status or (retrieval.status if retrieval.status != 'READY' else 'ERROR')
    notes = _uncertainties(retrieval)
    if note:
        notes.append(note)
    return {'case_id': case_id, 'status': result_status, 'answer': None,
            'clarifying_questions': list(retrieval.clarifying_questions) if result_status == 'NEEDS_CLARIFICATION' else [],
            'citations': [], 'uncertainty': list(dict.fromkeys(notes)), 'model_run_id': None}


def _execution(status, reason, *, invoked=False, fixture_invoked=False, fixture_check=None):
    return {'status': status, 'reason': reason, 'invoked': invoked,
            'fixture_invoked': fixture_invoked, 'fixture_check': fixture_check}


class RagEngine:
    def __init__(self, corpus, *, limit=3, guidance_only=False):
        self.corpus = corpus
        if type(limit) is not int or not 1 <= limit <= 10:
            raise ValidationError('INVALID_INPUT', 'limit must be an integer from 1 to 10.')
        if type(guidance_only) is not bool:
            raise ValidationError('INVALID_INPUT', 'guidance_only must be a boolean.')
        self.limit = limit
        self.guidance_only = guidance_only

    @property
    def corpus(self):
        return self._corpus

    @corpus.setter
    def corpus(self, value):
        if type(value) is not Corpus:
            raise ValidationError('INVALID_CORPUS', 'Use load_corpus to supply a validated Corpus.')
        self._corpus = value

    def retrieve(self, question, context):
        corpus, limit, guidance = self.corpus, self.limit, self.guidance_only
        return select(corpus, question, context, limit, guidance_only=guidance).to_dict()

    def answer(self, question, context, *, run_context=None, adapter=None):
        """Return an envelope; the caller chooses whether/where to persist it.

        A provider callback is caller-attested; invoking it does not independently
        authenticate a model vendor or prove the external provider was reached.
        """
        started = datetime.now(timezone.utc).isoformat()
        corpus, limit, guidance = self.corpus, self.limit, self.guidance_only
        retrieval = select(corpus, question, context, limit, guidance_only=guidance)
        mode = 'fixture' if corpus.kind == 'synthetic_fixture' else 'official'
        envelope = {'schema_version': 1, 'mode': mode, 'retrieval': retrieval.to_dict(),
                    'answer': _blank_answer(UNBOUND_CASE_ID, retrieval),
                    'execution': _execution('NOT_RUN', 'RUN_CONTEXT_REQUIRED'),
                    'run': None, 'citation_details': []}
        if any(i.code == 'INVALID_INPUT' for i in retrieval.issues):
            envelope['execution'] = _execution('NOT_RUN', 'INVALID_INPUT')
            return envelope

        chosen = NoModelAdapter() if adapter is None else adapter
        binding_error = self._binding_error(chosen, run_context, retrieval, mode)
        if binding_error:
            envelope['answer'] = _blank_answer(UNBOUND_CASE_ID, retrieval, 'ERROR', binding_error)
            envelope['execution'] = _execution('BLOCKED', binding_error)
            return envelope
        if run_context is None:
            envelope['answer'] = _blank_answer(UNBOUND_CASE_ID, retrieval, note='RUN_CONTEXT_REQUIRED: No pinned case binding was supplied; this is a local preflight identity only.')
            return envelope

        # Capture immutable adapter metadata and a fresh copy of its JSON settings
        # before any callback. No later engine/corpus/settings lookups are used.
        model_context = (strict_json(run_context.model_context_json)
                         if run_context.model_context_json is not None else dict(retrieval.context))
        adapter_kind = chosen.kind
        display_name = chosen.model_display_name
        exact_version = chosen.model_exact_version
        provider_settings = strict_json(chosen.settings_json)
        unknowns = []
        if not provider_settings:
            unknowns.append('Provider settings were not supplied.')
        if exact_version is None:
            unknowns.append('Exact model version is unknown or no model is configured.')
        run_id = str(uuid.uuid4())
        run = {'run_id': run_id, 'case_set_sha256': run_context.case_set_sha256,
               'case_id': run_context.case_id, 'condition': 'C_retrieval',
               'model_display_name': display_name, 'model_exact_version': exact_version,
               'started_at': started,
               'settings': {'provider_settings': provider_settings,
                            'execution_kind': 'preflight', 'invoked': False,
                            'fixture_invoked': False, 'reason': 'PREFLIGHT',
                            'corpus_sha256': retrieval.corpus_sha256,
                            'retrieval_id': retrieval.retrieval_id,
                            'guidance_only': retrieval.guidance_only,
                            'source_content_sha256': {h.document.evidence_id: h.document.content_sha256 for h in retrieval.hits},
                            'partition': run_context.partition, 'case_kind': run_context.kind,
                            'unknowns': unknowns},
               'input': canonical_json({'question': retrieval.question, 'context': model_context}),
               'output': '', 'tool_access': TOOL_ACCESS, 'status': 'NOT_RUN',
               'latency_ms': None, 'cost': None}
        envelope['run'] = run
        envelope['answer'] = _blank_answer(run_context.case_id, retrieval)
        if retrieval.status != 'READY':
            reason = retrieval.issues[0].code if retrieval.issues else retrieval.status
            run['settings']['reason'] = reason
            envelope['execution'] = _execution('NOT_RUN', reason)
            return envelope

        request = build_request(retrieval, model_context=model_context)
        run['input'] = request.input_text
        if not chosen.available:
            run['settings']['reason'] = 'MODEL_NOT_CONFIGURED'
            envelope['answer'] = _blank_answer(run_context.case_id, retrieval, 'ERROR', 'MODEL_NOT_CONFIGURED: No authorized model integration is configured; no answer was generated.')
            envelope['execution'] = _execution('NOT_RUN', 'MODEL_NOT_CONFIGURED')
            return envelope

        fixture = adapter_kind == 'fixture'
        run['settings']['execution_kind'] = 'synthetic_fixture' if fixture else 'official_model'
        run['settings']['invoked'] = not fixture
        run['settings']['fixture_invoked'] = fixture
        response = None
        validated = None
        reason = 'RESPONSE_VALIDATED'
        start_clock = time.perf_counter()
        try:
            # An attempted callback can throw before contacting a provider. This
            # boundary records the attempt; provider execution is not authenticated.
            try:
                response = chosen.generate(request)
            finally:
                # Latency measures the callback attempt, including raised errors,
                # independently of response copying or validation below.
                if not fixture:
                    run['latency_ms'] = round((time.perf_counter() - start_clock) * 1000, 3)
            if type(response) is ModelResponse and type(response.text) is str:
                run['output'] = response.text
            elif type(response) is str:
                run['output'] = response  # Actual returned text, invalid protocol.
            if type(response) is ModelResponse and type(response.cost) in (int, float):
                try:
                    valid_cost = math.isfinite(response.cost) and response.cost >= 0
                except OverflowError:
                    valid_cost = False
                if valid_cost and not fixture:
                    run['cost'] = response.cost
            validated = validate_response(response, retrieval)
            if validated['status'] == 'ERROR':
                reason = 'MODEL_DECLARED_ERROR'
        except TimeoutError:
            reason = 'ADAPTER_TIMEOUT'
        except ValidationError:
            reason = 'RESPONSE_INVALID'
        except Exception:
            # Exception strings can contain credentials from a host callback.
            # Preserve the typed failure without copying arbitrary exception text.
            reason = 'ADAPTER_ERROR'
        processing_pass = reason == 'RESPONSE_VALIDATED'
        run['status'] = 'NOT_RUN' if fixture else ('PASS' if processing_pass else 'FAIL')
        run['settings']['reason'] = 'FIXTURE_ONLY' if fixture else reason
        envelope['execution'] = _execution(
            run['status'], 'FIXTURE_ONLY' if fixture else reason,
            invoked=not fixture, fixture_invoked=fixture,
            fixture_check=('PASS' if processing_pass else 'FAIL') if fixture else None)
        model_run_id = None if fixture else run_id
        if processing_pass:
            notes = _uncertainties(retrieval) + list(validated['uncertainty'])
            if fixture:
                notes.append('Synthetic fixture output only; no model was run.')
            if exact_version is None and not fixture:
                notes.append('Exact model version was not supplied by the integration.')
            statements = validated['statements']
            envelope['answer'] = {
                'case_id': run_context.case_id, 'status': validated['status'],
                'answer': '\n'.join(s['text'] for s in statements) if statements else None,
                'clarifying_questions': list(validated['clarifying_questions']),
                'citations': [{'claim': s['text'], 'evidence_id': s['evidence_id']} for s in statements],
                'uncertainty': list(dict.fromkeys(notes)), 'model_run_id': model_run_id}
            documents = {h.document.evidence_id: h.document for h in retrieval.hits}
            envelope['citation_details'] = [
                {'claim': s['text'], 'evidence_id': s['evidence_id'], 'quote': s['quote'],
                 'url': documents[s['evidence_id']].url,
                 'document_version': documents[s['evidence_id']].document_version,
                 'content_sha256': documents[s['evidence_id']].content_sha256}
                for s in statements]
        else:
            envelope['answer'] = _blank_answer(run_context.case_id, retrieval, 'ERROR', reason)
            if validated is not None:
                envelope['answer']['uncertainty'].extend(validated['uncertainty'])
            if fixture:
                envelope['answer']['uncertainty'].append('Synthetic fixture callback failed; no model was run.')
            envelope['answer']['model_run_id'] = model_run_id
        return envelope

    @staticmethod
    def _binding_error(adapter, run_context, retrieval, mode):
        if type(adapter) not in _ADAPTER_TYPES:
            return 'ADAPTER_INVALID'
        if adapter.kind == 'fixture' and mode != 'fixture':
            return 'MODE_MISMATCH'
        if adapter.kind == 'official' and mode != 'official':
            return 'MODE_MISMATCH'
        if run_context is None:
            return None
        if type(run_context) is not RunContext:
            return 'CASE_MISMATCH'
        if run_context.question != retrieval.question or run_context.context != retrieval.context:
            return 'CASE_MISMATCH'
        if run_context.model_context_json is not None:
            try:
                model_context = strict_json(run_context.model_context_json)
                if module01_applicability_context(model_context) != retrieval.context:
                    return 'CASE_MISMATCH'
            except (ValidationError, TypeError, ValueError):
                return 'CASE_MISMATCH'
        if run_context.verification_status != 'VERIFIED':
            return 'CASE_UNVERIFIED'
        if (run_context.kind == 'synthetic_fixture') != (mode == 'fixture'):
            return 'MODE_MISMATCH'
        return None


def retrieve(question, context, *, corpus, limit=3, guidance_only=False):
    return RagEngine(corpus, limit=limit, guidance_only=guidance_only).retrieve(question, context)
