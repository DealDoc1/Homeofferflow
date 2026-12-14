"""Canonical parser/projection only; no rendering or external services."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from tests.test_txr1101_api import api
from lib.native_amendment_answers import project
value = json.load(sys.stdin)
parsed = api._parse_trec_39_11_draft(value)
print(json.dumps({'clientNames': parsed['client_names'], 'answers': project(parsed['agreement_data'])}))
