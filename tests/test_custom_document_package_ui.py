"""Dashboard entry and reusable Custom Document Package UI contract."""
from pathlib import Path
import re
import json
import subprocess
import unittest

from lib.custom_document_package import DOCUMENTS

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "index.html").read_text(encoding="utf-8")
SCRIPT = (ROOT / "assets" / "agent-custom-document-package.js").read_text(encoding="utf-8")
WORKER = (ROOT / "service-worker.js").read_text(encoding="utf-8")


class CustomDocumentPackageUiTests(unittest.TestCase):
    def test_dashboard_has_an_always_available_custom_package_entry(self):
        dashboard = HTML.split('id="agentWorkflowStart"', 1)[1].split('</details>', 1)[0]
        start = HTML.index('  function renderWorkspace(offers){')
        workspace = HTML[start:HTML.index('  function rerender(){', start)]
        script = r"""
const state = {filter:'all'}, root = {};
const counts = () => ({}), priorityOffer = () => null, esc = String, money = String;
const renderSearchResults = () => ({cards:'', summary:'', count:0});
""" + workspace + r"""
const empty = renderWorkspace([]);
const populated = renderWorkspace([{id:'fictional', offer_price:100}]);
process.stdout.write(JSON.stringify([empty, populated]));
"""
        rendered = json.loads(subprocess.run(
            ['node', '-e', script], check=True, capture_output=True, text=True).stdout)
        for surface in [dashboard, *rendered]:
            self.assertIn('onclick="window.hofOpenCustomDocumentPackage?.()"', surface)
            self.assertIn("Custom document package", surface)

    def test_all_transaction_types_load_the_authenticated_shared_contract(self):
        for transaction in ("buyer", "seller", "tenant", "landlord"):
            self.assertIn(f"'{transaction}'", SCRIPT)
        for action in (
            "get_agent_document_package_catalog", "validate_agent_document_package_selection",
            "save_agent_document_package_draft",
            "get_agent_document_package_draft", "list_agent_document_package_drafts",
            "list_agent_document_package_prepared_drafts",
            "validate_agent_document_package_agreements",
            "preview_agent_document_package_signing",
            "send_agent_document_package",
        ):
            self.assertIn(action, SCRIPT)
        self.assertIn("customDocumentPackageId: packageId", SCRIPT)
        self.assertIn("action: 'download_completed_pdf'", SCRIPT)
        self.assertIn("Refresh signature status", SCRIPT)
        self.assertIn("Download signed PDF", SCRIPT)
        self.assertIn("customPackageStatusForSignWell(latest.status)", SCRIPT)
        self.assertIn("homeofferflow-completed-custom-document-package.pdf", (ROOT / "api" / "signwell-status.js").read_text(encoding="utf-8"))
        self.assertIn("Authorization: `Bearer ${token()}`", SCRIPT)

    def test_ready_documents_route_to_existing_form_workflows(self):
        opener_codes = set(re.findall(r"'((?:TXR-\d{4})|(?:TREC-[\d-]+))': \[", SCRIPT))
        ready_codes = {item["code"] for item in DOCUMENTS if item["availability"] == "ready"}
        self.assertEqual(ready_codes - opener_codes, set())

    def test_every_transaction_relevant_catalog_category_is_visible(self):
        group_block = SCRIPT.split("const groups = [", 1)[1].split("];", 1)[0]
        visible_groups = set(re.findall(r"\['([^']+)',", group_block))
        catalog_groups = {item["group"] for item in DOCUMENTS}
        self.assertEqual(catalog_groups - visible_groups, set())
        self.assertIn("['listing_representation', 'Listing agreements']", group_block)
        self.assertIn("['agent_information', 'Agent profile documents']", group_block)
        self.assertIn("['rental_disclosure', 'Rental disclosures']", group_block)
        self.assertIn("Upload your brokerage-approved IABS under My IABS before including it", SCRIPT)
        self.assertIn("showIabsProfileSetup(choices, close)", SCRIPT)
        self.assertIn("Open My IABS profile", SCRIPT)
        self.assertIn("root.showAccountTab?.('profile')", SCRIPT)
        self.assertIn("showIabsProfileRetry(choices, async () =>", SCRIPT)
        self.assertIn("api('get_agent_document_package_catalog')", SCRIPT)
        self.assertIn("renderSelection(selected)", SCRIPT)
        self.assertIn("focusIabsAfterStatusRefresh(choices, iabsProfileStatus, continueButton)", SCRIPT)
        self.assertIn("function focusIabsAfterStatusRefresh(choices, status, fallback)", SCRIPT)
        self.assertIn("Your document choices are still selected", SCRIPT)
        self.assertIn("profileDocuments?.IABS?.status", SCRIPT)
        self.assertIn("information-only pages", SCRIPT)
        self.assertIn("item.code !== 'IABS'", SCRIPT)
        self.assertIn("items = catalogResult.catalog.documents;", SCRIPT)
        self.assertNotIn("items = catalogResult.catalog.documents.filter", SCRIPT)
        self.assertIn("The full HomeOfferFlow document library is shown.", SCRIPT)
        self.assertIn("packageDocumentEligibility(item, transaction, iabsProfileStatus, selectedCodes)", SCRIPT)
        self.assertIn("data-package-requires=", SCRIPT)
        self.assertIn("data-package-group-label=", SCRIPT)
        self.assertIn("input.dataset.packageGroupLabel || ''", SCRIPT)
        self.assertIn("Requires ${missing.join(', ')} in the same package", SCRIPT)
        self.assertIn('id="hofCustomPackageSearch" type="search"', SCRIPT)
        self.assertIn("Find a document", SCRIPT)
        self.assertIn("filterPackageDocumentOptions(choices, searchInput.value)", SCRIPT)
        self.assertIn("selections stay selected while you search", SCRIPT)
        self.assertIn("Saved packages could not be loaded. Your drafts have not changed.", SCRIPT)
        self.assertIn("Try loading saved packages again", SCRIPT)
        self.assertIn("Saved forms could not be loaded. Your package and drafts have not changed.", SCRIPT)
        self.assertIn("Try loading saved forms again", SCRIPT)
        self.assertIn("await loadPreparedForms(button);", SCRIPT)
        self.assertIn("function loadCustomPackageStartupData(loadCatalog, loadDraft, loadRecent)", SCRIPT)
        self.assertIn("await loadCustomPackageStartupData(", SCRIPT)
        self.assertIn("() => loadRecentPackages(),", SCRIPT)
        self.assertIn("showRecentPackageLoadError(savedDrafts, loadRecentPackages);", SCRIPT)

    def test_save_copy_is_clear_that_draft_is_private_and_not_sent(self):
        self.assertIn("Saving creates a private draft only; no one is contacted.", SCRIPT)
        self.assertIn("Save and continue", SCRIPT)
        self.assertIn("Save changes and continue", SCRIPT)
        self.assertIn("Nothing is sent until you confirm.", SCRIPT)
        self.assertIn("Nothing has been sent for signature.", SCRIPT)
        self.assertIn("send the prepared forms together in one signature request", SCRIPT)
        self.assertNotIn("does not send a combined signature request", SCRIPT)
        self.assertIn("Your package draft is saved. After saving this form, return here", SCRIPT)
        self.assertIn("root.hofOpenCustomDocumentPackage(transaction, packageId, button)", SCRIPT)
        self.assertIn("showPackageReturnAction(target[1], transaction, packageId)", SCRIPT)
        self.assertNotIn("localStorage.setItem", SCRIPT)

    def test_package_dialog_heading_tracks_the_current_step(self):
        self.assertIn("setStepTitle('Choose the documents you need')", SCRIPT)
        self.assertIn("buyer: 'Buyer purchase'", SCRIPT)
        self.assertIn("seller: 'Seller sale'", SCRIPT)
        self.assertIn("tenant: 'Tenant representation'", SCRIPT)
        self.assertIn("landlord: 'Landlord lease'", SCRIPT)
        self.assertIn("const transactionLabel = transactionLabels[draft.transaction] || 'Saved transaction'", SCRIPT)
        self.assertIn("failed: 'Needs attention'", SCRIPT)
        self.assertIn("retryingFailedPackage = packageStatus === 'failed'", SCRIPT)
        self.assertIn("restoreSavedDraft(savedResult.draft)", SCRIPT)
        self.assertIn("const trackedRequestInProgress = packageDeliveryTracked && !signatureFinished", SCRIPT)
        self.assertIn("const prepareActions = packageDeliveryTracked", SCRIPT)
        self.assertIn("const prepareActions = packageDeliveryTracked", SCRIPT)
        self.assertIn("The existing signing request is saved. Review these same forms before retrying.", SCRIPT)
        self.assertIn("status=in.(draft,ready_for_review,failed)", (ROOT / "api" / "admin-dashboard.py").read_text(encoding="utf-8"))
        self.assertNotIn("Reload saved status", SCRIPT)
        self.assertIn("setStepTitle('Add client details')", SCRIPT)
        self.assertIn("retryingFailedPackage ? 'Resume package delivery' : trackedRequestInProgress ? 'Resume saved signing request'", SCRIPT)
        self.assertIn("Enter the client contacts. Next, prepare forms and review each signer.", SCRIPT)
        self.assertIn("Continue preparing the forms in this saved package.", SCRIPT)

    def test_recent_draft_list_omits_contact_emails_and_api_state_is_agent_owned(self):
        self.assertIn("clientNames", SCRIPT)
        self.assertNotIn("clientInfo.email", SCRIPT)
        self.assertIn("Recent packages", SCRIPT)
        self.assertIn("packageVersion", SCRIPT)
        self.assertIn("Check selected forms", SCRIPT)
        self.assertIn("Sending is currently disabled.", SCRIPT)
        self.assertIn("Recent packages", SCRIPT)
        self.assertIn("Refresh signature status", SCRIPT)
        self.assertIn("Review signer details", SCRIPT)
        self.assertIn("Send to these signers", SCRIPT)
        self.assertIn("const selectedDocumentLabel = preview.documents.length === 1 ? 'selected document' : 'selected documents'", SCRIPT)
        self.assertIn("one signature request with the ${selectedDocumentLabel}", SCRIPT)
        self.assertIn("Choose saved, unsent forms covering every selected document to review and send together.", SCRIPT)

    def test_modal_is_accessible_responsive_and_cached_for_installed_agents(self):
        self.assertIn('role="dialog" aria-modal="true"', SCRIPT)
        self.assertIn('aria-live="polite"', SCRIPT)
        self.assertIn("focusOrigin instanceof HTMLElement", SCRIPT)
        self.assertIn("button.dataset.packageTransaction, null, returnFocus", SCRIPT)
        self.assertIn("function bindModalKeyboard(dialog, close)", SCRIPT)
        self.assertIn("active === dialog", SCRIPT)
        self.assertIn("customPackageReturnFocus = null", SCRIPT)
        self.assertIn("@media(max-width:600px)", HTML)
        self.assertIn("max-height:min(60dvh,36rem)", HTML)
        self.assertIn("hof-custom-package-search", HTML)
        self.assertTrue("agent-custom-document-package.js?v=20261209-package-creation-reservation" in HTML,
                        "The package script must use the current creation-reservation cache key.")
        self.assertRegex(WORKER, r"homeofferflow-shell-v\d+")
        self.assertIn("/assets/agent-custom-document-package.js?v=20261209-package-creation-reservation", WORKER)

    def test_saved_untracked_draft_can_edit_client_details(self):
        self.assertIn("packageId && packageStatus === 'draft' && !packageDeliveryTracked", SCRIPT)
        self.assertIn('id="hofCustomPackageEditClientDetails"', SCRIPT)
        self.assertIn("showDetails();", SCRIPT)
        self.assertIn("choices.querySelector('[name=\"clientName\"]')?.focus()", SCRIPT)

    def test_new_package_saves_reuse_attempt_key_only_for_unchanged_payload(self):
        self.assertIn("function customPackageCreateAttempt(payload, pending, createId = createCustomPackageRequestId)", SCRIPT)
        self.assertIn("pendingCreateAttempt = customPackageCreateAttempt(payload, pendingCreateAttempt)", SCRIPT)
        self.assertIn("payload.clientRequestId = pendingCreateAttempt.id", SCRIPT)
        self.assertIn("pendingCreateAttempt = null", SCRIPT)
        self.assertIn('client_request_id = data.get("clientRequestId")', (ROOT / "api" / "admin-dashboard.py").read_text(encoding="utf-8"))
        self.assertIn("client_request_id uuid", (ROOT / "supabase" / "migrations" / "20261023231729_custom_document_packages.sql").read_text(encoding="utf-8"))
        self.assertIn("This save attempt is already attached to a package with different details", SCRIPT)

    def test_stale_package_edits_offer_explicit_reload_recovery(self):
        self.assertIn("error.status = response.status", SCRIPT)
        self.assertIn("error?.status === 409 && packageId", SCRIPT)
        self.assertIn("function showPackageDraftSaveConflict(container, reload)", SCRIPT)
        self.assertIn("Your edits are still on this screen. Reloading will replace them", SCRIPT)
        self.assertIn("Reload latest saved package", SCRIPT)

    def test_saved_package_names_prefill_only_supported_form_name_fields(self):
        self.assertIn("Client names from this package prefill compatible forms", SCRIPT)
        self.assertIn("hofSetCustomPackageClientPrefill", SCRIPT)
        self.assertIn("hofApplyCustomPackageClientNames?.(modal, FORM_CODE, ['clientOne', 'clientTwo'])", HTML)
        self.assertIn("hofApplyCustomPackageClientNames?.(modal, FORM_CODE, ['consumerOne', 'consumerTwo'])", HTML)
        self.assertIn("['TXR-1501', 'TXR-1506', 'TXR-1507', 'TXR-1101', 'TXR-1102']", SCRIPT)
        self.assertNotIn("localStorage.setItem", SCRIPT)

    def test_client_contact_validation_precedes_private_draft_save(self):
        self.assertIn("validateCustomPackageClientParties(parties)", SCRIPT)
        self.assertIn("input?.focus()", SCRIPT)
        self.assertIn("input?.reportValidity?.()", SCRIPT)
        self.assertLess(SCRIPT.index("if (!validation.valid)"), SCRIPT.index("save_agent_document_package_draft", SCRIPT.index("async function saveDraft")))

    def test_package_assets_are_real_page_elements_outside_embedded_print_templates(self):
        from html.parser import HTMLParser
        class Assets(HTMLParser):
            def __init__(self):
                super().__init__()
                self.scripts = []
                self.styles = []
            def handle_starttag(self, tag, attrs):
                values = dict(attrs)
                if tag == 'script' and 'agent-custom-document-package.js' in values.get('src', ''):
                    self.scripts.append(values['src'])
                if tag == 'style' and values.get('id') == 'hof-custom-document-package-v1':
                    self.styles.append(values['id'])
        parser = Assets()
        parser.feed(HTML)
        self.assertEqual(len(parser.scripts), 1)
        self.assertEqual(len(parser.styles), 1)

    def test_dashboard_script_parses(self):
        result = subprocess.run(
            ["node", "--check", str(ROOT / "assets" / "agent-custom-document-package.js")],
            capture_output=True, text=True, check=False,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
