"""Reusable rules for an agent signature package.

The browser selects drafts, while this module validates the transaction and
combines the existing source-specific signer maps without changing their
coordinates. Keeping these rules outside the HTTP handler makes them reusable
by future HomeOfferFlow clients.
"""

from __future__ import annotations

import uuid
import base64
import hashlib
import json
import re

from lib.signwell_completion_controls import namespace_completion_controls


MIN_PACKAGE_DOCUMENTS = 1
MAX_PACKAGE_DOCUMENTS = 8

BUYER_SELLER_FORMS = frozenset({
    "TXR-1905", "TXR-1914", "TXR-1917", "TXR-1919", "TXR-1948",
    "TXR-1953", "TXR-1954", "TREC-39-11",
})
SELLER_ONLY_FORMS = frozenset({"TREC-62-0"})
BUYER_ONLY_FORMS = frozenset({"TREC-38-8"})
LISTING_FORMS = frozenset({"TXR-1101", "TXR-1102"})
CLIENT_FORMS = frozenset({"TXR-1501", "TXR-1506", "TXR-1507", "TXR-1508"})


def document_content_fingerprint(draft, render_context):
    """Bind saved terms and approved rendering inputs without PDF timestamps.

    Only the digest travels in provider metadata; private form answers remain
    in the owner-scoped database and server rendering context.
    """
    transient = {'_hof_signature_delivery', 'signwellStatus', 'signwellDocumentId',
                 'signwellLastStatusRefresh'}
    data = draft.get('agreement_data') or {}
    context = {
        'id': draft.get('id'), 'form_code': draft.get('form_code'),
        'form_source_id': draft.get('form_source_id'),
        'source_revision': draft.get('source_revision'),
        'client_names': draft.get('client_names'),
        'agreement_data': {key: value for key, value in data.items() if key not in transient},
        'render_context': render_context,
    }
    encoded = json.dumps(context, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()
    return hashlib.sha256(encoded).hexdigest()


def prepared_document_codes(draft):
    """Describe a saved form's actual contents without returning private terms."""
    code = draft.get("form_code")
    codes = [code]
    if draft.get("_hof_source_kind") == "seller_disclosure":
        if code != "TREC-55-1":
            raise ValueError("Choose a supported seller disclosure.")
        return codes + (["TREC-61-0"] if draft.get("water_source_id") else [])
    data = draft.get("agreement_data") or {}
    if code in LISTING_FORMS:
        addenda = data.get("addenda", [])
        if not isinstance(addenda, list) or any(not isinstance(value, str) for value in addenda):
            raise ValueError("Review the listing’s related-document checklist before adding it.")
        if "A" in addenda:
            codes.append("IABS")
        return codes
    package = data.get("document_package")
    if package is None:
        return codes
    if not isinstance(package, dict) or code not in CLIENT_FORMS:
        raise ValueError("Review the saved form's included documents before adding it.")
    related = package.get("documents", [])
    if (not isinstance(related, list) or len(related) > 1
            or any(not isinstance(item, dict) or item.get("form_code") != "TXR-1506" for item in related)
            or (related and code == "TXR-1506")
            or type(package.get("include_agent_iabs", False)) is not bool):
        raise ValueError("Review the saved form's included documents before adding it.")
    codes.extend(item["form_code"] for item in related)
    if package.get("include_agent_iabs") is True:
        codes.append("IABS")
    return codes


def validate_package_completeness(selected_codes, prepared_codes):
    """Require every selected signable form, including saved packet contents.

    Check the durable package selection again for validation, preview and send,
    rather than trusting the browser's checked boxes or an earlier review.
    IABS may already be included or be appended separately by the owner API.
    """
    if (not isinstance(selected_codes, list) or not selected_codes
            or any(not isinstance(code, str) or not code for code in selected_codes)
            or len(set(selected_codes)) != len(selected_codes)):
        raise ValueError("The saved document selection is incomplete. Review the package selection.")
    expected = set(selected_codes) - {"IABS"}
    actual = set(prepared_codes) - {"IABS"}
    if len(set(prepared_codes)) != len(prepared_codes):
        raise ValueError("A document is included more than once. Choose either the saved packet or its separate forms.")
    if set(prepared_codes) - set(selected_codes):
        raise ValueError("Choose prepared forms from this custom package selection.")
    if not expected or expected != actual:
        raise ValueError("Choose one prepared form for every document selected in this package. "
                         "To send fewer documents, edit the package selection first.")


def normalize_agreement_ids(values, *, minimum_documents=MIN_PACKAGE_DOCUMENTS):
    """Require a small, ordered set of distinct, valid draft IDs."""
    if (type(minimum_documents) is not int or minimum_documents not in {1, MIN_PACKAGE_DOCUMENTS}
            or not isinstance(values, list) or not minimum_documents <= len(values) <= MAX_PACKAGE_DOCUMENTS):
        message = "Choose between one and eight prepared forms." if minimum_documents == 1 else "Choose between two and eight prepared documents."
        raise ValueError(message)
    normalized = []
    for value in values:
        try:
            item = str(uuid.UUID(str(value or "").strip()))
        except (TypeError, ValueError, AttributeError):
            raise ValueError("One of the selected documents is unavailable.")
        if item in normalized:
            raise ValueError("Choose each prepared document only once.")
        normalized.append(item)
    return normalized


def _party_group(draft):
    form_code = str(draft.get("form_code") or "")
    data = draft.get("agreement_data") or {}
    if not isinstance(data, dict):
        raise ValueError("A selected document has incomplete transaction details.")
    if form_code in BUYER_SELLER_FORMS:
        buyers, sellers = data.get("buyer_names"), data.get("seller_names")
        if (not isinstance(buyers, list) or not isinstance(sellers, list)
                or not buyers or not sellers
                or any(not isinstance(name, str) or not name.strip() for name in buyers + sellers)):
            raise ValueError("A selected document is missing its Buyer or Seller list.")
        return "buyer_seller", tuple(" ".join(name.split()) for name in buyers), tuple(" ".join(name.split()) for name in sellers)
    if form_code in SELLER_ONLY_FORMS:
        return "seller", _validated_names(draft), ()
    if form_code in BUYER_ONLY_FORMS:
        return "buyer", _validated_names(draft), ()
    if form_code in CLIENT_FORMS | LISTING_FORMS:
        return "client", _validated_names(draft), ()
    raise ValueError(f"{form_code or 'A selected document'} is not available in a custom package.")


def _validated_names(draft):
    names = draft.get("client_names")
    if (not isinstance(names, list) or not names
            or any(not isinstance(name, str) or not name.strip() for name in names)):
        raise ValueError("A selected document is missing its client list.")
    return tuple(" ".join(name.split()) for name in names)


def validate_draft_set(drafts, requested_ids, *, sendable_form_codes, minimum_documents=MIN_PACKAGE_DOCUMENTS):
    """Validate ownership-independent package compatibility for loaded drafts.

    The caller must load each record using the authenticated agent ID and must
    recheck the approved source revision immediately before rendering.
    """
    ids = normalize_agreement_ids(requested_ids, minimum_documents=minimum_documents)
    if not isinstance(drafts, list) or len(drafts) != len(ids):
        raise PermissionError("One or more selected documents are unavailable.")
    by_id = {str(item.get("id") or ""): item for item in drafts if isinstance(item, dict)}
    if set(by_id) != set(ids):
        raise PermissionError("One or more selected documents are unavailable.")
    ordered = [by_id[item] for item in ids]
    agents = {str(item.get("agent_user_id") or "") for item in ordered}
    brokerages = {str(item.get("brokerage_id") or "") for item in ordered}
    if len(agents) != 1 or not next(iter(agents), ""):
        raise PermissionError("These documents do not belong to the same agent.")
    if len(brokerages) != 1:
        raise ValueError("Choose documents prepared for the same brokerage.")
    if any(item.get("status") not in {"draft", "failed"} or item.get("signwell_document_id")
           for item in ordered):
        raise ValueError("Only unsent, saved documents can be added to a custom package.")
    codes = [str(item.get("form_code") or "") for item in ordered]
    if len(set(codes)) != len(codes):
        raise ValueError("Choose each form type only once in a custom package.")
    if any(code not in sendable_form_codes for code in codes):
        raise ValueError("One or more selected documents are not available for signature.")
    if "TXR-1501" in codes and "TXR-1507" in codes:
        raise ValueError("Choose one representation agreement: TXR-1501 or TXR-1507.")
    if len(set(codes) & ({"TXR-1501", "TXR-1507"} | LISTING_FORMS)) > 1:
        raise ValueError("Choose one representation or listing agreement per package.")
    if "TXR-1508" in codes and (set(codes) & ({"TXR-1501", "TXR-1507"} | LISTING_FORMS)):
        raise ValueError("An unrepresented showing form cannot be combined with a representation agreement.")
    groups = {_party_group(item) for item in ordered}
    if len(groups) != 1:
        raise ValueError("Choose documents for the same client roles and transaction.")
    client_names = [" ".join(str(name or "").split()) for name in (ordered[0].get("client_names") or [])]
    if not client_names or any(
        [" ".join(str(name or "").split()) for name in (item.get("client_names") or [])] != client_names
        for item in ordered
    ):
        raise ValueError("The selected documents must have the same clients in the same order.")
    return ordered


def combine_signing_plan(recipient_groups, field_groups):
    """Combine recipient lists and per-file field arrays without changing maps."""
    if (not isinstance(recipient_groups, list) or not recipient_groups
            or not isinstance(field_groups, list) or len(recipient_groups) != len(field_groups)):
        raise ValueError("The signing plan could not be assembled.")
    recipients_by_id = {}
    email_to_id = {}
    files_fields = []
    for recipients, grouped_fields in zip(recipient_groups, field_groups):
        if not isinstance(recipients, list) or not recipients:
            raise ValueError("Every document needs a confirmed signing plan.")
        local_by_id = {}
        for recipient in recipients:
            if not isinstance(recipient, dict):
                raise ValueError("Every document needs a confirmed signing plan.")
            recipient_id = str(recipient.get("id") or "").strip()
            email = str(recipient.get("email") or "").strip()
            name = str(recipient.get("name") or "").strip()
            if not recipient_id or not email or not name:
                raise ValueError("Complete every signer name and email before sending this package.")
            key = email.casefold()
            prior_id = email_to_id.get(key)
            if prior_id and prior_id != recipient_id:
                raise ValueError("One person has different signer roles across the selected documents.")
            prior = recipients_by_id.get(recipient_id)
            if prior and (str(prior.get("email") or "").casefold() != key
                          or str(prior.get("name") or "").strip() != name):
                raise ValueError("A signer has different contact details across the selected documents.")
            if recipient_id in local_by_id:
                raise ValueError("A document has a duplicate signer role in its signing plan.")
            recipients_by_id.setdefault(recipient_id, recipient)
            email_to_id[key] = recipient_id
            local_by_id[recipient_id] = recipient
        if not isinstance(grouped_fields, list) or len(grouped_fields) != 1 or not isinstance(grouped_fields[0], list):
            raise ValueError("A selected document has an incomplete source-specific signing map.")
        page_fields = grouped_fields[0]
        if not page_fields or any(not isinstance(field, dict) or str(field.get("recipient_id") or "") not in local_by_id
                                  for field in page_fields):
            raise ValueError("A selected document has a field assigned to an unavailable signer.")
        files_fields.append(page_fields)
    recipients = list(recipients_by_id.values())
    emails = [str(item["email"]).casefold() for item in recipients]
    if len(set(emails)) != len(emails):
        raise ValueError("Each person in a custom package must use a different email address.")
    return recipients, files_fields


def build_multifile_envelope(documents, recipient_groups, *, package_id, test_mode,
                             minimum_documents=MIN_PACKAGE_DOCUMENTS):
    """Build a SignWell multi-file create payload without making a request.

    Each rendered source PDF stays an individual file, and its source-specific
    fields remain in the matching per-file array. The caller owns source checks,
    rendering, signer confirmation, idempotent persistence, and actual delivery.
    """
    if (type(minimum_documents) is not int or minimum_documents not in {1, MIN_PACKAGE_DOCUMENTS}
            or not isinstance(documents, list) or not minimum_documents <= len(documents) <= MAX_PACKAGE_DOCUMENTS):
        message = "Choose between one and eight prepared forms." if minimum_documents == 1 else "Choose between two and eight prepared documents."
        raise ValueError(message)
    try:
        normalized_package_id = str(uuid.UUID(str(package_id or "").strip()))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid custom package draft.")
    if not isinstance(recipient_groups, list) or len(recipient_groups) != len(documents):
        raise ValueError("Every prepared document needs its confirmed signing plan.")

    codes = []
    files = []
    field_groups = []
    revisions = []
    checkbox_groups = []
    conditional_rules = []
    field_ids = set()
    group_names = set()
    for item in documents:
        if not isinstance(item, dict):
            raise ValueError("One of the prepared documents is unavailable.")
        code = str(item.get("form_code") or "").strip()
        content = item.get("pdf_bytes")
        fields = item.get("fields")
        if not code or code in codes:
            raise ValueError("Choose each form type only once in a custom package.")
        if not isinstance(content, bytes) or not content.startswith(b"%PDF"):
            raise ValueError("A prepared document could not be rendered as a PDF.")
        if not isinstance(fields, list) or not fields or any(not isinstance(field, dict) for field in fields):
            raise ValueError("A prepared document has an incomplete source-specific signing map.")
        local_ids = [field.get("api_id") for field in fields]
        if (any(not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,180}", value)
                for value in local_ids)
                or len(set(local_ids)) != len(local_ids) or field_ids.intersection(local_ids)):
            raise ValueError("Each signing field needs a unique identifier across this package.")
        field_ids.update(local_ids)
        recipient_ids = {str(field.get("recipient_id") or "") for field in fields}
        groups, rules = namespace_completion_controls(
            [fields], item.get("checkbox_groups", []), item.get("conditional_rules", []),
            {value: value for value in recipient_ids}, recipient_ids,
        )
        names = {group["group_name"] for group in groups}
        if group_names.intersection(names):
            raise ValueError("Each checkbox requirement needs a unique name across this package.")
        group_names.update(names)
        checkbox_groups.extend(groups)
        conditional_rules.extend(rules)
        if len(conditional_rules) > 10:
            raise ValueError("This package exceeds the signing service’s conditional-rule limit.")
        codes.append(code)
        label = code.replace("-", "_")
        files.append({"name": f"HomeOfferFlow_{label}.pdf", "file_base64": base64.b64encode(content).decode("ascii")})
        field_groups.append([fields])
        revisions.append(str(item.get("source_revision") or "")[:100])

    recipients, fields_by_file = combine_signing_plan(recipient_groups, field_groups)
    if not isinstance(test_mode, bool):
        raise ValueError("The signing environment must be selected by the server.")
    payload = {
        "test_mode": test_mode,
        "draft": True,
        "reminders": True,
        "apply_signing_order": False,
        "embedded_signing": False,
        "with_signature_page": False,
        "custom_requester_name": "HomeOfferFlow",
        "name": f"HomeOfferFlow Custom Package — {normalized_package_id[:8]}",
        "subject": "HomeOfferFlow documents for signature",
        "message": (
            "Please review and sign the attached HomeOfferFlow documents. "
            "HomeOfferFlow provides document completion and signing workflows, not legal advice. "
            "Confirm any questions with your authorized real-estate professional before signing."
        ),
        "recipients": recipients,
        "files": files,
        "fields": fields_by_file,
        "metadata": {
            "source": "HomeOfferFlow",
            "custom_document_package_id": normalized_package_id,
            "form_codes": codes,
            "source_revisions": revisions,
            "test_mode": str(test_mode).lower(),
        },
    }
    # Omit empty controls: the provider rejects an empty checkbox_groups key.
    # Bind nonempty controls in existing tracked-delivery metadata without
    # changing fingerprints for previously supported packages with no controls.
    controls = {}
    if checkbox_groups:
        controls["checkbox_groups"] = checkbox_groups
    if conditional_rules:
        controls["conditional_rules"] = conditional_rules
    if controls:
        payload.update(controls)
        payload["metadata"]["completion_controls_sha256"] = hashlib.sha256(
            json.dumps(controls, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
        ).hexdigest()
    return payload


def package_purchase_addendum_signers(draft, package):
    """Bind both addendum signer groups to the package's own client side and contacts.

    Opposing names/emails are explicitly saved on this prepared form. This does
    not broaden compatibility between different signer groups or add authority
    to an old draft without signing contacts.
    """
    data = draft.get('agreement_data') or {}
    transaction = package.get('transaction_type')
    if draft.get('form_code') not in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'} or transaction not in {'buyer','seller'}:
        raise ValueError('Choose a Buyer or Seller addendum package.')
    if not draft.get('agent_user_id') or draft.get('agent_user_id')!=package.get('agent_user_id'):
        raise PermissionError('The addendum and package must belong to the same agent.')
    _, buyers, sellers = _party_group(draft)
    names = list(buyers + sellers)
    if not 1<=len(buyers)<=2 or not 1<=len(sellers)<=2 or any(len(name)>180 for name in names) or len({name.casefold() for name in names})!=len(names):
        raise ValueError('Confirm one or two distinct Buyers and Sellers.')
    emails = data.get('client_emails')
    if (draft.get('client_names') != names or not isinstance(emails,list) or len(emails)!=len(names)
            or any(not isinstance(email,str) or len(email)>254 or email!=email.strip().lower()
                   or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email) for email in emails)
            or len(set(emails))!=len(emails)):
        raise ValueError('Prepare and confirm a signing email for every Buyer and Seller.')
    info = package.get('client_info') or {}
    parties = info.get('parties') or []
    side = list(buyers if transaction=='buyer' else sellers)
    offset = 0 if transaction=='buyer' else len(buyers)
    if (not parties or [party.get('name') for party in parties]!=side
            or [party.get('email') for party in parties]!=emails[offset:offset+len(side)]):
        raise ValueError('The addendum must use the clients and emails saved in this package.')
    address = ' '.join(str(info.get('propertyAddress') or '').split()).casefold()
    if address and address != ' '.join(str(data.get('property_address') or '').split()).casefold():
        raise ValueError('Choose the addendum for this package property.')
    return names, list(emails)


# Backward-compatible name for the first client of the shared contact binding.
package_mineral_signers = package_purchase_addendum_signers
