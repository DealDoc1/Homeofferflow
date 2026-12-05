"""Safe catalog metadata for agent-selected document packages.

The catalog deliberately distinguishes a source in the library from a
customer-ready, independently sendable workflow.  It is a read-only contract
for web and future mobile clients; packet composition and signing still have
to use each document's server-owned workflow.
"""

import re

from lib.agent_document_package import MAX_PACKAGE_DOCUMENTS

CATALOG_VERSION = 1

# ``availability`` describes the current product workflow, not whether a blank
# source happens to exist. ``package_mode`` prevents a selection UI from
# promising one combined signature request where only an individual flow has
# been reviewed.
DOCUMENTS = (
    {"code": "TXR-1507", "name": "Buyer/Tenant Representation Agreement — Short Form", "group": "representation", "transactions": ("buyer", "tenant"), "availability": "ready", "package_mode": "exclusive_choice", "signers": ("client", "agent_or_broker")},
    {"code": "TXR-1501", "name": "Buyer/Tenant Representation Agreement — Long Form", "group": "representation", "transactions": ("buyer", "tenant"), "availability": "ready", "package_mode": "exclusive_choice", "signers": ("client", "agent_or_broker")},
    {"code": "TXR-1506", "name": "General Information and Notice to Consumers", "group": "consumer_notice", "transactions": ("buyer", "seller", "tenant", "landlord"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("consumer", "agent_or_broker")},
    {"code": "TXR-1508", "name": "Unrepresented Customer Showing Form", "group": "showing", "transactions": ("buyer", "seller", "tenant", "landlord"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("customer", "agent")},
    {"code": "TREC-55-1", "name": "Seller’s Disclosure Notice", "group": "seller_disclosure", "transactions": ("seller",), "availability": "ready", "package_mode": "separate_only", "signers": ("seller", "buyer_receipt")},
    {"code": "TREC-61-0", "name": "Water Wells and Surface Water Notice", "group": "seller_disclosure", "transactions": ("seller",), "availability": "ready", "package_mode": "separate_only", "requires": ("TREC-55-1",), "signers": ("seller", "buyer_receipt")},
    {"code": "TXR-2008", "name": "Rental Lead Disclosure", "group": "rental_disclosure", "transactions": ("landlord",), "availability": "release_candidate", "package_mode": "unavailable", "signers": ()},
    {"code": "TXR-2015", "name": "Rental Flood Disclosure", "group": "rental_disclosure", "transactions": ("landlord",), "availability": "release_candidate", "package_mode": "unavailable", "signers": ()},
    {"code": "TXR-1905", "name": "Mineral Clause Addendum", "group": "purchase_addendum", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer", "seller")},
    {"code": "TXR-1914", "name": "Seller Financing Addendum", "group": "purchase_addendum", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer", "seller")},
    {"code": "TXR-1917", "name": "Environmental Assessment, Threatened or Endangered Species, and Wetlands Addendum", "group": "purchase_addendum", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer", "seller")},
    {"code": "TXR-1919", "name": "Assumption of FHA, VA, or Conventional Loan Addendum", "group": "purchase_addendum", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer", "seller")},
    {"code": "TXR-1948", "name": "Appraisal Addendum", "group": "purchase_addendum", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer", "seller")},
    {"code": "TXR-1953", "name": "Addendum Regarding Residential Leases", "group": "purchase_addendum", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer", "seller")},
    {"code": "TXR-1954", "name": "Fixture Lease Addendum", "group": "purchase_addendum", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer", "seller")},
    {"code": "TREC-62-0", "name": "Seller Notice of Removal of Backup-Contract Contingency", "group": "purchase_notice", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("seller",)},
    {"code": "TREC-38-8", "name": "Buyer’s Notice of Termination of Contract", "group": "purchase_notice", "transactions": ("buyer", "seller"), "availability": "ready", "package_mode": "separate_workflow", "signers": ("buyer",)},
    {"code": "TREC-39-11", "name": "Amendment to Contract", "group": "purchase_notice", "transactions": ("buyer", "seller"), "availability": "release_candidate", "package_mode": "unavailable", "signers": ("buyer", "seller")},
    {"code": "TXR-1101", "name": "Residential Listing Agreement — Exclusive Right to Sell", "group": "listing_representation", "transactions": ("seller",), "availability": "ready", "package_mode": "separate_workflow", "signers": ("client", "agent_or_broker")},
    {"code": "TXR-1102", "name": "Residential Listing Agreement — Exclusive Right to Lease", "group": "listing_representation", "transactions": ("landlord",), "availability": "ready", "package_mode": "separate_workflow", "signers": ("client", "agent_or_broker")},
    {"code": "TXR-1406", "name": "Seller’s Disclosure Notice", "group": "seller_disclosure", "transactions": ("seller",), "availability": "source_only", "package_mode": "unavailable", "signers": ()},
    {"code": "TXR-1418", "name": "Update to Seller’s Disclosure Notice", "group": "seller_disclosure", "transactions": ("seller",), "availability": "source_only", "package_mode": "unavailable", "signers": ()},
    {"code": "IABS", "name": "Information About Brokerage Services", "group": "agent_information", "transactions": ("buyer", "seller", "tenant", "landlord"), "availability": "agent_profile", "package_mode": "informational_appendix", "signers": ()},
    {"code": "TREC-CN-1-5", "name": "Consumer Protection Notice", "group": "consumer_notice", "transactions": ("buyer", "seller", "tenant", "landlord"), "availability": "public_reference", "package_mode": "reference_only", "signers": ()},
)


def public_catalog():
    """Return JSON-safe immutable-by-copy catalog data for authenticated clients."""
    return {
        "schemaVersion": CATALOG_VERSION,
        "packageName": "Custom Document Package",
        "documents": [
            {**item, "transactions": list(item["transactions"]), "requires": list(item.get("requires", ())), "signers": list(item["signers"])}
            for item in DOCUMENTS
        ],
        "selectionRules": {
            "multipleDocuments": True,
            "oneRepresentationAgreement": True,
            "maxSignableDocuments": MAX_PACKAGE_DOCUMENTS,
            "combinedSigningAvailable": False,
            "note": "Only workflows marked ready can be prepared today. Your saved IABS can be included as information-only pages after a signable document. Documents marked separately open their existing workflow and are not included in this package.",
        },
    }


def validate_selection(codes, transaction):
    """Validate a requested selection without implying combined signing exists."""
    if not isinstance(transaction, str) or transaction not in {"buyer", "seller", "tenant", "landlord"}:
        raise ValueError("Choose a supported transaction type.")
    if not isinstance(codes, list) or not codes or len(codes) > 20:
        raise ValueError("Choose between one and 20 documents.")
    if any(not isinstance(code, str) for code in codes) or len(set(codes)) != len(codes):
        raise ValueError("Remove duplicate or invalid document selections.")
    by_code = {item["code"]: item for item in DOCUMENTS}
    for code in codes:
        if by_code.get(code, {}).get("package_mode") == "separate_only":
            raise ValueError(f"Prepare {code} in its separate workflow. It cannot be included in this custom package yet.")
    if "TREC-61-0" in codes and "TREC-55-1" not in codes:
        raise ValueError("Add TREC-55-1 before selecting TREC-61-0.")
    selected = []
    for code in codes:
        item = by_code.get(code)
        information_appendix = bool(
            item and code == "IABS"
            and item["availability"] == "agent_profile"
            and item["package_mode"] == "informational_appendix"
        )
        if not item or (item["availability"] != "ready" and not information_appendix):
            raise ValueError(f"{code} is not available for preparation yet.")
        if transaction not in item["transactions"]:
            raise ValueError(f"{code} does not match the selected transaction.")
        selected.append(item)
    if "IABS" in codes and not any(item["availability"] == "ready" for item in selected):
        raise ValueError("Choose at least one document for client signatures before adding your IABS.")
    representation = [item for item in selected if item["group"] in {"representation", "listing_representation"}]
    if len(representation) > 1:
        raise ValueError("Choose either the short or long representation agreement.")
    if sum(item["code"] != "IABS" for item in selected) > MAX_PACKAGE_DOCUMENTS:
        raise ValueError("Choose up to eight signable documents per package. Your IABS does not count toward this limit.")
    return {
        "transaction": transaction,
        "documents": [item["code"] for item in selected],
        "combinedSigningAvailable": False,
        "preparationMode": "existing_workflows",
    }


def validate_draft(transaction, codes, client_info):
    """Preflight shared package inputs without persisting or sending a draft."""
    selection = validate_selection(codes, transaction)
    if (not isinstance(client_info, dict) or "parties" not in client_info
            or set(client_info) - {"parties", "propertyAddress"}):
        raise ValueError("Provide client names and the property address only.")
    parties = client_info.get("parties")
    if not isinstance(parties, list) or not (1 <= len(parties) <= 2):
        raise ValueError("Add one or two clients to this package.")

    normalized = []
    seen_names = set()
    seen_emails = set()
    for party in parties:
        if not isinstance(party, dict) or set(party) != {"name", "email"}:
            raise ValueError("Each client needs only a name and email address.")
        name = party.get("name")
        email = party.get("email")
        if not isinstance(name, str) or not name.strip() or len(name.strip()) > 180:
            raise ValueError("Each client needs a name of 180 characters or fewer.")
        name = " ".join(name.split())
        if not isinstance(email, str) or len(email.strip()) > 254:
            raise ValueError("Enter a valid email address for each client.")
        email = email.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise ValueError("Enter a valid email address for each client.")
        if name.casefold() in seen_names:
            raise ValueError("Each client must be listed only once.")
        if email in seen_emails:
            raise ValueError("Use a different email address for each client.")
        seen_names.add(name.casefold())
        seen_emails.add(email)
        normalized.append({"name": name, "email": email, "role": transaction})

    address = client_info.get("propertyAddress", "")
    if address is None:
        address = ""
    if (not isinstance(address, str) or len(address.strip()) > 400
            or any(ord(char) < 32 for char in address)):
        raise ValueError("Review the property address.")
    return {
        "selection": selection,
        "clientInfo": {"parties": normalized, "propertyAddress": address.strip()},
        "saved": False,
        "sent": False,
    }
