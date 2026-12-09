import unittest
from lib import custom_document_package as catalog


class CustomPackageDraftValidationTests(unittest.TestCase):
    def test_catalog_distinguishes_ready_workflows_from_source_only_and_information(self):
        result = catalog.public_catalog()
        self.assertEqual(result["schemaVersion"], 1)
        self.assertEqual(result["packageName"], "Custom Document Package")
        self.assertEqual(len(result["documents"]), 24)
        by_code = {item["code"]: item for item in result["documents"]}
        self.assertEqual(by_code["TXR-1101"]["availability"], "ready")
        self.assertEqual(by_code["TXR-1102"]["availability"], "ready")
        self.assertEqual(by_code["TREC-39-11"]["availability"], "release_candidate")
        self.assertEqual(by_code["IABS"]["package_mode"], "informational_appendix")
        self.assertEqual(by_code["TXR-1506"]["signers"], ["consumer", "agent_or_broker"])
        self.assertEqual(by_code["TXR-1948"]["name"], "Appraisal Addendum")
        self.assertEqual(by_code["TREC-61-0"]["requires"], ["TREC-55-1"])
        self.assertEqual(by_code["TXR-1953"]["name"], "Addendum Regarding Residential Leases")
        self.assertEqual(by_code["TREC-CN-1-5"]["package_mode"], "reference_only")
        for code, name in (("TXR-2008", "Rental Lead Disclosure"), ("TXR-2015", "Rental Flood Disclosure")):
            self.assertEqual(by_code[code]["name"], name)
            self.assertEqual(by_code[code]["transactions"], ["landlord"])
            self.assertEqual(by_code[code]["availability"], "release_candidate")
            self.assertEqual(by_code[code]["package_mode"], "unavailable")
        self.assertFalse(result["selectionRules"]["combinedSigningAvailable"])
        self.assertEqual(result["selectionRules"]["maxSignableDocuments"], catalog.MAX_PACKAGE_DOCUMENTS)


    def test_rental_disclosures_are_visible_but_not_available_for_custom_package_signing(self):
        for code in ("TXR-2008", "TXR-2015"):
            with self.subTest(code=code), self.assertRaisesRegex(ValueError, "not available for preparation"):
                catalog.validate_selection([code], "landlord")


    def test_representation_short_and_long_forms_are_mutually_exclusive(self):
        with self.assertRaisesRegex(ValueError, "either the short or long"):
            catalog.validate_selection(["TXR-1507", "TXR-1501"], "buyer")


    def test_selection_accepts_supported_client_workflows_but_does_not_claim_combined_signing(self):
        result = catalog.validate_selection(["TXR-1507", "TXR-1506"], "buyer")
        self.assertEqual(result["documents"], ["TXR-1507", "TXR-1506"])
        self.assertEqual(result["preparationMode"], "existing_workflows")
        self.assertFalse(result["combinedSigningAvailable"])


    def test_saved_iabs_is_an_information_only_companion_to_a_signable_form(self):
        result = catalog.validate_selection(["TXR-1507", "IABS"], "buyer")
        self.assertEqual(result["documents"], ["TXR-1507", "IABS"])
        with self.assertRaisesRegex(ValueError, "at least one document for client signatures"):
            catalog.validate_selection(["IABS"], "buyer")
        with self.assertRaisesRegex(ValueError, "does not match"):
            catalog.validate_selection(["TXR-1507", "IABS"], "landlord")


    def test_selection_rejects_inactive_forms_wrong_transaction_duplicates_and_invalid_size(self):
        cases = [
            (["TXR-1101"], "buyer", "does not match"),
            (["TREC-39-11"], "seller", "not available"),
            (["TXR-1507"], "seller", "does not match"),
            (["TREC-61-0"], "seller", "Add TREC-55-1"),
            (["TXR-1507", "TXR-1507"], "buyer", "duplicate"),
            ([], "buyer", "between one and 20"),
            (["TREC-39-11"], "other", "transaction type"),
        ]
        cases.append((["TXR-1507"], [], "transaction type"))
        for codes, transaction, error in cases:
            with self.subTest(codes=codes, transaction=transaction):
                with self.assertRaisesRegex(ValueError, error):
                    catalog.validate_selection(codes, transaction)


    def test_draft_preflight_normalizes_contact_data_and_never_claims_save_or_send(self):
        result = catalog.validate_draft("buyer", ["TXR-1507", "TXR-1506"], {
            "parties": [{"name": "  Alex   Buyer ", "email": " Alex@Example.Test "}],
        })
        self.assertEqual(result["clientInfo"]["parties"], [{
            "name": "Alex Buyer", "email": "alex@example.test", "role": "buyer",
        }])
        self.assertEqual(result["clientInfo"]["propertyAddress"], "")
        self.assertFalse(result["saved"])
        self.assertFalse(result["sent"])
        self.assertFalse(result["selection"]["combinedSigningAvailable"])


    def test_draft_preflight_rejects_invalid_or_duplicate_client_data(self):
        invalid = [
            ({"parties": [{"name": "Alex", "email": "bad"}]}, "valid email"),
            ({"parties": [{"name": "Alex", "email": "a@example.test"}, {"name": " alex ", "email": "b@example.test"}]}, "listed only once"),
            ({"parties": [{"name": "Alex", "email": "a@example.test"}, {"name": "Sam", "email": "A@example.test"}]}, "different email"),
            ({"parties": [{"name": "Alex", "email": "a@example.test", "role": "agent"}]}, "name and email"),
            ({"parties": [{"name": "Alex", "email": "a@example.test"}], "pdfBase64": "forged"}, "only"),
        ]
        for info, error in invalid:
            with self.subTest(info=info), self.assertRaisesRegex(ValueError, error):
                catalog.validate_draft("buyer", ["TXR-1507"], info)


    def test_listing_notice_iabs_packets_are_selectable_for_sellers_and_landlords(self):
        for code, transaction in [('TXR-1101', 'seller'), ('TXR-1102', 'landlord')]:
            with self.subTest(code=code):
                result = catalog.validate_selection([code, 'TXR-1506', 'IABS'], transaction)
                self.assertEqual(result['documents'], [code, 'TXR-1506', 'IABS'])

    def test_reviewed_disclosures_are_selectable_with_water_dependency(self):
        items = {item['code']: item for item in catalog.public_catalog()['documents']}
        for code in ('TREC-55-1', 'TREC-61-0'):
            self.assertEqual(items[code]['availability'], 'ready')
            self.assertEqual(items[code]['package_mode'], 'reviewed_disclosure')
            self.assertEqual(items[code]['signers'], ['seller'])
        self.assertEqual(catalog.validate_selection(['TREC-55-1', 'TREC-61-0'], 'seller')['documents'],
                         ['TREC-55-1', 'TREC-61-0'])
        with self.assertRaisesRegex(ValueError, 'Add TREC-55-1'):
            catalog.validate_selection(['TREC-61-0'], 'seller')
