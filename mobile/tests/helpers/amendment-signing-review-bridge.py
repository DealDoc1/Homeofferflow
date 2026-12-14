"""Actual owned parser/render/signing-review service over fictional mocks only."""
import base64
from copy import deepcopy
import json
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from lib import native_standalone_forms as drafts
from tests.test_native_amendment_signing_review import AmendmentSigningReviewTests
from tests.test_native_standalone_forms import payload
from tests.test_txr1101_api import api, USER, SOURCE_ID
from tests.test_native_listing_draft_api import ID

value = json.load(sys.stdin)
fixture = AmendmentSigningReviewTests()
fixture.setUp()
answers = deepcopy(payload('TREC-39-11')['answers'])
answers.update(buyerNames=['Élodie QA 李', 'José QA'][:value.get('buyers', 1)],
               sellerNames=['Zoë QA', 'Seller Two QA'][:value.get('sellers', 1)])
parsed = api._parse_trec_39_11_draft({'formCode': 'TREC-39-11', 'formSourceId': SOURCE_ID, **answers})
fixture.row.update(client_names=parsed['client_names'], agreement_data=parsed['agreement_data'])
agreement = drafts.project(USER, fixture.row, ID, {'TREC-39-11': api._parse_trec_39_11_draft})
discovery = fixture.call()
prepared = fixture.ready()
pdf, headers = fixture.call({**fixture.body, 'action': 'preview_native_amendment_signing',
                             'confirmedPacketFingerprint': prepared['packetFingerprint']})
fixture.http.post.assert_not_called()
fixture.http.patch.assert_not_called()
print(json.dumps({'userId': USER['id'], 'agreement': agreement, 'discovery': discovery, 'prepared': prepared,
                  'pdf': base64.b64encode(pdf).decode(), 'headers': headers}))
