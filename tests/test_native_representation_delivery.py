"""Real render -> native contact proof -> tracked delivery, entirely fictional."""
import asyncio
import base64
import copy
import json
import unittest
from unittest.mock import AsyncMock, Mock, patch
from tests import test_representation_packet_selection as packets
from tests import test_txr_render_send_snapshot as fixtures

API = fixtures.MODULE


class NativeRepresentationDeliveryTests(unittest.TestCase):
    def specimen(self, code='TXR-1507', role='associate', count=1, selected=False):
        f = packets.PacketFixture(self, code, role, count, long=count == 2)
        if not selected: del f.row['agreement_data']['document_package']
        return f

    def body(self, f):
        return {'reviewProtocolVersion': 1, 'agreementId': fixtures.RECORD_ID,
                'expectedAgreementVersion': f.row['updated_at'], 'clientEmails': list(f.emails),
                **({'brokerSigner': copy.deepcopy(f.broker_signer)} if f.broker_signer else {})}

    def prepare(self, f):
        body = self.body(f)
        return body, asyncio.run(API._native_representation_signing_review(fixtures.USER, body))

    def send_body(self, body, review):
        return {**body, 'confirmedRecipients': copy.deepcopy(review['recipients']),
                'confirmedPacketFingerprint': review['packetFingerprint']}

    def test_both_forms_signers_and_selected_documents_deliver_only_the_confirmed_pdf_and_contacts(self):
        for code in ('TXR-1507', 'TXR-1501'):
            for role in ('associate', 'broker'):
                for count, selected in ((1, False), (2, True)):
                    with self.subTest(code=code, role=role, count=count, selected=selected):
                        f = self.specimen(code, role, count, selected)
                        with f.offline():
                            body, review = self.prepare(f)
                            self.assertTrue(review['readyForDelivery'])
                            self.assertEqual(f.client.post.await_count, 0)
                            pdf, headers = asyncio.run(API._native_representation_signing_review(fixtures.USER,
                                {**body, 'confirmedPacketFingerprint': review['packetFingerprint']}, include_pdf=True))
                            self.assertEqual(headers['X-HomeOfferFlow-Packet-Fingerprint'], review['packetFingerprint'])
                            result = asyncio.run(API._send_txr_agreement_for_signature(fixtures.USER, self.send_body(body, review)))
                        self.assertEqual(result['agreementId'], fixtures.RECORD_ID)
                        self.assertTrue(result['deliveryConfirmed'])
                        self.assertEqual(result['deliveryState'], 'sent')
                        self.assertEqual(result['reviewedAgreementVersion'], body['expectedAgreementVersion'])
                        self.assertEqual(result['packetFingerprint'], review['packetFingerprint'])
                        self.assertEqual(result['recipientCount'], count + 1)
                        self.assertEqual(base64.b64decode(f.document['files'][0]['file_base64']), pdf)
                        self.assertEqual(f.document['recipients'], [{k: r[k] for k in ('id', 'name', 'email')} for r in review['recipients']])
                        self.assertFalse(f.document['apply_signing_order'])
                        self.assertEqual(f.sends, 1)

    def test_independent_broker_is_entered_explicitly_without_a_brokerage_seat(self):
        f = self.specimen(role='broker');f.independent = True
        f.profile.update(brokerage_name='Independent Office', brokerage_license='1234567')
        f.broker_signer = {'name': 'Selected Broker', 'email': 'chosen-broker@example.test'}
        with f.offline():
            body, review = self.prepare(f)
            self.assertEqual(review['recipients'][-1]['email'], 'chosen-broker@example.test')
            result = asyncio.run(API._send_txr_agreement_for_signature(fixtures.USER, self.send_body(body, review)))
        self.assertTrue(result['deliveryConfirmed']);self.assertEqual(f.sends, 1)
        self.assertEqual(f.row['agreement_data']['broker_signer'], f.broker_signer)

    def test_changed_version_contacts_source_identity_iabs_or_render_race_stops_before_provider_create(self):
        for defect in ('version', 'client', 'professional', 'source', 'iabs', 'notice', 'edit_during_render', 'proof', 'confirmation'):
            with self.subTest(defect=defect):
                f = self.specimen(selected=True)
                with f.offline():
                    body, review = self.prepare(f)
                    send = self.send_body(body, review)
                    if defect == 'version': f.row['updated_at'] = '2026-12-08T12:00:00Z'
                    if defect == 'client': send['clientEmails'] = ['new@example.test']
                    if defect == 'professional': f.profile['agent_name'] = 'New current account name'
                    if defect == 'source': f.source_bytes += b'\n% source changed\n'
                    if defect == 'iabs': f.iabs_bytes = packets.pdf('CHANGED QA IABS')
                    if defect == 'notice': f.notice_source['source_revision'] = 'new-revision'
                    if defect == 'edit_during_render': f.edit_during_download = True
                    if defect == 'proof': send['confirmedPacketFingerprint'] = 'a' * 64
                    if defect == 'confirmation': send['confirmedRecipients'][0]['email'] = 'wrong@example.test'
                    with self.assertRaises((ValueError, RuntimeError, PermissionError)):
                        asyncio.run(API._send_txr_agreement_for_signature(fixtures.USER, send))
                self.assertEqual(f.client.post.await_count, 0)
                self.assertEqual(f.client.patch.await_count, 0)
                self.assertIsNone(f.document)

    def test_duplicate_emails_missing_contacts_and_wrong_protocol_do_not_prepare_a_request(self):
        for defect in ('client_agent_duplicate', 'client_duplicate', 'missing', 'nonstring', 'protocol_bool', 'protocol_missing'):
            with self.subTest(defect=defect):
                f = self.specimen(count=2)
                body = self.body(f)
                if defect == 'client_agent_duplicate': body['clientEmails'][0] = fixtures.USER['email']
                if defect == 'client_duplicate': body['clientEmails'][1] = body['clientEmails'][0]
                if defect == 'missing': body['clientEmails'] = []
                if defect == 'nonstring': body['clientEmails'][0] = {'email': 'not-an-address'}
                if defect == 'protocol_bool': body['reviewProtocolVersion'] = True
                if defect == 'protocol_missing': body.pop('reviewProtocolVersion')
                with f.offline(), self.assertRaises(ValueError):
                    asyncio.run(API._native_representation_signing_review(fixtures.USER, body))
                self.assertEqual(f.client.post.await_count, 0)
                self.assertEqual(f.client.patch.await_count, 0)

    def test_confirmed_pdf_rejects_changed_contacts_without_creating_or_sending(self):
        f = self.specimen()
        with f.offline():
            body, review = self.prepare(f)
            with self.assertRaisesRegex(ValueError, 'packet or contacts changed'):
                asyncio.run(API._native_representation_signing_review(fixtures.USER,
                    {**body, 'clientEmails': ['changed@example.test'], 'confirmedPacketFingerprint': review['packetFingerprint']}, include_pdf=True))
        self.assertEqual(f.client.post.await_count, 0)

    def test_ambiguous_send_preserves_one_provider_document_and_native_calls_cannot_replay_it(self):
        f = self.specimen();original = f.post
        async def post(url, **kwargs):
            if url.endswith('/send'): raise TimeoutError('fictional lost response')
            return await original(url, **kwargs)
        f.client.post.side_effect = post
        with f.offline():
            body, review = self.prepare(f);send = self.send_body(body, review)
            with self.assertRaises(API.signwell_delivery.DeliveryPending):
                asyncio.run(API._send_txr_agreement_for_signature(fixtures.USER, send))
            self.assertEqual(f.row['signwell_document_id'], 'provider-id')
            for action in (lambda: API._send_txr_agreement_for_signature(fixtures.USER, send),
                           lambda: API._native_representation_signing_review(fixtures.USER, body)):
                with self.assertRaises((ValueError, PermissionError)):
                    asyncio.run(action())
        self.assertEqual(sum(c.args[0].endswith('/documents') for c in f.client.post.call_args_list), 1)
        self.assertEqual(sum(c.args[0].endswith('/send') for c in f.client.post.call_args_list), 1)
        self.assertEqual(f.row['agreement_data']['_hof_signature_delivery']['phase'], 'sending')

    def test_new_http_send_action_requires_version_one_before_the_existing_delivery_adapter(self):
        from io import BytesIO
        from types import SimpleNamespace
        for version in (None, True, 1):
            body = {'action': 'send_native_representation_for_signature', 'reviewProtocolVersion': version}
            raw = json.dumps(body).encode();fake = SimpleNamespace(path='/api/admin-dashboard', headers={'authorization': 'Bearer fictional', 'Content-Length': str(len(raw))}, rfile=BytesIO(raw))
            send = AsyncMock(return_value={'ok': True});output = Mock()
            with patch.object(API, 'SUPABASE_URL', 'https://fictional.example.test'), patch.object(API, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), patch.object(API, '_verified_user', AsyncMock(return_value=fixtures.USER)), patch.object(API, '_send_txr_agreement_for_signature', send), patch.object(API, '_json', output):
                API.handler.do_POST(fake)
            if version is not True and version == 1:
                send.assert_awaited_once_with(fixtures.USER, body)
                self.assertEqual(output.call_args.args[1], 200)
            else:
                send.assert_not_awaited();self.assertEqual(output.call_args.args[1], 400)

    def test_disabled_or_unconfigured_signing_never_advertises_delivery_readiness(self):
        for name, value in (('TXR_SIGNING_ENABLED', False), ('SIGNWELL_ENABLED', False), ('SIGNWELL_API_KEY', '')):
            f = self.specimen()
            with f.offline(), patch.object(API, name, value), self.assertRaises(PermissionError):
                asyncio.run(API._native_representation_signing_review(fixtures.USER, self.body(f)))
            self.assertEqual(f.downloads, 0)
            self.assertEqual(f.client.post.await_count, 0)

    def test_actual_native_preparation_and_send_dtos_match_shared_server_review_and_receipt(self):
        import subprocess
        for code in ('TXR-1507', 'TXR-1501'):
            with self.subTest(code=code):
                f = self.specimen(code, selected=True)
                f.row['form_source_id'] = '33333333-3333-4333-8333-333333333333'
                f.source['id'] = f.row['form_source_id']
                with f.offline():
                    body, review = self.prepare(f)
                    original = copy.deepcopy(f.row)
                    result = asyncio.run(API._send_txr_agreement_for_signature(fixtures.USER, self.send_body(body, review)))
                script = """import {readFileSync} from 'node:fs';import {prepareRepresentationDelivery,sendRepresentationPacket,projectRepresentationSource} from './mobile/src/api/representation-drafts.mjs';const x=JSON.parse(readFileSync(0,'utf8'));const a=projectRepresentationSource(x.row,{userId:x.user,agreementId:x.row.id});const client={auth:{getSession:async()=>({data:{session:{user:{id:x.user},access_token:'fixture'}}})}};const calls=[];const options={fetchImpl:async(url,init)=>{const body=JSON.parse(init.body);calls.push(body);return new Response(JSON.stringify(body.action==='review_native_representation_signing'?x.review:{status:'ok',signwell:x.result}),{headers:{'Content-Type':'application/json'}});}};const r=await prepareRepresentationDelivery(client,x.user,a,{clientEmails:x.emails},options);const delivered=await sendRepresentationPacket(client,x.user,a,r,{...options,confirmed:true});console.log(JSON.stringify({calls,delivered}));"""
                child = subprocess.run(['node', '--input-type=module', '-e', script],
                    input=json.dumps({'row': original, 'review': review, 'result': result,
                                      'user': fixtures.USER['id'], 'emails': f.emails}),
                    text=True, capture_output=True, timeout=15)
                self.assertEqual(child.returncode, 0, child.stderr)
                output = json.loads(child.stdout)
                native_body = output['calls'][1]
                self.assertEqual(native_body['action'], 'send_native_representation_for_signature')
                self.assertEqual(native_body['expectedAgreementVersion'], body['expectedAgreementVersion'])
                self.assertEqual(native_body['confirmedRecipients'], [{k: r[k] for k in ('id', 'name', 'email')} for r in review['recipients']])
                self.assertEqual(native_body['confirmedPacketFingerprint'], review['packetFingerprint'])
                self.assertTrue(output['delivered']['confirmed'])
                self.assertEqual(output['delivered']['documentId'], result['documentId'])
