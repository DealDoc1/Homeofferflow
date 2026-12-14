"""Offline native acceptance bridge: real route/proof/rules, fictional identity.

No network, environment credentials, provider generation or database writes.
"""
import json
import sys
from unittest.mock import patch

from tests.test_contract_offer_terms import (
    ContractTermRouteTests, KEY, OWNER, candidates, terms,
)

request = json.load(sys.stdin)
if request['action'] == 'issue':
    normalized = terms.normalize_candidates(candidates(), 100)
    proof = terms.issue_review(OWNER, b'%PDF-fictional', normalized, KEY, now=1000)
    value = {
        'form': 'texas_resale', 'pageCount': 100, 'contractTermReviewVersion': 1,
        'termReview': proof,
        'checks': [{'key': key, 'status': 'needs_review', 'page': 100,
                    'note': 'Verify the fictional original.'}
                   for key in ('water', 'broker_compensation', 'addenda',
                               'seller_disclosure', 'dates', 'execution')],
    }
    result = {'status': 200, 'value': value}
elif request['action'] == 'score':
    # Route helper asserts no provider, quota or upload-store access.
    with patch.object(terms.time, 'time', return_value=request.get('now', 1001)):
        status, value = ContractTermRouteTests().call(
            request['body'], owner=request.get('owner', OWNER))
    result = {'status': status, 'value': value}
else:
    raise ValueError('Unknown offline contract-strength operation.')
json.dump(result, sys.stdout)
