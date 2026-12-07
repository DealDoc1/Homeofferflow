"""Fixed nonbinding remaining TXR-1508 provider specimen; never client input."""
import base64
import hashlib
from io import BytesIO
import json
import re

from pypdf import PdfReader, PdfWriter
from lib.txr_1508 import render_txr_1508, build_signwell_fields_txr1508_clearance_candidate
from lib.purchase_signing_qa import QA_RECIPIENTS, QA_OPERATOR_EMAILS

QA_REVISION = "txr-1508-2026-11-29-expired-replacement-v3"
PREVIOUS_QA_REVISION = "txr-1508-2026-10-13-provider-clearance-v2"
PREVIOUS_RUN_ID = "1f033d4b-58ea-46c6-940f-17795e14d22b"
PREVIOUS_SCENARIO_ID = "5d409d9a-98ae-40e1-9fa1-2da1251cb0bc"
PREVIOUS_DOCUMENT_ID = "64a23541-7738-462f-ba5f-0aaa25e1c950"
PREVIOUS_DOCUMENT_PREFIX = "QA ONLY - TXR-1508 placement - "
QA_SCENARIO = "txr1508-provider-placement-remaining"
REVIEWED_SOURCE_COMMIT = "7eeeadd4f4899308357aeabeeb306ab0e69a9570"
SOURCE_SHA256 = "b0c9a058a1333b4ee46f9fbaab2a54d306f8b087bca6d7c9b417ee95e52ede40"
FIELDS_SHA256 = "fb9a303670525c6719bd88e6283c99530910bd40a3d0c1eae70cc82a114233d7"
DOCUMENT_PREFIX = "QA ONLY - TXR-1508 replacement - "
QA_TITLE = "TXR-1508 remaining provider placement"
TEST_LABEL = "showing-form signing"
QA_DESCRIPTION = "Synthetic two-customer broker/associate acknowledgements and Unicode continuation; completed PDF visual review required."
RENDER_REVISION = "txr-1508-2026-10-13-provider-clearance-v3"


def expired_predecessor_matches(run, document):
    """Require the exact historical test; never accept client-selected identity."""
    if not isinstance(run, dict) or not isinstance(document, dict):
        return False
    try:
        receipt = json.loads(run.get("notes") or "{}")
    except (TypeError, ValueError):
        return False
    metadata = document.get("metadata")
    recipients = document.get("recipients")
    return (
        run.get("id") == PREVIOUS_RUN_ID
        and run.get("scenario_id") == PREVIOUS_SCENARIO_ID
        and run.get("release_name") == PREVIOUS_QA_REVISION
        and run.get("environment") == "production"
        and isinstance(receipt, dict)
        and receipt.get("qa_revision") == PREVIOUS_QA_REVISION
        and receipt.get("document_id") == PREVIOUS_DOCUMENT_ID
        and receipt.get("phase") == "created" and receipt.get("test_mode") is True
        and receipt.get("reviewed_source_commit") == REVIEWED_SOURCE_COMMIT
        and receipt.get("visual_review") != "passed"
        and document.get("id") == PREVIOUS_DOCUMENT_ID
        and document.get("test_mode") is True
        and str(document.get("status") or "").strip().lower() == "expired"
        and document.get("name") == PREVIOUS_DOCUMENT_PREFIX + REVIEWED_SOURCE_COMMIT[:12]
        and document.get("apply_signing_order") is False
        and isinstance(metadata, dict)
        and metadata.get("qa_revision") == PREVIOUS_QA_REVISION
        and metadata.get("release_sha") == REVIEWED_SOURCE_COMMIT
        and isinstance(recipients, list) and len(recipients) == 2
        and all(isinstance(recipient, dict) for recipient in recipients)
        and {str(recipient.get("email") or "").lower() for recipient in recipients}
        == {recipient["email"] for recipient in QA_RECIPIENTS}
    )


def cases():
    base = {"property_address": "100 QA Example Lane, Example City, TX 75001",
            "client_names": ["QA Customer One", "QA Customer Two"],
            "other_broker_agreement": ["no", "no"],
            "signer_plan": "broker_and_clients", "_for_signing": True}
    return (
        ("two_customer_broker", dict(base)),
        ("two_customer_associate_mixed", {**base, "signer_plan": "associate_and_clients",
                                           "other_broker_agreement": ["yes", "no"]}),
        ("unicode_continuation", {**base, "client_names": ["Élodie Hernández " * 12, "Zoë O'Connell " * 12]}),
    )


def build_packet(source_bytes):
    if hashlib.sha256(source_bytes).hexdigest() != SOURCE_SHA256:
        raise ValueError("The showing-form source changed; review the test layout before sending.")
    if len(PdfReader(BytesIO(source_bytes)).pages) != 1:
        raise ValueError("The showing-form source must contain one page.")
    brokerage = {"legal_name": "QA Review Brokerage", "license_number": "0000000"}
    associate = {"name": "QA Associate", "license_number": "0000000"}
    writer, fields, manifest = PdfWriter(), [], []
    for name, data in cases():
        rendered = render_txr_1508(source_bytes, data, brokerage, associate)
        reader = PdfReader(BytesIO(rendered))
        original_fields = build_signwell_fields_txr1508_clearance_candidate(data, client_count=2, page_count=len(reader.pages))[0]
        offset = len(writer.pages)
        hashes = []
        for page in reader.pages:
            hashes.append(hashlib.sha256(page.get_contents().get_data()).hexdigest())
            writer.add_page(page)
        # Logical role separation remains in the production map. Only this
        # explicitly fictional test shares QA A between professional/customer 1.
        fields.extend({**f, "api_id": name + "_" + f["api_id"], "page": f["page"] + offset,
                       "recipient_id": "qa_b" if f["recipient_id"] == "2" else "qa_a"}
                      for f in original_fields)
        manifest.append({"case": name, "source_pages": list(range(1, len(reader.pages) + 1)),
                         "output_pages": list(range(offset + 1, len(writer.pages) + 1)),
                         "field_count": len(original_fields), "content_sha256": hashes,
                         "signer_plan": data["signer_plan"],
                         "other_broker_agreement": data["other_broker_agreement"]})
    if len(writer.pages) != 4 or len(fields) != 21:
        raise ValueError("The showing-form test shape changed; review it before sending.")
    writer.add_metadata({"/Title": "QA ONLY - TXR-1508 remaining placement",
                         "/Subject": "Nonbinding synthetic two-customer acknowledgement review"})
    output = BytesIO()
    writer.write(output)
    return output.getvalue(), [fields], manifest


def build_payload(packet, fields, release_sha):
    if not re.fullmatch(r"[0-9a-f]{40}", release_sha):
        raise ValueError("Choose the exact reviewed release revision.")
    if not FIELDS_SHA256 or hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest() != FIELDS_SHA256:
        raise ValueError("The showing-form test placement has not matched its reviewed map.")
    return {"test_mode": True, "draft": False, "apply_signing_order": False,
            "with_signature_page": False, "reminders": False,
            "name": DOCUMENT_PREFIX + release_sha[:12],
            "subject": "TEST ONLY: replacement showing-form placement review",
            "message": "This nonbinding TXR-1508 test replaces an expired QA invitation. It is not a client agreement. Both test recipients may complete only their fictional initials and dates independently.",
            "recipients": [dict(r) for r in QA_RECIPIENTS],
            "files": [{"name": "QA_ONLY_TXR1508_placement.pdf", "file_base64": base64.b64encode(packet).decode("ascii")}],
            "fields": fields, "metadata": {"qa_kind": "txr1508-placement", "release_sha": release_sha,
                                            "qa_revision": QA_REVISION,
                                            "replaces_document_id": PREVIOUS_DOCUMENT_ID}}
