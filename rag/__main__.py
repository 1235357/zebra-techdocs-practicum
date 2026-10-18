"""Offline preflight CLI. It deliberately has no provider/credential switch."""
import argparse
import json
from pathlib import Path

from . import RagEngine, RunContext, ValidationError, load_corpus, strict_json
from .schema import MAX_BYTES


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        raise ValidationError('INVALID_INPUT', 'Invalid CLI arguments; use --help for accepted options.')


def _read(path):
    try:
        with Path(path).open('rb') as stream:
            data = stream.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValidationError('INVALID_INPUT', 'Input file exceeds 2 MiB.')
        return data
    except OSError as exc:
        raise ValidationError('INVALID_INPUT', 'An input file could not be read.') from exc


def main(argv=None):
    parser = _Parser(description='Module 04 offline retrieval/preflight; no model is called.')
    parser.add_argument('--fixture-demo', action='store_true')
    parser.add_argument('--corpus')
    parser.add_argument('--corpus-sha256')
    parser.add_argument('--cases')
    parser.add_argument('--case-set-sha256')
    parser.add_argument('--case-id')
    parser.add_argument('--general-guidance', action='store_true')
    try:
        args = parser.parse_args(argv)
        external = (args.corpus, args.corpus_sha256, args.cases,
                    args.case_set_sha256, args.case_id)
        if args.fixture_demo:
            if any(value is not None for value in external):
                raise ValidationError('INVALID_INPUT', 'Choose fixture demo or externally pinned inputs, not both.')
            fixture_root = Path(__file__).parent / 'fixtures'
            pins = strict_json(_read(fixture_root / 'pins.json'))
            corpus_raw = strict_json(_read(fixture_root / 'corpus.json'))
            corpus = load_corpus(corpus_raw, expected_sha256=pins['corpus_sha256'], allow_fixtures=True)
            run_context = RunContext.from_case_set(
                _read(fixture_root / 'cases.json'), expected_sha256=pins['case_set_sha256'],
                case_id='fixture-demo-01', allow_fixtures=True)
        else:
            if not all(value is not None for value in external):
                raise ValidationError('INVALID_INPUT', 'Supply --fixture-demo or all five pinned-input options.')
            corpus = load_corpus(strict_json(_read(args.corpus)), expected_sha256=args.corpus_sha256)
            run_context = RunContext.from_case_set(
                _read(args.cases), expected_sha256=args.case_set_sha256, case_id=args.case_id)
        engine = RagEngine(corpus, guidance_only=args.general_guidance)
        output = engine.answer(run_context.question, dict(run_context.context), run_context=run_context)
        print(json.dumps(output, ensure_ascii=False, indent=2, allow_nan=False))
        return 0
    except ValidationError as exc:
        print(json.dumps({'schema_version': 1, 'error': {'code': exc.code, 'message': exc.message}}))
        return 2
    except Exception:
        print(json.dumps({'schema_version': 1, 'error': {'code': 'INTERNAL_ERROR', 'message': 'Preflight could not complete due to an internal error.'}}))
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
