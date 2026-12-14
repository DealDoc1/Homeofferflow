"""Native draft-only disclosure access; shared validation remains authoritative.

A fixed owner/request UUID uses the existing primary key. Recovery only reads
that key; it never resends an insert, signs, attests or activates a workflow.
"""
from copy import deepcopy
from datetime import datetime
import json
import uuid

from lib import seller_disclosure_draft as shared
from lib.standalone_draft_request import request_id, DraftRequestConflict

VERSION = 1
MARKER = 'nativeDisclosureDraftVersion'
INPUTS = {'formCode', 'disclosureSourceId', 'waterSourceId', 'listingWorkspaceId',
          'propertyAddress', 'sellerNames', 'buyerNames', 'responseData', 'waterRightsData'}
BUSINESS = ('listing_workspace_id', 'disclosure_source_id', 'water_source_id',
            'disclosure_source_revision', 'water_source_revision', 'property_address',
            'seller_names', 'buyer_names', 'response_data', 'water_rights_data')
SELECT = ('id,agent_user_id,listing_workspace_id,disclosure_source_id,water_source_id,'
          'disclosure_source_revision,water_source_revision,property_address,seller_names,'
          'buyer_names,response_data,water_rights_data,status,updated_at,seller_review_attested,signwell_document_id')


def draft_id(owner, reference):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'homeofferflow:seller-disclosure-draft:v1:'
                         + request_id(owner) + ':' + request_id(reference)))


def envelope(data, action, fields):
    if (not isinstance(data, dict) or set(data) != {'action', MARKER, *fields}
            or data.get('action') != action or type(data.get(MARKER)) is not int or data[MARKER] != VERSION):
        raise ValueError('Use the current disclosure interview and save reference.')


def revision(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 100:
        raise ValueError('Refresh the approved disclosure source.')
    return value


def typed_input(value):
    if not isinstance(value, dict) or set(value) != INPUTS or value.get('formCode') != 'TREC-55-1':
        raise ValueError('Provide only the disclosure intake answers.')
    if not isinstance(value['propertyAddress'], str):
        raise ValueError('Enter the property address.')
    for key in ('sellerNames', 'buyerNames'):
        if not isinstance(value[key], list) or any(not isinstance(name, str) for name in value[key]):
            raise ValueError('Enter the client names as text.')
    request_id(value['disclosureSourceId'])
    for key in ('waterSourceId', 'listingWorkspaceId'):
        if value[key] is not None:
            request_id(value[key])
    for key in ('responseData', 'waterRightsData'):
        answers = value[key]
        # Preserve scalar/list legacy answers; exclude nested authority objects.
        if not isinstance(answers, dict) or len(answers) > 1000:
            raise ValueError('Review the disclosure answers.')
        for name, answer in answers.items():
            if (not isinstance(name, str) or len(name) > 200 or name.startswith('_')
                    or not (isinstance(answer, (str, bool)) or type(answer) is int and abs(answer) <= 9999
                            or isinstance(answer, list) and len(answer) <= 100 and all(isinstance(item, str) for item in answer))):
                raise ValueError('Review the disclosure answers.')
    return shared.parse_seller_disclosure_draft(value)


def project(user, row, reference):
    try:
        if not isinstance(row, dict) or row.get('id') != reference or row.get('agent_user_id') != user['id']:
            raise ValueError()
        answers = row['response_data']
        if not isinstance(answers, dict):
            raise ValueError()
        journal = '_hof_signature_delivery' in answers
        intake = {'formCode': 'TREC-55-1', 'disclosureSourceId': row['disclosure_source_id'],
                  'waterSourceId': row['water_source_id'], 'listingWorkspaceId': row['listing_workspace_id'],
                  'propertyAddress': row['property_address'], 'sellerNames': row['seller_names'], 'buyerNames': row['buyer_names'],
                  'responseData': {key: val for key, val in answers.items() if not key.startswith('_')},
                  'waterRightsData': row['water_rights_data']}
        normalized = typed_input(intake)
        if any(normalized[key] != row[key] for key in ('property_address', 'seller_names', 'buyer_names')):
            raise ValueError()
        stamp = row['updated_at']
        if (not isinstance(stamp, str) or len(stamp) > 128 or datetime.fromisoformat(stamp.replace('Z', '+00:00')).tzinfo is None
                or row['status'] not in {'draft', 'ready_for_review', 'sent', 'signed', 'void'}
                or type(row['seller_review_attested']) is not bool):
            raise ValueError()
        main_revision = revision(row['disclosure_source_revision'])
        water_revision = revision(row['water_source_revision']) if row['water_source_id'] else None
        if row['water_source_id'] is None and row['water_source_revision'] is not None:
            raise ValueError()
        tracked = row.get('signwell_document_id') is not None
        return {'id': reference, 'userId': user['id'], 'intake': deepcopy(intake), 'sourceRevision': main_revision,
                'waterSourceRevision': water_revision, 'version': stamp, 'status': row['status'],
                'editable': row['status'] == 'draft' and not tracked and not journal}
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
        raise RuntimeError('The saved disclosure could not be confirmed.') from None


async def owned_row(user, reference, read_rows):
    reference = request_id(reference); owner = request_id(user['id'])
    rows = await read_rows('hof_seller_disclosure_drafts?id=eq.' + reference + '&agent_user_id=eq.' + owner
                           + '&select=' + SELECT + '&limit=2')
    if not isinstance(rows, list) or len(rows) > 1:
        raise RuntimeError('The saved disclosure could not be confirmed.')
    if rows:
        project(user, rows[0], reference)  # Defend even a malformed/foreign storage reply.
        return rows[0]
    return None


async def read(user, data, *, read_rows):
    envelope(data, 'get_native_disclosure_draft', {'draftId'})
    reference = request_id(data['draftId'])
    row = await owned_row(user, reference, read_rows)
    return project(user, row, reference) if row else None


async def create(user, data, *, read_rows, prepare, insert):
    data = deepcopy(data)
    envelope(data, 'create_native_disclosure_draft', {'requestId', 'intake', 'expectedSourceRevision', 'expectedWaterSourceRevision'})
    typed_input(data['intake'])
    expected = revision(data['expectedSourceRevision'])
    water = revision(data['expectedWaterSourceRevision']) if data['intake']['waterSourceId'] else None
    if water is None and data['expectedWaterSourceRevision'] is not None:
        raise ValueError('Review the water disclosure source.')
    reference = draft_id(user['id'], data['requestId'])
    _, record = await prepare(user, data['intake'])
    if record['disclosure_source_revision'] != expected or record['water_source_revision'] != water:
        raise ValueError('The disclosure source changed. Refresh it before saving.')
    record['id'] = reference
    existing = await owned_row(user, reference, read_rows)
    if existing is None:
        try:
            await insert(record)
        except Exception:
            # A lost reply may follow a committed insert. Never POST a second time.
            pass
        existing = await owned_row(user, reference, read_rows)
    if existing is None:
        raise RuntimeError('The disclosure save is unconfirmed. Check the same reference before saving again.')
    projected = project(user, existing, reference)
    comparable = dict(existing, response_data=projected['intake']['responseData'])
    if any(comparable.get(key) != record.get(key) for key in BUSINESS):
        raise DraftRequestConflict('This reference saved different disclosure answers. Open that draft before continuing.')
    return projected


async def update(user, data, *, read_rows, update_record):
    """Edit the exact owned version using the website's atomic save boundary."""
    data = deepcopy(data)
    envelope(data, 'update_native_disclosure_draft', {'draftId', 'expectedVersion', 'intake',
             'expectedSourceRevision', 'expectedWaterSourceRevision'})
    reference = request_id(data['draftId'])
    normalized = typed_input(data['intake'])
    row = await owned_row(user, reference, read_rows)
    if row is None or not project(user, row, reference)['editable']:
        raise PermissionError('This disclosure is read-only. Nothing was changed.')
    if not isinstance(data['expectedVersion'], str) or data['expectedVersion'] != row['updated_at']:
        raise DraftRequestConflict('This disclosure changed. Reopen it before saving again.')
    # An edit preserves source/listing identity. Rebuilding from a different
    # source belongs to a separately reviewed workflow, never a silent refresh.
    for key in ('disclosure_source_id', 'water_source_id', 'listing_workspace_id'):
        if normalized[key] != row[key]:
            raise ValueError('Reopen the disclosure with its saved sources.')
    if (revision(data['expectedSourceRevision']) != row['disclosure_source_revision']
            or data['expectedWaterSourceRevision'] != row['water_source_revision']):
        raise ValueError('The disclosure source changed. Reopen it before editing.')
    saved = await update_record(user, {**data['intake'], 'draftId': reference,
        'expectedUpdatedAt': data['expectedVersion'],
        'expectedSourceRevision': data['expectedSourceRevision'],
        'expectedWaterSourceRevision': data['expectedWaterSourceRevision']})
    result = project(user, saved, reference)
    if (result['version'] == data['expectedVersion'] or not result['editable']
            or saved['seller_review_attested'] is not False
            or any(saved.get(key) != value for key, value in normalized.items())):
        raise RuntimeError('The disclosure update could not be confirmed. Reopen the saved disclosure.')
    return result
