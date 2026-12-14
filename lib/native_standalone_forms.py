"""Versioned native consumer-form draft access using the shared web parsers.

Never render, send, replace sources or acknowledge signatures here.
Updates are owned, version-guarded and signing-reservation protected.
"""
from copy import deepcopy
from datetime import datetime
import json
import re

from lib import standalone_draft_request as identity
from lib import native_amendment_answers

VERSION = 1
FIELDS = {
    'TREC-39-11': native_amendment_answers.FIELDS,
    'TXR-1914': {'propertyAddress': 'property_address',
     'buyerNames': 'buyer_names',
     'sellerNames': 'seller_names',
     'creditDays': 'credit_days',
     'creditDocuments': 'credit_documents',
     'creditOther': 'credit_other',
     'noteAmount': 'note_amount',
     'interestRate': 'interest_rate',
     'paymentPlan': ('payment', 'plan'),
     'onePaymentDueAfterMonths': ('payment', 'due_after_months'),
     'onePaymentInterestTiming': ('payment', 'interest_timing'),
     'installmentAmount': ('payment', 'installment_amount'),
     'installmentInterestStyle': ('payment', 'interest_style'),
     'installmentBeginsAfterMonths': ('payment', 'begins_after_months'),
     'payoffAfterMonths': ('payment', 'payoff_after_months'),
     'interestOnlyMonths': ('payment', 'interest_only_months'),
     'propertyTransfer': 'property_transfer',
     'casualtyInsurance': 'casualty_insurance',
     'escrow': ('escrow', 'choice'),
     'thirdPartyServicer': ('escrow', 'third_party_servicer'),
     'escrowCostPaidBy': ('escrow', 'cost_paid_by'),
     'sellerFinancingReviewAcknowledgment': 'seller_financing_review_acknowledgment',
     'signerEmails': 'client_emails'},
    'TXR-1919': {'propertyAddress': 'property_address',
     'buyerNames': 'buyer_names',
     'sellerNames': 'seller_names',
     'creditDays': 'credit_days',
     'creditDocuments': 'credit_documents',
     'creditOther': 'credit_other',
     'varianceAdjustment': ('variance', 'adjustment'),
     'varianceTerminationThreshold': ('variance', 'termination_threshold'),
     'loanAssumptionReviewAcknowledgment': 'loan_assumption_review_acknowledgment',
     'signerEmails': 'client_emails',
     'firstLoanEnabled': ('loans', 'first', 'enabled'),
     'firstLoanLender': ('loans', 'first', 'lender'),
     'firstLoanBalance': ('loans', 'first', 'balance'),
     'firstLoanPayment': ('loans', 'first', 'monthly_payment'),
     'firstAssumptionFeeCap': ('loan_terms', 'first_fee_cap'),
     'firstInterestRateCap': ('loan_terms', 'first_rate_cap'),
     'secondLoanEnabled': ('loans', 'second', 'enabled'),
     'secondLoanLender': ('loans', 'second', 'lender'),
     'secondLoanBalance': ('loans', 'second', 'balance'),
     'secondLoanPayment': ('loans', 'second', 'monthly_payment'),
     'secondAssumptionFeeCap': ('loan_terms', 'second_fee_cap'),
     'secondInterestRateCap': ('loan_terms', 'second_rate_cap')},
    'TXR-1953': {'propertyAddress':'property_address','buyerNames':'buyer_names','sellerNames':'seller_names',
        'leaseStatus':'lease_status','deliveryChoice':'delivery_choice','deliveryDays':'delivery_days','oralLeaseNotice':'oral_lease_notice',
        'explanation':'explanation','residentialLeaseReviewAcknowledgment':'residential_lease_review_acknowledgment','signerEmails':'client_emails'},
    'TXR-1954': {'propertyAddress':'property_address','buyerNames':'buyer_names','sellerNames':'seller_names',
        'leasedFixtureTypes':'leased_fixture_types','leasedFixturesOther':'leased_fixtures_other',
        'assumedFixtureLeases':'assumed_fixture_leases','assumedFixtureLeasesOther':'assumed_fixture_leases_other',
        'buyerFirstCost':'buyer_first_cost','removalChoice':'removal_choice','deliveryChoice':'delivery_choice',
        'oralFixtureLeaseNotice':'oral_fixture_lease_notice','fixtureLeaseReviewAcknowledgment':'fixture_lease_review_acknowledgment','signerEmails':'client_emails'},
    'TXR-1917': {'propertyAddress':'property_address','buyerNames':'buyer_names','sellerNames':'seller_names','reviewTypes':'review_types',
        'terminationDays':'termination_days','environmentalReviewAcknowledgment':'environmental_review_acknowledgment','signerEmails':'client_emails'},
    'TXR-1948': {'propertyAddress':'property_address','buyerNames':'buyer_names','sellerNames':'seller_names',
        'appraisalChoice':'appraisal_choice','partialValue':'partial_value','additionalDays':'additional_days',
        'additionalValue':'additional_value','appraisalReviewAcknowledgment':'appraisal_review_acknowledgment','signerEmails':'client_emails'},
    'TXR-1905': {'propertyAddress':'property_address','buyerNames':'buyer_names','sellerNames':'seller_names',
        'reservationChoice':'reservation_choice','undividedInterest':'undivided_interest','surfaceRights':'surface_rights',
        'mineralReviewAcknowledgment':'mineral_review_acknowledgment','signerEmails':'client_emails'},
    'TXR-1506': {'consumerRole': 'consumer_role', 'additionalNotice': 'additional_notice',
                 'noticeAcknowledgment': 'notice_acknowledgment', 'signerPlan': 'signer_plan'},
    'TREC-38-8': {'propertyAddress': 'property_address', 'buyerNames': 'buyer_names', 'sellerNames': 'seller_names',
                  'terminationReasons': 'termination_reasons', 'otherTerminationBasis': 'other_termination_basis',
                  'terminationAcknowledgment': 'termination_acknowledgment'},
    'TREC-62-0': {'propertyAddress': 'property_address', 'buyerNames': 'buyer_names', 'sellerNames': 'seller_names',
                  'deliveryDate': 'delivery_date', 'sellerNoticeAcknowledgment': 'seller_notice_acknowledgment'},
    'TXR-1508': {'propertyAddress': 'property_address', 'otherBrokerAgreement': 'other_broker_agreement',
                 'unrepresentedAcknowledgment': 'unrepresented_acknowledgment', 'signerPlan': 'signer_plan'},
}


def purchase_addendum_parser(shared_parser):
    """Keep printed-term validation shared; native signing contacts are explicit."""
    def parse(data):
        if data.get('formCode') == 'TXR-1919' and 'other' not in (data.get('creditDocuments') or []):
            data = deepcopy(data)
            data['creditOther'] = ''
        if data.get('formCode') == 'TXR-1948':
            data = deepcopy(data)
            if data.get('appraisalChoice') != 'partial_waiver':
                data['partialValue'] = ''
            if data.get('appraisalChoice') != 'additional_right':
                data['additionalDays'] = data['additionalValue'] = ''
        result = shared_parser(data)
        emails = data.get('signerEmails')
        names = result['client_names']
        if (not isinstance(emails,list) or len(emails)!=len(names)
                or any(not isinstance(value,str) or len(value.strip())>254 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',value.strip()) for value in emails)):
            raise ValueError('Provide one signing email for every Buyer and Seller.')
        emails = [value.strip().lower() for value in emails]
        if len(set(emails)) != len(emails):
            raise ValueError('Each signer needs a different email address.')
        result['agreement_data']['client_emails'] = emails
        return result
    return parse


# Retain the earlier internal adapter name for existing callers.
mineral_parser = purchase_addendum_parser


def envelope(data, action, fields):
    if (not isinstance(data, dict) or set(data) != {'action', 'nativeStandaloneDraftVersion', *fields}
            or data.get('action') != action or type(data.get('nativeStandaloneDraftVersion')) is not int
            or data['nativeStandaloneDraftVersion'] != VERSION):
        raise ValueError('Use the current document interview and save reference.')


def typed_answers(code, answers):
    if code == 'TREC-39-11':
        native_amendment_answers.validate_types(answers)
        return
    if code not in FIELDS or not isinstance(answers, dict) or set(answers) != set(FIELDS[code]):
        raise ValueError('Provide only the document answers.')
    for key, value in answers.items():
        if key.endswith('Acknowledgment') or key in {'firstLoanEnabled','secondLoanEnabled'}:
            if type(value) is not bool:
                raise ValueError('Choose the acknowledgement explicitly.')
        elif key in {'otherBrokerAgreement', 'buyerNames', 'sellerNames'}:
            if not isinstance(value, list) or len(value) > 2 or any(not isinstance(item, str) for item in value):
                raise ValueError('Confirm each customer status.')
        elif key == 'signerEmails':
            if not isinstance(value,list) or not 2 <= len(value) <= 4 or any(not isinstance(item,str) for item in value):
                raise ValueError('Confirm every Buyer and Seller signing email.')
        elif key in {'leasedFixtureTypes','assumedFixtureLeases','creditDocuments'}:
            if not isinstance(value,list) or not 1<=len(value)<=5 or any(not isinstance(item,str) for item in value):
                raise ValueError('Choose the requested credit documentation.' if key=='creditDocuments' else 'Choose the fixture lease options.')
        elif key == 'reviewTypes':
            if not isinstance(value,list) or not 1<=len(value)<=3 or any(not isinstance(item,str) for item in value):
                raise ValueError('Choose the requested environmental reviews.')
        elif key == 'terminationReasons':
            if not isinstance(value, list) or not 1 <= len(value) <= 8 or any(not isinstance(item, str) for item in value):
                raise ValueError('Choose the stated contract provisions.')
        elif not isinstance(value, str):
            raise ValueError('Use text for document answers.')


def _inactive_seller_financing_field(stored, path):
    if not isinstance(path,tuple) or len(path)!=2 or not isinstance(stored.get(path[0]),dict):
        return False
    section = stored[path[0]]
    if path[0]=='escrow':
        return section.get('choice')=='not_required' and path[1] in {'third_party_servicer','cost_paid_by'}
    if path[0]=='payment':
        active = {
            'one_payment': {'due_after_months','interest_timing'},
            'monthly_installments': {'installment_amount','interest_style','begins_after_months','payoff_after_months'},
            'interest_only_then_installments': {'installment_amount','interest_style','begins_after_months','payoff_after_months','interest_only_months'},
        }
        plan = section.get('plan')
        return plan in active and path[1] in set.union(*active.values()) - active[plan]
    return False


def _stored_answers(code, stored):
    """Project existing flat/nested storage without changing its persisted shape."""
    if code == 'TREC-39-11':
        return native_amendment_answers.project(stored)
    answers = {}
    for camel, path in FIELDS[code].items():
        value = stored
        try:
            for key in (path if isinstance(path,tuple) else (path,)):
                value = value[key]
        except KeyError:
            if (code=='TXR-1919' and isinstance(path,tuple) and path[0]=='loans'
                    and path[-1]!='enabled' and stored['loans'][path[1]]['enabled'] is False):
                value = ''
            elif code=='TXR-1914' and _inactive_seller_financing_field(stored,path):
                value = ''
            else:
                raise
        answers[camel] = value
    if code == 'TREC-62-0':
        answers['deliveryDate'] = datetime.strptime(answers['deliveryDate'], '%m/%d/%Y').strftime('%Y-%m-%d')
    return answers


def project(user, row, agreement_id, parsers):
    failure = 'The saved document could not be confirmed.'
    try:
        if (not isinstance(row, dict) or row.get('id') != agreement_id or row.get('agent_user_id') != user['id']
                or row.get('form_code') not in FIELDS):
            raise ValueError()
        code = row['form_code']
        source_id = identity.request_id(row['form_source_id'])
        revision = row['source_revision']; stamp = row['updated_at']
        if (not isinstance(revision, str) or not 1 <= len(revision) <= 100 or not revision.strip()
                or not isinstance(stamp, str) or len(stamp) > 128 or datetime.fromisoformat(stamp.replace('Z', '+00:00')).tzinfo is None
                or row['status'] not in {'draft', 'failed', 'sent', 'signed', 'void'}):
            raise ValueError()
        stored = row['agreement_data']
        if not isinstance(stored, dict):
            raise ValueError()
        answers = _stored_answers(code, stored)
        typed_answers(code, answers)
        parsed = parsers[code]({'formCode': code, 'formSourceId': source_id, 'clientNames': row['client_names'], **answers})
        if code in {'TREC-62-0', 'TREC-38-8', 'TXR-1905', 'TXR-1948', 'TXR-1917', 'TXR-1954', 'TXR-1953', 'TXR-1919', 'TXR-1914', 'TREC-39-11'} and parsed['client_names'] != row['client_names']:
            raise ValueError()
        fingerprint = stored.get(identity.FINGERPRINT)
        if fingerprint is not None and (not isinstance(fingerprint, str) or not re.fullmatch(r'[0-9a-f]{64}', fingerprint)):
            raise ValueError()
        document = row.get('signwell_document_id')
        if document == '':
            document = None
        if document is not None and (not isinstance(document, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,180}', document)):
            raise ValueError()
        if row['status'] in {'sent', 'signed'} and document is None:
            raise ValueError()
        status = row.get('signwell_status')
        if status is not None and (not isinstance(status, str) or len(status) > 100):
            raise ValueError()
        journal = stored.get('_hof_signature_delivery')
        if journal is not None and not isinstance(journal, dict):
            raise ValueError()
        return {'id': agreement_id, 'userId': user['id'], 'formCode': code, 'sourceId': source_id,
                'sourceRevision': revision, 'clientNames': parsed['client_names'],
                'answers': projected_answers(code, parsed),
                'version': stamp, 'status': row['status'], 'signingStatus': status, 'documentId': document,
                'creationFingerprint': fingerprint, 'deliveryReserved': journal is not None,
                'canEdit': row['status'] in {'draft', 'failed'} and document is None and journal is None}
    except (KeyError, ValueError, TypeError, AttributeError):
        raise RuntimeError(failure) from None


def projected_answers(code, parsed):
    return _stored_answers(code, parsed['agreement_data'])


async def read(user, agreement_id, *, read_rows, parsers):
    agreement_id = identity.request_id(agreement_id)
    owner = identity.request_id(user['id'])
    rows = await read_rows('hof_standalone_agreements?id=eq.' + agreement_id + '&agent_user_id=eq.' + owner
                           + '&form_code=in.(TXR-1506,TXR-1508,TREC-62-0,TREC-38-8,TXR-1905,TXR-1948,TXR-1917,TXR-1954,TXR-1953,TXR-1919,TXR-1914,TREC-39-11)&select=id,agent_user_id,form_code,form_source_id,'
                           + 'source_revision,client_names,agreement_data,status,signwell_status,signwell_document_id,updated_at&limit=2')
    if not isinstance(rows, list) or len(rows) > 1:
        raise RuntimeError('The saved document could not be confirmed.')
    return project(user, rows[0], agreement_id, parsers) if rows else None


async def create(user, data, *, read_rows, create_shared, parsers):
    data = deepcopy(data)
    envelope(data, 'create_native_standalone_draft', {'formCode', 'formSourceId', 'expectedSourceRevision', 'requestId', 'clientNames', 'answers'})
    code = data['formCode']; answers = data['answers']
    typed_answers(code, answers)
    if (code not in FIELDS or not isinstance(answers, dict) or set(answers) != set(FIELDS[code])
            or not isinstance(data['expectedSourceRevision'], str) or not 1 <= len(data['expectedSourceRevision']) <= 100
            or not data['expectedSourceRevision'].strip()):
        raise ValueError('Review the document answers and approved source.')
    if code == 'TREC-62-0' and data['clientNames'] != answers['sellerNames']:
        raise ValueError('Only the named Sellers sign this notice.')
    if code == 'TREC-38-8' and data['clientNames'] != answers['buyerNames']:
        raise ValueError('Only the named Buyers sign this notice.')
    if code in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914', 'TREC-39-11'} and data['clientNames'] != answers['buyerNames'] + answers['sellerNames']:
        raise ValueError('Confirm the complete Buyer and Seller list in printed order.')
    request_id = identity.request_id(data['requestId'])
    source_id = identity.request_id(data['formSourceId'])
    agreement_id = identity.agreement_id(identity.request_id(user['id']), request_id)
    payload = {'formCode': code, 'formSourceId': source_id, 'clientNames': data['clientNames'], **answers}
    parsed = parsers[code](payload)
    try:
        await create_shared(user, payload, code, parsers[code], _request_identity=request_id,
                            _expected_source_revision=data['expectedSourceRevision'], _strict_create_readback=True)
    except json.JSONDecodeError:
        pass
    except (ValueError, PermissionError):
        raise
    except Exception:
        # Acceptance may precede a lost or malformed response. Only an owned
        # read can confirm it. No second insert or replacement request is made.
        pass
    saved = await read(user, agreement_id, read_rows=read_rows, parsers=parsers)
    if saved is None:
        raise RuntimeError('The document save is unconfirmed. Check the same reference before saving again.')
    expected = projected_answers(code, parsed)
    if (saved['formCode'] != code or saved['sourceId'] != source_id or saved['sourceRevision'] != data['expectedSourceRevision']
            or saved['clientNames'] != parsed['client_names'] or saved['answers'] != expected or saved['creationFingerprint'] is None):
        raise identity.DraftRequestConflict('This reference belongs to a different saved document.')
    return saved


async def update(user, data, *, read_rows, write_update, parsers, signing_revisions):
    """Edit one unsent owned record with pinned source and atomic version guards.

    Signing-source reservation migration/trigger must be present in this release.
    No create, render, reservation, provider call or automatic retry is performed.
    """
    from datetime import timezone
    from urllib.parse import quote
    envelope(data, 'update_native_standalone_draft', {'agreementId', 'expectedVersion', 'clientNames', 'answers'})
    agreement_id = identity.request_id(data['agreementId'])
    owner = identity.request_id(user['id'])
    expected = data['expectedVersion']
    if (not isinstance(expected, str) or len(expected) > 128
            or datetime.fromisoformat(expected.replace('Z', '+00:00')).tzinfo is None):
        raise ValueError('Confirm the current saved document version.')
    query = 'hof_standalone_agreements?id=eq.' + agreement_id + '&agent_user_id=eq.' + owner
    rows = await read_rows(query + '&select=*&limit=2')
    if not isinstance(rows, list) or len(rows) != 1:
        raise PermissionError('This unsent document is unavailable.')
    existing = rows[0]
    saved = project(user, existing, agreement_id, parsers)
    if saved['version'] != expected:
        raise identity.DraftRequestConflict('The saved document changed. Reopen its current terms.')
    if saved['status'] not in {'draft', 'failed'} or saved['documentId'] or saved['deliveryReserved']:
        raise PermissionError('Signing has started or is reserved. This document cannot be edited.')
    code = saved['formCode']
    answers = deepcopy(data['answers'])
    typed_answers(code, answers)
    parsed = parsers[code]({'formCode': code, 'formSourceId': saved['sourceId'], 'clientNames': data['clientNames'], **answers})
    if code in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914', 'TREC-39-11'} and parsed['client_names'] != data['clientNames']:
        raise ValueError('Confirm each Buyer and Seller in printed order.')
    if code == 'TREC-62-0' and data['clientNames'] != answers['sellerNames'] or code == 'TREC-38-8' and data['clientNames'] != answers['buyerNames']:
        raise ValueError('Confirm the named notice signers.')
    source = await read_rows('hof_brokerage_form_sources?id=eq.' + saved['sourceId'] + '&form_code=eq.' + code
                            + '&status=eq.approved&authorization_attested=is.true&select=id,source_revision&limit=2')
    if (not isinstance(source, list) or len(source) != 1 or source[0].get('id') != saved['sourceId']
            or source[0].get('source_revision') != saved['sourceRevision']):
        raise ValueError('The approved document source changed. Your saved document is unchanged.')
    reservations = await read_rows('hof_signing_source_reservations?agreement_id=eq.' + agreement_id + '&select=agreement_id&limit=1')
    if not isinstance(reservations, list):
        raise RuntimeError('Signing reservations could not be checked.')
    if reservations:
        raise PermissionError('This document is reserved in a signing package and cannot be edited.')
    stored = existing['agreement_data']
    if stored.get('signing_map_revision') != signing_revisions[code]:
        raise ValueError('The saved signing source changed. Reopen the current document.')
    next_answers = {**parsed['agreement_data'], 'signing_map_revision': signing_revisions[code]}
    if saved['creationFingerprint'] is not None:
        next_answers[identity.FINGERPRINT] = saved['creationFingerprint']
    record = {'status': 'draft', 'client_names': parsed['client_names'], 'agreement_data': next_answers,
              'updated_at': datetime.now(timezone.utc).isoformat()}
    guarded = (query + '&form_code=eq.' + code + '&status=in.(draft,failed)&signwell_document_id=is.null'
               + '&agreement_data->_hof_signature_delivery=is.null'
               + '&form_source_id=eq.' + saved['sourceId'] + '&source_revision=eq.' + quote(saved['sourceRevision'], safe='')
               + '&updated_at=eq.' + quote(expected, safe=''))
    result = await write_update(guarded, record)
    if not isinstance(result, list) or len(result) != 1 or not isinstance(result[0], dict):
        raise RuntimeError('The changes are unconfirmed. Check this same document before another save.')
    row = result[0]
    try:
        version_matches = datetime.fromisoformat(row['updated_at'].replace('Z', '+00:00')) == datetime.fromisoformat(record['updated_at'])
    except (KeyError, TypeError, ValueError, AttributeError):
        version_matches = False
    if (not version_matches or row.get('id') != agreement_id or row.get('agent_user_id') != owner or row.get('form_code') != code
            or row.get('form_source_id') != saved['sourceId'] or row.get('source_revision') != saved['sourceRevision']
            or row.get('signwell_document_id') or row.get('signwell_status') != existing.get('signwell_status')
            or any(row.get(key) != value for key, value in record.items() if key != 'updated_at')):
        raise RuntimeError('The changes could not be confirmed. Reload the same document.')
    return project(user, row, agreement_id, parsers)
