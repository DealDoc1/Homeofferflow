import base64
import unittest

from lib.agent_document_package import (
    build_multifile_envelope,
    combine_signing_plan,
    normalize_agreement_ids,
    validate_draft_set,
)


FIRST = "11111111-1111-4111-8111-111111111111"
SECOND = "22222222-2222-4222-8222-222222222222"
THIRD = "33333333-3333-4333-8333-333333333333"
SENDABLE = {"TXR-1501", "TXR-1506", "TXR-1507", "TXR-1508", "TXR-1905", "TXR-1914", "TREC-39-11"}


def draft(identity, code="TXR-1507", **changes):
    row = {
        "id": identity,
        "agent_user_id": "agent-1",
        "brokerage_id": "brokerage-1",
        "form_code": code,
        "status": "draft",
        "signwell_document_id": None,
        "client_names": ["Client One"],
        "agreement_data": {"signer_plan": "clients_and_associate"},
    }
    row.update(changes)
    return row


class AgentDocumentPackageRuleTests(unittest.TestCase):
    def test_multifile_envelope_keeps_each_pdf_and_its_source_fields_aligned(self):
        recipients = [
            {"id": "1", "name": "Client One", "email": "client@example.com"},
            {"id": "associate", "name": "Agent One", "email": "agent@example.com"},
        ]
        first_field = {"api_id": "first-signature", "type": "signature", "page": 2,
                       "x": 112, "y": 220, "recipient_id": "1"}
        second_field = {"api_id": "second-initial", "type": "initials", "page": 4,
                        "x": 340, "y": 520, "recipient_id": "1"}
        payload = build_multifile_envelope([
            {"form_code": "TXR-1507", "source_revision": "short-v1",
             "pdf_bytes": b"%PDF-short", "fields": [first_field]},
            {"form_code": "TXR-1506", "source_revision": "notice-v2",
             "pdf_bytes": b"%PDF-notice", "fields": [second_field]},
        ], [recipients, recipients], package_id=FIRST, test_mode=True)
        self.assertTrue(payload["draft"])
        self.assertTrue(payload["test_mode"])
        self.assertEqual(len(payload["files"]), 2)
        self.assertEqual([base64.b64decode(item["file_base64"]) for item in payload["files"]],
                         [b"%PDF-short", b"%PDF-notice"])
        self.assertEqual(payload["fields"], [[first_field], [second_field]])
        self.assertEqual(payload["metadata"]["form_codes"], ["TXR-1507", "TXR-1506"])
        self.assertEqual(payload["metadata"]["source_revisions"], ["short-v1", "notice-v2"])

    def test_one_signable_form_can_be_sent_without_an_information_appendix(self):
        signer = [{"id": "1", "name": "Client One", "email": "client@example.com"}]
        item = {"form_code": "TXR-1507", "pdf_bytes": b"%PDF-form",
                "fields": [{"api_id": "signature", "recipient_id": "1"}]}
        payload = build_multifile_envelope([item], [signer], package_id=FIRST, test_mode=True)
        self.assertEqual(len(payload["files"]), 1)
        self.assertEqual(payload["metadata"]["form_codes"], ["TXR-1507"])
        self.assertEqual(payload["fields"], [[item["fields"][0]]])

    def test_multifile_envelope_rejects_bad_renderings_repeated_codes_and_non_server_mode(self):
        signer = [{"id": "1", "name": "Client One", "email": "client@example.com"}]
        docs = [
            {"form_code": "TXR-1507", "pdf_bytes": b"%PDF-one", "fields": [{"api_id": "first", "recipient_id": "1"}]},
            {"form_code": "TXR-1506", "pdf_bytes": b"%PDF-two", "fields": [{"api_id": "second", "recipient_id": "1"}]},
        ]
        with self.assertRaisesRegex(ValueError, "could not be rendered"):
            build_multifile_envelope([docs[0], {**docs[1], "pdf_bytes": b"not-pdf"}],
                                     [signer, signer], package_id=FIRST, test_mode=True)
        with self.assertRaisesRegex(ValueError, "each form type"):
            build_multifile_envelope([docs[0], {**docs[1], "form_code": "TXR-1507"}],
                                     [signer, signer], package_id=FIRST, test_mode=True)
        with self.assertRaisesRegex(ValueError, "environment"):
            build_multifile_envelope(docs, [signer, signer], package_id=FIRST, test_mode="true")

    def test_ids_are_ordered_distinct_and_bounded(self):
        self.assertEqual(normalize_agreement_ids([SECOND, FIRST]), [SECOND, FIRST])
        for value in ([], [FIRST, FIRST], [FIRST, SECOND, THIRD, FIRST, SECOND, THIRD, FIRST, SECOND, THIRD]):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_agreement_ids(value)
        self.assertEqual(normalize_agreement_ids([FIRST]), [FIRST])
        with self.assertRaisesRegex(ValueError, "unavailable"):
            normalize_agreement_ids([FIRST, "not-a-uuid"])

    def test_one_prepared_form_is_valid_with_or_without_information_appendix(self):
        self.assertEqual(normalize_agreement_ids([FIRST], minimum_documents=1), [FIRST])
        self.assertEqual(normalize_agreement_ids([FIRST]), [FIRST])
        row = draft(FIRST)
        self.assertEqual(validate_draft_set([row], [FIRST], sendable_form_codes=SENDABLE,
                                            minimum_documents=1), [row])
        self.assertEqual(validate_draft_set([row], [FIRST], sendable_form_codes=SENDABLE), [row])

    def test_same_client_roles_and_owner_can_be_grouped(self):
        rows = [draft(FIRST, "TXR-1507"), draft(SECOND, "TXR-1506")]
        self.assertEqual(validate_draft_set(rows, [FIRST, SECOND], sendable_form_codes=SENDABLE), rows)

    def test_transaction_role_and_owner_mismatches_are_rejected(self):
        rows = [draft(FIRST, "TXR-1507"), draft(SECOND, "TXR-1506", agent_user_id="agent-2")]
        with self.assertRaises(PermissionError):
            validate_draft_set(rows, [FIRST, SECOND], sendable_form_codes=SENDABLE)
        rows[1] = draft(SECOND, "TXR-1506", brokerage_id="brokerage-2")
        with self.assertRaisesRegex(ValueError, "same brokerage"):
            validate_draft_set(rows, [FIRST, SECOND], sendable_form_codes=SENDABLE)
        rows[1] = draft(SECOND, "TXR-1506", client_names=["Client Two"])
        with self.assertRaisesRegex(ValueError, "same client"):
            validate_draft_set(rows, [FIRST, SECOND], sendable_form_codes=SENDABLE)

    def test_alternative_or_unrepresented_forms_cannot_be_mixed_with_representation(self):
        for codes in [("TXR-1501", "TXR-1507"), ("TXR-1508", "TXR-1507")]:
            rows = [draft(FIRST, codes[0]), draft(SECOND, codes[1])]
            with self.subTest(codes=codes), self.assertRaisesRegex(ValueError, "representation|unrepresented"):
                validate_draft_set(rows, [FIRST, SECOND], sendable_form_codes=SENDABLE)

    def test_buyer_seller_forms_require_matching_party_groups(self):
        first = draft(FIRST, "TXR-1905", client_names=["Buyer One", "Seller One"],
                      agreement_data={"buyer_names": ["Buyer One"], "seller_names": ["Seller One"]})
        second = draft(SECOND, "TREC-39-11", client_names=["Buyer One", "Seller Two"],
                       agreement_data={"buyer_names": ["Buyer One"], "seller_names": ["Seller Two"]})
        with self.assertRaisesRegex(ValueError, "same client roles"):
            validate_draft_set([first, second], [FIRST, SECOND], sendable_form_codes=SENDABLE)

    def test_malformed_party_data_is_rejected_with_a_clear_validation_error(self):
        rows = [draft(FIRST, "TXR-1905", agreement_data={"buyer_names": "Buyer", "seller_names": ["Seller"]}),
                draft(SECOND, "TXR-1914", agreement_data={"buyer_names": ["Buyer"], "seller_names": ["Seller"]})]
        with self.assertRaisesRegex(ValueError, "missing its Buyer or Seller list"):
            validate_draft_set(rows, [FIRST, SECOND], sendable_form_codes=SENDABLE)
        rows = [draft(FIRST, "TXR-1507", client_names=[]), draft(SECOND, "TXR-1506")]
        with self.assertRaisesRegex(ValueError, "missing its client list"):
            validate_draft_set(rows, [FIRST, SECOND], sendable_form_codes=SENDABLE)

    def test_already_sent_or_unsupported_forms_are_not_selectable(self):
        with self.assertRaisesRegex(ValueError, "unsent"):
            validate_draft_set([draft(FIRST), draft(SECOND, status="sent")], [FIRST, SECOND], sendable_form_codes=SENDABLE)
        with self.assertRaisesRegex(ValueError, "not available"):
            validate_draft_set([draft(FIRST), draft(SECOND, "PRIVATE-FORM")], [FIRST, SECOND], sendable_form_codes=SENDABLE)
        with self.assertRaisesRegex(ValueError, "each form type"):
            validate_draft_set([draft(FIRST), draft(SECOND)], [FIRST, SECOND], sendable_form_codes=SENDABLE)

    def test_signers_and_each_file_field_group_are_combined_without_geometry_changes(self):
        recipients = [
            [{"id": "1", "name": "Client One", "email": "client@example.com"},
             {"id": "associate", "name": "Agent One", "email": "agent@example.com"}],
            [{"id": "1", "name": "Client One", "email": "client@example.com"},
             {"id": "associate", "name": "Agent One", "email": "agent@example.com"}],
        ]
        first = {"api_id": "one-signature", "type": "signature", "page": 6,
                 "x": 432, "y": 566, "recipient_id": "1"}
        second = {"api_id": "two-initials", "type": "initials", "page": 1,
                  "x": 543, "y": 976, "recipient_id": "1"}
        combined, files = combine_signing_plan(recipients, [[[first]], [[second]]])
        self.assertEqual(combined, recipients[0])
        self.assertEqual(files, [[first], [second]])
        self.assertEqual(files[0][0]["x"], 432)
        self.assertEqual(files[1][0]["page"], 1)

    def test_different_role_contacts_and_duplicate_email_roles_are_rejected(self):
        first = [{"id": "associate", "name": "Agent One", "email": "agent@example.com"}]
        for second in (
            [{"id": "associate", "name": "Agent Two", "email": "agent@example.com"}],
            [{"id": "broker", "name": "Agent One", "email": "agent@example.com"}],
        ):
            with self.subTest(second=second), self.assertRaises(ValueError):
                combine_signing_plan([first, second], [[[{"api_id": "a", "recipient_id": "associate"}]],
                                                       [[{"api_id": "b", "recipient_id": second[0]["id"]}]]])

    def test_missing_or_wrong_recipient_mapping_rejects_package(self):
        recipient = [{"id": "1", "name": "Client One", "email": "client@example.com"}]
        with self.assertRaisesRegex(ValueError, "assigned to an unavailable signer"):
            combine_signing_plan([recipient, recipient], [[[{"api_id": "a", "recipient_id": "9"}]],
                                                        [[{"api_id": "b", "recipient_id": "1"}]]])

    def test_malformed_or_duplicate_signer_entries_and_missing_field_groups_fail_closed(self):
        signer = {"id": "1", "name": "Client One", "email": "client@example.com"}
        field = {"api_id": "a", "recipient_id": "1"}
        with self.assertRaisesRegex(ValueError, "signer role"):
            combine_signing_plan([[signer, signer]], [[[field]]])
        with self.assertRaisesRegex(ValueError, "assembled"):
            combine_signing_plan([[signer]], None)
        with self.assertRaisesRegex(ValueError, "confirmed signing plan"):
            combine_signing_plan([[None]], [[[field]]])


if __name__ == "__main__":
    unittest.main()
