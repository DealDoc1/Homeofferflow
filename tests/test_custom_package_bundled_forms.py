"""Reusing a saved representation packet must retain its notice signing map."""
import asyncio
import base64
from copy import deepcopy
from io import BytesIO
import unittest
from unittest.mock import AsyncMock, patch

from pypdf import PdfReader
from lib.agent_document_package import prepared_document_codes, validate_package_completeness
from lib.representation_package import compose_representation_package
from tests.test_representation_package import pdf, fields
from tests.test_custom_document_package_drafts import API


class BundledCustomPackageTests(unittest.TestCase):
    def agreement(self, include_iabs=False):
        return {"id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "form_code": "TXR-1507",
                "agent_user_id": "agent-7", "brokerage_id": "broker-1", "status": "draft",
                "signwell_document_id": None, "client_names": ["QA Client"],
                "source_revision": "qa-revision", "agreement_data": {"document_package": {
                    "documents": [{"form_code": "TXR-1506", "form_source_id": "private-source"}],
                    "include_agent_iabs": include_iabs,
                    "iabs_profile_document_id": "private-iabs", "iabs_profile_updated_at": "qa-version"}}}

    def package(self, include_iabs=False):
        return {"id": "12345678-1234-5678-1234-567812345678", "status": "draft",
                "document_codes": ["TXR-1507", "TXR-1506"] + (["IABS"] if include_iabs else []),
                "client_info": {"parties": [{"name": "QA Client", "email": "qa@example.test"}],
                                "profileDocuments": {"IABS": {"id": "private-iabs", "updatedAt": "qa-version"}}}}

    def test_bundle_covers_notice_but_cannot_silently_include_unselected_or_duplicate_documents(self):
        codes = prepared_document_codes(self.agreement(True))
        self.assertEqual(codes, ["TXR-1507", "TXR-1506", "IABS"])
        validate_package_completeness(codes, codes)
        with self.assertRaisesRegex(ValueError, "from this custom package selection"):
            validate_package_completeness(["TXR-1507", "IABS"], codes)
        with self.assertRaisesRegex(ValueError, "more than once"):
            validate_package_completeness(codes, codes + ["TXR-1506"])
        with self.assertRaisesRegex(ValueError, "more than once"):
            validate_package_completeness(codes, codes + ["IABS"])

    def test_bundle_shape_is_restricted_to_existing_representation_appendices(self):
        for package in ({"documents": [{"form_code": "TXR-1905"}]}, {"documents": "TXR-1506"},
                        {"documents": [], "include_agent_iabs": 1}, "not-an-object"):
            row = self.agreement(); row["agreement_data"]["document_package"] = package
            with self.subTest(package=package), self.assertRaises(ValueError):
                prepared_document_codes(row)

    def test_candidate_summary_includes_codes_without_private_source_or_version(self):
        row = self.agreement(True)
        with patch.object(API, "_get", AsyncMock(side_effect=[[row], []])):
            summary = asyncio.run(API._list_agent_document_package_prepared_drafts({"id": "agent-7"}))[0]
        self.assertEqual(summary["documentCodes"], ["TXR-1507", "TXR-1506", "IABS"])
        self.assertNotIn("agreement_data", summary)
        self.assertNotIn("private-", str(summary))

    def test_actual_composed_notice_map_survives_envelope_without_duplicate_iabs(self):
        for include_iabs in (False, True):
            for primary_pages in (2, 3):
                with self.subTest(include_iabs=include_iabs, primary_pages=primary_pages):
                    row, package = self.agreement(include_iabs), self.package(include_iabs)
                    composed = compose_representation_package(
                        pdf("QA representation", primary_pages), fields("primary", pages=primary_pages),
                        pdf("QA notice", 1), fields("notice"), recipients=["1"],
                        information_documents=[("IABS", pdf("QA information", 1))] if include_iabs else [],
                    )
                    async def render(_user, agreement, **_kwargs):
                        agreement["_hof_combined_signwell_fields"] = deepcopy(composed.fields)
                        return composed.pdf
                    with patch.object(API, "_get", AsyncMock(side_effect=[[package], [row]])), \
                         patch.object(API, "_render_owned_representation_agreement", side_effect=render), \
                         patch.object(API, "_standalone_signing_recipients", AsyncMock(return_value=[
                             {"id": "1", "name": "QA Client", "email": "qa@example.test"}])), \
                         patch.object(API, "_txr_signwell_fields") as primary_only_map, \
                         patch.object(API, "_agent_iabs_profile_pdf", AsyncMock()) as append_iabs:
                        result = asyncio.run(API._prepare_agent_document_package_signing(
                            {"id": "agent-7"}, package["id"], [row["id"]],
                        ))
                    payload = result[3]
                    self.assertEqual(payload["fields"], composed.fields)
                    self.assertEqual(payload["fields"][0][-1]["page"], primary_pages + 1)
                    self.assertTrue(payload["fields"][0][-1]["api_id"].startswith("txr1506_"))
                    self.assertEqual(base64.b64decode(payload["files"][0]["file_base64"]), composed.pdf)
                    self.assertEqual(len(PdfReader(BytesIO(composed.pdf)).pages), primary_pages + 1 + include_iabs)
                    self.assertEqual(payload["metadata"]["information_document_codes"], ["IABS"] if include_iabs else [])
                    self.assertEqual(payload["metadata"]["document_codes"], package["document_codes"])
                    self.assertFalse(payload["apply_signing_order"])
                    primary_only_map.assert_not_called()
                    append_iabs.assert_not_awaited()

    def test_different_iabs_snapshot_cannot_be_silently_substituted(self):
        row, package = self.agreement(True), self.package(True)
        package["client_info"]["profileDocuments"]["IABS"]["updatedAt"] = "different-version"
        with patch.object(API, "_get", AsyncMock(side_effect=[[package], [row]])), \
             patch.object(API, "_render_owned_representation_agreement", AsyncMock(return_value=b"%PDF-qa")), \
             patch.object(API, "_standalone_signing_recipients", AsyncMock(return_value=[
                 {"id": "1", "name": "QA Client", "email": "qa@example.test"}])), \
             patch.object(API, "_txr_signwell_fields", return_value=fields("primary")), \
             patch.object(API.agent_document_package, "build_multifile_envelope") as envelope, \
             self.assertRaisesRegex(ValueError, "different IABS versions"):
            asyncio.run(API._prepare_agent_document_package_signing({"id": "agent-7"}, package["id"], [row["id"]]))
        envelope.assert_not_called()

    def test_long_unicode_clients_and_associate_keep_all_notice_fields(self):
        row, package = self.agreement(), self.package()
        names = ["QA José " + ("Long Name " * 5).strip(), "QA Zoë Client"]
        row["client_names"] = names
        package["client_info"]["parties"] = [
            {"name": name, "email": f"qa-{index}@example.test"} for index, name in enumerate(names)]
        roles = ["1", "2", "associate"]
        primary_fields = [sum((fields("primary_" + role, role)[0] for role in roles), [])]
        notice_fields = [sum((fields("notice_" + role, role)[0] for role in roles), [])]
        composed = compose_representation_package(pdf("QA long case", 3), primary_fields,
            pdf("QA notice", 1), notice_fields, recipients=roles)
        async def render(_user, agreement, **_kwargs):
            agreement["_hof_combined_signwell_fields"] = deepcopy(composed.fields)
            return composed.pdf
        recipients = [{"id": role, "name": names[index] if index < 2 else "QA Associate",
                       "email": f"qa-{index}@example.test"} for index, role in enumerate(roles)]
        with patch.object(API, "_get", AsyncMock(side_effect=[[package], [row]])), \
             patch.object(API, "_render_owned_representation_agreement", side_effect=render), \
             patch.object(API, "_standalone_signing_recipients", AsyncMock(return_value=recipients)):
            payload = asyncio.run(API._prepare_agent_document_package_signing(
                {"id": "agent-7"}, package["id"], [row["id"]]))[3]
        self.assertEqual(payload["fields"], composed.fields)
        self.assertEqual(payload["recipients"], recipients)
        self.assertTrue(all(field["page"] == 4 for field in payload["fields"][0][3:]))


    def test_delivery_context_tracks_included_notice_not_only_primary_file(self):
        package, row = self.package(True), self.agreement(True)
        payload = {"metadata": {"form_codes": ["TXR-1507"],
                               "document_codes": ["TXR-1507", "TXR-1506", "IABS"],
                               "information_document_codes": ["IABS"]}, "recipients": []}
        with patch.object(API, "TXR_SIGNING_ENABLED", True), \
             patch.object(API, "SIGNWELL_ENABLED", True), \
             patch.object(API, "SIGNWELL_API_KEY", "fictional-not-a-key"), \
             patch.object(API, "_prepare_agent_document_package_signing", AsyncMock(
                 return_value=(package["id"], package, [row], payload))), \
             patch.object(API, "_deliver_tracked_signwell_request", AsyncMock(return_value={
                 "state": "sent", "message": "QA only", "recovered": False, "document": {}})) as delivery:
            asyncio.run(API._send_agent_document_package({"id": "agent-7"}, package["id"], [row["id"]],
                API.signwell_delivery.request_fingerprint(payload, API._agent_document_package_signing_context(
                    {"id": "agent-7"}, package["id"], package, [row], payload))))
        self.assertEqual(delivery.await_args.args[-1]["document_codes"], ["TXR-1507", "TXR-1506", "IABS"])
