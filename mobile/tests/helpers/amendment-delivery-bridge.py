"""Real amendment coordinator/renderer; all provider/database adapters intercepted."""
import asyncio
import base64
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from lib import native_standalone_forms as drafts
from tests.test_native_amendment_delivery import AmendmentDeliveryFixture, api, base

case = json.load(sys.stdin)
fixture = AmendmentDeliveryFixture(unittest.TestCase(), case.get('buyers', 2), case.get('sellers', 2))
project = lambda row: drafts.project(base.USER, row, base.RECORD_ID, {'TREC-39-11': api._parse_trec_39_11_draft})
with fixture.offline():
    agreement = project(fixture.row)
    send_body, review = fixture.prepared()
    receipt = asyncio.run(api._native_amendment_signing_delivery(base.USER, send_body))
    sent = project(fixture.row)
    pdf = base64.b64decode(fixture.document['files'][0]['file_base64'])
recovery = AmendmentDeliveryFixture(unittest.TestCase(), case.get('buyers', 2), case.get('sellers', 2))
with recovery.offline():
    request = recovery.rejected()
    tracked = project(recovery.row)
    recovery_review = asyncio.run(api._native_amendment_signing_recovery(base.USER, request))
    recovery_pdf, headers = asyncio.run(api._native_amendment_signing_recovery(base.USER, recovery.resume(request, recovery_review, True), include_pdf=True))
    recovery_body = recovery.resume(request, recovery_review)
    recovered = asyncio.run(api._native_amendment_signing_recovery(base.USER, recovery_body, send=True))
    recovered_agreement = project(recovery.row)
    discovery = deepcopy(review)
    discovery['readyForDelivery'] = False
    for row in discovery['recipients']:
        row['email'] = ''
print(json.dumps({'userId': base.USER['id'], 'agreement': agreement, 'review': review, 'discovery': discovery,
    'sendBody': send_body, 'receipt': {'status': 'ok', 'signwell': receipt}, 'sent': sent,
    'pdf': base64.b64encode(pdf).decode(), 'tracked': tracked, 'recovery': recovery_review,
    'recoveryBody': recovery_body, 'recoveryPdf': base64.b64encode(recovery_pdf).decode(), 'recoveryHeaders': headers,
    'recoveredReceipt': {'status': 'ok', 'signwell': recovered}, 'recoveredAgreement': recovered_agreement}))
