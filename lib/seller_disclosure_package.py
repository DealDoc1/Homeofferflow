"""Package rules for server-loaded, seller-reviewed disclosure records.

No answer, receipt or signer is inferred. Delivery additionally needs a durable
typed-source reservation; this module does not send or reserve anything.
"""
import hashlib
import json

JOURNAL_KEY = '_hof_signature_delivery'


def _names(values):
    if (not isinstance(values, list) or not 1 <= len(values) <= 2
            or any(not isinstance(value, str) or not value.strip() for value in values)):
        raise ValueError('Please choose the same one or two sellers for every document.')
    return [' '.join(value.split()) for value in values]


def validate_package_draft(draft, client_names, property_address=None):
    if draft.get('status') != 'draft':
        raise PermissionError('Please choose an unsent seller disclosure.')
    data = draft.get('response_data')
    if not isinstance(data, dict) or not isinstance(draft.get('water_rights_data'), dict):
        raise ValueError('Please reopen the saved disclosure answers before adding it to a package.')
    if draft.get('signature_offer_id') or draft.get('signature_packet_id'):
        raise PermissionError('Please open the existing disclosure signing request or prepare a new copy.')
    if draft.get('signwell_document_id') or (isinstance(data, dict) and JOURNAL_KEY in data):
        raise PermissionError('Please open the existing disclosure signing request or prepare a new copy.')
    if _names(draft.get('seller_names')) != _names(client_names):
        raise ValueError('Please choose a disclosure for the same sellers in the same order.')
    if draft.get('buyer_names'):
        raise ValueError('Please use the separate disclosure workflow for a document that already names buyer receipt signers.')
    if property_address:
        if (not isinstance(property_address, str)
                or ' '.join(property_address.split()).casefold()
                   != ' '.join(str(draft.get('property_address') or '').split()).casefold()):
            raise ValueError('Please choose a seller disclosure for the same property.')
    if not isinstance(draft.get('updated_at'), str) or not draft['updated_at']:
        raise ValueError('Please reopen the current disclosure before adding it to a package.')


def document_codes(draft):
    return ['TREC-55-1'] + (['TREC-61-0'] if draft.get('water_source_id') else [])


def content_fingerprint(draft, render_context, fields):
    """Bind current answers, review and source identity without PDF timestamps."""
    data = draft.get('response_data') or {}
    value = {
        'owner': draft.get('agent_user_id'), 'id': draft.get('id'),
        'property_address': draft.get('property_address'),
        'seller_names': draft.get('seller_names'), 'buyer_names': draft.get('buyer_names'),
        'review_content_revision': draft.get('review_content_revision'),
        'seller_review_render_revision': draft.get('seller_review_render_revision'),
        'disclosure_source_id': draft.get('disclosure_source_id'),
        'disclosure_source_revision': draft.get('disclosure_source_revision'),
        'water_source_id': draft.get('water_source_id'),
        'water_source_revision': draft.get('water_source_revision'),
        'response_data': {key: value for key, value in data.items() if key != JOURNAL_KEY},
        'water_rights_data': draft.get('water_rights_data') or {},
        'render_context': render_context, 'fields': fields,
    }
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'),
                                     allow_nan=False).encode()).hexdigest()
