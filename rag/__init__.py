"""Module 04 public API. See README for fixture and real-run boundaries."""
from .adapters import CallableAdapter, FixtureAdapter, ModelRequest, ModelResponse, NoModelAdapter
from .corpus import load_corpus
from .engine import RagEngine, retrieve
from .schema import RunContext, ValidationError, canonical_json, strict_json

__all__ = ['RagEngine', 'retrieve', 'load_corpus', 'RunContext', 'ValidationError',
           'CallableAdapter', 'FixtureAdapter', 'NoModelAdapter', 'ModelRequest',
           'ModelResponse', 'canonical_json', 'strict_json']
