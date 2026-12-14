from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
import json
import asyncio
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

import httpx
from lib import native_standalone_forms as native
from tests.test_native_listing_draft_api import NativeStore, ID, REQUEST, OTHER
from tests.test_txr1101_api import api, USER, SOURCE_ID, REAL_CLIENT


def payload(code='TXR-1506'):
    answers = {'consumerRole': 'buyer', 'additionalNotice': ' Agent-confirmed QA notice ', 'noticeAcknowledgment': True,
               'signerPlan': 'consumers_and_associate'} if code == 'TXR-1506' else {
                   'propertyAddress': '2 Fictional QA Road', 'otherBrokerAgreement': ['no'],
                   'unrepresentedAcknowledgment': True, 'signerPlan': 'associate_and_clients'}
    if code == 'TREC-62-0':
        answers = {'propertyAddress': '2 Fictional QA Road', 'buyerNames': ['Buyer QA'], 'sellerNames': ['José QA 李'],
                   'deliveryDate': '2026-12-09', 'sellerNoticeAcknowledgment': True}
    if code == 'TREC-38-8':
        answers = {'propertyAddress': '2 Fictional QA Road', 'buyerNames': ['José QA 李'], 'sellerNames': ['Seller QA'],
                   'terminationReasons': ['option_period', 'other'], 'otherTerminationBasis': 'Paragraph QA', 'terminationAcknowledgment': True}
    if code == 'TXR-1905':
        answers = {'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'reservationChoice':'undivided_interest','undividedInterest':'25.5','surfaceRights':'waived','mineralReviewAcknowledgment':True,'signerEmails':['qa0@example.test','qa1@example.test']}
    if code == 'TXR-1948':
        answers={'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'appraisalChoice':'additional_right','partialValue':'','additionalDays':'10','additionalValue':'400000',
            'appraisalReviewAcknowledgment':True,'signerEmails':['qa0@example.test','qa1@example.test']}
    if code=='TXR-1917':
        answers={'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'reviewTypes':['environmental','wetlands'],'terminationDays':'10','environmentalReviewAcknowledgment':True,'signerEmails':['qa0@example.test','qa1@example.test']}
    if code=='TXR-1954':
        answers={'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'leasedFixtureTypes':['solar_panels','other'],'leasedFixturesOther':'Fixture QA','assumedFixtureLeases':['solar_panels'],
            'assumedFixtureLeasesOther':'','buyerFirstCost':'250.50','removalChoice':'will_not','deliveryChoice':'not_received',
            'oralFixtureLeaseNotice':'','fixtureLeaseReviewAcknowledgment':True,'signerEmails':['qa0@example.test','qa1@example.test']}
    if code=='TXR-1953':
        answers={'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'leaseStatus':'assignment','deliveryChoice':'not_received','deliveryDays':'10','oralLeaseNotice':'',
            'explanation':'QA agreed explanation','residentialLeaseReviewAcknowledgment':True,'signerEmails':['qa0@example.test','qa1@example.test']}
    if code=='TXR-1919':
        answers={'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'creditDays':'10','creditDocuments':['credit_report','other'],'creditOther':'QA requested document',
            'firstLoanEnabled':True,'firstLoanLender':'QA Lender','firstLoanBalance':'200000','firstLoanPayment':'1500',
            'firstAssumptionFeeCap':'1000','firstInterestRateCap':'6.5','secondLoanEnabled':False,
            'secondLoanLender':'','secondLoanBalance':'','secondLoanPayment':'','secondAssumptionFeeCap':'','secondInterestRateCap':'',
            'varianceAdjustment':'cash','varianceTerminationThreshold':'5000','loanAssumptionReviewAcknowledgment':True,
            'signerEmails':['qa0@example.test','qa1@example.test']}
    if code=='TXR-1914':
        answers={'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'creditDays':'10','creditDocuments':['credit_report','other'],'creditOther':'QA requested document',
            'noteAmount':'250,000','interestRate':'6.25','paymentPlan':'one_payment','onePaymentDueAfterMonths':'12','onePaymentInterestTiming':'maturity',
            'installmentAmount':'','installmentInterestStyle':'','installmentBeginsAfterMonths':'','payoffAfterMonths':'','interestOnlyMonths':'',
            'propertyTransfer':'consent_required','casualtyInsurance':'required','escrow':'required','thirdPartyServicer':'will','escrowCostPaidBy':'buyer',
            'sellerFinancingReviewAcknowledgment':True,'signerEmails':['qa0@example.test','qa1@example.test']}
    if code=='TREC-39-11':
        answers={'propertyAddress':'2 Fictional QA Road','buyerNames':['José QA 李'],'sellerNames':['Seller QA'],
            'changes':['repairs'],'priceCash':'','priceFinancing':'','repairsText':'Agreed repairs — café 李.',
            'closingDate':'','sellerExpense':'','settlementExpenses':{'seller':{'type':'','value':''},'buyer':{'type':'','value':''}},
            'lenderRepairSeller':'','lenderRepairBuyer':'','optionFee':'','optionExtensionDate':'','optionFeeCredited':False,
            'buyerApprovalDate':'','otherModifications':'','amendmentReviewAcknowledgment':True}
    return {'action': 'create_native_standalone_draft', 'nativeStandaloneDraftVersion': 1, 'formCode': code,
            'formSourceId': SOURCE_ID, 'expectedSourceRevision': '06-15-26', 'requestId': REQUEST,
            'clientNames': ['José QA 李','Seller QA'] if code in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914','TREC-39-11'} else ['José QA 李'], 'answers': answers}


class NativeStandaloneTests(unittest.TestCase):
    def setUp(self):
        self.store = NativeStore('TXR-1506'); self.stack = ExitStack(); self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(api, 'SUPABASE_URL', 'https://fixture.supabase.test'))
        self.stack.enter_context(patch.object(api, 'SUPABASE_SERVICE_ROLE_KEY', 'qa-service-only'))
        transport = httpx.MockTransport(lambda request: self.store.handle(request))
        self.stack.enter_context(patch.object(api.httpx, 'AsyncClient', side_effect=lambda *a, **kw: REAL_CLIENT(*a, transport=transport, **kw)))

    def call(self, data, token='qa-token'):
        handler = api.handler.__new__(api.handler); handler.path = '/api/admin-dashboard'
        raw = json.dumps(data).encode(); handler.headers = {'authorization': 'Bearer ' + token, 'Content-Length': str(len(raw))}; handler.rfile = BytesIO(raw)
        result = []
        with patch.object(api, '_json', side_effect=lambda _, status, value: result.append((status, value))): handler.do_POST()
        self.assertEqual(len(result), 1); return result[0]

    def read(self, **changes):
        return self.call({'action': 'get_native_standalone_draft', 'nativeStandaloneDraftVersion': 1, 'agreementId': ID, **changes})

    def test_both_forms_use_actual_shared_parsers_source_checks_and_owned_idempotent_readback(self):
        for code in native.FIELDS:
            self.store = NativeStore(code); status, result = self.call(payload(code)); self.assertEqual(status, 201, result)
            row = result['agreement']; self.assertEqual(row['id'], ID); self.assertEqual(row['userId'], USER['id'])
            self.assertEqual(row['clientNames'], payload(code)['clientNames']); self.assertEqual(row['sourceRevision'], '06-15-26')
            self.assertEqual(len(row['creationFingerprint']), 64); self.assertFalse(row['deliveryReserved']); self.assertIsNone(row['documentId'])
            self.assertNotIn('brokerage_id', row); self.assertNotIn('signing_map_revision', row['answers'])
            self.assertEqual(self.call(payload(code))[0], 201); self.assertEqual(self.store.inserts, 1)
            self.assertEqual(self.read(), (200, result))

    def test_lost_malformed_and_untrusted_write_replies_recover_by_read_without_another_insert(self):
        for flag in ['lost', 'invalid_json', 'bad_insert', 'race']:
            self.store = NativeStore('TXR-1506'); setattr(self.store, flag, True)
            status, result = self.call(payload()); self.assertEqual(status, 201, (flag, result)); self.assertEqual(result['agreement']['id'], ID)
            self.assertEqual(self.store.inserts, 1)

    def test_same_reference_different_content_is_a_conflict_and_never_overwrites(self):
        self.call(payload()); original = deepcopy(self.store.record); data = payload(); data['answers']['additionalNotice'] = 'Different QA terms'
        status, result = self.call(data); self.assertEqual(status, 409, result); self.assertEqual(self.store.record, original); self.assertEqual(self.store.inserts, 1)

    def test_invalid_versions_authority_fields_missing_ack_and_stale_source_never_insert(self):
        changes = [{'nativeStandaloneDraftVersion': True}, {'nativeStandaloneDraftVersion': 0}, {'userId': USER['id']},
                   {'agreementId': ID}, {'formCode': 'TXR-1101'}, {'requestId': 'bad'}, {'expectedSourceRevision': 'stale'},
                   {'answers': {**payload()['answers'], 'profileDocuments': {}}},
                   {'answers': {**payload()['answers'], 'noticeAcknowledgment': False}},
                   {'answers': {**payload()['answers'], 'additionalNotice': {'PRIVATE': 'not text'}}}]
        for change in changes:
            status, result = self.call({**payload(), **change}); self.assertEqual(status, 400, (change, result))
        self.assertEqual(self.store.inserts, 0)

    def test_showing_requires_both_customer_statuses_and_explicit_limits_acknowledgement(self):
        self.store = NativeStore('TXR-1508'); data = payload('TXR-1508'); data['clientNames'].append('Second QA')
        self.assertEqual(self.call(data)[0], 400); data['answers']['otherBrokerAgreement'].append('yes')
        data['answers']['unrepresentedAcknowledgment'] = False; self.assertEqual(self.call(data)[0], 400)
        data['answers']['unrepresentedAcknowledgment'] = True; status, result = self.call(data)
        self.assertEqual(status, 201, result); self.assertEqual(result['agreement']['answers']['otherBrokerAgreement'], ['no', 'yes'])

    def test_authentication_and_owner_scoped_absence_never_expose_other_agents_document(self):
        self.assertEqual(self.call(payload(), token='invalid')[0], 401); self.assertEqual(self.store.inserts, 0)
        self.assertEqual(self.read()[1]['agreement'], None); self.call(payload()); self.store.record['agent_user_id'] = OTHER
        status, result = self.read(); self.assertEqual(status, 200); self.assertIsNone(result['agreement'])

    def test_native_fields_cannot_accidentally_write_through_old_legacy_actions(self):
        for code in native.FIELDS:
            self.store = NativeStore(code); status, _ = self.call({**payload(code), 'action': 'create_trec_' + code[5:].replace('-', '_') + '_draft' if code.startswith('TREC-') else 'create_txr_' + code[4:] + '_draft'})
            self.assertEqual(status, 400); self.assertEqual(self.store.inserts, 0)

    def test_read_projection_is_typed_sanitized_and_preserves_legacy_and_reserved_state(self):
        self.call(payload()); row = deepcopy(self.store.record); parsers = {'TXR-1506': api._parse_txr_1506_draft, 'TXR-1508': api._parse_txr_1508_draft}
        row['agreement_data']['_hof_signature_delivery'] = {'PRIVATE': 'PRIVATE'}
        projected = native.project(USER, row, ID, parsers); self.assertTrue(projected['deliveryReserved']); self.assertNotIn('PRIVATE', repr(projected))
        row['agreement_data'].pop('_hof_creation_fingerprint_v1'); self.assertIsNone(native.project(USER, row, ID, parsers)['creationFingerprint'])
        for change in [{'agent_user_id': OTHER}, {'form_source_id': 'bad'}, {'updated_at': 'bad'}, {'status': 'signed'}, {'source_revision': ''}, {'signwell_document_id': False}]:
            with self.assertRaises(RuntimeError): native.project(USER, {**row, **change}, ID, parsers)

    def test_read_failure_is_unconfirmed_instead_of_absent_and_does_not_insert(self):
        self.store.bad_read = True; self.assertEqual(self.call(payload())[0], 503); self.assertEqual(self.read()[0], 503); self.assertEqual(self.store.inserts, 0)

    def test_actual_native_wire_and_python_projection_interoperate_for_both_forms(self):
        bridge = Path(__file__).with_name('native_standalone_forms_contract.runtime.mjs')
        def node(value): return json.loads(subprocess.run(['node', str(bridge)], input=json.dumps(value), text=True, capture_output=True, check=True).stdout)
        for code in native.FIELDS:
            self.store = NativeStore(code); source = payload(code)
            values = ({'consumerOne': source['clientNames'][0], **source['answers']} if code == 'TXR-1506' else {
                'customerOne': source['clientNames'][0], 'propertyAddress': source['answers']['propertyAddress'],
                'otherBroker1': 'no', 'signerPlan': source['answers'].get('signerPlan', ''), 'unrepresentedAcknowledgment': True})
            if code == 'TREC-62-0':
                values = {'propertyAddress': source['answers']['propertyAddress'], 'buyerOne': 'Buyer QA', 'sellerOne': source['clientNames'][0],
                          'deliveryDate': source['answers']['deliveryDate'], 'sellerNoticeAcknowledgment': True}
            if code == 'TREC-38-8':
                values = {'propertyAddress': source['answers']['propertyAddress'], 'buyerOne': source['clientNames'][0], 'sellerOne': 'Seller QA',
                          'terminationReason:option_period': True, 'terminationReason:other': True, 'otherTerminationBasis': 'Paragraph QA', 'terminationAcknowledgment': True}
            if code in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'}:
                values = {key:value for key,value in source['answers'].items() if key not in {'buyerNames','sellerNames','signerEmails','reviewTypes','leasedFixtureTypes','assumedFixtureLeases','creditDocuments'}}
                values.update(buyerOne='José QA 李',sellerOne='Seller QA',buyerOneEmail=source['answers']['signerEmails'][0],sellerOneEmail=source['answers']['signerEmails'][1])
                if code=='TXR-1917':values.update({'reviewType:'+choice:True for choice in source['answers']['reviewTypes']})
                if code in {'TXR-1919','TXR-1914'}:values.update({'creditDocument:'+choice:True for choice in source['answers']['creditDocuments']})
                if code=='TXR-1954':
                    for group in ['leasedFixtureTypes','assumedFixtureLeases']:values.update({group+':'+choice:True for choice in source['answers'][group]})
            if code == 'TXR-1508':
                values.update(customerTwo='Second QA', otherBroker2='yes'); source['clientNames'].append('Second QA'); source['answers']['otherBrokerAgreement'].append('yes')
            if code == 'TREC-39-11':
                values={'propertyAddress':source['answers']['propertyAddress'],'buyerOne':'José QA 李','sellerOne':'Seller QA',
                    'amendmentChange:repairs':True,'repairsText':source['answers']['repairsText'],'amendmentReviewAcknowledgment':True}
            collected = node({'mode': 'collect', 'input': {'formCode': code, 'userId': USER['id'], 'initialValues': values}})
            self.assertEqual(collected, {'clientNames': source['clientNames'], **source['answers']})
            body = node({'mode': 'create', 'input': {'formCode': code, 'sourceId': SOURCE_ID, 'sourceRevision': source['expectedSourceRevision'], 'requestId': REQUEST,
                         'answers': collected}})
            self.assertEqual(body, source); status, value = self.call(body); self.assertEqual(status, 201, value)
            result = node({'mode': 'project', 'row': value['agreement'], 'context': {'userId': USER['id'], 'agreementId': ID, 'formCode': code}})
            self.assertEqual(result, value['agreement'])

    def test_backup_notice_keeps_only_seller_signers_calendar_date_and_explicit_ack(self):
        self.store = NativeStore('TREC-62-0'); body = payload('TREC-62-0')
        for patch_answers in [{'deliveryDate': ''}, {'deliveryDate': '2026-02-30'}, {'sellerNoticeAcknowledgment': False},
                              {'sellerNoticeAcknowledgment': 'true'}, {'buyerNames': ['José QA 李']}, {'sellerNames': 'PRIVATE'}]:
            changed = deepcopy(body); changed['answers'].update(patch_answers)
            self.assertEqual(self.call(changed)[0], 400)
        changed = deepcopy(body); changed['clientNames'] = ['Buyer QA']; self.assertEqual(self.call(changed)[0], 400)
        self.assertEqual(self.store.inserts, 0)
        status, value = self.call(body); self.assertEqual(status, 201, value)
        self.assertEqual(value['agreement']['clientNames'], ['José QA 李'])
        self.assertEqual(value['agreement']['answers']['buyerNames'], ['Buyer QA'])
        self.assertEqual(value['agreement']['answers']['deliveryDate'], '2026-12-09')
        self.assertEqual(self.store.record['agreement_data']['delivery_date'], '12/09/2026')
        self.assertEqual(self.store.provider_creates, 0); self.assertEqual(self.store.provider_sends, 0)

    def test_backup_notice_read_rejects_mismatched_seller_alias_and_preserves_source_recovery(self):
        self.store = NativeStore('TREC-62-0'); self.store.lost = True
        self.assertEqual(self.call(payload('TREC-62-0'))[0], 201); self.assertEqual(self.store.inserts, 1)
        self.assertEqual(self.read()[1]['agreement']['formCode'], 'TREC-62-0')
        self.store.record['client_names'] = ['Buyer QA']; self.assertEqual(self.read()[0], 503)

    def test_actual_native_saved_notice_is_selectable_and_compatible_in_seller_package(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        self.store = NativeStore('TREC-62-0'); self.assertEqual(self.call(payload('TREC-62-0'))[0], 201)
        row = deepcopy(self.store.record); package = package_row()
        package.update(agent_user_id=USER['id'], transaction_type='seller', document_codes=['TREC-62-0'])
        package['client_info'] = {'parties': [{'name': 'José QA 李', 'email': 'qa@example.test', 'role': 'seller'}], 'propertyAddress': '2 Fictional QA Road'}
        async def read(path):
            self.assertIn('agent_user_id=eq.' + USER['id'], path)
            if path.startswith('hof_standalone_agreements?'): return [deepcopy(row)]
            if path.startswith('hof_signing_source_reservations?'): return []
            if path.startswith('hof_custom_document_packages?'): return [deepcopy(package)]
            raise AssertionError(path)
        request = {'action': 'get_native_document_package_preparation', 'nativePackageDraftVersion': 1, 'packageId': package['id'], 'expectedVersion': 1}
        with patch.object(api, '_get', read):
            plan = asyncio.run(prep.describe(USER, request, read_rows=read, list_prepared=api._list_agent_document_package_prepared_drafts))
            self.assertTrue(plan['canPrepare']); self.assertEqual(plan['candidates'][0]['formCode'], 'TREC-62-0')
            checked = asyncio.run(prep.validate(USER, {**request, 'action': 'validate_native_document_package_preparation', 'agreementIds': [ID], 'disclosureIds': []},
                read_rows=read, validate_prepared=api._validate_agent_document_package_agreements))
        self.assertTrue(checked['compatible']); self.assertFalse(checked['sent'])
        self.assertEqual(self.store.inserts, 1); self.assertEqual(self.store.provider_creates, 0); self.assertEqual(self.store.provider_sends, 0)

    def test_termination_notice_reuses_all_printed_choices_and_buyer_only_signers(self):
        reasons = ['option_period', 'buyer_approval', 'property_approval', 'hoa_documents', 'seller_disclosure', 'appraisal', 'title_objections', 'other']
        for reason in reasons:
            self.store = NativeStore('TREC-38-8'); data = payload('TREC-38-8'); data['answers']['terminationReasons'] = [reason]
            status, value = self.call(data); self.assertEqual(status, 201, (reason, value))
            self.assertEqual(value['agreement']['clientNames'], ['José QA 李']); self.assertEqual(value['agreement']['answers']['sellerNames'], ['Seller QA'])
            self.assertEqual(value['agreement']['answers']['terminationReasons'], [reason])
            self.assertEqual(value['agreement']['answers']['otherTerminationBasis'], 'Paragraph QA' if reason == 'other' else '')
            self.assertEqual(self.store.provider_creates, 0); self.assertEqual(self.store.provider_sends, 0)

    def test_termination_notice_rejects_missing_unknown_duplicate_or_untyped_authority_before_insert(self):
        self.store = NativeStore('TREC-38-8'); data = payload('TREC-38-8')
        for changes in [{'terminationReasons': []}, {'terminationReasons': ['other'], 'otherTerminationBasis': ''},
                        {'terminationReasons': ['unknown']}, {'terminationReasons': ['option_period', 'option_period']},
                        {'terminationReasons': [True]}, {'terminationAcknowledgment': False}, {'terminationAcknowledgment': 'true'},
                        {'buyerNames': 'PRIVATE'}, {'sellerNames': ['José QA 李']}, {'otherTerminationBasis': 'x'*1201}, {'providerId': 'PRIVATE'}]:
            body = deepcopy(data); body['answers'].update(changes); self.assertEqual(self.call(body)[0], 400, changes)
        self.assertEqual(self.call({**data, 'clientNames': ['Seller QA']})[0], 400); self.assertEqual(self.store.inserts, 0)

    def test_termination_notice_lost_response_recovers_once_and_changed_reason_cannot_overwrite(self):
        self.store = NativeStore('TREC-38-8'); self.store.lost = True; data = payload('TREC-38-8')
        self.assertEqual(self.call(data)[0], 201); self.assertEqual(self.read()[1]['agreement']['formCode'], 'TREC-38-8')
        original = deepcopy(self.store.record); changed = deepcopy(data); changed['answers']['terminationReasons'] = ['appraisal']
        self.assertEqual(self.call(changed)[0], 409); self.assertEqual(self.store.record, original); self.assertEqual(self.store.inserts, 1)
        self.store.record['client_names'] = ['Seller QA']; self.assertEqual(self.read()[0], 503)

    def test_native_termination_notice_is_available_through_actual_buyer_package_picker_and_compatibility(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        self.store = NativeStore('TREC-38-8'); self.assertEqual(self.call(payload('TREC-38-8'))[0], 201)
        row = deepcopy(self.store.record); package = package_row(); package.update(agent_user_id=USER['id'], document_codes=['TREC-38-8'])
        package['client_info'] = {'parties': [{'name': 'José QA 李', 'email': 'qa@example.test', 'role': 'buyer'}], 'propertyAddress': '2 Fictional QA Road'}
        async def read(path):
            self.assertIn('agent_user_id=eq.' + USER['id'], path)
            if path.startswith('hof_standalone_agreements?'): return [deepcopy(row)]
            if path.startswith('hof_signing_source_reservations?'): return []
            if path.startswith('hof_custom_document_packages?'): return [deepcopy(package)]
            raise AssertionError(path)
        request = {'action': 'get_native_document_package_preparation', 'nativePackageDraftVersion': 1, 'packageId': package['id'], 'expectedVersion': 1}
        with patch.object(api, '_get', read):
            plan = asyncio.run(prep.describe(USER, request, read_rows=read, list_prepared=api._list_agent_document_package_prepared_drafts))
            self.assertTrue(plan['canPrepare']); self.assertEqual(plan['candidates'][0]['formCode'], 'TREC-38-8')
            checked = asyncio.run(prep.validate(USER, {**request, 'action': 'validate_native_document_package_preparation', 'agreementIds': [ID], 'disclosureIds': []},
                read_rows=read, validate_prepared=api._validate_agent_document_package_agreements))
        self.assertTrue(checked['compatible']); self.assertFalse(checked['sent']); self.assertEqual(self.store.provider_sends, 0)


class NativeMineralPackageTests(unittest.TestCase):
    setUp = NativeStandaloneTests.setUp
    call = NativeStandaloneTests.call
    read = NativeStandaloneTests.read

    def test_all_party_counts_and_printed_choices_roundtrip_through_real_native_handler(self):
        for count in (1, 2):
            for choice in ('all', 'undivided_interest'):
                for surface in ('waived', 'not_waived'):
                    self.store = NativeStore('TXR-1905'); data = payload('TXR-1905')
                    answers = data['answers']
                    if count == 2:
                        answers['buyerNames'].append('Second Buyer QA'); answers['sellerNames'].append('Second Seller QA')
                    data['clientNames'] = answers['buyerNames'] + answers['sellerNames']
                    answers['signerEmails']=[f'qa{i}@example.test' for i in range(len(data['clientNames']))]
                    answers.update(reservationChoice=choice, surfaceRights=surface, undividedInterest='' if choice == 'all' else '25.125')
                    status, result = self.call(data); self.assertEqual(status, 201, result)
                    self.assertEqual(result['agreement']['clientNames'], data['clientNames'])
                    self.assertEqual(result['agreement']['answers'], answers)
                    self.assertEqual(self.read(), (200,result)); self.assertEqual(self.call(data)[0],201)
                    self.assertEqual(self.store.inserts,1); self.assertEqual(self.store.provider_creates,0); self.assertEqual(self.store.provider_sends,0)

    def test_missing_terms_acknowledgment_opposing_party_and_contact_alias_never_insert(self):
        for change in ({'mineralReviewAcknowledgment':False},{'surfaceRights':'unknown'},{'reservationChoice':'unknown'},
                       {'undividedInterest':'101'},{'undividedInterest':'1.1234'},{'undividedInterest':''},
                       {'buyerNames':[]},{'sellerNames':[]},{'sellerNames':['José QA 李']}, {'journal':{'PRIVATE':'injected'}}):
            self.store=NativeStore('TXR-1905'); data=payload('TXR-1905'); data['answers'].update(change)
            self.assertEqual(self.call(data)[0],400); self.assertEqual(self.store.inserts,0)
        self.store=NativeStore('TXR-1905'); data=payload('TXR-1905'); data['clientNames']=['Other QA']
        self.assertEqual(self.call(data)[0],400); self.assertEqual(self.store.inserts,0)

    def test_lost_save_read_recovery_preserves_original_terms_and_refuses_reference_replacement(self):
        self.store=NativeStore('TXR-1905'); self.store.lost=True; status,result=self.call(payload('TXR-1905'))
        self.assertEqual(status,201,result); original=deepcopy(self.store.record); self.assertEqual(self.read()[0],200)
        data=payload('TXR-1905'); data['answers']['surfaceRights']='not_waived'
        self.assertEqual(self.call(data)[0],409); self.assertEqual(self.store.record,original); self.assertEqual(self.store.inserts,1)
        row=deepcopy(self.store.record); row['client_names'].reverse()
        with self.assertRaises(RuntimeError): native.project(USER,row,ID,{'TXR-1905':api._parse_txr_1905_draft})

    def test_actual_saved_mineral_form_is_selectable_and_compatible_for_buyer_and_seller_packages(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        for transaction in ('buyer','seller'):
            self.store=NativeStore('TXR-1905'); self.assertEqual(self.call(payload('TXR-1905'))[0],201)
            row=deepcopy(self.store.record); package=package_row()
            package.update(agent_user_id=USER['id'],transaction_type=transaction,document_codes=['TXR-1905'])
            names=row['agreement_data'][transaction+'_names']
            package['client_info']={'parties':[{'name':name,'email':row['agreement_data']['client_emails'][i+(len(row['agreement_data']['buyer_names']) if transaction=='seller' else 0)],'role':transaction} for i,name in enumerate(names)],'propertyAddress':'2 Fictional QA Road'}
            async def read(path):
                self.assertIn('agent_user_id=eq.'+USER['id'],path)
                if path.startswith('hof_standalone_agreements?'):return [deepcopy(row)]
                if path.startswith('hof_signing_source_reservations?'):return []
                if path.startswith('hof_custom_document_packages?'):return [deepcopy(package)]
                raise AssertionError(path)
            request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':package['id'],'expectedVersion':1}
            with patch.object(api,'_get',read):
                plan=asyncio.run(prep.describe(USER,request,read_rows=read,list_prepared=api._list_agent_document_package_prepared_drafts))
                self.assertTrue(plan['canPrepare']);self.assertEqual(plan['candidates'][0]['formCode'],'TXR-1905');self.assertEqual(plan['candidates'][0]['clientNames'],names)
                checked=asyncio.run(prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':[ID],'disclosureIds':[]},read_rows=read,validate_prepared=api._validate_agent_document_package_agreements))
            self.assertTrue(checked['compatible']);self.assertFalse(checked['sent']);self.assertEqual(self.store.inserts,1)
            self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_mineral_signing_contacts_and_owner_cannot_drift_from_saved_package(self):
        from lib.agent_document_package import package_mineral_signers
        self.store=NativeStore('TXR-1905');self.assertEqual(self.call(payload('TXR-1905'))[0],201)
        row=deepcopy(self.store.record)
        package={'agent_user_id':USER['id'],'transaction_type':'buyer','client_info':{'parties':[{'name':'José QA 李','email':'qa0@example.test'}],'propertyAddress':'2 Fictional QA Road'}}
        self.assertEqual(package_mineral_signers(row,package)[1],['qa0@example.test','qa1@example.test'])
        for mutate in (lambda r,p:r['agreement_data'].update(client_emails=['qa0@example.test','qa0@example.test']),
                lambda r,p:r['agreement_data'].update(client_emails=['qa0@example.test']),
                lambda r,p:r['agreement_data'].pop('client_emails'),
                lambda r,p:p['client_info']['parties'][0].update(email='different@example.test'),
                lambda r,p:p['client_info'].update(propertyAddress='Other QA Property'),
                lambda r,p:p.update(agent_user_id=OTHER),lambda r,p:p.update(transaction_type='landlord')):
            r,p=deepcopy(row),deepcopy(package);mutate(r,p)
            with self.assertRaises((ValueError,PermissionError)):package_mineral_signers(r,p)

    def test_actual_package_envelope_keeps_all_original_mineral_signers_and_existing_fields(self):
        from unittest.mock import AsyncMock
        from tests.test_txr_1507_renderer import blank_two_page_pdf
        self.store=NativeStore('TXR-1905');data=payload('TXR-1905')
        data['answers'].update(buyerNames=['Buyer One','Buyer Two'],sellerNames=['Seller One','Seller Two'],signerEmails=[f'qa{i}@example.test' for i in range(4)])
        data['clientNames']=data['answers']['buyerNames']+data['answers']['sellerNames'];self.assertEqual(self.call(data)[0],201)
        row=deepcopy(self.store.record)
        package={'id':OTHER,'agent_user_id':USER['id'],'transaction_type':'seller','document_codes':['TXR-1905'],
            'client_info':{'parties':[{'name':name,'email':f'qa{i+2}@example.test'} for i,name in enumerate(data['answers']['sellerNames'])],'propertyAddress':'2 Fictional QA Road'}}
        with patch.object(api,'_load_agent_document_package_agreements',AsyncMock(return_value=(OTHER,package,[row]))),patch.object(api,'_render_owned_representation_agreement',AsyncMock(return_value=blank_two_page_pdf())):
            _,_,_,envelope=asyncio.run(api._prepare_agent_document_package_signing(USER,OTHER,[ID]))
        self.assertEqual([r['email'] for r in envelope['recipients']],data['answers']['signerEmails'])
        self.assertEqual([r['name'] for r in envelope['recipients']],data['clientNames'])
        self.assertFalse(envelope['apply_signing_order']);self.assertEqual(len(envelope['files']),1)
        self.assertEqual({str(f['recipient_id']) for f in envelope['fields'][0]},{'1','2','3','4'})
        self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)


class NativeAppraisalPackageTests(unittest.TestCase):
    setUp = NativeStandaloneTests.setUp
    call = NativeStandaloneTests.call
    read = NativeStandaloneTests.read

    def test_all_choices_party_counts_and_explicit_contacts_use_shared_parser_and_one_saved_id(self):
        for count in (1,2):
            for choice in ('waiver','partial_waiver','additional_right'):
                self.store=NativeStore('TXR-1948');data=payload('TXR-1948');answers=data['answers']
                if count==2:answers['buyerNames'].append('Second Buyer');answers['sellerNames'].append('Second Seller')
                data['clientNames']=answers['buyerNames']+answers['sellerNames'];answers['signerEmails']=[f'qa{i}@example.test' for i in range(len(data['clientNames']))]
                answers.update(appraisalChoice=choice,partialValue='350000' if choice=='partial_waiver' else '',additionalDays='10' if choice=='additional_right' else '',additionalValue='400000' if choice=='additional_right' else '')
                status,result=self.call(data);self.assertEqual(status,201,result);self.assertEqual(result['agreement']['answers'],answers);self.assertEqual(result['agreement']['clientNames'],data['clientNames'])
                self.assertEqual(self.read(),(200,result));self.assertEqual(self.call(data)[0],201);self.assertEqual(self.store.inserts,1)
                self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_native_inactive_terms_are_cleared_without_changing_the_legacy_web_validator(self):
        self.store=NativeStore('TXR-1948');data=payload('TXR-1948');data['answers'].update(appraisalChoice='waiver',partialValue='350000',additionalDays='99',additionalValue='400000')
        web=api._parse_txr_1948_draft({'formCode':'TXR-1948','formSourceId':SOURCE_ID,**data['answers']})
        self.assertEqual(web['agreement_data']['partial_value'],'350000')
        status,result=self.call(data);self.assertEqual(status,201,result)
        for key in ('partialValue','additionalDays','additionalValue'):self.assertEqual(result['agreement']['answers'][key],'')

    def test_unknown_choices_missing_terms_untyped_ack_or_contacts_never_insert(self):
        for change in ({'appraisalChoice':'unknown'},{'additionalDays':'0'},{'additionalDays':'1000'},{'additionalDays':'1.5'},
                {'additionalValue':'bad'},{'additionalValue':'1.234'},{'appraisalReviewAcknowledgment':False},{'appraisalReviewAcknowledgment':1},
                {'signerEmails':['same@example.test','same@example.test']},{'buyerNames':[]},{'sellerNames':['José QA 李']},{'profileDocuments':{}}):
            self.store=NativeStore('TXR-1948');data=payload('TXR-1948');data['answers'].update(change)
            self.assertEqual(self.call(data)[0],400,change);self.assertEqual(self.store.inserts,0)

    def test_lost_save_recovers_original_appraisal_terms_and_cannot_replace_same_reference(self):
        self.store=NativeStore('TXR-1948');self.store.lost=True;status,result=self.call(payload('TXR-1948'));self.assertEqual(status,201,result)
        original=deepcopy(self.store.record);self.assertEqual(self.read()[0],200);data=payload('TXR-1948');data['answers']['additionalDays']='11'
        self.assertEqual(self.call(data)[0],409);self.assertEqual(self.store.record,original);self.assertEqual(self.store.inserts,1)

    def test_actual_appraisal_source_is_selectable_in_buyer_and_seller_native_packages(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        for transaction in ('buyer','seller'):
            self.store=NativeStore('TXR-1948');self.assertEqual(self.call(payload('TXR-1948'))[0],201);row=deepcopy(self.store.record);package=package_row()
            package.update(agent_user_id=USER['id'],transaction_type=transaction,document_codes=['TXR-1948']);names=row['agreement_data'][transaction+'_names'];offset=0 if transaction=='buyer' else len(row['agreement_data']['buyer_names'])
            package['client_info']={'parties':[{'name':name,'email':row['agreement_data']['client_emails'][offset+i],'role':transaction} for i,name in enumerate(names)],'propertyAddress':'2 Fictional QA Road'}
            async def read(path):
                self.assertIn('agent_user_id=eq.'+USER['id'],path)
                if path.startswith('hof_standalone_agreements?'):return [deepcopy(row)]
                if path.startswith('hof_signing_source_reservations?'):return []
                if path.startswith('hof_custom_document_packages?'):return [deepcopy(package)]
                raise AssertionError(path)
            request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':package['id'],'expectedVersion':1}
            with patch.object(api,'_get',read):
                plan=asyncio.run(prep.describe(USER,request,read_rows=read,list_prepared=api._list_agent_document_package_prepared_drafts))
                self.assertEqual(plan['candidates'][0]['formCode'],'TXR-1948');self.assertEqual(plan['candidates'][0]['clientNames'],names)
                checked=asyncio.run(prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':[ID],'disclosureIds':[]},read_rows=read,validate_prepared=api._validate_agent_document_package_agreements))
            self.assertTrue(checked['compatible']);self.assertFalse(checked['sent']);self.assertEqual(self.store.provider_sends,0)

    def test_mineral_and_appraisal_envelopes_keep_same_party_contacts_and_refuse_mismatched_opposing_emails(self):
        from unittest.mock import AsyncMock
        from lib import agent_document_package as rules
        from tests.test_txr_1507_renderer import blank_two_page_pdf
        self.store=NativeStore('TXR-1948');self.assertEqual(self.call(payload('TXR-1948'))[0],201);appraisal=deepcopy(self.store.record)
        mineral=deepcopy(appraisal);mineral.update(id=OTHER,form_code='TXR-1905');mineral['agreement_data'].update(reservation_choice='all',undivided_interest='',surface_rights='waived',mineral_review_acknowledgment=True)
        package={'id':'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','agent_user_id':USER['id'],'transaction_type':'buyer','document_codes':['TXR-1948','TXR-1905'],
            'client_info':{'parties':[{'name':'José QA 李','email':'qa0@example.test'}],'propertyAddress':'2 Fictional QA Road'}}
        rows=rules.validate_draft_set([appraisal,mineral],[ID,OTHER],sendable_form_codes=api.TXR_SIGNING_FORM_CODES)
        with patch.object(api,'_load_agent_document_package_agreements',AsyncMock(return_value=(package['id'],package,rows))),patch.object(api,'_render_owned_representation_agreement',AsyncMock(return_value=blank_two_page_pdf())):
            _,_,_,envelope=asyncio.run(api._prepare_agent_document_package_signing(USER,package['id'],[ID,OTHER]))
            self.assertEqual([r['email'] for r in envelope['recipients']],['qa0@example.test','qa1@example.test']);self.assertEqual(len(envelope['files']),2);self.assertEqual(len(envelope['fields']),2);self.assertFalse(envelope['apply_signing_order'])
            mineral['agreement_data']['client_emails'][1]='different@example.test'
            with self.assertRaises(ValueError):asyncio.run(api._prepare_agent_document_package_signing(USER,package['id'],[ID,OTHER]))
        self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)


class NativeEnvironmentalPackageTests(unittest.TestCase):
    setUp = NativeStandaloneTests.setUp
    call = NativeStandaloneTests.call
    read = NativeStandaloneTests.read

    def test_all_review_combinations_and_party_counts_roundtrip_through_existing_validator(self):
        for count in (1,2):
            for mask in range(1,8):
                self.store=NativeStore('TXR-1917');data=payload('TXR-1917');answers=data['answers']
                if count==2:answers['buyerNames'].append('Second Buyer');answers['sellerNames'].append('Second Seller')
                data['clientNames']=answers['buyerNames']+answers['sellerNames'];answers['signerEmails']=[f'qa{i}@example.test' for i in range(len(data['clientNames']))]
                answers['reviewTypes']=[name for i,name in enumerate(('environmental','species','wetlands')) if mask&(1<<i)]
                status,result=self.call(data);self.assertEqual(status,201,result);self.assertEqual(result['agreement']['answers'],answers);self.assertEqual(result['agreement']['clientNames'],data['clientNames'])
                self.assertEqual(self.read(),(200,result));self.assertEqual(self.call(data)[0],201);self.assertEqual(self.store.inserts,1);self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_unknown_reviews_invalid_period_or_untyped_acknowledgment_never_insert(self):
        for change in ({'reviewTypes':[]},{'reviewTypes':['unknown']},{'reviewTypes':[{}]},{'terminationDays':'0'},{'terminationDays':'1.5'},{'terminationDays':'1000'},
                {'environmentalReviewAcknowledgment':False},{'environmentalReviewAcknowledgment':1},{'signerEmails':['same@example.test','same@example.test']},{'buyerNames':[]},{'authority':{'PRIVATE':'injected'}}):
            self.store=NativeStore('TXR-1917');data=payload('TXR-1917');data['answers'].update(change);self.assertEqual(self.call(data)[0],400,change);self.assertEqual(self.store.inserts,0)

    def test_lost_result_recovers_original_review_without_replacement(self):
        self.store=NativeStore('TXR-1917');self.store.lost=True;status,result=self.call(payload('TXR-1917'));self.assertEqual(status,201,result);original=deepcopy(self.store.record)
        self.assertEqual(self.read()[0],200);data=payload('TXR-1917');data['answers']['reviewTypes']=['species'];self.assertEqual(self.call(data)[0],409);self.assertEqual(self.store.record,original);self.assertEqual(self.store.inserts,1)

    def test_actual_environmental_source_is_selectable_in_buyer_and_seller_packages(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        for transaction in ('buyer','seller'):
            self.store=NativeStore('TXR-1917');self.assertEqual(self.call(payload('TXR-1917'))[0],201);row=deepcopy(self.store.record);package=package_row()
            package.update(agent_user_id=USER['id'],transaction_type=transaction,document_codes=['TXR-1917']);names=row['agreement_data'][transaction+'_names'];offset=0 if transaction=='buyer' else len(row['agreement_data']['buyer_names'])
            package['client_info']={'parties':[{'name':name,'email':row['agreement_data']['client_emails'][offset+i],'role':transaction} for i,name in enumerate(names)],'propertyAddress':'2 Fictional QA Road'}
            async def read(path):
                self.assertIn('agent_user_id=eq.'+USER['id'],path)
                if path.startswith('hof_standalone_agreements?'):return [deepcopy(row)]
                if path.startswith('hof_signing_source_reservations?'):return []
                if path.startswith('hof_custom_document_packages?'):return [deepcopy(package)]
                raise AssertionError(path)
            request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':package['id'],'expectedVersion':1}
            with patch.object(api,'_get',read):
                plan=asyncio.run(prep.describe(USER,request,read_rows=read,list_prepared=api._list_agent_document_package_prepared_drafts));self.assertEqual(plan['candidates'][0]['formCode'],'TXR-1917');self.assertEqual(plan['candidates'][0]['clientNames'],names)
                checked=asyncio.run(prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':[ID],'disclosureIds':[]},read_rows=read,validate_prepared=api._validate_agent_document_package_agreements))
            self.assertTrue(checked['compatible']);self.assertFalse(checked['sent']);self.assertEqual(self.store.provider_sends,0)

    def test_environmental_envelope_preserves_original_four_party_fields_contacts_and_parallel_invitations(self):
        from unittest.mock import AsyncMock
        from tests.test_txr_1507_renderer import blank_two_page_pdf
        self.store=NativeStore('TXR-1917');data=payload('TXR-1917');data['answers'].update(buyerNames=['Buyer One','Buyer Two'],sellerNames=['Seller One','Seller Two'],signerEmails=[f'qa{i}@example.test' for i in range(4)],reviewTypes=['environmental','species','wetlands'])
        data['clientNames']=data['answers']['buyerNames']+data['answers']['sellerNames'];self.assertEqual(self.call(data)[0],201);row=deepcopy(self.store.record)
        package={'id':OTHER,'agent_user_id':USER['id'],'transaction_type':'seller','document_codes':['TXR-1917'],'client_info':{'parties':[{'name':name,'email':f'qa{i+2}@example.test'} for i,name in enumerate(data['answers']['sellerNames'])],'propertyAddress':'2 Fictional QA Road'}}
        with patch.object(api,'_load_agent_document_package_agreements',AsyncMock(return_value=(OTHER,package,[row]))),patch.object(api,'_render_owned_representation_agreement',AsyncMock(return_value=blank_two_page_pdf())):
            _,_,_,envelope=asyncio.run(api._prepare_agent_document_package_signing(USER,OTHER,[ID]))
        self.assertEqual([r['name'] for r in envelope['recipients']],data['clientNames']);self.assertEqual([r['email'] for r in envelope['recipients']],data['answers']['signerEmails']);self.assertFalse(envelope['apply_signing_order'])
        self.assertEqual({str(f['recipient_id']) for f in envelope['fields'][0]},{'1','2','3','4'});self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_environmental_package_rejects_changed_property_owner_or_original_client_contacts(self):
        from lib.agent_document_package import package_purchase_addendum_signers
        self.store=NativeStore('TXR-1917');self.assertEqual(self.call(payload('TXR-1917'))[0],201);row=deepcopy(self.store.record)
        package={'agent_user_id':USER['id'],'transaction_type':'buyer','client_info':{'parties':[{'name':'José QA 李','email':'qa0@example.test'}],'propertyAddress':'2 Fictional QA Road'}}
        self.assertEqual(package_purchase_addendum_signers(row,package)[1],['qa0@example.test','qa1@example.test'])
        for mutate in (lambda r,p:p.update(agent_user_id=OTHER),lambda r,p:p['client_info'].update(propertyAddress='Other QA Property'),lambda r,p:p['client_info']['parties'][0].update(email='different@example.test'),lambda r,p:r['agreement_data'].pop('client_emails')):
            r,p=deepcopy(row),deepcopy(package);mutate(r,p)
            with self.assertRaises((ValueError,PermissionError)):package_purchase_addendum_signers(r,p)


class NativeFixtureLeasePackageTests(unittest.TestCase):
    setUp = NativeStandaloneTests.setUp
    call = NativeStandaloneTests.call
    read = NativeStandaloneTests.read

    def test_fixture_choices_delivery_and_removal_roundtrip_without_invented_terms(self):
        options=['solar_panels','propane_tanks','water_softener','security_system','other']
        for mask in range(1,32):
            for delivery in ('received','not_received','oral_notice'):
                self.store=NativeStore('TXR-1954');data=payload('TXR-1954');a=data['answers']
                a['leasedFixtureTypes']=[value for i,value in enumerate(options) if mask&(1<<i)]
                a['assumedFixtureLeases']=list(reversed(a['leasedFixtureTypes']))
                a.update(leasedFixturesOther='Other QA' if 'other' in a['leasedFixtureTypes'] else '',
                         assumedFixtureLeasesOther='Other QA lease' if 'other' in a['assumedFixtureLeases'] else '',
                         deliveryChoice=delivery,oralFixtureLeaseNotice='Oral QA terms' if delivery=='oral_notice' else '',
                         removalChoice='will' if mask%2 else 'will_not',buyerFirstCost='' if mask%2 else '0')
                status,result=self.call(data);self.assertEqual(status,201,result)
                self.assertEqual(result['agreement']['answers'],a)
                self.assertEqual(self.read(),(200,result));self.assertEqual(self.store.inserts,1)
                self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_invalid_or_missing_legal_choices_never_insert(self):
        for change in [{'leasedFixtureTypes':[]},{'leasedFixtureTypes':['unknown']},
                {'assumedFixtureLeases':['other']},{'assumedFixtureLeases':['solar_panels','solar_panels']},
                {'leasedFixturesOther':''},{'buyerFirstCost':'-1'},{'buyerFirstCost':'1.234'},
                {'removalChoice':''},{'deliveryChoice':''},{'deliveryChoice':'oral_notice','oralFixtureLeaseNotice':''},
                {'fixtureLeaseReviewAcknowledgment':False},{'signerEmails':['same@example.test','same@example.test']}]:
            self.store=NativeStore('TXR-1954');data=payload('TXR-1954');data['answers'].update(change)
            self.assertEqual(self.call(data)[0],400,change);self.assertEqual(self.store.inserts,0)

    def test_lost_save_recovers_original_and_changed_terms_cannot_replace_same_request(self):
        self.store=NativeStore('TXR-1954');self.store.lost=True
        status,result=self.call(payload('TXR-1954'));self.assertEqual(status,201,result)
        original=deepcopy(self.store.record);self.assertEqual(self.read()[0],200)
        data=payload('TXR-1954');data['answers']['removalChoice']='will'
        self.assertEqual(self.call(data)[0],409);self.assertEqual(self.store.record,original);self.assertEqual(self.store.inserts,1)

    def test_actual_fixture_lease_source_is_selectable_in_buyer_and_seller_packages(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        for transaction in ('buyer','seller'):
            self.store=NativeStore('TXR-1954');self.assertEqual(self.call(payload('TXR-1954'))[0],201);row=deepcopy(self.store.record);package=package_row()
            package.update(agent_user_id=USER['id'],transaction_type=transaction,document_codes=['TXR-1954']);names=row['agreement_data'][transaction+'_names'];offset=0 if transaction=='buyer' else len(row['agreement_data']['buyer_names'])
            package['client_info']={'parties':[{'name':name,'email':row['agreement_data']['client_emails'][offset+i],'role':transaction} for i,name in enumerate(names)],'propertyAddress':'2 Fictional QA Road'}
            async def read(path):
                self.assertIn('agent_user_id=eq.'+USER['id'],path)
                if path.startswith('hof_standalone_agreements?'):return [deepcopy(row)]
                if path.startswith('hof_signing_source_reservations?'):return []
                if path.startswith('hof_custom_document_packages?'):return [deepcopy(package)]
                raise AssertionError(path)
            request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':package['id'],'expectedVersion':1}
            with patch.object(api,'_get',read):
                plan=asyncio.run(prep.describe(USER,request,read_rows=read,list_prepared=api._list_agent_document_package_prepared_drafts));self.assertEqual(plan['candidates'][0]['formCode'],'TXR-1954');self.assertEqual(plan['candidates'][0]['clientNames'],names)
                checked=asyncio.run(prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':[ID],'disclosureIds':[]},read_rows=read,validate_prepared=api._validate_agent_document_package_agreements))
            self.assertTrue(checked['compatible']);self.assertFalse(checked['sent']);self.assertEqual(self.store.provider_sends,0)

    def test_fixture_lease_envelope_preserves_original_four_party_fields_contacts_and_parallel_invitations(self):
        from unittest.mock import AsyncMock
        from tests.test_txr_1507_renderer import blank_two_page_pdf
        self.store=NativeStore('TXR-1954');data=payload('TXR-1954');data['answers'].update(buyerNames=['Buyer One','Buyer Two'],sellerNames=['Seller One','Seller Two'],signerEmails=[f'qa{i}@example.test' for i in range(4)])
        data['clientNames']=data['answers']['buyerNames']+data['answers']['sellerNames'];self.assertEqual(self.call(data)[0],201);row=deepcopy(self.store.record)
        package={'id':OTHER,'agent_user_id':USER['id'],'transaction_type':'seller','document_codes':['TXR-1954'],'client_info':{'parties':[{'name':name,'email':f'qa{i+2}@example.test'} for i,name in enumerate(data['answers']['sellerNames'])],'propertyAddress':'2 Fictional QA Road'}}
        with patch.object(api,'_load_agent_document_package_agreements',AsyncMock(return_value=(OTHER,package,[row]))),patch.object(api,'_render_owned_representation_agreement',AsyncMock(return_value=blank_two_page_pdf())):
            _,_,_,envelope=asyncio.run(api._prepare_agent_document_package_signing(USER,OTHER,[ID]))
        self.assertEqual([r['name'] for r in envelope['recipients']],data['clientNames']);self.assertEqual([r['email'] for r in envelope['recipients']],data['answers']['signerEmails']);self.assertFalse(envelope['apply_signing_order'])
        self.assertEqual({str(f['recipient_id']) for f in envelope['fields'][0]},{'1','2','3','4'});self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)


class NativeResidentialLeasePackageTests(unittest.TestCase):
    setUp = NativeStandaloneTests.setUp
    call = NativeStandaloneTests.call
    read = NativeStandaloneTests.read

    def test_termination_and_all_assignment_delivery_branches_use_shared_parser(self):
        for status in ('termination','assignment'):
            for delivery in ('received','not_received','oral_notice'):
                for days in ('1','001','999'):
                    self.store=NativeStore('TXR-1953');data=payload('TXR-1953');a=data['answers']
                    a.update(leaseStatus=status,deliveryChoice=delivery,deliveryDays=days,oralLeaseNotice='Oral QA terms')
                    code,result=self.call(data);self.assertEqual(code,201,result);saved=result['agreement']['answers']
                    self.assertEqual(saved['deliveryChoice'],delivery if status=='assignment' else '')
                    self.assertEqual(saved['deliveryDays'],days if status=='assignment' and delivery=='not_received' else '')
                    self.assertEqual(saved['oralLeaseNotice'],'Oral QA terms' if status=='assignment' and delivery=='oral_notice' else '')
                    self.assertEqual(self.read(),(200,result));self.assertEqual(self.store.inserts,1)
                    self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_invalid_lease_choices_periods_and_missing_acknowledgement_never_insert(self):
        for change in [{'leaseStatus':''},{'leaseStatus':'unknown'},{'deliveryChoice':''},{'deliveryChoice':'unknown'},
                {'deliveryDays':'0'},{'deliveryDays':'-1'},{'deliveryDays':'1.5'},{'deliveryDays':'1000'},
                {'deliveryChoice':'oral_notice','oralLeaseNotice':''},{'explanation':'X'*1201},
                {'residentialLeaseReviewAcknowledgment':False},{'signerEmails':['same@example.test','same@example.test']}]:
            self.store=NativeStore('TXR-1953');data=payload('TXR-1953');data['answers'].update(change)
            self.assertEqual(self.call(data)[0],400,change);self.assertEqual(self.store.inserts,0)

    def test_lost_save_recovers_same_id_and_changed_lease_terms_cannot_replace_original(self):
        self.store=NativeStore('TXR-1953');self.store.lost=True
        code,result=self.call(payload('TXR-1953'));self.assertEqual(code,201,result)
        original=deepcopy(self.store.record);self.assertEqual(self.read()[0],200)
        data=payload('TXR-1953');data['answers']['deliveryDays']='11'
        self.assertEqual(self.call(data)[0],409);self.assertEqual(self.store.record,original);self.assertEqual(self.store.inserts,1)

    def test_actual_residential_lease_source_is_selectable_in_buyer_and_seller_packages(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        for transaction in ('buyer','seller'):
            self.store=NativeStore('TXR-1953');self.assertEqual(self.call(payload('TXR-1953'))[0],201);row=deepcopy(self.store.record);package=package_row()
            package.update(agent_user_id=USER['id'],transaction_type=transaction,document_codes=['TXR-1953']);names=row['agreement_data'][transaction+'_names'];offset=0 if transaction=='buyer' else len(row['agreement_data']['buyer_names'])
            package['client_info']={'parties':[{'name':name,'email':row['agreement_data']['client_emails'][offset+i],'role':transaction} for i,name in enumerate(names)],'propertyAddress':'2 Fictional QA Road'}
            async def read(path):
                self.assertIn('agent_user_id=eq.'+USER['id'],path)
                if path.startswith('hof_standalone_agreements?'):return [deepcopy(row)]
                if path.startswith('hof_signing_source_reservations?'):return []
                if path.startswith('hof_custom_document_packages?'):return [deepcopy(package)]
                raise AssertionError(path)
            request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':package['id'],'expectedVersion':1}
            with patch.object(api,'_get',read):
                plan=asyncio.run(prep.describe(USER,request,read_rows=read,list_prepared=api._list_agent_document_package_prepared_drafts));self.assertEqual(plan['candidates'][0]['formCode'],'TXR-1953');self.assertEqual(plan['candidates'][0]['clientNames'],names)
                checked=asyncio.run(prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':[ID],'disclosureIds':[]},read_rows=read,validate_prepared=api._validate_agent_document_package_agreements))
            self.assertTrue(checked['compatible']);self.assertFalse(checked['sent']);self.assertEqual(self.store.provider_sends,0)

    def test_residential_lease_envelope_preserves_original_four_party_fields_contacts_and_parallel_invitations(self):
        from unittest.mock import AsyncMock
        from tests.test_txr_1507_renderer import blank_two_page_pdf
        self.store=NativeStore('TXR-1953');data=payload('TXR-1953');data['answers'].update(buyerNames=['Buyer One','Buyer Two'],sellerNames=['Seller One','Seller Two'],signerEmails=[f'qa{i}@example.test' for i in range(4)])
        data['clientNames']=data['answers']['buyerNames']+data['answers']['sellerNames'];self.assertEqual(self.call(data)[0],201);row=deepcopy(self.store.record)
        package={'id':OTHER,'agent_user_id':USER['id'],'transaction_type':'seller','document_codes':['TXR-1953'],'client_info':{'parties':[{'name':name,'email':f'qa{i+2}@example.test'} for i,name in enumerate(data['answers']['sellerNames'])],'propertyAddress':'2 Fictional QA Road'}}
        with patch.object(api,'_load_agent_document_package_agreements',AsyncMock(return_value=(OTHER,package,[row]))),patch.object(api,'_render_owned_representation_agreement',AsyncMock(return_value=blank_two_page_pdf())):
            _,_,_,envelope=asyncio.run(api._prepare_agent_document_package_signing(USER,OTHER,[ID]))
        self.assertEqual([r['name'] for r in envelope['recipients']],data['clientNames']);self.assertEqual([r['email'] for r in envelope['recipients']],data['answers']['signerEmails']);self.assertFalse(envelope['apply_signing_order'])
        self.assertEqual({str(f['recipient_id']) for f in envelope['fields'][0]},{'1','2','3','4'});self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)


class NativeLoanAssumptionPackageTests(unittest.TestCase):
    setUp = NativeStandaloneTests.setUp
    call = NativeStandaloneTests.call
    read = NativeStandaloneTests.read

    def test_all_credit_subsets_loan_branches_and_variance_choices_roundtrip(self):
        options=['credit_report','employment','funds','financial_statement','other']
        for mask in range(1,32):
            for enabled in (('first',),('second',),('first','second')):
                for adjustment in ('cash','sales_price'):
                    self.store=NativeStore('TXR-1919');data=payload('TXR-1919');a=data['answers']
                    a['creditDocuments']=[value for i,value in enumerate(options) if mask&(1<<i)]
                    a.update(creditOther='Other QA' if 'other' in a['creditDocuments'] else '',varianceAdjustment=adjustment)
                    for side in ['first','second']:
                        a[side+'LoanEnabled']=side in enabled
                        for suffix,value in [('LoanLender','QA Lender'),('LoanBalance','200000'),('LoanPayment','1500'),('AssumptionFeeCap','1000'),('InterestRateCap','6.5')]:
                            a[side+suffix]=value if side in enabled else ''
                    status,result=self.call(data);self.assertEqual(status,201,result);self.assertEqual(result['agreement']['answers'],a)
                    self.assertEqual(self.read(),(200,result));self.assertEqual(self.store.inserts,1)
                    self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_missing_choices_malformed_loan_values_and_nonliteral_flags_never_insert(self):
        for change in [{'creditDays':'0'},{'creditDays':'1000'},{'creditDocuments':[]},{'creditDocuments':['unknown']},
                {'creditOther':''},{'firstLoanEnabled':False},{'firstLoanEnabled':'yes'},{'secondLoanEnabled':1},
                {'firstLoanLender':''},{'firstLoanBalance':'-1'},{'firstLoanPayment':''},{'firstAssumptionFeeCap':'1.234'},
                {'firstInterestRateCap':'100.001'},{'firstInterestRateCap':'1.1234'},{'varianceAdjustment':''},
                {'varianceTerminationThreshold':''},{'loanAssumptionReviewAcknowledgment':False}]:
            self.store=NativeStore('TXR-1919');data=payload('TXR-1919');data['answers'].update(change)
            self.assertEqual(self.call(data)[0],400,change);self.assertEqual(self.store.inserts,0)

    def test_disabled_loan_and_unselected_other_terms_are_cleared_without_changing_web_storage(self):
        self.store=NativeStore('TXR-1919');data=payload('TXR-1919')
        data['answers'].update(creditDocuments=['funds'],creditOther='Inactive QA',secondLoanLender='Inactive QA',secondLoanBalance='999')
        status,result=self.call(data);self.assertEqual(status,201,result)
        a=result['agreement']['answers'];self.assertEqual(a['creditOther'],'');self.assertEqual(a['secondLoanLender'],'');self.assertEqual(a['secondLoanBalance'],'')
        stored=self.store.record['agreement_data'];self.assertEqual(stored['loans']['second'],{'enabled':False})
        self.assertNotIn('firstLoanBalance',stored);self.assertEqual(stored['variance']['adjustment'],'cash')

    def test_lost_save_recovers_nested_original_and_changed_terms_cannot_replace_same_request(self):
        self.store=NativeStore('TXR-1919');self.store.lost=True
        status,result=self.call(payload('TXR-1919'));self.assertEqual(status,201,result);original=deepcopy(self.store.record)
        self.assertEqual(self.read()[0],200);data=payload('TXR-1919');data['answers']['firstInterestRateCap']='7'
        self.assertEqual(self.call(data)[0],409);self.assertEqual(self.store.record,original);self.assertEqual(self.store.inserts,1)

    def test_actual_loan_assumption_source_is_selectable_in_buyer_and_seller_packages(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        for transaction in ('buyer','seller'):
            self.store=NativeStore('TXR-1919');self.assertEqual(self.call(payload('TXR-1919'))[0],201);row=deepcopy(self.store.record);package=package_row()
            package.update(agent_user_id=USER['id'],transaction_type=transaction,document_codes=['TXR-1919']);names=row['agreement_data'][transaction+'_names'];offset=0 if transaction=='buyer' else len(row['agreement_data']['buyer_names'])
            package['client_info']={'parties':[{'name':name,'email':row['agreement_data']['client_emails'][offset+i],'role':transaction} for i,name in enumerate(names)],'propertyAddress':'2 Fictional QA Road'}
            async def read(path):
                self.assertIn('agent_user_id=eq.'+USER['id'],path)
                if path.startswith('hof_standalone_agreements?'):return [deepcopy(row)]
                if path.startswith('hof_signing_source_reservations?'):return []
                if path.startswith('hof_custom_document_packages?'):return [deepcopy(package)]
                raise AssertionError(path)
            request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':package['id'],'expectedVersion':1}
            with patch.object(api,'_get',read):
                plan=asyncio.run(prep.describe(USER,request,read_rows=read,list_prepared=api._list_agent_document_package_prepared_drafts));self.assertEqual(plan['candidates'][0]['formCode'],'TXR-1919');self.assertEqual(plan['candidates'][0]['clientNames'],names)
                checked=asyncio.run(prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':[ID],'disclosureIds':[]},read_rows=read,validate_prepared=api._validate_agent_document_package_agreements))
            self.assertTrue(checked['compatible']);self.assertFalse(checked['sent']);self.assertEqual(self.store.provider_sends,0)

    def test_loan_assumption_envelope_preserves_original_four_party_fields_contacts_and_parallel_invitations(self):
        from unittest.mock import AsyncMock
        from tests.test_txr_1507_renderer import blank_two_page_pdf
        self.store=NativeStore('TXR-1919');data=payload('TXR-1919');data['answers'].update(buyerNames=['Buyer One','Buyer Two'],sellerNames=['Seller One','Seller Two'],signerEmails=[f'qa{i}@example.test' for i in range(4)])
        data['clientNames']=data['answers']['buyerNames']+data['answers']['sellerNames'];self.assertEqual(self.call(data)[0],201);row=deepcopy(self.store.record)
        package={'id':OTHER,'agent_user_id':USER['id'],'transaction_type':'seller','document_codes':['TXR-1919'],'client_info':{'parties':[{'name':name,'email':f'qa{i+2}@example.test'} for i,name in enumerate(data['answers']['sellerNames'])],'propertyAddress':'2 Fictional QA Road'}}
        with patch.object(api,'_load_agent_document_package_agreements',AsyncMock(return_value=(OTHER,package,[row]))),patch.object(api,'_render_owned_representation_agreement',AsyncMock(return_value=blank_two_page_pdf())):
            _,_,_,envelope=asyncio.run(api._prepare_agent_document_package_signing(USER,OTHER,[ID]))
        self.assertEqual([r['name'] for r in envelope['recipients']],data['clientNames']);self.assertEqual([r['email'] for r in envelope['recipients']],data['answers']['signerEmails']);self.assertFalse(envelope['apply_signing_order'])
        self.assertEqual({str(f['recipient_id']) for f in envelope['fields'][0]},{'1','2','3','4'});self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)


class NativeSellerFinancingPackageTests(unittest.TestCase):
    setUp = NativeStandaloneTests.setUp
    call = NativeStandaloneTests.call
    read = NativeStandaloneTests.read

    def test_all_credit_subsets_payment_plans_and_escrow_branches_roundtrip(self):
        options=['credit_report','employment','funds','financial_statement','other']
        for mask in range(1,32):
            for plan in ('one_payment','monthly_installments','interest_only_then_installments'):
                for escrow in ('required','not_required'):
                    self.store=NativeStore('TXR-1914');data=payload('TXR-1914');a=data['answers']
                    a.update(creditDocuments=[value for i,value in enumerate(options) if mask&(1<<i)],creditOther='Other QA' if mask&16 else '',paymentPlan=plan,
                             onePaymentDueAfterMonths='0',onePaymentInterestTiming=('maturity','monthly','quarterly')[mask%3],
                             installmentAmount='1500.50',installmentInterestStyle='including_interest' if mask%2 else 'plus_interest',
                             installmentBeginsAfterMonths='0',payoffAfterMonths='999',interestOnlyMonths='1',
                             propertyTransfer='consent_required' if mask%2 else 'consent_not_required',casualtyInsurance='required' if mask%2 else 'not_required',
                             escrow=escrow,thirdPartyServicer='will' if mask%2 else 'will_not',escrowCostPaidBy='buyer' if mask%2 else 'seller')
                    status,result=self.call(data);self.assertEqual(status,201,result);saved=result['agreement']['answers']
                    self.assertEqual(saved['noteAmount'],'250,000');self.assertEqual(saved['paymentPlan'],plan)
                    self.assertEqual(saved['installmentAmount'],'' if plan=='one_payment' else '1,500.50')
                    self.assertEqual(saved['interestOnlyMonths'],'1' if plan=='interest_only_then_installments' else '')
                    self.assertEqual(saved['thirdPartyServicer'],a['thirdPartyServicer'] if escrow=='required' else '')
                    self.assertEqual(self.read(),(200,result));self.assertEqual(self.store.inserts,1)
                    self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_actual_native_collection_matches_shared_canonical_terms_for_each_payment_plan(self):
        bridge=Path(__file__).with_name('native_standalone_forms_contract.runtime.mjs')
        for plan in ('one_payment','monthly_installments','interest_only_then_installments'):
            self.store=NativeStore('TXR-1914');a=payload('TXR-1914')['answers']
            values={key:value for key,value in a.items() if key not in {'buyerNames','sellerNames','creditDocuments','signerEmails'}}
            values.update(buyerOne='José QA 李',sellerOne='Seller QA',buyerOneEmail='qa0@example.test',sellerOneEmail='qa1@example.test',
                          creditDays='001',noteAmount='000250000.00',paymentPlan=plan,onePaymentDueAfterMonths='000',
                          installmentAmount='001500.5',installmentInterestStyle='plus_interest',installmentBeginsAfterMonths='000',payoffAfterMonths='999',interestOnlyMonths='001')
            values.update({'creditDocument:'+choice:True for choice in a['creditDocuments']})
            result=subprocess.run(['node',str(bridge)],input=json.dumps({'mode':'collect','input':{'userId':USER['id'],'formCode':'TXR-1914','initialValues':values}}),capture_output=True,text=True,check=True)
            collected=json.loads(result.stdout);data=payload('TXR-1914');data['clientNames']=collected.pop('clientNames');data['answers']=collected
            status,saved=self.call(data);self.assertEqual(status,201,saved);self.assertEqual(saved['agreement']['answers'],collected)

    def test_invalid_explicit_financing_terms_never_insert(self):
        for change in [{'creditDays':'0'},{'creditDocuments':[]},{'creditOther':''},{'noteAmount':'0'},{'noteAmount':'-1'},
                {'noteAmount':'12,34'},{'noteAmount':'1000000000'},{'interestRate':'100.0001'},{'interestRate':'1.12345'},
                {'paymentPlan':''},{'onePaymentDueAfterMonths':''},{'onePaymentDueAfterMonths':'1000'},
                {'onePaymentInterestTiming':''},{'paymentPlan':'monthly_installments','installmentAmount':'0'},
                {'propertyTransfer':''},{'casualtyInsurance':''},{'thirdPartyServicer':''},{'escrowCostPaidBy':''},
                {'sellerFinancingReviewAcknowledgment':False}]:
            self.store=NativeStore('TXR-1914');data=payload('TXR-1914');data['answers'].update(change)
            self.assertEqual(self.call(data)[0],400,change);self.assertEqual(self.store.inserts,0)

    def test_active_nested_payment_terms_cannot_be_missing_but_inactive_terms_remain_empty(self):
        self.store=NativeStore('TXR-1914');self.assertEqual(self.call(payload('TXR-1914'))[0],201);original=deepcopy(self.store.record)
        for section,key in [('payment','due_after_months'),('payment','interest_timing'),('escrow','third_party_servicer'),('escrow','cost_paid_by')]:
            self.store.record=deepcopy(original);self.store.record['agreement_data'][section].pop(key)
            self.assertEqual(self.read()[0],503)
        self.store.record=original;status,result=self.read();self.assertEqual(status,200)
        self.assertEqual(result['agreement']['answers']['installmentAmount'],'');self.assertNotIn('installment_amount',original['agreement_data']['payment'])
        self.assertEqual(self.store.inserts,1)

    def test_lost_save_recovers_nested_terms_and_changed_rate_cannot_replace_same_request(self):
        self.store=NativeStore('TXR-1914');self.store.lost=True
        status,result=self.call(payload('TXR-1914'));self.assertEqual(status,201,result);original=deepcopy(self.store.record)
        self.assertEqual(self.read()[0],200);data=payload('TXR-1914');data['answers']['interestRate']='7'
        self.assertEqual(self.call(data)[0],409);self.assertEqual(self.store.record,original);self.assertEqual(self.store.inserts,1)

    def test_actual_seller_financing_source_is_selectable_in_buyer_and_seller_packages(self):
        from lib import native_package_preparation as prep
        from tests.test_native_package_preparation import package_row
        for transaction in ('buyer','seller'):
            self.store=NativeStore('TXR-1914');self.assertEqual(self.call(payload('TXR-1914'))[0],201);row=deepcopy(self.store.record);package=package_row()
            package.update(agent_user_id=USER['id'],transaction_type=transaction,document_codes=['TXR-1914']);names=row['agreement_data'][transaction+'_names'];offset=0 if transaction=='buyer' else len(row['agreement_data']['buyer_names'])
            package['client_info']={'parties':[{'name':name,'email':row['agreement_data']['client_emails'][offset+i],'role':transaction} for i,name in enumerate(names)],'propertyAddress':'2 Fictional QA Road'}
            async def read(path):
                self.assertIn('agent_user_id=eq.'+USER['id'],path)
                if path.startswith('hof_standalone_agreements?'):return [deepcopy(row)]
                if path.startswith('hof_signing_source_reservations?'):return []
                if path.startswith('hof_custom_document_packages?'):return [deepcopy(package)]
                raise AssertionError(path)
            request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':package['id'],'expectedVersion':1}
            with patch.object(api,'_get',read):
                plan=asyncio.run(prep.describe(USER,request,read_rows=read,list_prepared=api._list_agent_document_package_prepared_drafts));self.assertEqual(plan['candidates'][0]['formCode'],'TXR-1914');self.assertEqual(plan['candidates'][0]['clientNames'],names)
                checked=asyncio.run(prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':[ID],'disclosureIds':[]},read_rows=read,validate_prepared=api._validate_agent_document_package_agreements))
            self.assertTrue(checked['compatible']);self.assertFalse(checked['sent']);self.assertEqual(self.store.provider_sends,0)

    def test_seller_financing_envelope_preserves_original_four_party_fields_contacts_and_parallel_invitations(self):
        from unittest.mock import AsyncMock
        from tests.test_txr_1507_renderer import blank_two_page_pdf
        self.store=NativeStore('TXR-1914');data=payload('TXR-1914');data['answers'].update(buyerNames=['Buyer One','Buyer Two'],sellerNames=['Seller One','Seller Two'],signerEmails=[f'qa{i}@example.test' for i in range(4)])
        data['clientNames']=data['answers']['buyerNames']+data['answers']['sellerNames'];self.assertEqual(self.call(data)[0],201);row=deepcopy(self.store.record)
        package={'id':OTHER,'agent_user_id':USER['id'],'transaction_type':'seller','document_codes':['TXR-1914'],'client_info':{'parties':[{'name':name,'email':f'qa{i+2}@example.test'} for i,name in enumerate(data['answers']['sellerNames'])],'propertyAddress':'2 Fictional QA Road'}}
        with patch.object(api,'_load_agent_document_package_agreements',AsyncMock(return_value=(OTHER,package,[row]))),patch.object(api,'_render_owned_representation_agreement',AsyncMock(return_value=blank_two_page_pdf())):
            _,_,_,envelope=asyncio.run(api._prepare_agent_document_package_signing(USER,OTHER,[ID]))
        self.assertEqual([r['name'] for r in envelope['recipients']],data['clientNames']);self.assertEqual([r['email'] for r in envelope['recipients']],data['answers']['signerEmails']);self.assertFalse(envelope['apply_signing_order'])
        self.assertEqual({str(f['recipient_id']) for f in envelope['fields'][0]},{'1','2','3','4'});self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)
