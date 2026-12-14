// Generated from the website interview HTML; no HTML is rendered in the app.
export const WEB_OFFER_CONTROLS = Object.freeze([
  {
    "type": "checkbox",
    "id": "termsAccepted",
    "tag": "input",
    "stepId": "step0",
    "order": 20,
    "required": false,
    "checked": false,
    "label": "I understand that HomeOfferFlow is form-completion software—not a law firm, attorney, real estate brokerage, or buyer representation service. I agree to the Terms of Service , Privacy Policy , Disclaimer , and Electronic Communications and E-Sign Consent . I consent to electronic communications and records and will verify the information before submitting, signing, or relying on an offer document.",
    "labelId": "_native_step0_21",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "termsCheckRow"
    ]
  },
  {
    "type": "radio",
    "name": "seenProperty",
    "value": "yes",
    "tag": "input",
    "stepId": "step05",
    "order": 16,
    "required": false,
    "checked": false,
    "label": "Yes — I've seen it Ready to write my offer",
    "labelId": "_native_step05_15",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_15"
    ]
  },
  {
    "type": "radio",
    "name": "seenProperty",
    "value": "myself",
    "tag": "input",
    "stepId": "step05",
    "order": 22,
    "required": false,
    "checked": false,
    "label": "No — I'll arrange a viewing before continuing See practical guidance below",
    "labelId": "_native_step05_21",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_21"
    ]
  },
  {
    "type": "radio",
    "name": "hasBuyerAgent",
    "value": "yes",
    "tag": "input",
    "stepId": "step06",
    "order": 16,
    "required": false,
    "checked": false,
    "label": "Yes — I’m thinking of using or already have a buyer’s agent See why many buyers still start with HomeOfferFlow",
    "labelId": "_native_step06_15",
    "question": "Are you thinking of using a buyer’s agent for this offer?",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_15"
    ]
  },
  {
    "type": "radio",
    "name": "hasBuyerAgent",
    "value": "no",
    "tag": "input",
    "stepId": "step06",
    "order": 22,
    "required": false,
    "checked": false,
    "label": "No — I want to build the offer myself with HomeOfferFlow Continue with the guided offer builder",
    "labelId": "_native_step06_21",
    "question": "Are you thinking of using a buyer’s agent for this offer?",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_21"
    ]
  },
  {
    "type": "text",
    "id": "buyer1First",
    "placeholder": "John",
    "tag": "input",
    "stepId": "step1",
    "order": 23,
    "required": false,
    "checked": false,
    "label": "Buyer 1 First Name",
    "labelId": "buyer1FirstLabel",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "type": "text",
    "id": "buyer1Last",
    "placeholder": "Smith",
    "tag": "input",
    "stepId": "step1",
    "order": 27,
    "required": false,
    "checked": false,
    "label": "Buyer 1 Last Name",
    "labelId": "buyer1LastLabel",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "type": "text",
    "id": "buyer2",
    "placeholder": "Full legal name of co-buyer, if any",
    "tag": "input",
    "stepId": "step1",
    "order": 34,
    "required": false,
    "checked": false,
    "label": "Second Buyer (optional)",
    "labelId": "buyer2Label",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "type": "email",
    "id": "buyer2Email",
    "inputmode": "email",
    "autocomplete": "email",
    "placeholder": "cobuyer@email.com",
    "tag": "input",
    "stepId": "step1",
    "order": 41,
    "required": true,
    "checked": false,
    "label": "Co-Buyer Email",
    "labelId": "_native_step1_37",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "buyer2EmailField"
    ]
  },
  {
    "type": "text",
    "id": "seller1",
    "placeholder": "As listed on tax records or MLS",
    "tag": "input",
    "stepId": "step1",
    "order": 48,
    "required": false,
    "checked": false,
    "label": "Seller Name(s)",
    "labelId": "_native_step1_44",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "type": "text",
    "id": "buyerMailAddr",
    "name": "buyerMailAddr",
    "autocomplete": "street-address",
    "inputmode": "text",
    "placeholder": "123 Main St, City, TX 75001",
    "tag": "input",
    "stepId": "step1",
    "order": 55,
    "required": false,
    "checked": false,
    "label": "Buyer Current Mailing Street Address",
    "labelId": "_native_step1_54",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "type": "tel",
    "id": "buyerPhone",
    "placeholder": "(214) 555-0000",
    "tag": "input",
    "stepId": "step1",
    "order": 59,
    "required": false,
    "checked": false,
    "label": "Buyer Phone",
    "labelId": "_native_step1_58",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "type": "email",
    "id": "buyerEmail",
    "name": "buyerEmail",
    "inputmode": "email",
    "autocomplete": "email",
    "placeholder": "you@email.com",
    "tag": "input",
    "stepId": "step1",
    "order": 62,
    "required": true,
    "checked": false,
    "label": "Buyer Email",
    "labelId": "_native_step1_61",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "type": "text",
    "id": "agentNameQuick",
    "placeholder": "Jane Doe",
    "tag": "input",
    "stepId": "step1",
    "order": 70,
    "required": false,
    "checked": false,
    "label": "Your Agent Name",
    "labelId": "_native_step1_69",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "type": "text",
    "id": "agentLicenseQuick",
    "placeholder": "License #",
    "tag": "input",
    "stepId": "step1",
    "order": 73,
    "required": false,
    "checked": false,
    "label": "TX License No.",
    "labelId": "_native_step1_72",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "type": "email",
    "id": "agentEmailQuick",
    "inputmode": "email",
    "autocomplete": "email",
    "placeholder": "agent@example.com",
    "tag": "input",
    "stepId": "step1",
    "order": 77,
    "required": true,
    "checked": false,
    "label": "Agent Email",
    "labelId": "_native_step1_76",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "type": "tel",
    "id": "agentPhoneQuick",
    "placeholder": "(214) 555-0000",
    "tag": "input",
    "stepId": "step1",
    "order": 80,
    "required": false,
    "checked": false,
    "label": "Agent Phone",
    "labelId": "_native_step1_79",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "type": "text",
    "id": "agentBrokerageQuick",
    "placeholder": "Brokerage or team name",
    "tag": "input",
    "stepId": "step1",
    "order": 85,
    "required": false,
    "checked": false,
    "label": "Brokerage / Team Name (if applicable)",
    "labelId": "_native_step1_83",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "type": "text",
    "id": "agentBrokerLicenseQuick",
    "placeholder": "Brokerage license #",
    "tag": "input",
    "stepId": "step1",
    "order": 89,
    "required": false,
    "checked": false,
    "label": "Brokerage License No. (optional)",
    "labelId": "_native_step1_87",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "type": "radio",
    "name": "brokerFeeType",
    "value": "none",
    "tag": "input",
    "stepId": "step1",
    "order": 95,
    "required": false,
    "checked": false,
    "label": "No seller contribution Leaves §12B(1) blank",
    "labelId": "_native_step1_94",
    "question": "§12B(1) — Seller pays toward buyer’s broker",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_94"
    ]
  },
  {
    "type": "radio",
    "name": "brokerFeeType",
    "value": "amount",
    "tag": "input",
    "stepId": "step1",
    "order": 101,
    "required": false,
    "checked": false,
    "label": "Yes — dollar amount Seller contributes a fixed amount",
    "labelId": "_native_step1_100",
    "question": "§12B(1) — Seller pays toward buyer’s broker",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_100"
    ]
  },
  {
    "type": "radio",
    "name": "brokerFeeType",
    "value": "percent",
    "tag": "input",
    "stepId": "step1",
    "order": 107,
    "required": false,
    "checked": false,
    "label": "Yes — percentage of sales price Seller contributes a percentage",
    "labelId": "_native_step1_106",
    "question": "§12B(1) — Seller pays toward buyer’s broker",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_106"
    ]
  },
  {
    "type": "number",
    "id": "brokerFeeAmount",
    "placeholder": "0",
    "tag": "input",
    "stepId": "step1",
    "order": 115,
    "required": false,
    "checked": false,
    "label": "Seller contribution ($)",
    "labelId": "_native_step1_114",
    "question": "§12B(1) — Seller pays toward buyer’s broker",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "brokerFeeAmountField"
    ]
  },
  {
    "type": "number",
    "id": "brokerFeePercent",
    "placeholder": "3",
    "step": "0.01",
    "tag": "input",
    "stepId": "step1",
    "order": 119,
    "required": false,
    "checked": false,
    "label": "Seller contribution (%)",
    "labelId": "_native_step1_118",
    "question": "§12B(1) — Seller pays toward buyer’s broker",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "brokerFeePercentField"
    ]
  },
  {
    "type": "text",
    "id": "propAddress",
    "placeholder": "Start typing address...",
    "autocomplete": "off",
    "tag": "input",
    "stepId": "step2",
    "order": 23,
    "required": false,
    "checked": false,
    "label": "Property Address",
    "labelId": "_native_step2_18",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "text",
    "id": "propCity",
    "placeholder": "Auto-filled",
    "tag": "input",
    "stepId": "step2",
    "order": 30,
    "required": false,
    "checked": false,
    "label": "City",
    "labelId": "_native_step2_29",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "text",
    "id": "propZip",
    "placeholder": "Auto-filled",
    "tag": "input",
    "stepId": "step2",
    "order": 33,
    "required": false,
    "checked": false,
    "label": "Zip Code",
    "labelId": "_native_step2_32",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "text",
    "id": "propState",
    "placeholder": "TX",
    "tag": "input",
    "stepId": "step2",
    "order": 37,
    "required": false,
    "checked": false,
    "label": "State",
    "labelId": "_native_step2_36",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "text",
    "id": "propCounty",
    "placeholder": "Auto-filled",
    "tag": "input",
    "stepId": "step2",
    "order": 44,
    "required": false,
    "checked": false,
    "label": "County",
    "labelId": "_native_step2_40",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "text",
    "id": "lotNumber",
    "placeholder": "33",
    "tag": "input",
    "stepId": "step2",
    "order": 53,
    "required": false,
    "checked": false,
    "label": "Lot Number",
    "labelId": "_native_step2_52",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "text",
    "id": "blockNumber",
    "placeholder": "A",
    "tag": "input",
    "stepId": "step2",
    "order": 56,
    "required": false,
    "checked": false,
    "label": "Block Number",
    "labelId": "_native_step2_55",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "text",
    "id": "propSubdiv",
    "placeholder": "The Trails PH 1, Section C",
    "tag": "input",
    "stepId": "step2",
    "order": 59,
    "required": false,
    "checked": false,
    "label": "Subdivision / Addition Name",
    "labelId": "_native_step2_58",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "legalDescription",
    "placeholder": "Optional — paste full legal description if available",
    "tag": "textarea",
    "stepId": "step2",
    "order": 66,
    "required": false,
    "checked": false,
    "label": "Full Legal Description (optional override)",
    "labelId": "_native_step2_62",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "type": "radio",
    "name": "leases",
    "value": "no",
    "tag": "input",
    "stepId": "step2",
    "order": 73,
    "required": false,
    "checked": false,
    "label": "No — not aware of any leases Most common for standard resale homes",
    "labelId": "_native_step2_72",
    "question": "Are you aware of any leases on this property?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_72"
    ]
  },
  {
    "type": "radio",
    "name": "leases",
    "value": "yes",
    "tag": "input",
    "stepId": "step2",
    "order": 79,
    "required": false,
    "checked": false,
    "label": "Yes — one or more leases We’ll ask only the lease questions the contract needs",
    "labelId": "_native_step2_78",
    "question": "Are you aware of any leases on this property?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_78"
    ]
  },
  {
    "type": "radio",
    "name": "leases",
    "value": "unknown",
    "tag": "input",
    "stepId": "step2",
    "order": 85,
    "required": false,
    "checked": false,
    "label": "Not sure — I'll ask the listing agent Leave blank for now",
    "labelId": "_native_step2_84",
    "question": "Are you aware of any leases on this property?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_84"
    ]
  },
  {
    "id": "leaseResidential",
    "type": "checkbox",
    "tag": "input",
    "stepId": "step2",
    "order": 95,
    "required": false,
    "checked": false,
    "label": "Residential lease — tenant occupies the property",
    "labelId": "_native_step2_94",
    "question": "Which leases apply? Select all that apply.",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "_native_step2_94"
    ]
  },
  {
    "id": "leaseFixture",
    "type": "checkbox",
    "tag": "input",
    "stepId": "step2",
    "order": 97,
    "required": false,
    "checked": false,
    "label": "Fixture lease — solar panels or other leased equipment",
    "labelId": "_native_step2_96",
    "question": "Which leases apply? Select all that apply.",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "_native_step2_96"
    ]
  },
  {
    "id": "leaseNaturalResource",
    "type": "checkbox",
    "tag": "input",
    "stepId": "step2",
    "order": 99,
    "required": false,
    "checked": false,
    "label": "Natural resource lease — oil, gas, minerals, water, wind, geothermal, or similar rights",
    "labelId": "_native_step2_98",
    "question": "Which leases apply? Select all that apply.",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "_native_step2_98"
    ]
  },
  {
    "id": "paragraph4Seller1Name",
    "type": "text",
    "placeholder": "Required for signature",
    "tag": "input",
    "stepId": "step2",
    "order": 104,
    "required": false,
    "checked": false,
    "label": "Seller 1 full name",
    "labelId": "_native_step2_103",
    "question": "Which leases apply? Select all that apply.",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "paragraph4Seller1Email",
    "type": "email",
    "inputmode": "email",
    "autocomplete": "email",
    "placeholder": "Required for signature",
    "tag": "input",
    "stepId": "step2",
    "order": 107,
    "required": false,
    "checked": false,
    "label": "Seller 1 email",
    "labelId": "_native_step2_106",
    "question": "Which leases apply? Select all that apply.",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "paragraph4Seller2Name",
    "type": "text",
    "placeholder": "If applicable",
    "tag": "input",
    "stepId": "step2",
    "order": 111,
    "required": false,
    "checked": false,
    "label": "Seller 2 full name (optional)",
    "labelId": "_native_step2_110",
    "question": "Which leases apply? Select all that apply.",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "paragraph4Seller2Email",
    "type": "email",
    "inputmode": "email",
    "autocomplete": "email",
    "placeholder": "If applicable",
    "tag": "input",
    "stepId": "step2",
    "order": 114,
    "required": false,
    "checked": false,
    "label": "Seller 2 email (optional)",
    "labelId": "_native_step2_113",
    "question": "Which leases apply? Select all that apply.",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "residentialLeaseStatus",
    "tag": "select",
    "stepId": "step2",
    "order": 119,
    "required": false,
    "checked": false,
    "label": "What happens to the residential lease at closing?",
    "labelId": "_native_step2_118",
    "question": "Residential lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one…",
        "selected": false
      },
      {
        "value": "termination",
        "label": "It terminates at closing",
        "selected": false
      },
      {
        "value": "assignment",
        "label": "Buyer assumes it at closing",
        "selected": false
      }
    ]
  },
  {
    "id": "residentialLeaseDelivery",
    "tag": "select",
    "stepId": "step2",
    "order": 126,
    "required": false,
    "checked": false,
    "label": "What lease information has Buyer received?",
    "labelId": "_native_step2_125",
    "question": "Residential lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one…",
        "selected": false
      },
      {
        "value": "received",
        "label": "Buyer received copies of the leases",
        "selected": false
      },
      {
        "value": "not_received",
        "label": "Copies will be delivered after the effective date",
        "selected": false
      },
      {
        "value": "oral_notice",
        "label": "Buyer received oral notice of the lease terms",
        "selected": false
      }
    ]
  },
  {
    "id": "residentialLeaseDeliveryDays",
    "type": "number",
    "min": "1",
    "max": "999",
    "inputmode": "numeric",
    "placeholder": "3",
    "tag": "input",
    "stepId": "step2",
    "order": 133,
    "required": false,
    "checked": false,
    "label": "Copies must be delivered within how many days?",
    "labelId": "_native_step2_132",
    "question": "Residential lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseDeliveryDaysField"
    ]
  },
  {
    "id": "residentialLeaseOralNotice",
    "maxlength": "500",
    "tag": "textarea",
    "stepId": "step2",
    "order": 136,
    "required": false,
    "checked": false,
    "label": "Describe the oral lease notice",
    "labelId": "_native_step2_135",
    "question": "Residential lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseOralNoticeField"
    ]
  },
  {
    "id": "residentialLeaseExplanation",
    "maxlength": "1200",
    "tag": "textarea",
    "stepId": "step2",
    "order": 139,
    "required": false,
    "checked": false,
    "label": "Anything about the lease status that needs explanation? (optional)",
    "labelId": "_native_step2_138",
    "question": "Residential lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ]
  },
  {
    "type": "checkbox",
    "name": "leasedFixtureTypes",
    "value": "solar_panels",
    "tag": "input",
    "stepId": "step2",
    "order": 146,
    "required": false,
    "checked": false,
    "label": "Solar panels",
    "labelId": "_native_step2_145",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_145"
    ]
  },
  {
    "type": "checkbox",
    "name": "leasedFixtureTypes",
    "value": "propane_tanks",
    "tag": "input",
    "stepId": "step2",
    "order": 148,
    "required": false,
    "checked": false,
    "label": "Propane tanks",
    "labelId": "_native_step2_147",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_147"
    ]
  },
  {
    "type": "checkbox",
    "name": "leasedFixtureTypes",
    "value": "water_softener",
    "tag": "input",
    "stepId": "step2",
    "order": 150,
    "required": false,
    "checked": false,
    "label": "Water softener",
    "labelId": "_native_step2_149",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_149"
    ]
  },
  {
    "type": "checkbox",
    "name": "leasedFixtureTypes",
    "value": "security_system",
    "tag": "input",
    "stepId": "step2",
    "order": 152,
    "required": false,
    "checked": false,
    "label": "Security system",
    "labelId": "_native_step2_151",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_151"
    ]
  },
  {
    "type": "checkbox",
    "name": "leasedFixtureTypes",
    "value": "other",
    "tag": "input",
    "stepId": "step2",
    "order": 154,
    "required": false,
    "checked": false,
    "label": "Other",
    "labelId": "_native_step2_153",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_153"
    ]
  },
  {
    "id": "leasedFixturesOther",
    "maxlength": "180",
    "tag": "input",
    "stepId": "step2",
    "order": 157,
    "required": false,
    "checked": false,
    "label": "Other leased fixture",
    "labelId": "_native_step2_156",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "leasedFixturesOtherField"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumedFixtureLeases",
    "value": "solar_panels",
    "tag": "input",
    "stepId": "step2",
    "order": 162,
    "required": false,
    "checked": false,
    "label": "Solar panels",
    "labelId": "_native_step2_161",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_161"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumedFixtureLeases",
    "value": "propane_tanks",
    "tag": "input",
    "stepId": "step2",
    "order": 164,
    "required": false,
    "checked": false,
    "label": "Propane tanks",
    "labelId": "_native_step2_163",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_163"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumedFixtureLeases",
    "value": "water_softener",
    "tag": "input",
    "stepId": "step2",
    "order": 166,
    "required": false,
    "checked": false,
    "label": "Water softener",
    "labelId": "_native_step2_165",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_165"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumedFixtureLeases",
    "value": "security_system",
    "tag": "input",
    "stepId": "step2",
    "order": 168,
    "required": false,
    "checked": false,
    "label": "Security system",
    "labelId": "_native_step2_167",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_167"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumedFixtureLeases",
    "value": "other",
    "tag": "input",
    "stepId": "step2",
    "order": 170,
    "required": false,
    "checked": false,
    "label": "Other",
    "labelId": "_native_step2_169",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "_native_step2_169"
    ]
  },
  {
    "id": "assumedFixtureLeasesOther",
    "maxlength": "180",
    "tag": "input",
    "stepId": "step2",
    "order": 173,
    "required": false,
    "checked": false,
    "label": "Other fixture lease Buyer will assume",
    "labelId": "_native_step2_172",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "assumedFixtureLeasesOtherField"
    ]
  },
  {
    "id": "fixtureBuyerFirstCost",
    "type": "number",
    "min": "0",
    "inputmode": "decimal",
    "placeholder": "0",
    "tag": "input",
    "stepId": "step2",
    "order": 177,
    "required": false,
    "checked": false,
    "label": "Buyer pays the first amount due (optional)",
    "labelId": "_native_step2_176",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "fixtureRemovalChoice",
    "tag": "select",
    "stepId": "step2",
    "order": 180,
    "required": false,
    "checked": false,
    "label": "Will Seller remove fixtures Buyer is not assuming?",
    "labelId": "_native_step2_179",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one…",
        "selected": false
      },
      {
        "value": "will",
        "label": "Seller will remove them",
        "selected": false
      },
      {
        "value": "will_not",
        "label": "Seller will not remove them",
        "selected": false
      }
    ]
  },
  {
    "id": "fixtureLeaseDelivery",
    "tag": "select",
    "stepId": "step2",
    "order": 186,
    "required": false,
    "checked": false,
    "label": "What fixture-lease information has Buyer received?",
    "labelId": "_native_step2_185",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one…",
        "selected": false
      },
      {
        "value": "received",
        "label": "Buyer received copies of the leases",
        "selected": false
      },
      {
        "value": "not_received",
        "label": "Copies will be delivered after the effective date",
        "selected": false
      },
      {
        "value": "oral_notice",
        "label": "Buyer received oral notice of the lease terms",
        "selected": false
      }
    ]
  },
  {
    "id": "fixtureLeaseOralNotice",
    "maxlength": "500",
    "tag": "textarea",
    "stepId": "step2",
    "order": 193,
    "required": false,
    "checked": false,
    "label": "Describe the oral fixture-lease notice",
    "labelId": "_native_step2_192",
    "question": "Fixture lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureLeaseOralNoticeField"
    ]
  },
  {
    "id": "leaseNRDelivered",
    "tag": "select",
    "stepId": "step2",
    "order": 198,
    "required": false,
    "checked": false,
    "label": "Has Buyer received a copy of every natural resource lease?",
    "labelId": "_native_step2_197",
    "question": "Natural resource lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one…",
        "selected": false
      },
      {
        "value": "yes",
        "label": "Yes — Buyer has received every lease",
        "selected": false
      },
      {
        "value": "no",
        "label": "No — Seller will deliver the leases after the effective date",
        "selected": false
      }
    ]
  },
  {
    "id": "naturalResourceTerminationDays",
    "type": "number",
    "min": "1",
    "max": "999",
    "inputmode": "numeric",
    "placeholder": "Enter agreed number of days",
    "tag": "input",
    "stepId": "step2",
    "order": 204,
    "required": false,
    "checked": false,
    "label": "After Buyer receives all leases, how many days does Buyer have to terminate?",
    "labelId": "_native_step2_203",
    "question": "Natural resource lease",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview",
      "naturalResourceTerminationDaysField"
    ]
  },
  {
    "type": "number",
    "id": "offerPrice",
    "placeholder": "500000",
    "tag": "input",
    "stepId": "step3",
    "order": 22,
    "required": false,
    "checked": false,
    "label": "Offer Price ($)",
    "labelId": "_native_step3_18",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "type": "radio",
    "name": "financing",
    "value": "conventional",
    "tag": "input",
    "stepId": "step3",
    "order": 30,
    "required": false,
    "checked": false,
    "label": "Conventional Loan Standard mortgage — most common",
    "labelId": "_native_step3_29",
    "question": "Financing Type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_29"
    ]
  },
  {
    "type": "radio",
    "name": "financing",
    "value": "fha",
    "tag": "input",
    "stepId": "step3",
    "order": 36,
    "required": false,
    "checked": false,
    "label": "FHA Loan Government-backed, lower down payment",
    "labelId": "_native_step3_35",
    "question": "Financing Type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_35"
    ]
  },
  {
    "type": "radio",
    "name": "financing",
    "value": "va",
    "tag": "input",
    "stepId": "step3",
    "order": 42,
    "required": false,
    "checked": false,
    "label": "VA Loan For eligible veterans and active military",
    "labelId": "_native_step3_41",
    "question": "Financing Type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_41"
    ]
  },
  {
    "type": "radio",
    "name": "financing",
    "value": "usda",
    "tag": "input",
    "stepId": "step3",
    "order": 48,
    "required": false,
    "checked": false,
    "label": "USDA Loan Rural/suburban eligible areas",
    "labelId": "_native_step3_47",
    "question": "Financing Type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_47"
    ]
  },
  {
    "type": "radio",
    "name": "financing",
    "value": "cash",
    "tag": "input",
    "stepId": "step3",
    "order": 54,
    "required": false,
    "checked": false,
    "label": "Cash Strongest offer type",
    "labelId": "_native_step3_53",
    "question": "Financing Type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_53"
    ]
  },
  {
    "type": "radio",
    "name": "financing",
    "value": "assumption",
    "tag": "input",
    "stepId": "step3",
    "order": 60,
    "required": false,
    "checked": false,
    "label": "Loan assumption Assume an existing loan and pay the remaining price in cash",
    "labelId": "_native_step3_59",
    "question": "Financing Type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_59"
    ]
  },
  {
    "type": "radio",
    "name": "financing",
    "value": "seller_financing",
    "tag": "input",
    "stepId": "step3",
    "order": 66,
    "required": false,
    "checked": false,
    "label": "Seller financing Seller finances all or part of the purchase price",
    "labelId": "_native_step3_65",
    "question": "Financing Type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_65"
    ]
  },
  {
    "id": "sellerFinancingCreditDays",
    "inputmode": "numeric",
    "maxlength": "3",
    "tag": "input",
    "stepId": "step3",
    "order": 77,
    "required": false,
    "checked": false,
    "label": "Days after the effective date to deliver credit documents",
    "labelId": "_native_step3_76",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "type": "checkbox",
    "name": "sellerFinancingCreditDocuments",
    "value": "credit_report",
    "tag": "input",
    "stepId": "step3",
    "order": 81,
    "required": false,
    "checked": false,
    "label": "Credit report",
    "labelId": "_native_step3_80",
    "question": "Documents the buyer will deliver",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments",
      "_native_step3_80"
    ]
  },
  {
    "type": "checkbox",
    "name": "sellerFinancingCreditDocuments",
    "value": "employment",
    "tag": "input",
    "stepId": "step3",
    "order": 83,
    "required": false,
    "checked": false,
    "label": "Employment and salary verification",
    "labelId": "_native_step3_82",
    "question": "Documents the buyer will deliver",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments",
      "_native_step3_82"
    ]
  },
  {
    "type": "checkbox",
    "name": "sellerFinancingCreditDocuments",
    "value": "funds",
    "tag": "input",
    "stepId": "step3",
    "order": 85,
    "required": false,
    "checked": false,
    "label": "Verification of funds on deposit",
    "labelId": "_native_step3_84",
    "question": "Documents the buyer will deliver",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments",
      "_native_step3_84"
    ]
  },
  {
    "type": "checkbox",
    "name": "sellerFinancingCreditDocuments",
    "value": "financial_statement",
    "tag": "input",
    "stepId": "step3",
    "order": 87,
    "required": false,
    "checked": false,
    "label": "Financial statement",
    "labelId": "_native_step3_86",
    "question": "Documents the buyer will deliver",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments",
      "_native_step3_86"
    ]
  },
  {
    "type": "checkbox",
    "name": "sellerFinancingCreditDocuments",
    "value": "other",
    "tag": "input",
    "stepId": "step3",
    "order": 89,
    "required": false,
    "checked": false,
    "label": "Other",
    "labelId": "_native_step3_88",
    "question": "Documents the buyer will deliver",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments",
      "_native_step3_88"
    ]
  },
  {
    "id": "sellerFinancingCreditOther",
    "maxlength": "180",
    "tag": "input",
    "stepId": "step3",
    "order": 92,
    "required": false,
    "checked": false,
    "label": "Other credit document",
    "labelId": "_native_step3_91",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditOtherField"
    ]
  },
  {
    "id": "sellerFinancingNoteAmount",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 97,
    "required": false,
    "checked": false,
    "label": "Amount financed by the seller ($)",
    "labelId": "_native_step3_96",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingInterestRate",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 100,
    "required": false,
    "checked": false,
    "label": "Annual interest rate (%)",
    "labelId": "_native_step3_99",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingPaymentPlan",
    "tag": "select",
    "stepId": "step3",
    "order": 103,
    "required": false,
    "checked": false,
    "label": "How will the note be paid?",
    "labelId": "_native_step3_102",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "one_payment",
        "label": "One payment",
        "selected": false
      },
      {
        "value": "monthly_installments",
        "label": "Monthly installments",
        "selected": false
      },
      {
        "value": "interest_only_then_installments",
        "label": "Interest-only period, then monthly installments",
        "selected": false
      }
    ]
  },
  {
    "id": "sellerFinancingOnePaymentDueAfterMonths",
    "inputmode": "numeric",
    "maxlength": "3",
    "tag": "input",
    "stepId": "step3",
    "order": 112,
    "required": false,
    "checked": false,
    "label": "Payment due after the note (months)",
    "labelId": "_native_step3_111",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields"
    ]
  },
  {
    "id": "sellerFinancingOnePaymentInterestTiming",
    "tag": "select",
    "stepId": "step3",
    "order": 115,
    "required": false,
    "checked": false,
    "label": "When is interest paid?",
    "labelId": "_native_step3_114",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "maturity",
        "label": "At maturity",
        "selected": false
      },
      {
        "value": "monthly",
        "label": "Monthly",
        "selected": false
      },
      {
        "value": "quarterly",
        "label": "Quarterly",
        "selected": false
      }
    ]
  },
  {
    "id": "sellerFinancingInstallmentAmount",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 124,
    "required": false,
    "checked": false,
    "label": "Installment amount ($)",
    "labelId": "_native_step3_123",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingInstallmentInterestStyle",
    "tag": "select",
    "stepId": "step3",
    "order": 127,
    "required": false,
    "checked": false,
    "label": "Does that amount include interest?",
    "labelId": "_native_step3_126",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "including_interest",
        "label": "Includes interest",
        "selected": false
      },
      {
        "value": "plus_interest",
        "label": "Plus interest",
        "selected": false
      }
    ]
  },
  {
    "id": "sellerFinancingInstallmentBeginsAfterMonths",
    "inputmode": "numeric",
    "maxlength": "3",
    "tag": "input",
    "stepId": "step3",
    "order": 134,
    "required": false,
    "checked": false,
    "label": "Installments begin after the note (months)",
    "labelId": "_native_step3_133",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingPayoffAfterMonths",
    "inputmode": "numeric",
    "maxlength": "3",
    "tag": "input",
    "stepId": "step3",
    "order": 137,
    "required": false,
    "checked": false,
    "label": "Remaining balance due after the note (months)",
    "labelId": "_native_step3_136",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingInterestOnlyMonths",
    "inputmode": "numeric",
    "maxlength": "3",
    "tag": "input",
    "stepId": "step3",
    "order": 140,
    "required": false,
    "checked": false,
    "label": "Interest-only period (months)",
    "labelId": "_native_step3_139",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields",
      "sellerFinancingInterestOnlyField"
    ]
  },
  {
    "id": "sellerFinancingPropertyTransfer",
    "tag": "select",
    "stepId": "step3",
    "order": 145,
    "required": false,
    "checked": false,
    "label": "May the buyer transfer the property without seller consent?",
    "labelId": "_native_step3_144",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "consent_not_required",
        "label": "Yes",
        "selected": false
      },
      {
        "value": "consent_required",
        "label": "No, seller consent is required",
        "selected": false
      }
    ]
  },
  {
    "id": "sellerFinancingCasualtyInsurance",
    "tag": "select",
    "stepId": "step3",
    "order": 151,
    "required": false,
    "checked": false,
    "label": "Must the buyer maintain casualty insurance?",
    "labelId": "_native_step3_150",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "required",
        "label": "Yes",
        "selected": false
      },
      {
        "value": "not_required",
        "label": "No",
        "selected": false
      }
    ]
  },
  {
    "id": "sellerFinancingEscrow",
    "tag": "select",
    "stepId": "step3",
    "order": 157,
    "required": false,
    "checked": false,
    "label": "Will taxes and insurance be escrowed?",
    "labelId": "_native_step3_156",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "required",
        "label": "Yes",
        "selected": false
      },
      {
        "value": "not_required",
        "label": "No",
        "selected": false
      }
    ]
  },
  {
    "id": "sellerFinancingThirdPartyServicer",
    "tag": "select",
    "stepId": "step3",
    "order": 164,
    "required": false,
    "checked": false,
    "label": "Will a third-party servicer manage the escrow?",
    "labelId": "_native_step3_163",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "will",
        "label": "Yes",
        "selected": false
      },
      {
        "value": "will_not",
        "label": "No",
        "selected": false
      }
    ]
  },
  {
    "id": "sellerFinancingEscrowCostPaidBy",
    "tag": "select",
    "stepId": "step3",
    "order": 170,
    "required": false,
    "checked": false,
    "label": "Who pays the escrow-service cost?",
    "labelId": "_native_step3_169",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "buyer",
        "label": "Buyer",
        "selected": false
      },
      {
        "value": "seller",
        "label": "Seller",
        "selected": false
      }
    ]
  },
  {
    "type": "checkbox",
    "id": "assumptionFirstEnabled",
    "tag": "input",
    "stepId": "step3",
    "order": 180,
    "required": false,
    "checked": false,
    "label": "Assume the first-lien loan",
    "labelId": "_native_step3_179",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "_native_step3_179"
    ]
  },
  {
    "id": "assumptionFirstLender",
    "maxlength": "500",
    "tag": "input",
    "stepId": "step3",
    "order": 184,
    "required": false,
    "checked": false,
    "label": "Who holds the first-lien loan?",
    "labelId": "_native_step3_183",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstBalance",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 188,
    "required": false,
    "checked": false,
    "label": "Unpaid balance ($)",
    "labelId": "_native_step3_187",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstPayment",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 191,
    "required": false,
    "checked": false,
    "label": "Current monthly payment ($)",
    "labelId": "_native_step3_190",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstFeeCap",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 195,
    "required": false,
    "checked": false,
    "label": "Maximum assumption fee ($)",
    "labelId": "_native_step3_194",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstRateCap",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 198,
    "required": false,
    "checked": false,
    "label": "Maximum interest rate (%)",
    "labelId": "_native_step3_197",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "type": "checkbox",
    "id": "assumptionSecondEnabled",
    "tag": "input",
    "stepId": "step3",
    "order": 200,
    "required": false,
    "checked": false,
    "label": "Assume the second-lien loan",
    "labelId": "_native_step3_199",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "_native_step3_199"
    ]
  },
  {
    "id": "assumptionSecondLender",
    "maxlength": "500",
    "tag": "input",
    "stepId": "step3",
    "order": 204,
    "required": false,
    "checked": false,
    "label": "Who holds the second-lien loan?",
    "labelId": "_native_step3_203",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondBalance",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 208,
    "required": false,
    "checked": false,
    "label": "Unpaid balance ($)",
    "labelId": "_native_step3_207",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondPayment",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 211,
    "required": false,
    "checked": false,
    "label": "Current monthly payment ($)",
    "labelId": "_native_step3_210",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondFeeCap",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 215,
    "required": false,
    "checked": false,
    "label": "Maximum assumption fee ($)",
    "labelId": "_native_step3_214",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondRateCap",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 218,
    "required": false,
    "checked": false,
    "label": "Maximum interest rate (%)",
    "labelId": "_native_step3_217",
    "question": "Existing loans",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionCreditDays",
    "inputmode": "numeric",
    "maxlength": "3",
    "tag": "input",
    "stepId": "step3",
    "order": 224,
    "required": false,
    "checked": false,
    "label": "Days after the effective date to deliver documentation",
    "labelId": "_native_step3_223",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumptionCreditDocuments",
    "value": "credit_report",
    "tag": "input",
    "stepId": "step3",
    "order": 228,
    "required": false,
    "checked": false,
    "label": "Credit report",
    "labelId": "_native_step3_227",
    "question": "Documentation",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments",
      "_native_step3_227"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumptionCreditDocuments",
    "value": "employment",
    "tag": "input",
    "stepId": "step3",
    "order": 230,
    "required": false,
    "checked": false,
    "label": "Employment and salary verification",
    "labelId": "_native_step3_229",
    "question": "Documentation",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments",
      "_native_step3_229"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumptionCreditDocuments",
    "value": "funds",
    "tag": "input",
    "stepId": "step3",
    "order": 232,
    "required": false,
    "checked": false,
    "label": "Verification of funds on deposit",
    "labelId": "_native_step3_231",
    "question": "Documentation",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments",
      "_native_step3_231"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumptionCreditDocuments",
    "value": "financial_statement",
    "tag": "input",
    "stepId": "step3",
    "order": 234,
    "required": false,
    "checked": false,
    "label": "Financial statement",
    "labelId": "_native_step3_233",
    "question": "Documentation",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments",
      "_native_step3_233"
    ]
  },
  {
    "type": "checkbox",
    "name": "assumptionCreditDocuments",
    "value": "other",
    "tag": "input",
    "stepId": "step3",
    "order": 236,
    "required": false,
    "checked": false,
    "label": "Other",
    "labelId": "_native_step3_235",
    "question": "Documentation",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments",
      "_native_step3_235"
    ]
  },
  {
    "id": "assumptionCreditOther",
    "maxlength": "500",
    "tag": "input",
    "stepId": "step3",
    "order": 239,
    "required": false,
    "checked": false,
    "label": "Other documentation",
    "labelId": "_native_step3_238",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditOtherField"
    ]
  },
  {
    "id": "assumptionVarianceAdjustment",
    "tag": "select",
    "stepId": "step3",
    "order": 243,
    "required": false,
    "checked": false,
    "label": "Apply the difference to",
    "labelId": "_native_step3_242",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Choose one",
        "selected": false
      },
      {
        "value": "cash",
        "label": "Cash payable at closing",
        "selected": false
      },
      {
        "value": "sales_price",
        "label": "Sales price",
        "selected": false
      }
    ]
  },
  {
    "id": "assumptionVarianceThreshold",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 249,
    "required": false,
    "checked": false,
    "label": "Loan-balance difference that allows termination ($)",
    "labelId": "_native_step3_248",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "type": "number",
    "id": "downPayment",
    "placeholder": "50000",
    "tag": "input",
    "stepId": "step3",
    "order": 259,
    "required": false,
    "checked": false,
    "label": "Down Payment ($)",
    "labelId": "_native_step3_255",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "number",
    "id": "loanAmount",
    "placeholder": "450000",
    "tag": "input",
    "stepId": "step3",
    "order": 266,
    "required": false,
    "checked": false,
    "label": "Loan Amount ($)",
    "labelId": "_native_step3_262",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "text",
    "id": "lenderName",
    "placeholder": "e.g. Rocket Mortgage, Wells Fargo",
    "tag": "input",
    "stepId": "step3",
    "order": 269,
    "required": false,
    "checked": false,
    "label": "Lender Name (optional)",
    "labelId": "_native_step3_268",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "number",
    "id": "loanYears",
    "placeholder": "e.g. 30",
    "tag": "input",
    "stepId": "step3",
    "order": 280,
    "required": false,
    "checked": false,
    "label": "Loan Term Years",
    "labelId": "_native_step3_276",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "number",
    "id": "interestRateCap",
    "placeholder": "e.g. 7",
    "step": "0.125",
    "tag": "input",
    "stepId": "step3",
    "order": 287,
    "required": false,
    "checked": false,
    "label": "Max Interest Rate (%)",
    "labelId": "_native_step3_283",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "number",
    "id": "interestFirstYears",
    "placeholder": "e.g. 30",
    "tag": "input",
    "stepId": "step3",
    "order": 295,
    "required": false,
    "checked": false,
    "label": "Interest Cap Applies First ___ Years",
    "labelId": "_native_step3_291",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "number",
    "id": "originationCap",
    "placeholder": "e.g. 1",
    "step": "0.1",
    "tag": "input",
    "stepId": "step3",
    "order": 302,
    "required": false,
    "checked": false,
    "label": "Origination Cap (%)",
    "labelId": "_native_step3_298",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "number",
    "id": "buyerApprovalDays",
    "placeholder": "e.g. 21",
    "tag": "input",
    "stepId": "step3",
    "order": 309,
    "required": false,
    "checked": false,
    "label": "Buyer Approval Deadline Days",
    "labelId": "_native_step3_305",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "type": "radio",
    "name": "appraisalAddendum",
    "value": "none",
    "tag": "input",
    "stepId": "step3",
    "order": 317,
    "required": false,
    "checked": false,
    "label": "No appraisal addendum Do not include TREC 49-1",
    "labelId": "_native_step3_316",
    "question": "Include appraisal protection terms? Choose one option to continue.",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_316"
    ]
  },
  {
    "type": "radio",
    "name": "appraisalAddendum",
    "value": "waiver",
    "tag": "input",
    "stepId": "step3",
    "order": 323,
    "required": false,
    "checked": false,
    "label": "Waiver Buyer waives the appraisal-related termination right",
    "labelId": "_native_step3_322",
    "question": "Include appraisal protection terms? Choose one option to continue.",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_322"
    ]
  },
  {
    "type": "radio",
    "name": "appraisalAddendum",
    "value": "partial",
    "tag": "input",
    "stepId": "step3",
    "order": 329,
    "required": false,
    "checked": false,
    "label": "Partial waiver Buyer waives only if appraised value is at least a set amount",
    "labelId": "_native_step3_328",
    "question": "Include appraisal protection terms? Choose one option to continue.",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_328"
    ]
  },
  {
    "type": "radio",
    "name": "appraisalAddendum",
    "value": "additional",
    "tag": "input",
    "stepId": "step3",
    "order": 335,
    "required": false,
    "checked": false,
    "label": "Additional right to terminate Buyer may terminate if appraisal is below a set amount",
    "labelId": "_native_step3_334",
    "question": "Include appraisal protection terms? Choose one option to continue.",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_334"
    ]
  },
  {
    "type": "number",
    "id": "appraisalPartialValue",
    "placeholder": "500000",
    "tag": "input",
    "stepId": "step3",
    "order": 343,
    "required": false,
    "checked": false,
    "label": "Partial Waiver Appraised Value Minimum ($)",
    "labelId": "_native_step3_342",
    "question": "Include appraisal protection terms? Choose one option to continue.",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalPartialField"
    ]
  },
  {
    "type": "number",
    "id": "appraisalTerminateDays",
    "placeholder": "7",
    "tag": "input",
    "stepId": "step3",
    "order": 348,
    "required": false,
    "checked": false,
    "label": "Termination Deadline Days",
    "labelId": "_native_step3_347",
    "question": "Include appraisal protection terms? Choose one option to continue.",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalAdditionalFields"
    ]
  },
  {
    "type": "number",
    "id": "appraisalTerminateValue",
    "placeholder": "500000",
    "tag": "input",
    "stepId": "step3",
    "order": 351,
    "required": false,
    "checked": false,
    "label": "Appraised Value Threshold ($)",
    "labelId": "_native_step3_350",
    "question": "Include appraisal protection terms? Choose one option to continue.",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalAdditionalFields"
    ]
  },
  {
    "type": "number",
    "id": "calcInterestRate",
    "value": "7",
    "step": "0.125",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 359,
    "required": false,
    "checked": false,
    "label": "Interest Rate (%)",
    "labelId": "_native_step3_358",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "type": "number",
    "id": "calcLoanYears",
    "value": "30",
    "inputmode": "numeric",
    "tag": "input",
    "stepId": "step3",
    "order": 362,
    "required": false,
    "checked": false,
    "label": "Loan Term (years)",
    "labelId": "_native_step3_361",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "type": "number",
    "id": "calcTaxRate",
    "value": "1.80",
    "step": "0.01",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step3",
    "order": 365,
    "required": false,
    "checked": false,
    "label": "Property Tax Rate (%)",
    "labelId": "_native_step3_364",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "type": "number",
    "id": "calcInsuranceYear",
    "placeholder": "3600",
    "inputmode": "numeric",
    "tag": "input",
    "stepId": "step3",
    "order": 368,
    "required": false,
    "checked": false,
    "label": "Insurance / year ($)",
    "labelId": "_native_step3_367",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "type": "number",
    "id": "calcHoaMonth",
    "placeholder": "0",
    "inputmode": "numeric",
    "tag": "input",
    "stepId": "step3",
    "order": 371,
    "required": false,
    "checked": false,
    "label": "HOA / month ($)",
    "labelId": "_native_step3_370",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "type": "number",
    "id": "earnestMoney",
    "placeholder": "5000",
    "tag": "input",
    "stepId": "step3",
    "order": 417,
    "required": false,
    "checked": false,
    "label": "Earnest Money ($)",
    "labelId": "_native_step3_413",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "type": "number",
    "id": "optionFee",
    "placeholder": "250",
    "tag": "input",
    "stepId": "step3",
    "order": 424,
    "required": false,
    "checked": false,
    "label": "Option Fee ($)",
    "labelId": "_native_step3_420",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "type": "number",
    "id": "optionDays",
    "placeholder": "7",
    "tag": "input",
    "stepId": "step3",
    "order": 431,
    "required": false,
    "checked": false,
    "label": "Option Period (days)",
    "labelId": "_native_step3_427",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "type": "text",
    "id": "escrowAgent",
    "placeholder": "e.g. Alamo Title Company",
    "tag": "input",
    "stepId": "step3",
    "order": 438,
    "required": false,
    "checked": false,
    "label": "Escrow Agent / Title Company Name",
    "labelId": "_native_step3_437",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_435"
    ]
  },
  {
    "type": "text",
    "id": "escrowAddress",
    "placeholder": "Street address of title company",
    "tag": "input",
    "stepId": "step3",
    "order": 441,
    "required": false,
    "checked": false,
    "label": "Escrow Agent Address",
    "labelId": "_native_step3_440",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_435"
    ]
  },
  {
    "type": "radio",
    "name": "hoa",
    "value": "yes",
    "tag": "input",
    "stepId": "step5",
    "order": 21,
    "required": false,
    "checked": false,
    "label": "Yes — HOA property HOA Addendum included",
    "labelId": "_native_step5_20",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_20"
    ]
  },
  {
    "type": "radio",
    "name": "hoa",
    "value": "no",
    "tag": "input",
    "stepId": "step5",
    "order": 27,
    "required": false,
    "checked": false,
    "label": "No HOA No HOA Addendum needed",
    "labelId": "_native_step5_26",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_26"
    ]
  },
  {
    "type": "radio",
    "name": "hoa",
    "value": "unknown",
    "tag": "input",
    "stepId": "step5",
    "order": 33,
    "required": false,
    "checked": false,
    "label": "I'm not sure We'll include it to protect you",
    "labelId": "_native_step5_32",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_32"
    ]
  },
  {
    "type": "text",
    "id": "hoaName",
    "placeholder": "e.g. The Trails HOA",
    "tag": "input",
    "stepId": "step5",
    "order": 46,
    "required": false,
    "checked": false,
    "label": "HOA / POA Name",
    "labelId": "_native_step5_42",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "hoaSubdivisionInfo",
    "tag": "select",
    "stepId": "step5",
    "order": 53,
    "required": false,
    "checked": false,
    "label": "Who provides subdivision information?",
    "labelId": "_native_step5_49",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "seller",
        "label": "Seller obtains and delivers subdivision information",
        "selected": false
      },
      {
        "value": "buyer",
        "label": "Buyer obtains subdivision information",
        "selected": false
      },
      {
        "value": "received",
        "label": "Buyer already received and approved it",
        "selected": false
      },
      {
        "value": "notRequired",
        "label": "Buyer does not require delivery",
        "selected": false
      }
    ]
  },
  {
    "id": "hoaUpdatedResaleCertificate",
    "tag": "select",
    "stepId": "step5",
    "order": 61,
    "required": false,
    "checked": false,
    "label": "Does the buyer require an updated resale certificate?",
    "labelId": "_native_step5_60",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaUpdatedResaleField"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "yes",
        "label": "Yes",
        "selected": false
      },
      {
        "value": "no",
        "label": "No",
        "selected": false
      }
    ]
  },
  {
    "type": "number",
    "id": "hoaDays",
    "min": "1",
    "step": "1",
    "placeholder": "e.g. 7",
    "tag": "input",
    "stepId": "step5",
    "order": 72,
    "required": false,
    "checked": false,
    "label": "Delivery period (days)",
    "labelId": "_native_step5_68",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaDeliveryDaysField"
    ]
  },
  {
    "type": "number",
    "id": "hoaReserves",
    "placeholder": "e.g. 0",
    "tag": "input",
    "stepId": "step5",
    "order": 79,
    "required": false,
    "checked": false,
    "label": "Buyer fee and reserve limit ($)",
    "labelId": "_native_step5_75",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "hoaTitleCost",
    "tag": "select",
    "stepId": "step5",
    "order": 86,
    "required": false,
    "checked": false,
    "label": "Who pays title company HOA info cost?",
    "labelId": "_native_step5_82",
    "question": "Is the property in an HOA?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "seller",
        "label": "Seller",
        "selected": false
      },
      {
        "value": "buyer",
        "label": "Buyer",
        "selected": false
      }
    ]
  },
  {
    "type": "radio",
    "name": "saleContingency",
    "value": "yes",
    "tag": "input",
    "stepId": "step5",
    "order": 99,
    "required": false,
    "checked": false,
    "label": "Yes — I need to sell first Sale of Other Property Addendum included",
    "labelId": "_native_step5_98",
    "question": "Sale of other property contingency?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_98"
    ]
  },
  {
    "type": "radio",
    "name": "saleContingency",
    "value": "no",
    "tag": "input",
    "stepId": "step5",
    "order": 105,
    "required": false,
    "checked": false,
    "label": "No contingency Stronger offer",
    "labelId": "_native_step5_104",
    "question": "Sale of other property contingency?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_104"
    ]
  },
  {
    "type": "text",
    "id": "salePropertyAddr",
    "placeholder": "123 Old House Ln, Dallas TX",
    "tag": "input",
    "stepId": "step5",
    "order": 114,
    "required": false,
    "checked": false,
    "label": "Property You Need to Sell",
    "labelId": "_native_step5_113",
    "question": "Sale of other property contingency?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "type": "date",
    "id": "saleContingencyDate",
    "tag": "input",
    "stepId": "step5",
    "order": 119,
    "required": false,
    "checked": false,
    "label": "Sale Contingency Deadline",
    "labelId": "_native_step5_117",
    "question": "Sale of other property contingency?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "type": "number",
    "id": "saleWaiverDays",
    "placeholder": "e.g. 3",
    "tag": "input",
    "stepId": "step5",
    "order": 122,
    "required": false,
    "checked": false,
    "label": "Waiver Days After Seller Notice",
    "labelId": "_native_step5_121",
    "question": "Sale of other property contingency?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "type": "number",
    "id": "saleAdditionalEarnest",
    "placeholder": "5000",
    "tag": "input",
    "stepId": "step5",
    "order": 125,
    "required": false,
    "checked": false,
    "label": "Additional Earnest Money if Waived ($)",
    "labelId": "_native_step5_124",
    "question": "Sale of other property contingency?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "type": "radio",
    "name": "backupOffer",
    "value": "yes",
    "tag": "input",
    "stepId": "step5",
    "order": 132,
    "required": false,
    "checked": false,
    "label": "Yes — backup offer Back-Up Contract Addendum included",
    "labelId": "_native_step5_131",
    "question": "Is this a backup offer?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_131"
    ]
  },
  {
    "type": "radio",
    "name": "backupOffer",
    "value": "no",
    "tag": "input",
    "stepId": "step5",
    "order": 138,
    "required": false,
    "checked": false,
    "label": "No — primary offer Standard offer",
    "labelId": "_native_step5_137",
    "question": "Is this a backup offer?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_137"
    ]
  },
  {
    "type": "date",
    "id": "bkupFirstContractDate",
    "tag": "input",
    "stepId": "step5",
    "order": 148,
    "required": false,
    "checked": false,
    "label": "First Contract Date",
    "labelId": "_native_step5_147",
    "question": "Is this a backup offer?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "type": "date",
    "id": "bkupTerminateDate",
    "tag": "input",
    "stepId": "step5",
    "order": 151,
    "required": false,
    "checked": false,
    "label": "Backup Termination Date",
    "labelId": "_native_step5_150",
    "question": "Is this a backup offer?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "type": "number",
    "id": "bkupAdditionalEarnest",
    "placeholder": "2500",
    "tag": "input",
    "stepId": "step5",
    "order": 155,
    "required": false,
    "checked": false,
    "label": "Additional Earnest Money ($)",
    "labelId": "_native_step5_154",
    "question": "Is this a backup offer?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "type": "number",
    "id": "bkupAdditionalOption",
    "placeholder": "100",
    "tag": "input",
    "stepId": "step5",
    "order": 158,
    "required": false,
    "checked": false,
    "label": "Additional Option Fee ($)",
    "labelId": "_native_step5_157",
    "question": "Is this a backup offer?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "type": "number",
    "id": "bkupAdditionalDays",
    "placeholder": "e.g. 3",
    "tag": "input",
    "stepId": "step5",
    "order": 161,
    "required": false,
    "checked": false,
    "label": "Days to Deliver Backup Funds",
    "labelId": "_native_step5_160",
    "question": "Is this a backup offer?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "type": "radio",
    "name": "nonRealtyItems",
    "value": "yes",
    "tag": "input",
    "stepId": "step5",
    "order": 168,
    "required": false,
    "checked": false,
    "label": "Yes — include personal property Non-Realty Items Addendum included",
    "labelId": "_native_step5_167",
    "question": "Include non-realty personal property?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_167"
    ]
  },
  {
    "type": "radio",
    "name": "nonRealtyItems",
    "value": "no",
    "tag": "input",
    "stepId": "step5",
    "order": 174,
    "required": false,
    "checked": false,
    "label": "No non-realty items No personal property addendum",
    "labelId": "_native_step5_173",
    "question": "Include non-realty personal property?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_173"
    ]
  },
  {
    "type": "number",
    "id": "nonRealtyAmount",
    "value": "",
    "placeholder": "Leave blank if no separate amount",
    "tag": "input",
    "stepId": "step5",
    "order": 183,
    "required": false,
    "checked": false,
    "label": "Additional Sum for Non-Realty Items ($)",
    "labelId": "_native_step5_182",
    "question": "Include non-realty personal property?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails",
      "_native_step5_180"
    ]
  },
  {
    "id": "nonRealtyDescription",
    "placeholder": "Example: Samsung stainless refrigerator located in kitchen; washer and dryer located in laundry room; patio furniture on back patio. Include model/serial numbers if known.",
    "tag": "textarea",
    "stepId": "step5",
    "order": 186,
    "required": false,
    "checked": false,
    "label": "Personal Property to Convey",
    "labelId": "_native_step5_185",
    "question": "Include non-realty personal property?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails",
      "_native_step5_180"
    ]
  },
  {
    "type": "radio",
    "name": "environmentalAssessment",
    "value": "yes",
    "tag": "input",
    "stepId": "step5",
    "order": 191,
    "required": false,
    "checked": false,
    "label": "Yes Include the environmental-assessment addendum",
    "labelId": "_native_step5_190",
    "question": "Do you need environmental review rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_190"
    ]
  },
  {
    "type": "radio",
    "name": "environmentalAssessment",
    "value": "no",
    "tag": "input",
    "stepId": "step5",
    "order": 197,
    "required": false,
    "checked": false,
    "label": "No",
    "labelId": "_native_step5_196",
    "question": "Do you need environmental review rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_196"
    ]
  },
  {
    "type": "checkbox",
    "name": "environmentalReviewTypes",
    "value": "environmental",
    "tag": "input",
    "stepId": "step5",
    "order": 206,
    "required": false,
    "checked": false,
    "label": "Environmental assessment",
    "labelId": "_native_step5_205",
    "question": "Which reviews should be included?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails",
      "environmentalReviewTypes",
      "_native_step5_205"
    ]
  },
  {
    "type": "checkbox",
    "name": "environmentalReviewTypes",
    "value": "species",
    "tag": "input",
    "stepId": "step5",
    "order": 208,
    "required": false,
    "checked": false,
    "label": "Threatened or endangered species",
    "labelId": "_native_step5_207",
    "question": "Which reviews should be included?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails",
      "environmentalReviewTypes",
      "_native_step5_207"
    ]
  },
  {
    "type": "checkbox",
    "name": "environmentalReviewTypes",
    "value": "wetlands",
    "tag": "input",
    "stepId": "step5",
    "order": 210,
    "required": false,
    "checked": false,
    "label": "Wetlands",
    "labelId": "_native_step5_209",
    "question": "Which reviews should be included?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails",
      "environmentalReviewTypes",
      "_native_step5_209"
    ]
  },
  {
    "id": "environmentalTerminationDays",
    "type": "text",
    "inputmode": "numeric",
    "maxlength": "3",
    "placeholder": "Enter the agreed number of days",
    "tag": "input",
    "stepId": "step5",
    "order": 213,
    "required": false,
    "checked": false,
    "label": "Termination period (days after the contract's effective date)",
    "labelId": "_native_step5_212",
    "question": "Do you need environmental review rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails"
    ]
  },
  {
    "type": "radio",
    "name": "mineralReservation",
    "value": "yes",
    "tag": "input",
    "stepId": "step5",
    "order": 218,
    "required": false,
    "checked": false,
    "label": "Yes Include the mineral-reservation addendum",
    "labelId": "_native_step5_217",
    "question": "Will the seller reserve mineral rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_217"
    ]
  },
  {
    "type": "radio",
    "name": "mineralReservation",
    "value": "no",
    "tag": "input",
    "stepId": "step5",
    "order": 224,
    "required": false,
    "checked": false,
    "label": "No",
    "labelId": "_native_step5_223",
    "question": "Will the seller reserve mineral rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_223"
    ]
  },
  {
    "id": "mineralReservationChoice",
    "tag": "select",
    "stepId": "step5",
    "order": 232,
    "required": false,
    "checked": false,
    "label": "What will the seller reserve?",
    "labelId": "_native_step5_231",
    "question": "Will the seller reserve mineral rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "all",
        "label": "All of the mineral estate the seller owns",
        "selected": false
      },
      {
        "value": "undivided_interest",
        "label": "An undivided percentage of the mineral estate the seller owns",
        "selected": false
      }
    ]
  },
  {
    "id": "mineralUndividedInterest",
    "type": "text",
    "inputmode": "decimal",
    "placeholder": "Enter the agreed percentage",
    "tag": "input",
    "stepId": "step5",
    "order": 238,
    "required": false,
    "checked": false,
    "label": "Percentage reserved (%)",
    "labelId": "_native_step5_237",
    "question": "Will the seller reserve mineral rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralInterestField"
    ]
  },
  {
    "id": "mineralSurfaceRights",
    "tag": "select",
    "stepId": "step5",
    "order": 241,
    "required": false,
    "checked": false,
    "label": "Will the seller waive surface rights for the reserved minerals?",
    "labelId": "_native_step5_240",
    "question": "Will the seller reserve mineral rights?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "waived",
        "label": "Yes, waive surface rights",
        "selected": false
      },
      {
        "value": "not_waived",
        "label": "No, retain surface rights",
        "selected": false
      }
    ]
  },
  {
    "type": "radio",
    "name": "hydrostaticTesting",
    "value": "yes",
    "tag": "input",
    "stepId": "step5",
    "order": 248,
    "required": false,
    "checked": false,
    "label": "Yes Include the hydrostatic-testing authorization",
    "labelId": "_native_step5_247",
    "question": "Are you requesting a hydrostatic plumbing test?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_247"
    ]
  },
  {
    "type": "radio",
    "name": "hydrostaticTesting",
    "value": "no",
    "tag": "input",
    "stepId": "step5",
    "order": 254,
    "required": false,
    "checked": false,
    "label": "No",
    "labelId": "_native_step5_253",
    "question": "Are you requesting a hydrostatic plumbing test?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_253"
    ]
  },
  {
    "id": "hydrostaticRiskAllocation",
    "tag": "select",
    "stepId": "step5",
    "order": 262,
    "required": false,
    "checked": false,
    "label": "Who is responsible for damage caused by the test?",
    "labelId": "_native_step5_261",
    "question": "Are you requesting a hydrostatic plumbing test?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "seller",
        "label": "Seller",
        "selected": false
      },
      {
        "value": "buyer",
        "label": "Buyer",
        "selected": false
      },
      {
        "value": "buyer_capped",
        "label": "Buyer up to a stated amount",
        "selected": false
      }
    ]
  },
  {
    "id": "hydrostaticBuyerLiabilityLimit",
    "type": "text",
    "inputmode": "decimal",
    "placeholder": "Enter the agreed amount",
    "tag": "input",
    "stepId": "step5",
    "order": 269,
    "required": false,
    "checked": false,
    "label": "Maximum buyer responsibility ($)",
    "labelId": "_native_step5_268",
    "question": "Are you requesting a hydrostatic plumbing test?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails",
      "hydrostaticLimitField"
    ]
  },
  {
    "type": "file",
    "id": "uploadedDisclosureDocs",
    "tag": "input",
    "stepId": "step5",
    "order": 277,
    "required": false,
    "checked": false,
    "label": "Upload PDF attachments",
    "labelId": "_native_step5_275",
    "question": "Optional uploaded disclosure documents",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "type": "checkbox",
    "id": "uploadedDisclosureAck",
    "tag": "input",
    "stepId": "step5",
    "order": 284,
    "required": false,
    "checked": false,
    "label": "I reviewed the uploaded PDFs, labels, and packet order. I have authority to include these documents with this offer, and I understand HomeOfferFlow appends them without creating or interpreting the seller-side form.",
    "labelId": "uploadedDisclosureAckRow",
    "question": "Optional uploaded disclosure documents",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273",
      "uploadedDisclosureAckRow"
    ]
  },
  {
    "type": "radio",
    "name": "titlePayer",
    "value": "seller",
    "tag": "input",
    "stepId": "step6",
    "order": 21,
    "required": false,
    "checked": false,
    "label": "Seller pays Common Texas resale default; still negotiable by the parties",
    "labelId": "_native_step6_20",
    "question": "§6A — Who pays for Title Insurance?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_20"
    ]
  },
  {
    "type": "radio",
    "name": "titlePayer",
    "value": "buyer",
    "tag": "input",
    "stepId": "step6",
    "order": 27,
    "required": false,
    "checked": false,
    "label": "Buyer pays Buyer agrees to take this cost; verify the cash-to-close impact",
    "labelId": "_native_step6_26",
    "question": "§6A — Who pays for Title Insurance?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_26"
    ]
  },
  {
    "type": "radio",
    "name": "titleAmendment",
    "value": "i",
    "tag": "input",
    "stepId": "step6",
    "order": 38,
    "required": false,
    "checked": false,
    "label": "(i) Will NOT be amended No title policy amendment cost is added",
    "labelId": "_native_step6_37",
    "question": "§6A(8) — Title policy amendment?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_37"
    ]
  },
  {
    "type": "radio",
    "name": "titleAmendment",
    "value": "ii_buyer",
    "tag": "input",
    "stepId": "step6",
    "order": 44,
    "required": false,
    "checked": false,
    "label": "(ii) Amended — Buyer pays cost Commonly used when buyers choose to reduce seller expenses",
    "labelId": "_native_step6_43",
    "question": "§6A(8) — Title policy amendment?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_43"
    ]
  },
  {
    "type": "radio",
    "name": "titleAmendment",
    "value": "ii_seller",
    "tag": "input",
    "stepId": "step6",
    "order": 50,
    "required": false,
    "checked": false,
    "label": "(ii) Amended — Seller pays cost Requests seller to pay the amendment cost",
    "labelId": "_native_step6_49",
    "question": "§6A(8) — Title policy amendment?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_49"
    ]
  },
  {
    "type": "radio",
    "name": "survey",
    "value": "sellerExisting",
    "tag": "input",
    "stepId": "step6",
    "order": 61,
    "required": false,
    "checked": false,
    "label": "Seller provides existing survey With T-47.1 Declaration if applicable",
    "labelId": "_native_step6_60",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_60"
    ]
  },
  {
    "type": "radio",
    "name": "survey",
    "value": "buyerNew",
    "tag": "input",
    "stepId": "step6",
    "order": 67,
    "required": false,
    "checked": false,
    "label": "Buyer orders new survey Often several hundred dollars; confirm local/title-company cost",
    "labelId": "_native_step6_66",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_66"
    ]
  },
  {
    "type": "radio",
    "name": "survey",
    "value": "noSurvey",
    "tag": "input",
    "stepId": "step6",
    "order": 73,
    "required": false,
    "checked": false,
    "label": "No survey required Use only when appropriate for the transaction",
    "labelId": "_native_step6_72",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_72"
    ]
  },
  {
    "type": "number",
    "id": "surveyDays",
    "placeholder": "7",
    "tag": "input",
    "stepId": "step6",
    "order": 85,
    "required": false,
    "checked": false,
    "label": "Days for seller to provide existing survey",
    "labelId": "_native_step6_81",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ]
  },
  {
    "id": "surveyIfRejectedPaidBy",
    "tag": "select",
    "stepId": "step6",
    "order": 92,
    "required": false,
    "checked": false,
    "label": "If existing survey rejected, who pays?",
    "labelId": "_native_step6_88",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "seller",
        "label": "Seller",
        "selected": false
      },
      {
        "value": "buyer",
        "label": "Buyer",
        "selected": false
      }
    ]
  },
  {
    "type": "text",
    "id": "intendedUse",
    "placeholder": "Leave blank if standard residential",
    "tag": "input",
    "stepId": "step6",
    "order": 102,
    "required": false,
    "checked": false,
    "label": "§6D — Intended Use (optional)",
    "labelId": "_native_step6_98",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "mudDistrict",
    "tag": "select",
    "stepId": "step6",
    "order": 109,
    "required": false,
    "checked": false,
    "label": "MUD / PID Assessment District?",
    "labelId": "_native_step6_105",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "yes",
        "label": "Yes — property is in a MUD or PID",
        "selected": false
      },
      {
        "value": "no",
        "label": "No special assessment district",
        "selected": false
      },
      {
        "value": "unknown",
        "label": "I'm not sure — confirm with the listing side",
        "selected": false
      }
    ]
  },
  {
    "type": "radio",
    "name": "leadBuiltBefore1978",
    "value": "no",
    "tag": "input",
    "stepId": "step6",
    "order": 122,
    "required": false,
    "checked": false,
    "label": "No / built 1978 or later No lead-based paint addendum should be needed",
    "labelId": "_native_step6_121",
    "question": "Was the home built before 1978?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_121"
    ]
  },
  {
    "type": "radio",
    "name": "leadBuiltBefore1978",
    "value": "yes",
    "tag": "input",
    "stepId": "step6",
    "order": 128,
    "required": false,
    "checked": false,
    "label": "Yes — built before 1978 TREC Form 56-0 will be included",
    "labelId": "_native_step6_127",
    "question": "Was the home built before 1978?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_127"
    ]
  },
  {
    "type": "radio",
    "name": "leadBuiltBefore1978",
    "value": "unknown",
    "tag": "input",
    "stepId": "step6",
    "order": 134,
    "required": false,
    "checked": false,
    "label": "I’m not sure We’ll include TREC Form 56-0",
    "labelId": "_native_step6_133",
    "question": "Was the home built before 1978?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_133"
    ]
  },
  {
    "type": "file",
    "id": "leadDisclosureUpload",
    "tag": "input",
    "stepId": "step6",
    "order": 145,
    "required": false,
    "checked": false,
    "label": "Attach a completed TREC Form 56-0 (optional)",
    "labelId": "_native_step6_144",
    "question": "Was the home built before 1978?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox",
      "leadDisclosureUploadPanel"
    ]
  },
  {
    "type": "radio",
    "name": "sellerDisclosure",
    "value": "received",
    "tag": "input",
    "stepId": "step6",
    "order": 156,
    "required": false,
    "checked": false,
    "label": "Yes — I have received it",
    "labelId": "_native_step6_155",
    "question": "Have you received the Seller's Disclosure Notice?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_155"
    ]
  },
  {
    "type": "radio",
    "name": "sellerDisclosure",
    "value": "notReceived",
    "tag": "input",
    "stepId": "step6",
    "order": 161,
    "required": false,
    "checked": false,
    "label": "No — I have not received it yet",
    "labelId": "_native_step6_160",
    "question": "Have you received the Seller's Disclosure Notice?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_160"
    ]
  },
  {
    "type": "radio",
    "name": "sellerDisclosure",
    "value": "exempt",
    "tag": "input",
    "stepId": "step6",
    "order": 166,
    "required": false,
    "checked": false,
    "label": "Seller is exempt Estate sale, foreclosure, new construction, etc.",
    "labelId": "_native_step6_165",
    "question": "Have you received the Seller's Disclosure Notice?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_165"
    ]
  },
  {
    "type": "number",
    "id": "disclosureDays",
    "placeholder": "e.g. 3",
    "tag": "input",
    "stepId": "step6",
    "order": 174,
    "required": false,
    "checked": false,
    "label": "Days for Seller to provide Disclosure",
    "labelId": "_native_step6_173",
    "question": "Have you received the Seller's Disclosure Notice?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "discDaysField"
    ]
  },
  {
    "id": "sellerWaterDisclosure",
    "tag": "select",
    "stepId": "step6",
    "order": 177,
    "required": false,
    "checked": false,
    "label": "§7I — Seller’s Water Disclosure",
    "labelId": "_native_step6_176",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ],
    "options": [
      {
        "value": "notReceived",
        "label": "Buyer has not received it",
        "selected": false
      },
      {
        "value": "received",
        "label": "Buyer has received it",
        "selected": false
      },
      {
        "value": "exempt",
        "label": "Seller is not required to provide it",
        "selected": false
      }
    ]
  },
  {
    "id": "waterDisclosureDays",
    "type": "number",
    "min": "1",
    "max": "999",
    "step": "1",
    "value": "3",
    "tag": "input",
    "stepId": "step6",
    "order": 184,
    "required": false,
    "checked": false,
    "label": "Days for seller to provide the water disclosure",
    "labelId": "_native_step6_183",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "waterDisclosureDaysField"
    ]
  },
  {
    "id": "sellerWaterProvider",
    "type": "text",
    "maxlength": "60",
    "placeholder": "Example: City of Sherman",
    "tag": "input",
    "stepId": "step6",
    "order": 187,
    "required": false,
    "checked": false,
    "label": "City, district, or water supplier",
    "labelId": "_native_step6_186",
    "question": "§6C — Survey?",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "sellerWaterProviderField"
    ]
  },
  {
    "type": "radio",
    "name": "asIs",
    "value": "yes",
    "tag": "input",
    "stepId": "step6",
    "order": 198,
    "required": false,
    "checked": false,
    "label": "As Is You can still inspect during the option period and later propose repairs or credits by amendment",
    "labelId": "_native_step6_197",
    "question": "Property condition election",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_197"
    ]
  },
  {
    "type": "radio",
    "name": "asIs",
    "value": "repairs",
    "tag": "input",
    "stepId": "step6",
    "order": 204,
    "required": false,
    "checked": false,
    "label": "As Is — with specific repairs required",
    "labelId": "_native_step6_203",
    "question": "Property condition election",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_203"
    ]
  },
  {
    "id": "repairsText",
    "placeholder": "List the agreed repair or treatment details",
    "tag": "textarea",
    "stepId": "step6",
    "order": 211,
    "required": false,
    "checked": false,
    "label": "Specific Repairs or Treatments Required",
    "labelId": "_native_step6_210",
    "question": "Property condition election",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "repairsField"
    ]
  },
  {
    "type": "date",
    "id": "closingDate",
    "tag": "input",
    "stepId": "step7",
    "order": 23,
    "required": false,
    "checked": false,
    "label": "Target Closing Date",
    "labelId": "_native_step7_18",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "possession",
    "tag": "select",
    "stepId": "step7",
    "order": 30,
    "required": false,
    "checked": false,
    "label": "Possession",
    "labelId": "_native_step7_26",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ],
    "options": [
      {
        "value": "",
        "label": "Select...",
        "selected": false
      },
      {
        "value": "closing",
        "label": "Upon closing and funding",
        "selected": false
      },
      {
        "value": "funding",
        "label": "Upon closing and funding",
        "selected": false
      },
      {
        "value": "sellerTemporaryLease",
        "label": "Seller remains temporarily after closing",
        "selected": false
      },
      {
        "value": "buyerTemporaryLease",
        "label": "Buyer occupies temporarily before closing",
        "selected": false
      }
    ]
  },
  {
    "id": "seller1Name",
    "type": "text",
    "autocomplete": "name",
    "tag": "input",
    "stepId": "step7",
    "order": 40,
    "required": false,
    "checked": false,
    "label": "Seller 1 full name",
    "labelId": "_native_step7_39",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "seller1Email",
    "type": "email",
    "autocomplete": "email",
    "tag": "input",
    "stepId": "step7",
    "order": 43,
    "required": false,
    "checked": false,
    "label": "Seller 1 email",
    "labelId": "_native_step7_42",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "seller2Name",
    "type": "text",
    "tag": "input",
    "stepId": "step7",
    "order": 46,
    "required": false,
    "checked": false,
    "label": "Seller 2 full name (if applicable)",
    "labelId": "_native_step7_45",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "seller2Email",
    "type": "email",
    "tag": "input",
    "stepId": "step7",
    "order": 49,
    "required": false,
    "checked": false,
    "label": "Seller 2 email (if applicable)",
    "labelId": "_native_step7_48",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "sellerMailAddr",
    "type": "text",
    "placeholder": "For lease notices",
    "tag": "input",
    "stepId": "step7",
    "order": 56,
    "required": false,
    "checked": false,
    "label": "Seller / tenant mailing address",
    "labelId": "_native_step7_55",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerPhone",
    "type": "tel",
    "placeholder": "For lease notices",
    "tag": "input",
    "stepId": "step7",
    "order": 59,
    "required": false,
    "checked": false,
    "label": "Seller / tenant phone",
    "labelId": "_native_step7_58",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseTerminationDate",
    "type": "date",
    "tag": "input",
    "stepId": "step7",
    "order": 62,
    "required": false,
    "checked": false,
    "label": "Lease termination date",
    "labelId": "_native_step7_61",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseRentPerDay",
    "inputmode": "decimal",
    "placeholder": "e.g. 125",
    "tag": "input",
    "stepId": "step7",
    "order": 65,
    "required": false,
    "checked": false,
    "label": "Daily rent",
    "labelId": "_native_step7_64",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseDeposit",
    "inputmode": "decimal",
    "placeholder": "e.g. 1000",
    "tag": "input",
    "stepId": "step7",
    "order": 68,
    "required": false,
    "checked": false,
    "label": "Security deposit",
    "labelId": "_native_step7_67",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseUtilitiesPaidByBuyer",
    "type": "text",
    "placeholder": "e.g. Water and trash",
    "tag": "input",
    "stepId": "step7",
    "order": 71,
    "required": false,
    "checked": false,
    "label": "Utilities buyer / landlord will pay",
    "labelId": "_native_step7_70",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeasePetsAllowed",
    "type": "text",
    "placeholder": "e.g. One dog under 40 pounds",
    "tag": "input",
    "stepId": "step7",
    "order": 74,
    "required": false,
    "checked": false,
    "label": "Permitted pets",
    "labelId": "_native_step7_73",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseHoldoverPerDay",
    "inputmode": "decimal",
    "placeholder": "e.g. 300",
    "tag": "input",
    "stepId": "step7",
    "order": 77,
    "required": false,
    "checked": false,
    "label": "Holdover charge per day",
    "labelId": "_native_step7_76",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseSpecialProvisions",
    "placeholder": "Enter only terms agreed by the parties.",
    "tag": "textarea",
    "stepId": "step7",
    "order": 80,
    "required": false,
    "checked": false,
    "label": "Lease special provisions",
    "labelId": "_native_step7_79",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields"
    ]
  },
  {
    "id": "buyerTemporaryLeaseStartDate",
    "type": "date",
    "tag": "input",
    "stepId": "step7",
    "order": 87,
    "required": false,
    "checked": false,
    "label": "Lease start date",
    "labelId": "_native_step7_86",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseRentPerDay",
    "inputmode": "decimal",
    "placeholder": "e.g. 125",
    "tag": "input",
    "stepId": "step7",
    "order": 90,
    "required": false,
    "checked": false,
    "label": "Daily rent",
    "labelId": "_native_step7_89",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseTotalRent",
    "inputmode": "decimal",
    "placeholder": "e.g. 1750",
    "tag": "input",
    "stepId": "step7",
    "order": 93,
    "required": false,
    "checked": false,
    "label": "Total rent",
    "labelId": "_native_step7_92",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseDeposit",
    "inputmode": "decimal",
    "placeholder": "e.g. 1000",
    "tag": "input",
    "stepId": "step7",
    "order": 96,
    "required": false,
    "checked": false,
    "label": "Security deposit",
    "labelId": "_native_step7_95",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseUtilitiesPaidBySeller",
    "type": "text",
    "placeholder": "e.g. Water and trash",
    "tag": "input",
    "stepId": "step7",
    "order": 99,
    "required": false,
    "checked": false,
    "label": "Utilities seller / landlord will pay",
    "labelId": "_native_step7_98",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeasePetsAllowed",
    "type": "text",
    "placeholder": "e.g. One dog under 40 pounds",
    "tag": "input",
    "stepId": "step7",
    "order": 102,
    "required": false,
    "checked": false,
    "label": "Permitted pets",
    "labelId": "_native_step7_101",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseHoldoverPerDay",
    "inputmode": "decimal",
    "placeholder": "e.g. 300",
    "tag": "input",
    "stepId": "step7",
    "order": 105,
    "required": false,
    "checked": false,
    "label": "Holdover charge per day",
    "labelId": "_native_step7_104",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseSpecialProvisions",
    "placeholder": "Enter only terms agreed by the parties.",
    "tag": "textarea",
    "stepId": "step7",
    "order": 108,
    "required": false,
    "checked": false,
    "label": "Lease special provisions",
    "labelId": "_native_step7_107",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields"
    ]
  },
  {
    "type": "text",
    "id": "titleCompany",
    "placeholder": "e.g. Alamo Title Company",
    "tag": "input",
    "stepId": "step7",
    "order": 115,
    "required": false,
    "checked": false,
    "label": "Title Company (optional)",
    "labelId": "_native_step7_111",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "type": "radio",
    "name": "hasBuyerAgent",
    "value": "no",
    "tag": "input",
    "stepId": "step7",
    "order": 122,
    "required": false,
    "checked": false,
    "label": "No — I'm preparing this myself Continue with the guided offer builder",
    "labelId": "_native_step7_121",
    "question": "Are you already working with a buyer's agent on this offer?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion",
      "_native_step7_121"
    ]
  },
  {
    "type": "radio",
    "name": "hasBuyerAgent",
    "value": "yes",
    "tag": "input",
    "stepId": "step7",
    "order": 128,
    "required": false,
    "checked": false,
    "label": "Yes — I already have an agent You can still use HomeOfferFlow to organize a clear offer",
    "labelId": "_native_step7_127",
    "question": "Are you already working with a buyer's agent on this offer?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion",
      "_native_step7_127"
    ]
  },
  {
    "type": "text",
    "id": "agentName",
    "placeholder": "Jane Doe",
    "tag": "input",
    "stepId": "step7",
    "order": 142,
    "required": false,
    "checked": false,
    "label": "Agent Name",
    "labelId": "_native_step7_141",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "type": "text",
    "id": "agentLicense",
    "placeholder": "License #",
    "tag": "input",
    "stepId": "step7",
    "order": 145,
    "required": false,
    "checked": false,
    "label": "TX License No.",
    "labelId": "_native_step7_144",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "type": "email",
    "id": "agentEmail",
    "placeholder": "agent@example.com",
    "tag": "input",
    "stepId": "step7",
    "order": 149,
    "required": false,
    "checked": false,
    "label": "Agent Email",
    "labelId": "_native_step7_148",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "type": "tel",
    "id": "agentPhone",
    "placeholder": "(214) 555-0000",
    "tag": "input",
    "stepId": "step7",
    "order": 152,
    "required": false,
    "checked": false,
    "label": "Agent Phone",
    "labelId": "_native_step7_151",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "type": "text",
    "id": "agentBrokerage",
    "placeholder": "Brokerage or team name",
    "tag": "input",
    "stepId": "step7",
    "order": 157,
    "required": false,
    "checked": false,
    "label": "Brokerage / Team Name (if applicable)",
    "labelId": "_native_step7_155",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "type": "text",
    "id": "agentBrokerLicense",
    "placeholder": "Brokerage license #",
    "tag": "input",
    "stepId": "step7",
    "order": 161,
    "required": false,
    "checked": false,
    "label": "Brokerage License No. (if applicable)",
    "labelId": "_native_step7_159",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "buyerBrokerCompType",
    "tag": "select",
    "stepId": "step7",
    "order": 164,
    "required": false,
    "checked": false,
    "label": "§12B(2) — Buyer pays toward seller’s broker",
    "labelId": "_native_step7_163",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ],
    "options": [
      {
        "value": "none",
        "label": "No buyer contribution",
        "selected": false
      },
      {
        "value": "amount",
        "label": "Dollar amount",
        "selected": false
      },
      {
        "value": "percent",
        "label": "Percentage of sales price",
        "selected": false
      }
    ]
  },
  {
    "id": "buyerBrokerCompAmount",
    "type": "number",
    "min": "0.01",
    "step": "0.01",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step7",
    "order": 171,
    "required": false,
    "checked": false,
    "label": "Buyer contribution ($)",
    "labelId": "_native_step7_170",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompAmountField"
    ]
  },
  {
    "id": "buyerBrokerCompPercent",
    "type": "number",
    "min": "0.0001",
    "max": "100",
    "step": "0.0001",
    "inputmode": "decimal",
    "tag": "input",
    "stepId": "step7",
    "order": 174,
    "required": false,
    "checked": false,
    "label": "Buyer contribution (%)",
    "labelId": "_native_step7_173",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompPercentField"
    ]
  },
  {
    "type": "radio",
    "name": "wantsConcessions",
    "value": "no",
    "tag": "input",
    "stepId": "step7",
    "order": 188,
    "required": false,
    "checked": false,
    "label": "No — not requesting concessions Stronger offer",
    "labelId": "_native_step7_187",
    "question": "Are you requesting seller concessions?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_187"
    ]
  },
  {
    "type": "radio",
    "name": "wantsConcessions",
    "value": "yes",
    "tag": "input",
    "stepId": "step7",
    "order": 194,
    "required": false,
    "checked": false,
    "label": "Yes — requesting seller concessions",
    "labelId": "_native_step7_193",
    "question": "Are you requesting seller concessions?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_193"
    ]
  },
  {
    "type": "number",
    "id": "concessionAmount",
    "placeholder": "8000",
    "tag": "input",
    "stepId": "step7",
    "order": 201,
    "required": false,
    "checked": false,
    "label": "Concession Amount ($)",
    "labelId": "_native_step7_200",
    "question": "Are you requesting seller concessions?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "concessionsField"
    ]
  },
  {
    "type": "radio",
    "name": "homeWarranty",
    "value": "no",
    "tag": "input",
    "stepId": "step7",
    "order": 214,
    "required": false,
    "checked": false,
    "label": "No home warranty request",
    "labelId": "_native_step7_213",
    "question": "Would you like to request a seller-paid home warranty?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_213"
    ]
  },
  {
    "type": "radio",
    "name": "homeWarranty",
    "value": "yes",
    "tag": "input",
    "stepId": "step7",
    "order": 219,
    "required": false,
    "checked": false,
    "label": "Yes — ask seller to pay Fills Section 7H",
    "labelId": "_native_step7_218",
    "question": "Would you like to request a seller-paid home warranty?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_218"
    ]
  },
  {
    "type": "number",
    "id": "homeWarrantyAmount",
    "placeholder": "650",
    "tag": "input",
    "stepId": "step7",
    "order": 227,
    "required": false,
    "checked": false,
    "label": "Home Warranty Amount ($)",
    "labelId": "_native_step7_226",
    "question": "Would you like to request a seller-paid home warranty?",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homeWarrantyField"
    ]
  },
  {
    "id": "nowWhatPartnerSearch",
    "type": "search",
    "placeholder": "Search provider or market",
    "tag": "input",
    "stepId": "stepSuccess",
    "order": 35,
    "required": false,
    "checked": false,
    "label": "Target Closing Date",
    "labelId": "_native_step7_18",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney",
      "nowWhatPartnerFilters"
    ]
  },
  {
    "id": "nowWhatPartnerCategory",
    "tag": "select",
    "stepId": "stepSuccess",
    "order": 36,
    "required": false,
    "checked": false,
    "label": "Target Closing Date",
    "labelId": "_native_step7_18",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney",
      "nowWhatPartnerFilters"
    ],
    "options": [
      {
        "value": "",
        "label": "All categories",
        "selected": false
      }
    ]
  },
  {
    "type": "checkbox",
    "id": "oneTimePacketAck",
    "tag": "input",
    "stepId": "step9",
    "order": 45,
    "required": false,
    "checked": false,
    "label": "I understand this purchase creates a one-time generated offer packet. I am responsible for reviewing any later changes, counteroffers, amendments, or signature requests before signing.",
    "labelId": "_native_step9_46",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "oneTimePacketAckRow"
    ]
  },
  {
    "type": "email",
    "id": "paymentEmail",
    "name": "paymentEmail",
    "inputmode": "email",
    "autocomplete": "email",
    "placeholder": "you@example.com",
    "tag": "input",
    "stepId": "step9",
    "order": 50,
    "required": true,
    "checked": false,
    "label": "Email Address (receipt + download)",
    "labelId": "_native_step9_49",
    "question": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "_native_step9_47"
    ]
  }
]);
export const WEB_OFFER_ELEMENTS = Object.freeze([
  {
    "id": "step0",
    "stepId": "step0",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "paymentCheckoutMissingDraftNotice",
    "stepId": "step0",
    "order": 1,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": true,
    "text": "Checkout was cancelled. We couldn’t recover your offer in this browser. If you started it on another device or browser, return there to look for your saved offer. You can also start here.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_7",
    "stepId": "step0",
    "order": 7,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Plain English",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_8",
    "stepId": "step0",
    "order": 8,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "_native_step0_7"
    ]
  },
  {
    "id": "_native_step0_9",
    "stepId": "step0",
    "order": 9,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Review before payment",
    "caption": "✓ Plain English",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_10",
    "stepId": "step0",
    "order": 10,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "_native_step0_9"
    ]
  },
  {
    "id": "_native_step0_11",
    "stepId": "step0",
    "order": 11,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Texas-focused",
    "caption": "✓ Review before payment",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_12",
    "stepId": "step0",
    "order": 12,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "_native_step0_11"
    ]
  },
  {
    "id": "_native_step0_13",
    "stepId": "step0",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "One quick acknowledgement",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_14",
    "stepId": "step0",
    "order": 14,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "You can start without payment. Before we ask about the property, please confirm that you understand HomeOfferFlow’s role and agree to the terms below.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_15",
    "stepId": "step0",
    "order": 15,
    "kind": "notice",
    "title": "Not legal advice.",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "⚠️ Not legal advice. HomeOfferFlow is a form-completion tool only. You are responsible for verifying all information. Consider having a licensed agent or attorney review before submitting.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_16",
    "stepId": "step0",
    "order": 16,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Not legal advice.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "_native_step0_15"
    ]
  },
  {
    "id": "_native_step0_17",
    "stepId": "step0",
    "order": 17,
    "kind": "notice",
    "title": "What happens next:",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "📋 What happens next: We’ll use your answers to prepare the current TREC One to Four Family Residential Contract (Resale) No. 20-19 (effective July 1, 2026). Your information is used to prepare the offer, you can review the full summary before checkout, and starting this interview does not create a charge.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "_native_step0_18",
    "stepId": "step0",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "What happens next:",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "_native_step0_17"
    ]
  },
  {
    "id": "termsCheckRow",
    "stepId": "step0",
    "order": 19,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0"
    ]
  },
  {
    "id": "termsAccepted",
    "stepId": "step0",
    "order": 20,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "termsCheckRow"
    ]
  },
  {
    "id": "_native_step0_21",
    "stepId": "step0",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "I understand that HomeOfferFlow is form-completion software—not a law firm, attorney, real estate brokerage, or buyer representation service. I agree to the Terms of Service , Privacy Policy , Disclaimer , and Electronic Communications and E-Sign Consent . I consent to electronic communications and records and will verify the information before submitting, signing, or relying on an offer document.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step0",
      "termsCheckRow"
    ]
  },
  {
    "id": "step05",
    "stepId": "step05",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step05_6",
    "stepId": "step05",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Seen it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_7",
    "stepId": "step05",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_6"
    ]
  },
  {
    "id": "_native_step05_8",
    "stepId": "step05",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Viewing guidance",
    "caption": "✓ Seen it",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_9",
    "stepId": "step05",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_8"
    ]
  },
  {
    "id": "_native_step05_10",
    "stepId": "step05",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ No pressure",
    "caption": "✓ Viewing guidance",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_11",
    "stepId": "step05",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_10"
    ]
  },
  {
    "id": "_native_step05_12",
    "stepId": "step05",
    "order": 12,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Have you seen the property?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_13",
    "stepId": "step05",
    "order": 13,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Before writing an offer, it is important that you know what you are offering on.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_15",
    "stepId": "step05",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — I've seen it Ready to write my offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_19",
    "stepId": "step05",
    "order": 19,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — I've seen it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_15"
    ]
  },
  {
    "id": "_native_step05_20",
    "stepId": "step05",
    "order": 20,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Ready to write my offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_15"
    ]
  },
  {
    "id": "_native_step05_21",
    "stepId": "step05",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No — I'll arrange a viewing before continuing See practical guidance below",
    "caption": "Yes — I've seen it Ready to write my offer",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_25",
    "stepId": "step05",
    "order": 25,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No — I'll arrange a viewing before continuing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_21"
    ]
  },
  {
    "id": "_native_step05_26",
    "stepId": "step05",
    "order": 26,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "See practical guidance below",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "_native_step05_21"
    ]
  },
  {
    "id": "showingHelper",
    "stepId": "step05",
    "order": 27,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05"
    ]
  },
  {
    "id": "_native_step05_28",
    "stepId": "step05",
    "order": 28,
    "kind": "helper",
    "title": "💡 How to Schedule a Showing as an Unrepresented Buyer",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 How to Schedule a Showing as an Unrepresented Buyer Contact the listing agent directly using the phone number or email on the listing. Let them know you are an unrepresented buyer interested in viewing the property. Important: The listing agent represents the seller — not you. They must be honest, but their duty is to the seller. You are under no obligation to use them as your agent. No obligation to use listing agent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "showingHelper"
    ]
  },
  {
    "id": "_native_step05_29",
    "stepId": "step05",
    "order": 29,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 How to Schedule a Showing as an Unrepresented Buyer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "showingHelper",
      "_native_step05_28"
    ]
  },
  {
    "id": "_native_step05_32",
    "stepId": "step05",
    "order": 32,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Important:",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "showingHelper",
      "_native_step05_28"
    ]
  },
  {
    "id": "_native_step05_34",
    "stepId": "step05",
    "order": 34,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "No obligation to use listing agent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step05",
      "showingHelper",
      "_native_step05_28"
    ]
  },
  {
    "id": "step06",
    "stepId": "step06",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step06_6",
    "stepId": "step06",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Buyer control",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_7",
    "stepId": "step06",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_6"
    ]
  },
  {
    "id": "_native_step06_8",
    "stepId": "step06",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Right path",
    "caption": "✓ Buyer control",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_9",
    "stepId": "step06",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_8"
    ]
  },
  {
    "id": "_native_step06_11",
    "stepId": "step06",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "How are you planning to write this offer?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_12",
    "stepId": "step06",
    "order": 12,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "This helps us guide you to the right path before you spend time filling out the full offer.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_13",
    "stepId": "step06",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Are you thinking of using a buyer’s agent for this offer?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_15",
    "stepId": "step06",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — I’m thinking of using or already have a buyer’s agent See why many buyers still start with HomeOfferFlow",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_19",
    "stepId": "step06",
    "order": 19,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — I’m thinking of using or already have a buyer’s agent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_15"
    ]
  },
  {
    "id": "_native_step06_20",
    "stepId": "step06",
    "order": 20,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "See why many buyers still start with HomeOfferFlow",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_15"
    ]
  },
  {
    "id": "_native_step06_21",
    "stepId": "step06",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No — I want to build the offer myself with HomeOfferFlow Continue with the guided offer builder",
    "caption": "Yes — I’m thinking of using or already have a buyer’s agent See why many buyers still start with HomeOfferFlow",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_25",
    "stepId": "step06",
    "order": 25,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No — I want to build the offer myself with HomeOfferFlow",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_21"
    ]
  },
  {
    "id": "_native_step06_26",
    "stepId": "step06",
    "order": 26,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Continue with the guided offer builder",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_21"
    ]
  },
  {
    "id": "agentPathNotice",
    "stepId": "step06",
    "order": 27,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_28",
    "stepId": "step06",
    "order": 28,
    "kind": "notice",
    "title": "Why this matters:",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "⚡ Why this matters: HomeOfferFlow helps you organize the offer terms, generate the TREC contract and key addenda, and avoid common blank/checkbox mistakes before anything is submitted.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06"
    ]
  },
  {
    "id": "_native_step06_29",
    "stepId": "step06",
    "order": 29,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Why this matters:",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step06",
      "_native_step06_28"
    ]
  },
  {
    "id": "step1",
    "stepId": "step1",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step1_6",
    "stepId": "step1",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Legal names",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1"
    ]
  },
  {
    "id": "_native_step1_7",
    "stepId": "step1",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_6"
    ]
  },
  {
    "id": "_native_step1_8",
    "stepId": "step1",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Contact info",
    "caption": "✓ Legal names",
    "ancestors": [
      "wizardOverlay",
      "step1"
    ]
  },
  {
    "id": "_native_step1_9",
    "stepId": "step1",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_8"
    ]
  },
  {
    "id": "_native_step1_10",
    "stepId": "step1",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Editable later",
    "caption": "✓ Contact info",
    "ancestors": [
      "wizardOverlay",
      "step1"
    ]
  },
  {
    "id": "_native_step1_11",
    "stepId": "step1",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_10"
    ]
  },
  {
    "id": "partiesStepTitle",
    "stepId": "step1",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Who is making this purchase?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1"
    ]
  },
  {
    "id": "partiesStepDesc",
    "stepId": "step1",
    "order": 14,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Enter full legal names exactly as they should appear on the contract. We'll also collect your contact info for the Notices section.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1"
    ]
  },
  {
    "id": "_native_step1_15",
    "stepId": "step1",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1"
    ]
  },
  {
    "id": "buyer1FirstLabel",
    "stepId": "step1",
    "order": 19,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer 1 First Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "h-b1f",
    "stepId": "step1",
    "order": 21,
    "kind": "helper",
    "title": "💡 Legal Name Required",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Legal Name Required Use your full legal first name as it appears on your government-issued ID.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "_native_step1_22",
    "stepId": "step1",
    "order": 22,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Legal Name Required",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "h-b1f"
    ]
  },
  {
    "id": "buyer1First",
    "stepId": "step1",
    "order": 23,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "buyer1LastLabel",
    "stepId": "step1",
    "order": 26,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer 1 Last Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "buyer1Last",
    "stepId": "step1",
    "order": 27,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "buyer2Label",
    "stepId": "step1",
    "order": 30,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Second Buyer (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "h-b2",
    "stepId": "step1",
    "order": 32,
    "kind": "helper",
    "title": "💡 Co-Buyer / Spouse",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Co-Buyer / Spouse If purchasing with a spouse, partner, or co-investor, enter their full legal name here. Leave blank if purchasing alone.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "_native_step1_33",
    "stepId": "step1",
    "order": 33,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Co-Buyer / Spouse",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "h-b2"
    ]
  },
  {
    "id": "buyer2",
    "stepId": "step1",
    "order": 34,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "buyer2EmailField",
    "stepId": "step1",
    "order": 35,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "_native_step1_37",
    "stepId": "step1",
    "order": 37,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Co-Buyer Email",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "buyer2EmailField"
    ]
  },
  {
    "id": "h-b2email",
    "stepId": "step1",
    "order": 39,
    "kind": "helper",
    "title": "💡 Co-Buyer Signing Link",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Co-Buyer Signing Link Both buyers receive their own signing links at the same time and can sign independently.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "buyer2EmailField"
    ]
  },
  {
    "id": "_native_step1_40",
    "stepId": "step1",
    "order": 40,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Co-Buyer Signing Link",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "buyer2EmailField",
      "h-b2email"
    ]
  },
  {
    "id": "buyer2Email",
    "stepId": "step1",
    "order": 41,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "buyer2EmailField"
    ]
  },
  {
    "id": "_native_step1_44",
    "stepId": "step1",
    "order": 44,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller Name(s)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "h-sel",
    "stepId": "step1",
    "order": 46,
    "kind": "helper",
    "title": "💡 Where to Find the Seller's Name",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Where to Find the Seller's Name Check the MLS listing, county appraisal district tax records, or ask the listing agent.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "_native_step1_47",
    "stepId": "step1",
    "order": 47,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Where to Find the Seller's Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "h-sel"
    ]
  },
  {
    "id": "seller1",
    "stepId": "step1",
    "order": 48,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "contactInfoTitle",
    "stepId": "step1",
    "order": 50,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§21 — Your Contact Info",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "_native_step1_51",
    "stepId": "step1",
    "order": 51,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 This information goes in Section 21 so the seller and their agent know where to send official notices. Use your current mailing address.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "_native_step1_52",
    "stepId": "step1",
    "order": 52,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15"
    ]
  },
  {
    "id": "_native_step1_54",
    "stepId": "step1",
    "order": 54,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer Current Mailing Street Address",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "id": "buyerMailAddr",
    "stepId": "step1",
    "order": 55,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Buyer Current Mailing Street Address",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "id": "_native_step1_58",
    "stepId": "step1",
    "order": 58,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer Phone",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "id": "buyerPhone",
    "stepId": "step1",
    "order": 59,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Buyer Phone",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "id": "_native_step1_61",
    "stepId": "step1",
    "order": 61,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer Email",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "id": "buyerEmail",
    "stepId": "step1",
    "order": 62,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Buyer Email",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "_native_step1_15",
      "_native_step1_52"
    ]
  },
  {
    "id": "agentQuickSetup",
    "stepId": "step1",
    "order": 63,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1"
    ]
  },
  {
    "id": "_native_step1_64",
    "stepId": "step1",
    "order": 64,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Your Agent Details",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup"
    ]
  },
  {
    "id": "_native_step1_65",
    "stepId": "step1",
    "order": 65,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "⚡ Save this once and reuse it on future offers. This info will also flow to the broker information section.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup"
    ]
  },
  {
    "id": "_native_step1_66",
    "stepId": "step1",
    "order": 66,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup"
    ]
  },
  {
    "id": "_native_step1_69",
    "stepId": "step1",
    "order": 69,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Your Agent Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "agentNameQuick",
    "stepId": "step1",
    "order": 70,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Your Agent Name",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_72",
    "stepId": "step1",
    "order": 72,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "TX License No.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "agentLicenseQuick",
    "stepId": "step1",
    "order": 73,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "TX License No.",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_76",
    "stepId": "step1",
    "order": 76,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Agent Email",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "agentEmailQuick",
    "stepId": "step1",
    "order": 77,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Agent Email",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_79",
    "stepId": "step1",
    "order": 79,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Agent Phone",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "agentPhoneQuick",
    "stepId": "step1",
    "order": 80,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Agent Phone",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_83",
    "stepId": "step1",
    "order": 83,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Brokerage / Team Name (if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_84",
    "stepId": "step1",
    "order": 84,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "(if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_83"
    ]
  },
  {
    "id": "agentBrokerageQuick",
    "stepId": "step1",
    "order": 85,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Brokerage / Team Name (if applicable)",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_87",
    "stepId": "step1",
    "order": 87,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Brokerage License No. (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_88",
    "stepId": "step1",
    "order": 88,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "(optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_87"
    ]
  },
  {
    "id": "agentBrokerLicenseQuick",
    "stepId": "step1",
    "order": 89,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Brokerage License No. (optional)",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_91",
    "stepId": "step1",
    "order": 91,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "§12B(1) — Seller pays toward buyer’s broker",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_92",
    "stepId": "step1",
    "order": 92,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Enter only a contribution from the seller toward compensation the buyer owes their broker. An agreement to pay between brokerages is handled separately.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_94",
    "stepId": "step1",
    "order": 94,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No seller contribution Leaves §12B(1) blank",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_98",
    "stepId": "step1",
    "order": 98,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No seller contribution",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_94"
    ]
  },
  {
    "id": "_native_step1_99",
    "stepId": "step1",
    "order": 99,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Leaves §12B(1) blank",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_94"
    ]
  },
  {
    "id": "_native_step1_100",
    "stepId": "step1",
    "order": 100,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — dollar amount Seller contributes a fixed amount",
    "caption": "No seller contribution Leaves §12B(1) blank",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_104",
    "stepId": "step1",
    "order": 104,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — dollar amount",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_100"
    ]
  },
  {
    "id": "_native_step1_105",
    "stepId": "step1",
    "order": 105,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Seller contributes a fixed amount",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_100"
    ]
  },
  {
    "id": "_native_step1_106",
    "stepId": "step1",
    "order": 106,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — percentage of sales price Seller contributes a percentage",
    "caption": "Yes — dollar amount Seller contributes a fixed amount",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_110",
    "stepId": "step1",
    "order": 110,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — percentage of sales price",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_106"
    ]
  },
  {
    "id": "_native_step1_111",
    "stepId": "step1",
    "order": 111,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Seller contributes a percentage",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "_native_step1_106"
    ]
  },
  {
    "id": "brokerFeeAmountField",
    "stepId": "step1",
    "order": 112,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_114",
    "stepId": "step1",
    "order": 114,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller contribution ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "brokerFeeAmountField"
    ]
  },
  {
    "id": "brokerFeeAmount",
    "stepId": "step1",
    "order": 115,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller contribution ($)",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "brokerFeeAmountField"
    ]
  },
  {
    "id": "brokerFeePercentField",
    "stepId": "step1",
    "order": 116,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66"
    ]
  },
  {
    "id": "_native_step1_118",
    "stepId": "step1",
    "order": 118,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller contribution (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "brokerFeePercentField"
    ]
  },
  {
    "id": "brokerFeePercent",
    "stepId": "step1",
    "order": 119,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller contribution (%)",
    "ancestors": [
      "wizardOverlay",
      "step1",
      "agentQuickSetup",
      "_native_step1_66",
      "brokerFeePercentField"
    ]
  },
  {
    "id": "step2",
    "stepId": "step2",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step2_6",
    "stepId": "step2",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Address first",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2"
    ]
  },
  {
    "id": "_native_step2_7",
    "stepId": "step2",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_6"
    ]
  },
  {
    "id": "_native_step2_8",
    "stepId": "step2",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Legal description",
    "caption": "✓ Address first",
    "ancestors": [
      "wizardOverlay",
      "step2"
    ]
  },
  {
    "id": "_native_step2_9",
    "stepId": "step2",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_8"
    ]
  },
  {
    "id": "_native_step2_10",
    "stepId": "step2",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ No MLS setup required",
    "caption": "✓ Legal description",
    "ancestors": [
      "wizardOverlay",
      "step2"
    ]
  },
  {
    "id": "_native_step2_11",
    "stepId": "step2",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_10"
    ]
  },
  {
    "id": "_native_step2_13",
    "stepId": "step2",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "The property",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2"
    ]
  },
  {
    "id": "_native_step2_14",
    "stepId": "step2",
    "order": 14,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Start with the address. Then enter the legal description from the listing or county record. We split Lot and Block out clearly so the contract fills correctly.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2"
    ]
  },
  {
    "id": "_native_step2_15",
    "stepId": "step2",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2"
    ]
  },
  {
    "id": "_native_step2_18",
    "stepId": "step2",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Property Address",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "h-addr",
    "stepId": "step2",
    "order": 20,
    "kind": "helper",
    "title": "💡 Start Typing the Address",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Start Typing the Address Type the street address and select from the dropdown. City, county, state, and zip will fill in automatically.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_21",
    "stepId": "step2",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Start Typing the Address",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "h-addr"
    ]
  },
  {
    "id": "propAddress",
    "stepId": "step2",
    "order": 23,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "addressSpinner",
    "stepId": "step2",
    "order": 24,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "none",
    "hidden": false,
    "text": "⏳",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "addressAutofillBadge",
    "stepId": "step2",
    "order": 25,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_26",
    "stepId": "step2",
    "order": 26,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Address auto-filled from Google",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "addressAutofillBadge"
    ]
  },
  {
    "id": "_native_step2_29",
    "stepId": "step2",
    "order": 29,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "City",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "propCity",
    "stepId": "step2",
    "order": 30,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "City",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_32",
    "stepId": "step2",
    "order": 32,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Zip Code",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "propZip",
    "stepId": "step2",
    "order": 33,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Zip Code",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_36",
    "stepId": "step2",
    "order": 36,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "State",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "propState",
    "stepId": "step2",
    "order": 37,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "State",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_40",
    "stepId": "step2",
    "order": 40,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "County",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "h-county",
    "stepId": "step2",
    "order": 42,
    "kind": "helper",
    "title": "💡 County Matters",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 County Matters Some cities cross county lines. The contract needs the county where the property is physically located.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_43",
    "stepId": "step2",
    "order": 43,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 County Matters",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "h-county"
    ]
  },
  {
    "id": "propCounty",
    "stepId": "step2",
    "order": 44,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_46",
    "stepId": "step2",
    "order": 46,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Legal Description",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_47",
    "stepId": "step2",
    "order": 47,
    "kind": "notice",
    "title": "33",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Find this on the MLS listing, tax record, or deed. If you have “Lot 33, Block A, The Trails PH 1, Section C,” enter Lot 33 , Block A , and the subdivision below.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_48",
    "stepId": "step2",
    "order": 48,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "33",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_47"
    ]
  },
  {
    "id": "_native_step2_49",
    "stepId": "step2",
    "order": 49,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "A",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_47"
    ]
  },
  {
    "id": "_native_step2_52",
    "stepId": "step2",
    "order": 52,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Lot Number",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "lotNumber",
    "stepId": "step2",
    "order": 53,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Lot Number",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_55",
    "stepId": "step2",
    "order": 55,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Block Number",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "blockNumber",
    "stepId": "step2",
    "order": 56,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Block Number",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_58",
    "stepId": "step2",
    "order": 58,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Subdivision / Addition Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "propSubdiv",
    "stepId": "step2",
    "order": 59,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Subdivision / Addition Name",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_62",
    "stepId": "step2",
    "order": 62,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Full Legal Description (optional override)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "h-legal",
    "stepId": "step2",
    "order": 64,
    "kind": "helper",
    "title": "💡 Optional",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Optional If the MLS has a full legal description that includes more than Lot/Block/Subdivision, paste it here. Otherwise we will build it automatically.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_65",
    "stepId": "step2",
    "order": 65,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Optional",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "h-legal"
    ]
  },
  {
    "id": "legalDescription",
    "stepId": "step2",
    "order": 66,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_68",
    "stepId": "step2",
    "order": 68,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§4 — Leases on the Property",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_69",
    "stepId": "step2",
    "order": 69,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 This includes tenants in the home and leased fixtures such as solar panels, propane tanks, water softeners, or security systems. If you are unsure, ask the listing agent.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_70",
    "stepId": "step2",
    "order": 70,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Are you aware of any leases on this property?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_72",
    "stepId": "step2",
    "order": 72,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No — not aware of any leases Most common for standard resale homes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_76",
    "stepId": "step2",
    "order": 76,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No — not aware of any leases",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_72"
    ]
  },
  {
    "id": "_native_step2_77",
    "stepId": "step2",
    "order": 77,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Most common for standard resale homes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_72"
    ]
  },
  {
    "id": "_native_step2_78",
    "stepId": "step2",
    "order": 78,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — one or more leases We’ll ask only the lease questions the contract needs",
    "caption": "No — not aware of any leases Most common for standard resale homes",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_82",
    "stepId": "step2",
    "order": 82,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — one or more leases",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_78"
    ]
  },
  {
    "id": "_native_step2_83",
    "stepId": "step2",
    "order": 83,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "We’ll ask only the lease questions the contract needs",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_78"
    ]
  },
  {
    "id": "_native_step2_84",
    "stepId": "step2",
    "order": 84,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Not sure — I'll ask the listing agent Leave blank for now",
    "caption": "Yes — one or more leases We’ll ask only the lease questions the contract needs",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_88",
    "stepId": "step2",
    "order": 88,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Not sure — I'll ask the listing agent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_84"
    ]
  },
  {
    "id": "_native_step2_89",
    "stepId": "step2",
    "order": 89,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Leave blank for now",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "_native_step2_84"
    ]
  },
  {
    "id": "paragraph4LeaseFields",
    "stepId": "step2",
    "order": 90,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15"
    ]
  },
  {
    "id": "_native_step2_91",
    "stepId": "step2",
    "order": 91,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Answer these questions once. HomeOfferFlow will complete the lease terms in the contract and include any required lease addendum.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "_native_step2_92",
    "stepId": "step2",
    "order": 92,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Which leases apply? Select all that apply.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "_native_step2_94",
    "stepId": "step2",
    "order": 94,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Residential lease — tenant occupies the property",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "leaseResidential",
    "stepId": "step2",
    "order": 95,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "_native_step2_94"
    ]
  },
  {
    "id": "_native_step2_96",
    "stepId": "step2",
    "order": 96,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Fixture lease — solar panels or other leased equipment",
    "caption": "Residential lease — tenant occupies the property",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "leaseFixture",
    "stepId": "step2",
    "order": 97,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "_native_step2_96"
    ]
  },
  {
    "id": "_native_step2_98",
    "stepId": "step2",
    "order": 98,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Natural resource lease — oil, gas, minerals, water, wind, geothermal, or similar rights",
    "caption": "Fixture lease — solar panels or other leased equipment",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "leaseNaturalResource",
    "stepId": "step2",
    "order": 99,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "_native_step2_98"
    ]
  },
  {
    "id": "paragraph4SellerFields",
    "stepId": "step2",
    "order": 100,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "_native_step2_103",
    "stepId": "step2",
    "order": 103,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 1 full name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "paragraph4Seller1Name",
    "stepId": "step2",
    "order": 104,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 1 full name",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "_native_step2_106",
    "stepId": "step2",
    "order": 106,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 1 email",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "paragraph4Seller1Email",
    "stepId": "step2",
    "order": 107,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 1 email",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "_native_step2_110",
    "stepId": "step2",
    "order": 110,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 2 full name (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "paragraph4Seller2Name",
    "stepId": "step2",
    "order": 111,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 2 full name (optional)",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "_native_step2_113",
    "stepId": "step2",
    "order": 113,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 2 email (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "paragraph4Seller2Email",
    "stepId": "step2",
    "order": 114,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 2 email (optional)",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "paragraph4SellerFields"
    ]
  },
  {
    "id": "residentialLeaseInterview",
    "stepId": "step2",
    "order": 115,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "_native_step2_116",
    "stepId": "step2",
    "order": 116,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Residential lease",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_118",
    "stepId": "step2",
    "order": 118,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "What happens to the residential lease at closing?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ]
  },
  {
    "id": "residentialLeaseStatus",
    "stepId": "step2",
    "order": 119,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "What happens to the residential lease at closing?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_120",
    "stepId": "step2",
    "order": 120,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one…",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseStatus"
    ]
  },
  {
    "id": "_native_step2_121",
    "stepId": "step2",
    "order": 121,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "It terminates at closing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseStatus"
    ]
  },
  {
    "id": "_native_step2_122",
    "stepId": "step2",
    "order": 122,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer assumes it at closing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseStatus"
    ]
  },
  {
    "id": "residentialLeaseAssignmentFields",
    "stepId": "step2",
    "order": 123,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_125",
    "stepId": "step2",
    "order": 125,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "What lease information has Buyer received?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields"
    ]
  },
  {
    "id": "residentialLeaseDelivery",
    "stepId": "step2",
    "order": 126,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "What lease information has Buyer received?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields"
    ]
  },
  {
    "id": "_native_step2_127",
    "stepId": "step2",
    "order": 127,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one…",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseDelivery"
    ]
  },
  {
    "id": "_native_step2_128",
    "stepId": "step2",
    "order": 128,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer received copies of the leases",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseDelivery"
    ]
  },
  {
    "id": "_native_step2_129",
    "stepId": "step2",
    "order": 129,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Copies will be delivered after the effective date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseDelivery"
    ]
  },
  {
    "id": "_native_step2_130",
    "stepId": "step2",
    "order": 130,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer received oral notice of the lease terms",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseDelivery"
    ]
  },
  {
    "id": "residentialLeaseDeliveryDaysField",
    "stepId": "step2",
    "order": 131,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields"
    ]
  },
  {
    "id": "_native_step2_132",
    "stepId": "step2",
    "order": 132,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Copies must be delivered within how many days?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseDeliveryDaysField"
    ]
  },
  {
    "id": "residentialLeaseDeliveryDays",
    "stepId": "step2",
    "order": 133,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Copies must be delivered within how many days?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseDeliveryDaysField"
    ]
  },
  {
    "id": "residentialLeaseOralNoticeField",
    "stepId": "step2",
    "order": 134,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields"
    ]
  },
  {
    "id": "_native_step2_135",
    "stepId": "step2",
    "order": 135,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Describe the oral lease notice",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseOralNoticeField"
    ]
  },
  {
    "id": "residentialLeaseOralNotice",
    "stepId": "step2",
    "order": 136,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Describe the oral lease notice",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview",
      "residentialLeaseAssignmentFields",
      "residentialLeaseOralNoticeField"
    ]
  },
  {
    "id": "_native_step2_138",
    "stepId": "step2",
    "order": 138,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Anything about the lease status that needs explanation? (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ]
  },
  {
    "id": "residentialLeaseExplanation",
    "stepId": "step2",
    "order": 139,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Anything about the lease status that needs explanation? (optional)",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "residentialLeaseInterview"
    ]
  },
  {
    "id": "fixtureLeaseInterview",
    "stepId": "step2",
    "order": 140,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "_native_step2_141",
    "stepId": "step2",
    "order": 141,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Fixture lease",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_143",
    "stepId": "step2",
    "order": 143,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Which leased fixtures are on the property?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_145",
    "stepId": "step2",
    "order": 145,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Solar panels",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_147",
    "stepId": "step2",
    "order": 147,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Propane tanks",
    "caption": "Solar panels",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_149",
    "stepId": "step2",
    "order": 149,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Water softener",
    "caption": "Propane tanks",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_151",
    "stepId": "step2",
    "order": 151,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Security system",
    "caption": "Water softener",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_153",
    "stepId": "step2",
    "order": 153,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other",
    "caption": "Security system",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "leasedFixturesOtherField",
    "stepId": "step2",
    "order": 155,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_156",
    "stepId": "step2",
    "order": 156,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other leased fixture",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "leasedFixturesOtherField"
    ]
  },
  {
    "id": "leasedFixturesOther",
    "stepId": "step2",
    "order": 157,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Other leased fixture",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "leasedFixturesOtherField"
    ]
  },
  {
    "id": "_native_step2_159",
    "stepId": "step2",
    "order": 159,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Which fixture leases will Buyer assume?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_161",
    "stepId": "step2",
    "order": 161,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Solar panels",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_163",
    "stepId": "step2",
    "order": 163,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Propane tanks",
    "caption": "Solar panels",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_165",
    "stepId": "step2",
    "order": 165,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Water softener",
    "caption": "Propane tanks",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_167",
    "stepId": "step2",
    "order": 167,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Security system",
    "caption": "Water softener",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_169",
    "stepId": "step2",
    "order": 169,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other",
    "caption": "Security system",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "assumedFixtureLeasesOtherField",
    "stepId": "step2",
    "order": 171,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_172",
    "stepId": "step2",
    "order": 172,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other fixture lease Buyer will assume",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "assumedFixtureLeasesOtherField"
    ]
  },
  {
    "id": "assumedFixtureLeasesOther",
    "stepId": "step2",
    "order": 173,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Other fixture lease Buyer will assume",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "assumedFixtureLeasesOtherField"
    ]
  },
  {
    "id": "_native_step2_176",
    "stepId": "step2",
    "order": 176,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer pays the first amount due (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "fixtureBuyerFirstCost",
    "stepId": "step2",
    "order": 177,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Buyer pays the first amount due (optional)",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_179",
    "stepId": "step2",
    "order": 179,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Will Seller remove fixtures Buyer is not assuming?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "fixtureRemovalChoice",
    "stepId": "step2",
    "order": 180,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Will Seller remove fixtures Buyer is not assuming?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_181",
    "stepId": "step2",
    "order": 181,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one…",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureRemovalChoice"
    ]
  },
  {
    "id": "_native_step2_182",
    "stepId": "step2",
    "order": 182,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller will remove them",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureRemovalChoice"
    ]
  },
  {
    "id": "_native_step2_183",
    "stepId": "step2",
    "order": 183,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller will not remove them",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureRemovalChoice"
    ]
  },
  {
    "id": "_native_step2_185",
    "stepId": "step2",
    "order": 185,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "What fixture-lease information has Buyer received?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "fixtureLeaseDelivery",
    "stepId": "step2",
    "order": 186,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "What fixture-lease information has Buyer received?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_187",
    "stepId": "step2",
    "order": 187,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one…",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureLeaseDelivery"
    ]
  },
  {
    "id": "_native_step2_188",
    "stepId": "step2",
    "order": 188,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer received copies of the leases",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureLeaseDelivery"
    ]
  },
  {
    "id": "_native_step2_189",
    "stepId": "step2",
    "order": 189,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Copies will be delivered after the effective date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureLeaseDelivery"
    ]
  },
  {
    "id": "_native_step2_190",
    "stepId": "step2",
    "order": 190,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer received oral notice of the lease terms",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureLeaseDelivery"
    ]
  },
  {
    "id": "fixtureLeaseOralNoticeField",
    "stepId": "step2",
    "order": 191,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_192",
    "stepId": "step2",
    "order": 192,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Describe the oral fixture-lease notice",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureLeaseOralNoticeField"
    ]
  },
  {
    "id": "fixtureLeaseOralNotice",
    "stepId": "step2",
    "order": 193,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Describe the oral fixture-lease notice",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "fixtureLeaseInterview",
      "fixtureLeaseOralNoticeField"
    ]
  },
  {
    "id": "naturalResourceLeaseInterview",
    "stepId": "step2",
    "order": 194,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields"
    ]
  },
  {
    "id": "_native_step2_195",
    "stepId": "step2",
    "order": 195,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Natural resource lease",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_197",
    "stepId": "step2",
    "order": 197,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Has Buyer received a copy of every natural resource lease?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview"
    ]
  },
  {
    "id": "leaseNRDelivered",
    "stepId": "step2",
    "order": 198,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Has Buyer received a copy of every natural resource lease?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_199",
    "stepId": "step2",
    "order": 199,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one…",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview",
      "leaseNRDelivered"
    ]
  },
  {
    "id": "_native_step2_200",
    "stepId": "step2",
    "order": 200,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes — Buyer has received every lease",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview",
      "leaseNRDelivered"
    ]
  },
  {
    "id": "_native_step2_201",
    "stepId": "step2",
    "order": 201,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No — Seller will deliver the leases after the effective date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview",
      "leaseNRDelivered"
    ]
  },
  {
    "id": "naturalResourceTerminationDaysField",
    "stepId": "step2",
    "order": 202,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview"
    ]
  },
  {
    "id": "_native_step2_203",
    "stepId": "step2",
    "order": 203,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "After Buyer receives all leases, how many days does Buyer have to terminate?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview",
      "naturalResourceTerminationDaysField"
    ]
  },
  {
    "id": "naturalResourceTerminationDays",
    "stepId": "step2",
    "order": 204,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "After Buyer receives all leases, how many days does Buyer have to terminate?",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview",
      "naturalResourceTerminationDaysField"
    ]
  },
  {
    "id": "_native_step2_205",
    "stepId": "step2",
    "order": 205,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "The contract requires Seller to deliver all natural resource leases within 3 days after the effective date when they have not already been delivered.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step2",
      "_native_step2_15",
      "paragraph4LeaseFields",
      "naturalResourceLeaseInterview"
    ]
  },
  {
    "id": "step3",
    "stepId": "step3",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step3_6",
    "stepId": "step3",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Offer price",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3"
    ]
  },
  {
    "id": "_native_step3_7",
    "stepId": "step3",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_6"
    ]
  },
  {
    "id": "_native_step3_8",
    "stepId": "step3",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Loan math",
    "caption": "✓ Offer price",
    "ancestors": [
      "wizardOverlay",
      "step3"
    ]
  },
  {
    "id": "_native_step3_9",
    "stepId": "step3",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_8"
    ]
  },
  {
    "id": "_native_step3_10",
    "stepId": "step3",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Estimated payment",
    "caption": "✓ Loan math",
    "ancestors": [
      "wizardOverlay",
      "step3"
    ]
  },
  {
    "id": "_native_step3_11",
    "stepId": "step3",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_10"
    ]
  },
  {
    "id": "_native_step3_13",
    "stepId": "step3",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Price, financing & deposits",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3"
    ]
  },
  {
    "id": "_native_step3_14",
    "stepId": "step3",
    "order": 14,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Start with your offer price, then choose how you are paying. We’ll keep the down payment, loan amount, earnest money, and option fee connected as you enter the agreed terms.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3"
    ]
  },
  {
    "id": "_native_step3_15",
    "stepId": "step3",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3"
    ]
  },
  {
    "id": "_native_step3_18",
    "stepId": "step3",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Offer Price ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "h-price",
    "stepId": "step3",
    "order": 20,
    "kind": "helper",
    "title": "💡 Offer Price",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Offer Price This is the total purchase price you are offering for the property. It drives the loan amount, down payment estimate, earnest money suggestion, and Section 3 sales price math.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_21",
    "stepId": "step3",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Offer Price",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "h-price"
    ]
  },
  {
    "id": "offerPrice",
    "stepId": "step3",
    "order": 22,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_24",
    "stepId": "step3",
    "order": 24,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Financing Type",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "h-fin",
    "stepId": "step3",
    "order": 26,
    "kind": "helper",
    "title": "💡 Why This Matters",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Why This Matters Your financing type determines whether a Third Party Financing Addendum is included and how the contract breaks out cash/down payment versus loan amount. If you are not sure, choose the loan type from your pre-approval letter.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_27",
    "stepId": "step3",
    "order": 27,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Why This Matters",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "h-fin"
    ]
  },
  {
    "id": "_native_step3_29",
    "stepId": "step3",
    "order": 29,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Conventional Loan Standard mortgage — most common",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_33",
    "stepId": "step3",
    "order": 33,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Conventional Loan",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_29"
    ]
  },
  {
    "id": "_native_step3_34",
    "stepId": "step3",
    "order": 34,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Standard mortgage — most common",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_29"
    ]
  },
  {
    "id": "_native_step3_35",
    "stepId": "step3",
    "order": 35,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "FHA Loan Government-backed, lower down payment",
    "caption": "Conventional Loan Standard mortgage — most common",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_39",
    "stepId": "step3",
    "order": 39,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "FHA Loan",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_35"
    ]
  },
  {
    "id": "_native_step3_40",
    "stepId": "step3",
    "order": 40,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Government-backed, lower down payment",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_35"
    ]
  },
  {
    "id": "_native_step3_41",
    "stepId": "step3",
    "order": 41,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "VA Loan For eligible veterans and active military",
    "caption": "FHA Loan Government-backed, lower down payment",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_45",
    "stepId": "step3",
    "order": 45,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "VA Loan",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_41"
    ]
  },
  {
    "id": "_native_step3_46",
    "stepId": "step3",
    "order": 46,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "For eligible veterans and active military",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_41"
    ]
  },
  {
    "id": "_native_step3_47",
    "stepId": "step3",
    "order": 47,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "USDA Loan Rural/suburban eligible areas",
    "caption": "VA Loan For eligible veterans and active military",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_51",
    "stepId": "step3",
    "order": 51,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "USDA Loan",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_47"
    ]
  },
  {
    "id": "_native_step3_52",
    "stepId": "step3",
    "order": 52,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Rural/suburban eligible areas",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_47"
    ]
  },
  {
    "id": "_native_step3_53",
    "stepId": "step3",
    "order": 53,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Cash Strongest offer type",
    "caption": "USDA Loan Rural/suburban eligible areas",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_57",
    "stepId": "step3",
    "order": 57,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Cash",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_53"
    ]
  },
  {
    "id": "_native_step3_58",
    "stepId": "step3",
    "order": 58,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Strongest offer type",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_53"
    ]
  },
  {
    "id": "_native_step3_59",
    "stepId": "step3",
    "order": 59,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Loan assumption Assume an existing loan and pay the remaining price in cash",
    "caption": "Cash Strongest offer type",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_63",
    "stepId": "step3",
    "order": 63,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Loan assumption",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_59"
    ]
  },
  {
    "id": "_native_step3_64",
    "stepId": "step3",
    "order": 64,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Assume an existing loan and pay the remaining price in cash",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_59"
    ]
  },
  {
    "id": "_native_step3_65",
    "stepId": "step3",
    "order": 65,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller financing Seller finances all or part of the purchase price",
    "caption": "Loan assumption Assume an existing loan and pay the remaining price in cash",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_69",
    "stepId": "step3",
    "order": 69,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Seller financing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_65"
    ]
  },
  {
    "id": "_native_step3_70",
    "stepId": "step3",
    "order": 70,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Seller finances all or part of the purchase price",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_65"
    ]
  },
  {
    "id": "sellerFinancingDetails",
    "stepId": "step3",
    "order": 71,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_72",
    "stepId": "step3",
    "order": 72,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "What seller-financing terms did the parties agree to?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_73",
    "stepId": "step3",
    "order": 73,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Answer the questions below to prepare the Seller Financing Addendum. The parties should have an attorney or financial professional review the note, deed of trust, and financing terms before signing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_74",
    "stepId": "step3",
    "order": 74,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "Buyer credit information",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_76",
    "stepId": "step3",
    "order": 76,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Days after the effective date to deliver credit documents",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingCreditDays",
    "stepId": "step3",
    "order": 77,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Days after the effective date to deliver credit documents",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingCreditDocuments",
    "stepId": "step3",
    "order": 78,
    "kind": null,
    "title": "",
    "tag": "fieldset",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_79",
    "stepId": "step3",
    "order": 79,
    "kind": null,
    "title": "",
    "tag": "legend",
    "display": "",
    "hidden": false,
    "text": "Documents the buyer will deliver",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_80",
    "stepId": "step3",
    "order": 80,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Credit report",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_82",
    "stepId": "step3",
    "order": 82,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Employment and salary verification",
    "caption": "Credit report",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_84",
    "stepId": "step3",
    "order": 84,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Verification of funds on deposit",
    "caption": "Employment and salary verification",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_86",
    "stepId": "step3",
    "order": 86,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Financial statement",
    "caption": "Verification of funds on deposit",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_88",
    "stepId": "step3",
    "order": 88,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other",
    "caption": "Financial statement",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditDocuments"
    ]
  },
  {
    "id": "sellerFinancingCreditOtherField",
    "stepId": "step3",
    "order": 90,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_91",
    "stepId": "step3",
    "order": 91,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other credit document",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditOtherField"
    ]
  },
  {
    "id": "sellerFinancingCreditOther",
    "stepId": "step3",
    "order": 92,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Other credit document",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCreditOtherField"
    ]
  },
  {
    "id": "_native_step3_93",
    "stepId": "step3",
    "order": 93,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "Promissory note",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_96",
    "stepId": "step3",
    "order": 96,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Amount financed by the seller ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingNoteAmount",
    "stepId": "step3",
    "order": 97,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Amount financed by the seller ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_99",
    "stepId": "step3",
    "order": 99,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Annual interest rate (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingInterestRate",
    "stepId": "step3",
    "order": 100,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Annual interest rate (%)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_102",
    "stepId": "step3",
    "order": 102,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "How will the note be paid?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingPaymentPlan",
    "stepId": "step3",
    "order": 103,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "How will the note be paid?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_104",
    "stepId": "step3",
    "order": 104,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingPaymentPlan"
    ]
  },
  {
    "id": "_native_step3_105",
    "stepId": "step3",
    "order": 105,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "One payment",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingPaymentPlan"
    ]
  },
  {
    "id": "_native_step3_106",
    "stepId": "step3",
    "order": 106,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Monthly installments",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingPaymentPlan"
    ]
  },
  {
    "id": "_native_step3_107",
    "stepId": "step3",
    "order": 107,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Interest-only period, then monthly installments",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingPaymentPlan"
    ]
  },
  {
    "id": "sellerFinancingOnePaymentFields",
    "stepId": "step3",
    "order": 108,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_111",
    "stepId": "step3",
    "order": 111,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Payment due after the note (months)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields"
    ]
  },
  {
    "id": "sellerFinancingOnePaymentDueAfterMonths",
    "stepId": "step3",
    "order": 112,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Payment due after the note (months)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields"
    ]
  },
  {
    "id": "_native_step3_114",
    "stepId": "step3",
    "order": 114,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "When is interest paid?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields"
    ]
  },
  {
    "id": "sellerFinancingOnePaymentInterestTiming",
    "stepId": "step3",
    "order": 115,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "When is interest paid?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields"
    ]
  },
  {
    "id": "_native_step3_116",
    "stepId": "step3",
    "order": 116,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields",
      "sellerFinancingOnePaymentInterestTiming"
    ]
  },
  {
    "id": "_native_step3_117",
    "stepId": "step3",
    "order": 117,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "At maturity",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields",
      "sellerFinancingOnePaymentInterestTiming"
    ]
  },
  {
    "id": "_native_step3_118",
    "stepId": "step3",
    "order": 118,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Monthly",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields",
      "sellerFinancingOnePaymentInterestTiming"
    ]
  },
  {
    "id": "_native_step3_119",
    "stepId": "step3",
    "order": 119,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Quarterly",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingOnePaymentFields",
      "sellerFinancingOnePaymentInterestTiming"
    ]
  },
  {
    "id": "sellerFinancingInstallmentFields",
    "stepId": "step3",
    "order": 120,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_123",
    "stepId": "step3",
    "order": 123,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Installment amount ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingInstallmentAmount",
    "stepId": "step3",
    "order": 124,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Installment amount ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "_native_step3_126",
    "stepId": "step3",
    "order": 126,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Does that amount include interest?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingInstallmentInterestStyle",
    "stepId": "step3",
    "order": 127,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Does that amount include interest?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "_native_step3_128",
    "stepId": "step3",
    "order": 128,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields",
      "sellerFinancingInstallmentInterestStyle"
    ]
  },
  {
    "id": "_native_step3_129",
    "stepId": "step3",
    "order": 129,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Includes interest",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields",
      "sellerFinancingInstallmentInterestStyle"
    ]
  },
  {
    "id": "_native_step3_130",
    "stepId": "step3",
    "order": 130,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Plus interest",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields",
      "sellerFinancingInstallmentInterestStyle"
    ]
  },
  {
    "id": "_native_step3_133",
    "stepId": "step3",
    "order": 133,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Installments begin after the note (months)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingInstallmentBeginsAfterMonths",
    "stepId": "step3",
    "order": 134,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Installments begin after the note (months)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "_native_step3_136",
    "stepId": "step3",
    "order": 136,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Remaining balance due after the note (months)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingPayoffAfterMonths",
    "stepId": "step3",
    "order": 137,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Remaining balance due after the note (months)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "sellerFinancingInterestOnlyField",
    "stepId": "step3",
    "order": 138,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields"
    ]
  },
  {
    "id": "_native_step3_139",
    "stepId": "step3",
    "order": 139,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Interest-only period (months)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields",
      "sellerFinancingInterestOnlyField"
    ]
  },
  {
    "id": "sellerFinancingInterestOnlyMonths",
    "stepId": "step3",
    "order": 140,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Interest-only period (months)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingInstallmentFields",
      "sellerFinancingInterestOnlyField"
    ]
  },
  {
    "id": "_native_step3_141",
    "stepId": "step3",
    "order": 141,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "Protection and servicing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_144",
    "stepId": "step3",
    "order": 144,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "May the buyer transfer the property without seller consent?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingPropertyTransfer",
    "stepId": "step3",
    "order": 145,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "May the buyer transfer the property without seller consent?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_146",
    "stepId": "step3",
    "order": 146,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingPropertyTransfer"
    ]
  },
  {
    "id": "_native_step3_147",
    "stepId": "step3",
    "order": 147,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingPropertyTransfer"
    ]
  },
  {
    "id": "_native_step3_148",
    "stepId": "step3",
    "order": 148,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No, seller consent is required",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingPropertyTransfer"
    ]
  },
  {
    "id": "_native_step3_150",
    "stepId": "step3",
    "order": 150,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Must the buyer maintain casualty insurance?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingCasualtyInsurance",
    "stepId": "step3",
    "order": 151,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Must the buyer maintain casualty insurance?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_152",
    "stepId": "step3",
    "order": 152,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCasualtyInsurance"
    ]
  },
  {
    "id": "_native_step3_153",
    "stepId": "step3",
    "order": 153,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCasualtyInsurance"
    ]
  },
  {
    "id": "_native_step3_154",
    "stepId": "step3",
    "order": 154,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingCasualtyInsurance"
    ]
  },
  {
    "id": "_native_step3_156",
    "stepId": "step3",
    "order": 156,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Will taxes and insurance be escrowed?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "sellerFinancingEscrow",
    "stepId": "step3",
    "order": 157,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Will taxes and insurance be escrowed?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_158",
    "stepId": "step3",
    "order": 158,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrow"
    ]
  },
  {
    "id": "_native_step3_159",
    "stepId": "step3",
    "order": 159,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrow"
    ]
  },
  {
    "id": "_native_step3_160",
    "stepId": "step3",
    "order": 160,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrow"
    ]
  },
  {
    "id": "sellerFinancingEscrowFields",
    "stepId": "step3",
    "order": 161,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails"
    ]
  },
  {
    "id": "_native_step3_163",
    "stepId": "step3",
    "order": 163,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Will a third-party servicer manage the escrow?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields"
    ]
  },
  {
    "id": "sellerFinancingThirdPartyServicer",
    "stepId": "step3",
    "order": 164,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Will a third-party servicer manage the escrow?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields"
    ]
  },
  {
    "id": "_native_step3_165",
    "stepId": "step3",
    "order": 165,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields",
      "sellerFinancingThirdPartyServicer"
    ]
  },
  {
    "id": "_native_step3_166",
    "stepId": "step3",
    "order": 166,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields",
      "sellerFinancingThirdPartyServicer"
    ]
  },
  {
    "id": "_native_step3_167",
    "stepId": "step3",
    "order": 167,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields",
      "sellerFinancingThirdPartyServicer"
    ]
  },
  {
    "id": "_native_step3_169",
    "stepId": "step3",
    "order": 169,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Who pays the escrow-service cost?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields"
    ]
  },
  {
    "id": "sellerFinancingEscrowCostPaidBy",
    "stepId": "step3",
    "order": 170,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Who pays the escrow-service cost?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields"
    ]
  },
  {
    "id": "_native_step3_171",
    "stepId": "step3",
    "order": 171,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields",
      "sellerFinancingEscrowCostPaidBy"
    ]
  },
  {
    "id": "_native_step3_172",
    "stepId": "step3",
    "order": 172,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields",
      "sellerFinancingEscrowCostPaidBy"
    ]
  },
  {
    "id": "_native_step3_173",
    "stepId": "step3",
    "order": 173,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "sellerFinancingDetails",
      "sellerFinancingEscrowFields",
      "sellerFinancingEscrowCostPaidBy"
    ]
  },
  {
    "id": "assumptionDetails",
    "stepId": "step3",
    "order": 174,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_175",
    "stepId": "step3",
    "order": 175,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "Which existing loans will the buyer assume?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_176",
    "stepId": "step3",
    "order": 176,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Enter the agreed terms for the Loan Assumption Addendum. Signing does not obtain lender consent or release the seller from liability.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "assumptionLoans",
    "stepId": "step3",
    "order": 177,
    "kind": null,
    "title": "",
    "tag": "fieldset",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_178",
    "stepId": "step3",
    "order": 178,
    "kind": null,
    "title": "",
    "tag": "legend",
    "display": "",
    "hidden": false,
    "text": "Existing loans",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans"
    ]
  },
  {
    "id": "_native_step3_179",
    "stepId": "step3",
    "order": 179,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Assume the first-lien loan",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans"
    ]
  },
  {
    "id": "assumptionFirstEnabled",
    "stepId": "step3",
    "order": 180,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "_native_step3_179"
    ]
  },
  {
    "id": "assumptionFirstFields",
    "stepId": "step3",
    "order": 181,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "Assume the first-lien loan",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans"
    ]
  },
  {
    "id": "_native_step3_183",
    "stepId": "step3",
    "order": 183,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Who holds the first-lien loan?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstLender",
    "stepId": "step3",
    "order": 184,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Who holds the first-lien loan?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "_native_step3_187",
    "stepId": "step3",
    "order": 187,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Unpaid balance ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstBalance",
    "stepId": "step3",
    "order": 188,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Unpaid balance ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "_native_step3_190",
    "stepId": "step3",
    "order": 190,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Current monthly payment ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstPayment",
    "stepId": "step3",
    "order": 191,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Current monthly payment ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "_native_step3_194",
    "stepId": "step3",
    "order": 194,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Maximum assumption fee ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstFeeCap",
    "stepId": "step3",
    "order": 195,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Maximum assumption fee ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "_native_step3_197",
    "stepId": "step3",
    "order": 197,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Maximum interest rate (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "assumptionFirstRateCap",
    "stepId": "step3",
    "order": 198,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Maximum interest rate (%)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionFirstFields"
    ]
  },
  {
    "id": "_native_step3_199",
    "stepId": "step3",
    "order": 199,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Assume the second-lien loan",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans"
    ]
  },
  {
    "id": "assumptionSecondEnabled",
    "stepId": "step3",
    "order": 200,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "_native_step3_199"
    ]
  },
  {
    "id": "assumptionSecondFields",
    "stepId": "step3",
    "order": 201,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "Assume the second-lien loan",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans"
    ]
  },
  {
    "id": "_native_step3_203",
    "stepId": "step3",
    "order": 203,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Who holds the second-lien loan?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondLender",
    "stepId": "step3",
    "order": 204,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Who holds the second-lien loan?",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "_native_step3_207",
    "stepId": "step3",
    "order": 207,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Unpaid balance ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondBalance",
    "stepId": "step3",
    "order": 208,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Unpaid balance ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "_native_step3_210",
    "stepId": "step3",
    "order": 210,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Current monthly payment ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondPayment",
    "stepId": "step3",
    "order": 211,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Current monthly payment ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "_native_step3_214",
    "stepId": "step3",
    "order": 214,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Maximum assumption fee ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondFeeCap",
    "stepId": "step3",
    "order": 215,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Maximum assumption fee ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "_native_step3_217",
    "stepId": "step3",
    "order": 217,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Maximum interest rate (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionSecondRateCap",
    "stepId": "step3",
    "order": 218,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Maximum interest rate (%)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionLoans",
      "assumptionSecondFields"
    ]
  },
  {
    "id": "assumptionTotals",
    "stepId": "step3",
    "order": 219,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_220",
    "stepId": "step3",
    "order": 220,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "The cash portion is before deposits, credits, and closing costs. Confirm whether the current payments include taxes and insurance.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_221",
    "stepId": "step3",
    "order": 221,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "What credit documentation will the buyer provide?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_223",
    "stepId": "step3",
    "order": 223,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Days after the effective date to deliver documentation",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "assumptionCreditDays",
    "stepId": "step3",
    "order": 224,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Days after the effective date to deliver documentation",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "assumptionCreditDocuments",
    "stepId": "step3",
    "order": 225,
    "kind": null,
    "title": "",
    "tag": "fieldset",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_226",
    "stepId": "step3",
    "order": 226,
    "kind": null,
    "title": "",
    "tag": "legend",
    "display": "",
    "hidden": false,
    "text": "Documentation",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_227",
    "stepId": "step3",
    "order": 227,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Credit report",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_229",
    "stepId": "step3",
    "order": 229,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Employment and salary verification",
    "caption": "Credit report",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_231",
    "stepId": "step3",
    "order": 231,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Verification of funds on deposit",
    "caption": "Employment and salary verification",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_233",
    "stepId": "step3",
    "order": 233,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Financial statement",
    "caption": "Verification of funds on deposit",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments"
    ]
  },
  {
    "id": "_native_step3_235",
    "stepId": "step3",
    "order": 235,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other",
    "caption": "Financial statement",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditDocuments"
    ]
  },
  {
    "id": "assumptionCreditOtherField",
    "stepId": "step3",
    "order": 237,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_238",
    "stepId": "step3",
    "order": 238,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Other documentation",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditOtherField"
    ]
  },
  {
    "id": "assumptionCreditOther",
    "stepId": "step3",
    "order": 239,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Other documentation",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionCreditOtherField"
    ]
  },
  {
    "id": "_native_step3_240",
    "stepId": "step3",
    "order": 240,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "If the loan balance changes, what adjusts?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_242",
    "stepId": "step3",
    "order": 242,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Apply the difference to",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "assumptionVarianceAdjustment",
    "stepId": "step3",
    "order": 243,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Apply the difference to",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "_native_step3_244",
    "stepId": "step3",
    "order": 244,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Choose one",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionVarianceAdjustment"
    ]
  },
  {
    "id": "_native_step3_245",
    "stepId": "step3",
    "order": 245,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Cash payable at closing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionVarianceAdjustment"
    ]
  },
  {
    "id": "_native_step3_246",
    "stepId": "step3",
    "order": 246,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Sales price",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails",
      "assumptionVarianceAdjustment"
    ]
  },
  {
    "id": "_native_step3_248",
    "stepId": "step3",
    "order": 248,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Loan-balance difference that allows termination ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "assumptionVarianceThreshold",
    "stepId": "step3",
    "order": 249,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Loan-balance difference that allows termination ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "assumptionDetails"
    ]
  },
  {
    "id": "financingDetails",
    "stepId": "step3",
    "order": 250,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_251",
    "stepId": "step3",
    "order": 251,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "✓ We keep Sales Price, Down Payment, and Loan Amount in sync so Section 3 fills correctly.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_255",
    "stepId": "step3",
    "order": 255,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Down Payment ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "h-downpay",
    "stepId": "step3",
    "order": 257,
    "kind": "helper",
    "title": "💡 Down Payment / Cash Portion",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Down Payment / Cash Portion This is the cash portion of the purchase price. Edit this and loan amount recalculates automatically.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_258",
    "stepId": "step3",
    "order": 258,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Down Payment / Cash Portion",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails",
      "h-downpay"
    ]
  },
  {
    "id": "downPayment",
    "stepId": "step3",
    "order": 259,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_262",
    "stepId": "step3",
    "order": 262,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Loan Amount ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "h-loanamt",
    "stepId": "step3",
    "order": 264,
    "kind": "helper",
    "title": "💡 Loan Amount",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Loan Amount This is usually the offer price minus down payment. Edit this and down payment recalculates automatically.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_265",
    "stepId": "step3",
    "order": 265,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Loan Amount",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails",
      "h-loanamt"
    ]
  },
  {
    "id": "loanAmount",
    "stepId": "step3",
    "order": 266,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_268",
    "stepId": "step3",
    "order": 268,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Lender Name (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "lenderName",
    "stepId": "step3",
    "order": 269,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Lender Name (optional)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_271",
    "stepId": "step3",
    "order": 271,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Financing addendum terms",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_272",
    "stepId": "step3",
    "order": 272,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Enter the terms from the buyer’s pre-approval or lender guidance. Each maps directly to the financing addendum. Confirm before sending.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_276",
    "stepId": "step3",
    "order": 276,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Loan Term Years",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "h-loanyears",
    "stepId": "step3",
    "order": 278,
    "kind": "helper",
    "title": "💡 Loan Term",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Loan Term This is how long the mortgage lasts. Most standard home loans are 30 years, but your lender may approve a different term.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_279",
    "stepId": "step3",
    "order": 279,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Loan Term",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails",
      "h-loanyears"
    ]
  },
  {
    "id": "loanYears",
    "stepId": "step3",
    "order": 280,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_283",
    "stepId": "step3",
    "order": 283,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Max Interest Rate (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "h-ratecap",
    "stepId": "step3",
    "order": 285,
    "kind": "helper",
    "title": "💡 Interest Rate Cap",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Interest Rate Cap This is the highest interest rate you are willing to accept under the financing addendum. Confirm with your lender.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_286",
    "stepId": "step3",
    "order": 286,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Interest Rate Cap",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails",
      "h-ratecap"
    ]
  },
  {
    "id": "interestRateCap",
    "stepId": "step3",
    "order": 287,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_291",
    "stepId": "step3",
    "order": 291,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Interest Cap Applies First ___ Years",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "h-interestyears",
    "stepId": "step3",
    "order": 293,
    "kind": "helper",
    "title": "💡 First Years of Loan",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 First Years of Loan For a normal fixed-rate 30-year loan, this is usually 30 years. For an adjustable-rate loan, this may be shorter.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_294",
    "stepId": "step3",
    "order": 294,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 First Years of Loan",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails",
      "h-interestyears"
    ]
  },
  {
    "id": "interestFirstYears",
    "stepId": "step3",
    "order": 295,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_298",
    "stepId": "step3",
    "order": 298,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Origination Cap (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "h-origination",
    "stepId": "step3",
    "order": 300,
    "kind": "helper",
    "title": "💡 Origination Charges",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Origination Charges This caps lender origination charges shown on the Loan Estimate. A common starting point is 1%, but confirm with your lender.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_301",
    "stepId": "step3",
    "order": 301,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Origination Charges",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails",
      "h-origination"
    ]
  },
  {
    "id": "originationCap",
    "stepId": "step3",
    "order": 302,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_305",
    "stepId": "step3",
    "order": 305,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer Approval Deadline Days",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "h-buyerapproval",
    "stepId": "step3",
    "order": 307,
    "kind": "helper",
    "title": "💡 Buyer Approval Deadline",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Buyer Approval Deadline This is the number of days after the effective date for the buyer to obtain lender approval. A common starting point is 21 days. Shorter can make the offer stronger; longer gives the buyer more time.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "_native_step3_308",
    "stepId": "step3",
    "order": 308,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Buyer Approval Deadline",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails",
      "h-buyerapproval"
    ]
  },
  {
    "id": "buyerApprovalDays",
    "stepId": "step3",
    "order": 309,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "financingDetails"
    ]
  },
  {
    "id": "appraisalAddendumBox",
    "stepId": "step3",
    "order": 310,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_311",
    "stepId": "step3",
    "order": 311,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Appraisal Addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "_native_step3_312",
    "stepId": "step3",
    "order": 312,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Use only with the Third Party Financing Addendum when the transaction does not involve FHA or VA financing. This controls whether the buyer waives appraisal-related termination rights, partially waives them above a value, or adds an extra termination right if appraisal comes in low.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "appraisalAddendumLabel",
    "stepId": "step3",
    "order": 313,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Include appraisal protection terms? Choose one option to continue.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "appraisalAddendumRequired",
    "stepId": "step3",
    "order": 314,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": true,
    "text": "Choose one option to continue.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalAddendumLabel"
    ]
  },
  {
    "id": "_native_step3_316",
    "stepId": "step3",
    "order": 316,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No appraisal addendum Do not include TREC 49-1",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "_native_step3_320",
    "stepId": "step3",
    "order": 320,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No appraisal addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_316"
    ]
  },
  {
    "id": "_native_step3_321",
    "stepId": "step3",
    "order": 321,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Do not include TREC 49-1",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_316"
    ]
  },
  {
    "id": "_native_step3_322",
    "stepId": "step3",
    "order": 322,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Waiver Buyer waives the appraisal-related termination right",
    "caption": "No appraisal addendum Do not include TREC 49-1",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "_native_step3_326",
    "stepId": "step3",
    "order": 326,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Waiver",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_322"
    ]
  },
  {
    "id": "_native_step3_327",
    "stepId": "step3",
    "order": 327,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Buyer waives the appraisal-related termination right",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_322"
    ]
  },
  {
    "id": "_native_step3_328",
    "stepId": "step3",
    "order": 328,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Partial waiver Buyer waives only if appraised value is at least a set amount",
    "caption": "Waiver Buyer waives the appraisal-related termination right",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "_native_step3_332",
    "stepId": "step3",
    "order": 332,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Partial waiver",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_328"
    ]
  },
  {
    "id": "_native_step3_333",
    "stepId": "step3",
    "order": 333,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Buyer waives only if appraised value is at least a set amount",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_328"
    ]
  },
  {
    "id": "_native_step3_334",
    "stepId": "step3",
    "order": 334,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Additional right to terminate Buyer may terminate if appraisal is below a set amount",
    "caption": "Partial waiver Buyer waives only if appraised value is at least a set amount",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "_native_step3_338",
    "stepId": "step3",
    "order": 338,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Additional right to terminate",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_334"
    ]
  },
  {
    "id": "_native_step3_339",
    "stepId": "step3",
    "order": 339,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Buyer may terminate if appraisal is below a set amount",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "_native_step3_334"
    ]
  },
  {
    "id": "appraisalPartialField",
    "stepId": "step3",
    "order": 340,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "_native_step3_342",
    "stepId": "step3",
    "order": 342,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Partial Waiver Appraised Value Minimum ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalPartialField"
    ]
  },
  {
    "id": "appraisalPartialValue",
    "stepId": "step3",
    "order": 343,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Partial Waiver Appraised Value Minimum ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalPartialField"
    ]
  },
  {
    "id": "appraisalAdditionalFields",
    "stepId": "step3",
    "order": 344,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox"
    ]
  },
  {
    "id": "_native_step3_347",
    "stepId": "step3",
    "order": 347,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Termination Deadline Days",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalAdditionalFields"
    ]
  },
  {
    "id": "appraisalTerminateDays",
    "stepId": "step3",
    "order": 348,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Termination Deadline Days",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalAdditionalFields"
    ]
  },
  {
    "id": "_native_step3_350",
    "stepId": "step3",
    "order": 350,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Appraised Value Threshold ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalAdditionalFields"
    ]
  },
  {
    "id": "appraisalTerminateValue",
    "stepId": "step3",
    "order": 351,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Appraised Value Threshold ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "appraisalAddendumBox",
      "appraisalAdditionalFields"
    ]
  },
  {
    "id": "paymentCalcCard",
    "stepId": "step3",
    "order": 352,
    "kind": null,
    "title": "",
    "tag": "details",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_354",
    "stepId": "step3",
    "order": 354,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Optional planning tool",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_355",
    "stepId": "step3",
    "order": 355,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Open this if you want to compare payment assumptions. It does not change your offer terms.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_358",
    "stepId": "step3",
    "order": 358,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Interest Rate (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcInterestRate",
    "stepId": "step3",
    "order": 359,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Interest Rate (%)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_361",
    "stepId": "step3",
    "order": 361,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Loan Term (years)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcLoanYears",
    "stepId": "step3",
    "order": 362,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Loan Term (years)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_364",
    "stepId": "step3",
    "order": 364,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Property Tax Rate (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcTaxRate",
    "stepId": "step3",
    "order": 365,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Property Tax Rate (%)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_367",
    "stepId": "step3",
    "order": 367,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Insurance / year ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcInsuranceYear",
    "stepId": "step3",
    "order": 368,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Insurance / year ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_370",
    "stepId": "step3",
    "order": 370,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "HOA / month ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcHoaMonth",
    "stepId": "step3",
    "order": 371,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "HOA / month ($)",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_374",
    "stepId": "step3",
    "order": 374,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Principal & Interest",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcPI",
    "stepId": "step3",
    "order": 375,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Principal & Interest",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_377",
    "stepId": "step3",
    "order": 377,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Estimated Taxes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcTaxes",
    "stepId": "step3",
    "order": 378,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Estimated Taxes",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_380",
    "stepId": "step3",
    "order": 380,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Estimated Insurance",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcInsurance",
    "stepId": "step3",
    "order": 381,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Estimated Insurance",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_383",
    "stepId": "step3",
    "order": 383,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "HOA",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcHoa",
    "stepId": "step3",
    "order": 384,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "HOA",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_386",
    "stepId": "step3",
    "order": 386,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Estimated Total",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcTotal",
    "stepId": "step3",
    "order": 387,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Estimated Total",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_390",
    "stepId": "step3",
    "order": 390,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Down Payment",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcCashDown",
    "stepId": "step3",
    "order": 391,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Down Payment",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_393",
    "stepId": "step3",
    "order": 393,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Estimated Closing Costs",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcClosingCosts",
    "stepId": "step3",
    "order": 394,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Estimated Closing Costs",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_396",
    "stepId": "step3",
    "order": 396,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Less Seller Concessions",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcSellerCredits",
    "stepId": "step3",
    "order": 397,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Less Seller Concessions",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_399",
    "stepId": "step3",
    "order": 399,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Earnest Money Credit",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcEarnestCredit",
    "stepId": "step3",
    "order": 400,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Earnest Money Credit",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_402",
    "stepId": "step3",
    "order": 402,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Est. Cash Needed",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "calcCashToClose",
    "stepId": "step3",
    "order": 403,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "—",
    "caption": "Est. Cash Needed",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_405",
    "stepId": "step3",
    "order": 405,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Estimate only.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "hofInsurancePartners",
    "stepId": "step3",
    "order": 406,
    "kind": null,
    "title": "",
    "tag": "aside",
    "display": "",
    "hidden": true,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "paymentCalcCard"
    ]
  },
  {
    "id": "_native_step3_408",
    "stepId": "step3",
    "order": 408,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Earnest Money & Option Period",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_409",
    "stepId": "step3",
    "order": 409,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 These are tied to your offer price and inspection timeline. We suggest common starting points, but you can edit them.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_413",
    "stepId": "step3",
    "order": 413,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Earnest Money ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "h-earnest",
    "stepId": "step3",
    "order": 415,
    "kind": "helper",
    "title": "💡 Earnest Money",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Earnest Money A good-faith deposit held by the escrow agent. A common starting point is around 1% of purchase price.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_416",
    "stepId": "step3",
    "order": 416,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Earnest Money",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "h-earnest"
    ]
  },
  {
    "id": "earnestMoney",
    "stepId": "step3",
    "order": 417,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_420",
    "stepId": "step3",
    "order": 420,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Option Fee ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "h-optfee",
    "stepId": "step3",
    "order": 422,
    "kind": "helper",
    "title": "💡 Option Fee",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Option Fee Paid to seller for your unrestricted right to terminate during the option period. Suggested default: $250.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_423",
    "stepId": "step3",
    "order": 423,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Option Fee",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "h-optfee"
    ]
  },
  {
    "id": "optionFee",
    "stepId": "step3",
    "order": 424,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_427",
    "stepId": "step3",
    "order": 427,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Option Period (days)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "h-optdays",
    "stepId": "step3",
    "order": 429,
    "kind": "helper",
    "title": "💡 Option Period",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Option Period Suggested default: 7 days. Shorter can strengthen the offer; longer gives more time for inspections.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_430",
    "stepId": "step3",
    "order": 430,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Option Period",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "h-optdays"
    ]
  },
  {
    "id": "optionDays",
    "stepId": "step3",
    "order": 431,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_433",
    "stepId": "step3",
    "order": 433,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§5A — Escrow Agent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_434",
    "stepId": "step3",
    "order": 434,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 The Escrow Agent holds the earnest money and option fee.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_435",
    "stepId": "step3",
    "order": 435,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15"
    ]
  },
  {
    "id": "_native_step3_437",
    "stepId": "step3",
    "order": 437,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Escrow Agent / Title Company Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_435"
    ]
  },
  {
    "id": "escrowAgent",
    "stepId": "step3",
    "order": 438,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Escrow Agent / Title Company Name",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_435"
    ]
  },
  {
    "id": "_native_step3_440",
    "stepId": "step3",
    "order": 440,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Escrow Agent Address",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_435"
    ]
  },
  {
    "id": "escrowAddress",
    "stepId": "step3",
    "order": 441,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Escrow Agent Address",
    "ancestors": [
      "wizardOverlay",
      "step3",
      "_native_step3_15",
      "_native_step3_435"
    ]
  },
  {
    "id": "step5",
    "stepId": "step5",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step5_6",
    "stepId": "step5",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ HOA",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_7",
    "stepId": "step5",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_6"
    ]
  },
  {
    "id": "_native_step5_8",
    "stepId": "step5",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Contingencies",
    "caption": "✓ HOA",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_9",
    "stepId": "step5",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_8"
    ]
  },
  {
    "id": "_native_step5_10",
    "stepId": "step5",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Addenda",
    "caption": "✓ Contingencies",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_11",
    "stepId": "step5",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_10"
    ]
  },
  {
    "id": "_native_step5_13",
    "stepId": "step5",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Addenda for your offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_14",
    "stepId": "step5",
    "order": 14,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "We only ask follow-up questions when they apply.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_15",
    "stepId": "step5",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Is the property in an HOA?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "h-hoa",
    "stepId": "step5",
    "order": 17,
    "kind": "helper",
    "title": "💡 HOA Addendum",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 HOA Addendum Includes the HOA Addendum when the property is in an HOA or you are not sure.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_18",
    "stepId": "step5",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 HOA Addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "h-hoa"
    ]
  },
  {
    "id": "_native_step5_20",
    "stepId": "step5",
    "order": 20,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — HOA property HOA Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_24",
    "stepId": "step5",
    "order": 24,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — HOA property",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_20"
    ]
  },
  {
    "id": "_native_step5_25",
    "stepId": "step5",
    "order": 25,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "HOA Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_20"
    ]
  },
  {
    "id": "_native_step5_26",
    "stepId": "step5",
    "order": 26,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No HOA No HOA Addendum needed",
    "caption": "Yes — HOA property HOA Addendum included",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_30",
    "stepId": "step5",
    "order": 30,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No HOA",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_26"
    ]
  },
  {
    "id": "_native_step5_31",
    "stepId": "step5",
    "order": 31,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "No HOA Addendum needed",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_26"
    ]
  },
  {
    "id": "_native_step5_32",
    "stepId": "step5",
    "order": 32,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "I'm not sure We'll include it to protect you",
    "caption": "No HOA No HOA Addendum needed",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_36",
    "stepId": "step5",
    "order": 36,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "I'm not sure",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_32"
    ]
  },
  {
    "id": "_native_step5_37",
    "stepId": "step5",
    "order": 37,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "We'll include it to protect you",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_32"
    ]
  },
  {
    "id": "hoaDetails",
    "stepId": "step5",
    "order": 38,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_39",
    "stepId": "step5",
    "order": 39,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails"
    ]
  },
  {
    "id": "_native_step5_42",
    "stepId": "step5",
    "order": 42,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "HOA / POA Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "h-hoa-name",
    "stepId": "step5",
    "order": 44,
    "kind": "helper",
    "title": "💡 HOA / POA Name",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 HOA / POA Name Enter the subdivision association name if known. If you are unsure, use the MLS listing, seller disclosure, HOA addendum, or ask the listing side to confirm before sending.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_45",
    "stepId": "step5",
    "order": 45,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 HOA / POA Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "h-hoa-name"
    ]
  },
  {
    "id": "hoaName",
    "stepId": "step5",
    "order": 46,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_49",
    "stepId": "step5",
    "order": 49,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Who provides subdivision information?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "h-hoa-subdivision",
    "stepId": "step5",
    "order": 51,
    "kind": "helper",
    "title": "💡 Subdivision Information",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Subdivision Information This determines whether seller or buyer obtains the HOA/subdivision information. Seller delivery is common when the buyer has not already received and approved the documents.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_52",
    "stepId": "step5",
    "order": 52,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Subdivision Information",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "h-hoa-subdivision"
    ]
  },
  {
    "id": "hoaSubdivisionInfo",
    "stepId": "step5",
    "order": 53,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_54",
    "stepId": "step5",
    "order": 54,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaSubdivisionInfo"
    ]
  },
  {
    "id": "_native_step5_55",
    "stepId": "step5",
    "order": 55,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller obtains and delivers subdivision information",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaSubdivisionInfo"
    ]
  },
  {
    "id": "_native_step5_56",
    "stepId": "step5",
    "order": 56,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer obtains subdivision information",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaSubdivisionInfo"
    ]
  },
  {
    "id": "_native_step5_57",
    "stepId": "step5",
    "order": 57,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer already received and approved it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaSubdivisionInfo"
    ]
  },
  {
    "id": "_native_step5_58",
    "stepId": "step5",
    "order": 58,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer does not require delivery",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaSubdivisionInfo"
    ]
  },
  {
    "id": "hoaUpdatedResaleField",
    "stepId": "step5",
    "order": 59,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_60",
    "stepId": "step5",
    "order": 60,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Does the buyer require an updated resale certificate?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaUpdatedResaleField"
    ]
  },
  {
    "id": "hoaUpdatedResaleCertificate",
    "stepId": "step5",
    "order": 61,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Does the buyer require an updated resale certificate?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaUpdatedResaleField"
    ]
  },
  {
    "id": "_native_step5_62",
    "stepId": "step5",
    "order": 62,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaUpdatedResaleField",
      "hoaUpdatedResaleCertificate"
    ]
  },
  {
    "id": "_native_step5_63",
    "stepId": "step5",
    "order": 63,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaUpdatedResaleField",
      "hoaUpdatedResaleCertificate"
    ]
  },
  {
    "id": "_native_step5_64",
    "stepId": "step5",
    "order": 64,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaUpdatedResaleField",
      "hoaUpdatedResaleCertificate"
    ]
  },
  {
    "id": "hoaDeliveryDaysField",
    "stepId": "step5",
    "order": 66,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_68",
    "stepId": "step5",
    "order": 68,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Delivery period (days)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaDeliveryDaysField"
    ]
  },
  {
    "id": "h-hoa-days",
    "stepId": "step5",
    "order": 70,
    "kind": "helper",
    "title": "HOA Document Delivery",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "HOA Document Delivery Enter the agreed number of days after the effective date for obtaining the subdivision information.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaDeliveryDaysField"
    ]
  },
  {
    "id": "_native_step5_71",
    "stepId": "step5",
    "order": 71,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "HOA Document Delivery",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaDeliveryDaysField",
      "h-hoa-days"
    ]
  },
  {
    "id": "hoaDays",
    "stepId": "step5",
    "order": 72,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaDeliveryDaysField"
    ]
  },
  {
    "id": "_native_step5_75",
    "stepId": "step5",
    "order": 75,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer fee and reserve limit ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "h-hoa-reserves",
    "stepId": "step5",
    "order": 77,
    "kind": "helper",
    "title": "HOA Fees and Reserves",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "HOA Fees and Reserves Enter the agreed buyer limit for the association charges covered by Paragraph C of the addendum. The form assigns any excess to the seller.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_78",
    "stepId": "step5",
    "order": 78,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "HOA Fees and Reserves",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "h-hoa-reserves"
    ]
  },
  {
    "id": "hoaReserves",
    "stepId": "step5",
    "order": 79,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_82",
    "stepId": "step5",
    "order": 82,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Who pays title company HOA info cost?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "h-hoa-title-cost",
    "stepId": "step5",
    "order": 84,
    "kind": "helper",
    "title": "💡 HOA Info Cost",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 HOA Info Cost If the title company charges for subdivision information, this selects who pays that cost. This is negotiable and can affect buyer/seller closing costs.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_85",
    "stepId": "step5",
    "order": 85,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 HOA Info Cost",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "h-hoa-title-cost"
    ]
  },
  {
    "id": "hoaTitleCost",
    "stepId": "step5",
    "order": 86,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39"
    ]
  },
  {
    "id": "_native_step5_87",
    "stepId": "step5",
    "order": 87,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaTitleCost"
    ]
  },
  {
    "id": "_native_step5_88",
    "stepId": "step5",
    "order": 88,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaTitleCost"
    ]
  },
  {
    "id": "_native_step5_89",
    "stepId": "step5",
    "order": 89,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hoaDetails",
      "_native_step5_39",
      "hoaTitleCost"
    ]
  },
  {
    "id": "_native_step5_90",
    "stepId": "step5",
    "order": 90,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Sale of other property contingency?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "h-sc",
    "stepId": "step5",
    "order": 92,
    "kind": "helper",
    "title": "💡 Sale Contingency",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Sale Contingency Makes your purchase contingent on selling a property you currently own. Weakens offer Use only if necessary",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_93",
    "stepId": "step5",
    "order": 93,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Sale Contingency",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "h-sc"
    ]
  },
  {
    "id": "_native_step5_95",
    "stepId": "step5",
    "order": 95,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Weakens offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "h-sc"
    ]
  },
  {
    "id": "_native_step5_96",
    "stepId": "step5",
    "order": 96,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "Use only if necessary",
    "caption": "Weakens offer",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "h-sc"
    ]
  },
  {
    "id": "_native_step5_98",
    "stepId": "step5",
    "order": 98,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — I need to sell first Sale of Other Property Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_102",
    "stepId": "step5",
    "order": 102,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — I need to sell first",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_98"
    ]
  },
  {
    "id": "_native_step5_103",
    "stepId": "step5",
    "order": 103,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Sale of Other Property Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_98"
    ]
  },
  {
    "id": "_native_step5_104",
    "stepId": "step5",
    "order": 104,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No contingency Stronger offer",
    "caption": "Yes — I need to sell first Sale of Other Property Addendum included",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_108",
    "stepId": "step5",
    "order": 108,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No contingency",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_104"
    ]
  },
  {
    "id": "_native_step5_109",
    "stepId": "step5",
    "order": 109,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Stronger offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_104"
    ]
  },
  {
    "id": "saleContingencyDetails",
    "stepId": "step5",
    "order": 110,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_111",
    "stepId": "step5",
    "order": 111,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails"
    ]
  },
  {
    "id": "_native_step5_113",
    "stepId": "step5",
    "order": 113,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Property You Need to Sell",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "salePropertyAddr",
    "stepId": "step5",
    "order": 114,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Property You Need to Sell",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "_native_step5_117",
    "stepId": "step5",
    "order": 117,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Sale Contingency Deadline",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "saleContingencyDate",
    "stepId": "step5",
    "order": 119,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "_native_step5_121",
    "stepId": "step5",
    "order": 121,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Waiver Days After Seller Notice",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "saleWaiverDays",
    "stepId": "step5",
    "order": 122,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Waiver Days After Seller Notice",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "_native_step5_124",
    "stepId": "step5",
    "order": 124,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Additional Earnest Money if Waived ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "saleAdditionalEarnest",
    "stepId": "step5",
    "order": 125,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Additional Earnest Money if Waived ($)",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "saleContingencyDetails",
      "_native_step5_111"
    ]
  },
  {
    "id": "_native_step5_126",
    "stepId": "step5",
    "order": 126,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Is this a backup offer?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "h-bak",
    "stepId": "step5",
    "order": 128,
    "kind": "helper",
    "title": "💡 Back-Up Contract Addendum",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Back-Up Contract Addendum The property already has an accepted offer but you're submitting as second in line.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_129",
    "stepId": "step5",
    "order": 129,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Back-Up Contract Addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "h-bak"
    ]
  },
  {
    "id": "_native_step5_131",
    "stepId": "step5",
    "order": 131,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — backup offer Back-Up Contract Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_135",
    "stepId": "step5",
    "order": 135,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — backup offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_131"
    ]
  },
  {
    "id": "_native_step5_136",
    "stepId": "step5",
    "order": 136,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Back-Up Contract Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_131"
    ]
  },
  {
    "id": "_native_step5_137",
    "stepId": "step5",
    "order": 137,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No — primary offer Standard offer",
    "caption": "Yes — backup offer Back-Up Contract Addendum included",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_141",
    "stepId": "step5",
    "order": 141,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No — primary offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_137"
    ]
  },
  {
    "id": "_native_step5_142",
    "stepId": "step5",
    "order": 142,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Standard offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_137"
    ]
  },
  {
    "id": "backupDetails",
    "stepId": "step5",
    "order": 143,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_144",
    "stepId": "step5",
    "order": 144,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails"
    ]
  },
  {
    "id": "_native_step5_147",
    "stepId": "step5",
    "order": 147,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "First Contract Date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "bkupFirstContractDate",
    "stepId": "step5",
    "order": 148,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "First Contract Date",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "_native_step5_150",
    "stepId": "step5",
    "order": 150,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Backup Termination Date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "bkupTerminateDate",
    "stepId": "step5",
    "order": 151,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Backup Termination Date",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "_native_step5_154",
    "stepId": "step5",
    "order": 154,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Additional Earnest Money ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "bkupAdditionalEarnest",
    "stepId": "step5",
    "order": 155,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Additional Earnest Money ($)",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "_native_step5_157",
    "stepId": "step5",
    "order": 157,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Additional Option Fee ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "bkupAdditionalOption",
    "stepId": "step5",
    "order": 158,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Additional Option Fee ($)",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "_native_step5_160",
    "stepId": "step5",
    "order": 160,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Days to Deliver Backup Funds",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "bkupAdditionalDays",
    "stepId": "step5",
    "order": 161,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Days to Deliver Backup Funds",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "backupDetails",
      "_native_step5_144"
    ]
  },
  {
    "id": "_native_step5_162",
    "stepId": "step5",
    "order": 162,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Include non-realty personal property?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "h-nonrealty",
    "stepId": "step5",
    "order": 164,
    "kind": "helper",
    "title": "💡 Non-Realty Items Addendum",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Non-Realty Items Addendum Use this when the buyer wants personal property that is not clearly included as a fixture/accessory, such as a refrigerator, washer/dryer, furniture, mounted TVs, patio furniture, or garage fridge. Describe each item carefully.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_165",
    "stepId": "step5",
    "order": 165,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Non-Realty Items Addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "h-nonrealty"
    ]
  },
  {
    "id": "_native_step5_167",
    "stepId": "step5",
    "order": 167,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — include personal property Non-Realty Items Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_171",
    "stepId": "step5",
    "order": 171,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — include personal property",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_167"
    ]
  },
  {
    "id": "_native_step5_172",
    "stepId": "step5",
    "order": 172,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Non-Realty Items Addendum included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_167"
    ]
  },
  {
    "id": "_native_step5_173",
    "stepId": "step5",
    "order": 173,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No non-realty items No personal property addendum",
    "caption": "Yes — include personal property Non-Realty Items Addendum included",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_177",
    "stepId": "step5",
    "order": 177,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No non-realty items",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_173"
    ]
  },
  {
    "id": "_native_step5_178",
    "stepId": "step5",
    "order": 178,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "No personal property addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_173"
    ]
  },
  {
    "id": "nonRealtyDetails",
    "stepId": "step5",
    "order": 179,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_180",
    "stepId": "step5",
    "order": 180,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails"
    ]
  },
  {
    "id": "_native_step5_182",
    "stepId": "step5",
    "order": 182,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Additional Sum for Non-Realty Items ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails",
      "_native_step5_180"
    ]
  },
  {
    "id": "nonRealtyAmount",
    "stepId": "step5",
    "order": 183,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Additional Sum for Non-Realty Items ($)",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails",
      "_native_step5_180"
    ]
  },
  {
    "id": "_native_step5_185",
    "stepId": "step5",
    "order": 185,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Personal Property to Convey",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails",
      "_native_step5_180"
    ]
  },
  {
    "id": "nonRealtyDescription",
    "stepId": "step5",
    "order": 186,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Personal Property to Convey",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails",
      "_native_step5_180"
    ]
  },
  {
    "id": "_native_step5_187",
    "stepId": "step5",
    "order": 187,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Tip: Be specific. Personal property should be described carefully enough that everyone knows exactly what is included.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "nonRealtyDetails",
      "_native_step5_180"
    ]
  },
  {
    "id": "_native_step5_188",
    "stepId": "step5",
    "order": 188,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Do you need environmental review rights?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_190",
    "stepId": "step5",
    "order": 190,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes Include the environmental-assessment addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_194",
    "stepId": "step5",
    "order": 194,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_190"
    ]
  },
  {
    "id": "_native_step5_195",
    "stepId": "step5",
    "order": 195,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Include the environmental-assessment addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_190"
    ]
  },
  {
    "id": "_native_step5_196",
    "stepId": "step5",
    "order": 196,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "Yes Include the environmental-assessment addendum",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_200",
    "stepId": "step5",
    "order": 200,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_196"
    ]
  },
  {
    "id": "environmentalDetails",
    "stepId": "step5",
    "order": 201,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_202",
    "stepId": "step5",
    "order": 202,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Choose the reports the buyer may obtain at the buyer's expense. This prepares the agreed review rights; it does not order reports or assess the property.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails"
    ]
  },
  {
    "id": "environmentalReviewTypes",
    "stepId": "step5",
    "order": 203,
    "kind": null,
    "title": "",
    "tag": "fieldset",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails"
    ]
  },
  {
    "id": "_native_step5_204",
    "stepId": "step5",
    "order": 204,
    "kind": null,
    "title": "",
    "tag": "legend",
    "display": "",
    "hidden": false,
    "text": "Which reviews should be included?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails",
      "environmentalReviewTypes"
    ]
  },
  {
    "id": "_native_step5_205",
    "stepId": "step5",
    "order": 205,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Environmental assessment",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails",
      "environmentalReviewTypes"
    ]
  },
  {
    "id": "_native_step5_207",
    "stepId": "step5",
    "order": 207,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Threatened or endangered species",
    "caption": "Environmental assessment",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails",
      "environmentalReviewTypes"
    ]
  },
  {
    "id": "_native_step5_209",
    "stepId": "step5",
    "order": 209,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Wetlands",
    "caption": "Threatened or endangered species",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails",
      "environmentalReviewTypes"
    ]
  },
  {
    "id": "_native_step5_212",
    "stepId": "step5",
    "order": 212,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Termination period (days after the contract's effective date)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails"
    ]
  },
  {
    "id": "environmentalTerminationDays",
    "stepId": "step5",
    "order": 213,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Termination period (days after the contract's effective date)",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails"
    ]
  },
  {
    "id": "_native_step5_214",
    "stepId": "step5",
    "order": 214,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Review the addendum's report and notice requirements before signing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "environmentalDetails"
    ]
  },
  {
    "id": "_native_step5_215",
    "stepId": "step5",
    "order": 215,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Will the seller reserve mineral rights?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_217",
    "stepId": "step5",
    "order": 217,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes Include the mineral-reservation addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_221",
    "stepId": "step5",
    "order": 221,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_217"
    ]
  },
  {
    "id": "_native_step5_222",
    "stepId": "step5",
    "order": 222,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Include the mineral-reservation addendum",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_217"
    ]
  },
  {
    "id": "_native_step5_223",
    "stepId": "step5",
    "order": 223,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "Yes Include the mineral-reservation addendum",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_227",
    "stepId": "step5",
    "order": 227,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_223"
    ]
  },
  {
    "id": "mineralDetails",
    "stepId": "step5",
    "order": 228,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_229",
    "stepId": "step5",
    "order": 229,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Enter the agreed reservation. The addendum will use this property's address and the parties already entered. Review mineral ownership and these choices with the appropriate professionals before signing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ]
  },
  {
    "id": "_native_step5_231",
    "stepId": "step5",
    "order": 231,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "What will the seller reserve?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ]
  },
  {
    "id": "mineralReservationChoice",
    "stepId": "step5",
    "order": 232,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "What will the seller reserve?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ]
  },
  {
    "id": "_native_step5_233",
    "stepId": "step5",
    "order": 233,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralReservationChoice"
    ]
  },
  {
    "id": "_native_step5_234",
    "stepId": "step5",
    "order": 234,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "All of the mineral estate the seller owns",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralReservationChoice"
    ]
  },
  {
    "id": "_native_step5_235",
    "stepId": "step5",
    "order": 235,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "An undivided percentage of the mineral estate the seller owns",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralReservationChoice"
    ]
  },
  {
    "id": "mineralInterestField",
    "stepId": "step5",
    "order": 236,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ]
  },
  {
    "id": "_native_step5_237",
    "stepId": "step5",
    "order": 237,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Percentage reserved (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralInterestField"
    ]
  },
  {
    "id": "mineralUndividedInterest",
    "stepId": "step5",
    "order": 238,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Percentage reserved (%)",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralInterestField"
    ]
  },
  {
    "id": "_native_step5_240",
    "stepId": "step5",
    "order": 240,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Will the seller waive surface rights for the reserved minerals?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ]
  },
  {
    "id": "mineralSurfaceRights",
    "stepId": "step5",
    "order": 241,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Will the seller waive surface rights for the reserved minerals?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails"
    ]
  },
  {
    "id": "_native_step5_242",
    "stepId": "step5",
    "order": 242,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralSurfaceRights"
    ]
  },
  {
    "id": "_native_step5_243",
    "stepId": "step5",
    "order": 243,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes, waive surface rights",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralSurfaceRights"
    ]
  },
  {
    "id": "_native_step5_244",
    "stepId": "step5",
    "order": 244,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No, retain surface rights",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "mineralDetails",
      "mineralSurfaceRights"
    ]
  },
  {
    "id": "_native_step5_245",
    "stepId": "step5",
    "order": 245,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Are you requesting a hydrostatic plumbing test?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_247",
    "stepId": "step5",
    "order": 247,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes Include the hydrostatic-testing authorization",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_251",
    "stepId": "step5",
    "order": 251,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_247"
    ]
  },
  {
    "id": "_native_step5_252",
    "stepId": "step5",
    "order": 252,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Include the hydrostatic-testing authorization",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_247"
    ]
  },
  {
    "id": "_native_step5_253",
    "stepId": "step5",
    "order": 253,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "Yes Include the hydrostatic-testing authorization",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_257",
    "stepId": "step5",
    "order": 257,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_253"
    ]
  },
  {
    "id": "hydrostaticDetails",
    "stepId": "step5",
    "order": 258,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_259",
    "stepId": "step5",
    "order": 259,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "The buyer pays for the test. Choose who will be responsible for any damage it causes. Both parties must review and sign the authorization. Ask a licensed plumber about the test and its risks.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails"
    ]
  },
  {
    "id": "_native_step5_261",
    "stepId": "step5",
    "order": 261,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Who is responsible for damage caused by the test?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails"
    ]
  },
  {
    "id": "hydrostaticRiskAllocation",
    "stepId": "step5",
    "order": 262,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Who is responsible for damage caused by the test?",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails"
    ]
  },
  {
    "id": "_native_step5_263",
    "stepId": "step5",
    "order": 263,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails",
      "hydrostaticRiskAllocation"
    ]
  },
  {
    "id": "_native_step5_264",
    "stepId": "step5",
    "order": 264,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails",
      "hydrostaticRiskAllocation"
    ]
  },
  {
    "id": "_native_step5_265",
    "stepId": "step5",
    "order": 265,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails",
      "hydrostaticRiskAllocation"
    ]
  },
  {
    "id": "_native_step5_266",
    "stepId": "step5",
    "order": 266,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer up to a stated amount",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails",
      "hydrostaticRiskAllocation"
    ]
  },
  {
    "id": "hydrostaticLimitField",
    "stepId": "step5",
    "order": 267,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails"
    ]
  },
  {
    "id": "_native_step5_268",
    "stepId": "step5",
    "order": 268,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Maximum buyer responsibility ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails",
      "hydrostaticLimitField"
    ]
  },
  {
    "id": "hydrostaticBuyerLiabilityLimit",
    "stepId": "step5",
    "order": 269,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Maximum buyer responsibility ($)",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "hydrostaticDetails",
      "hydrostaticLimitField"
    ]
  },
  {
    "id": "_native_step5_271",
    "stepId": "step5",
    "order": 271,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Optional uploaded disclosure documents",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_272",
    "stepId": "step5",
    "order": 272,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Upload PDF disclosures or listing-side documents to include them with the final offer packet. HomeOfferFlow keeps their labels and order with the packet; review each document before sending.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_273",
    "stepId": "step5",
    "order": 273,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5"
    ]
  },
  {
    "id": "_native_step5_275",
    "stepId": "step5",
    "order": 275,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Upload PDF attachments",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "useSavedSellerDisclosure",
    "stepId": "step5",
    "order": 276,
    "kind": null,
    "title": "",
    "tag": "button",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Upload PDF attachments",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "uploadedDisclosureDocs",
    "stepId": "step5",
    "order": 277,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "_native_step5_278",
    "stepId": "step5",
    "order": 278,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "block",
    "hidden": false,
    "text": "PDF only. Add up to 5 files, 2MB each and 2.5MB combined. We suggest a label from each filename; confirm the labels and order before the packet is generated. Examples: seller disclosure, survey, T-47/T-47.1, HOA docs, PID/MUD notices.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "uploadedDocsList",
    "stepId": "step5",
    "order": 279,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "purchaseDisclosureSelection",
    "stepId": "step5",
    "order": 280,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": true,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "uploadedDocsStatus",
    "stepId": "step5",
    "order": 281,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "uploadedDocsResumeNotice",
    "stepId": "step5",
    "order": 282,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "uploadedDisclosureAckRow",
    "stepId": "step5",
    "order": 283,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "none",
    "hidden": false,
    "text": "I reviewed the uploaded PDFs, labels, and packet order. I have authority to include these documents with this offer, and I understand HomeOfferFlow appends them without creating or interpreting the seller-side form.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273"
    ]
  },
  {
    "id": "uploadedDisclosureAck",
    "stepId": "step5",
    "order": 284,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273",
      "uploadedDisclosureAckRow"
    ]
  },
  {
    "id": "_native_step5_285",
    "stepId": "step5",
    "order": 285,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "I reviewed the uploaded PDFs, labels, and packet order. I have authority to include these documents with this offer, and I understand HomeOfferFlow appends them without creating or interpreting the seller-side form.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step5",
      "_native_step5_273",
      "uploadedDisclosureAckRow"
    ]
  },
  {
    "id": "step6",
    "stepId": "step6",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step6_6",
    "stepId": "step6",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Title",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_7",
    "stepId": "step6",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_6"
    ]
  },
  {
    "id": "_native_step6_8",
    "stepId": "step6",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Survey",
    "caption": "✓ Title",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_9",
    "stepId": "step6",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_8"
    ]
  },
  {
    "id": "_native_step6_10",
    "stepId": "step6",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Disclosures",
    "caption": "✓ Survey",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_11",
    "stepId": "step6",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_10"
    ]
  },
  {
    "id": "_native_step6_13",
    "stepId": "step6",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Title, survey & disclosures",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_14",
    "stepId": "step6",
    "order": 14,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "These questions complete required contract sections.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_15",
    "stepId": "step6",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "§6A — Who pays for Title Insurance?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-titlepayer",
    "stepId": "step6",
    "order": 17,
    "kind": "helper",
    "title": "💡 Owner's Title Policy Premium",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Owner's Title Policy Premium In many Texas resale transactions, the seller pays for the owner's title policy premium, but this is negotiable. Choose the option that matches your offer strategy and confirm with your agent, broker, or attorney if unsure.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_18",
    "stepId": "step6",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Owner's Title Policy Premium",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-titlepayer"
    ]
  },
  {
    "id": "_native_step6_20",
    "stepId": "step6",
    "order": 20,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller pays Common Texas resale default; still negotiable by the parties",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_24",
    "stepId": "step6",
    "order": 24,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Seller pays",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_20"
    ]
  },
  {
    "id": "_native_step6_25",
    "stepId": "step6",
    "order": 25,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Common Texas resale default; still negotiable by the parties",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_20"
    ]
  },
  {
    "id": "_native_step6_26",
    "stepId": "step6",
    "order": 26,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer pays Buyer agrees to take this cost; verify the cash-to-close impact",
    "caption": "Seller pays Common Texas resale default; still negotiable by the parties",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_30",
    "stepId": "step6",
    "order": 30,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Buyer pays",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_26"
    ]
  },
  {
    "id": "_native_step6_31",
    "stepId": "step6",
    "order": 31,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Buyer agrees to take this cost; verify the cash-to-close impact",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_26"
    ]
  },
  {
    "id": "_native_step6_32",
    "stepId": "step6",
    "order": 32,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "§6A(8) — Title policy amendment?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-titleamend",
    "stepId": "step6",
    "order": 34,
    "kind": "helper",
    "title": "💡 Title Policy Amendment",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Title Policy Amendment The amendment can provide additional title-policy coverage if available. If amended, the contract identifies who pays the amendment cost. Many Texas agents select buyer-paid amendment costs when the buyer chooses to reduce seller-paid expenses, but this is a negotiable term and not legal advice.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_35",
    "stepId": "step6",
    "order": 35,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Title Policy Amendment",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-titleamend"
    ]
  },
  {
    "id": "_native_step6_37",
    "stepId": "step6",
    "order": 37,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "(i) Will NOT be amended No title policy amendment cost is added",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_41",
    "stepId": "step6",
    "order": 41,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "(i) Will NOT be amended",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_37"
    ]
  },
  {
    "id": "_native_step6_42",
    "stepId": "step6",
    "order": 42,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "No title policy amendment cost is added",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_37"
    ]
  },
  {
    "id": "_native_step6_43",
    "stepId": "step6",
    "order": 43,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "(ii) Amended — Buyer pays cost Commonly used when buyers choose to reduce seller expenses",
    "caption": "(i) Will NOT be amended No title policy amendment cost is added",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_47",
    "stepId": "step6",
    "order": 47,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "(ii) Amended — Buyer pays cost",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_43"
    ]
  },
  {
    "id": "_native_step6_48",
    "stepId": "step6",
    "order": 48,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Commonly used when buyers choose to reduce seller expenses",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_43"
    ]
  },
  {
    "id": "_native_step6_49",
    "stepId": "step6",
    "order": 49,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "(ii) Amended — Seller pays cost Requests seller to pay the amendment cost",
    "caption": "(ii) Amended — Buyer pays cost Commonly used when buyers choose to reduce seller expenses",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_53",
    "stepId": "step6",
    "order": 53,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "(ii) Amended — Seller pays cost",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_49"
    ]
  },
  {
    "id": "_native_step6_54",
    "stepId": "step6",
    "order": 54,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Requests seller to pay the amendment cost",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_49"
    ]
  },
  {
    "id": "_native_step6_55",
    "stepId": "step6",
    "order": 55,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "§6C — Survey?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-survey",
    "stepId": "step6",
    "order": 57,
    "kind": "helper",
    "title": "💡 Survey Options",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Survey Options A seller's existing survey may be acceptable if it is current enough for the title company and paired with the required declaration. A new survey may be needed if the existing survey is unavailable, outdated, rejected by the title company, or unacceptable to the buyer/lender.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_58",
    "stepId": "step6",
    "order": 58,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Survey Options",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-survey"
    ]
  },
  {
    "id": "_native_step6_60",
    "stepId": "step6",
    "order": 60,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller provides existing survey With T-47.1 Declaration if applicable",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_64",
    "stepId": "step6",
    "order": 64,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Seller provides existing survey",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_60"
    ]
  },
  {
    "id": "_native_step6_65",
    "stepId": "step6",
    "order": 65,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "With T-47.1 Declaration if applicable",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_60"
    ]
  },
  {
    "id": "_native_step6_66",
    "stepId": "step6",
    "order": 66,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer orders new survey Often several hundred dollars; confirm local/title-company cost",
    "caption": "Seller provides existing survey With T-47.1 Declaration if applicable",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_70",
    "stepId": "step6",
    "order": 70,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Buyer orders new survey",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_66"
    ]
  },
  {
    "id": "_native_step6_71",
    "stepId": "step6",
    "order": 71,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Often several hundred dollars; confirm local/title-company cost",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_66"
    ]
  },
  {
    "id": "_native_step6_72",
    "stepId": "step6",
    "order": 72,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No survey required Use only when appropriate for the transaction",
    "caption": "Buyer orders new survey Often several hundred dollars; confirm local/title-company cost",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_76",
    "stepId": "step6",
    "order": 76,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No survey required",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_72"
    ]
  },
  {
    "id": "_native_step6_77",
    "stepId": "step6",
    "order": 77,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Use only when appropriate for the transaction",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_72"
    ]
  },
  {
    "id": "surveyExistingDetails",
    "stepId": "step6",
    "order": 78,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_81",
    "stepId": "step6",
    "order": 81,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Days for seller to provide existing survey",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ]
  },
  {
    "id": "h-survey-days",
    "stepId": "step6",
    "order": 83,
    "kind": "helper",
    "title": "💡 Existing Survey Delivery Timing",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Existing Survey Delivery Timing This field applies only when the seller is providing an existing survey and declaration. Seven days is a common starting point, but timing may vary by seller, title company, and transaction needs.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ]
  },
  {
    "id": "_native_step6_84",
    "stepId": "step6",
    "order": 84,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Existing Survey Delivery Timing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails",
      "h-survey-days"
    ]
  },
  {
    "id": "surveyDays",
    "stepId": "step6",
    "order": 85,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ]
  },
  {
    "id": "_native_step6_88",
    "stepId": "step6",
    "order": 88,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "If existing survey rejected, who pays?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ]
  },
  {
    "id": "h-survey-reject",
    "stepId": "step6",
    "order": 90,
    "kind": "helper",
    "title": "💡 If Existing Survey Is Not Accepted",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 If Existing Survey Is Not Accepted This applies to the existing-survey path only. If the title company or lender rejects the seller's existing survey, this controls who pays for a new one.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ]
  },
  {
    "id": "_native_step6_91",
    "stepId": "step6",
    "order": 91,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 If Existing Survey Is Not Accepted",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails",
      "h-survey-reject"
    ]
  },
  {
    "id": "surveyIfRejectedPaidBy",
    "stepId": "step6",
    "order": 92,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails"
    ]
  },
  {
    "id": "_native_step6_93",
    "stepId": "step6",
    "order": 93,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails",
      "surveyIfRejectedPaidBy"
    ]
  },
  {
    "id": "_native_step6_94",
    "stepId": "step6",
    "order": 94,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails",
      "surveyIfRejectedPaidBy"
    ]
  },
  {
    "id": "_native_step6_95",
    "stepId": "step6",
    "order": 95,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "surveyExistingDetails",
      "surveyIfRejectedPaidBy"
    ]
  },
  {
    "id": "_native_step6_98",
    "stepId": "step6",
    "order": 98,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "§6D — Intended Use (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-intended-use",
    "stepId": "step6",
    "order": 100,
    "kind": "helper",
    "title": "💡 Intended Use",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Intended Use For a standard residential purchase, this is often left blank. If the buyer has a special intended use, confirm with the agent, broker, or attorney before adding language.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_101",
    "stepId": "step6",
    "order": 101,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Intended Use",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-intended-use"
    ]
  },
  {
    "id": "intendedUse",
    "stepId": "step6",
    "order": 102,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_105",
    "stepId": "step6",
    "order": 105,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "MUD / PID Assessment District?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-mud-pid",
    "stepId": "step6",
    "order": 107,
    "kind": "helper",
    "title": "💡 MUD / PID / Assessment District",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 MUD / PID / Assessment District Some Texas properties have special districts or assessments that require notices. If unsure, check the MLS listing, seller disclosure, tax records, or ask the listing side before sending. Upload any notices you want included in this package.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_108",
    "stepId": "step6",
    "order": 108,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 MUD / PID / Assessment District",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-mud-pid"
    ]
  },
  {
    "id": "mudDistrict",
    "stepId": "step6",
    "order": 109,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_110",
    "stepId": "step6",
    "order": 110,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "mudDistrict"
    ]
  },
  {
    "id": "_native_step6_111",
    "stepId": "step6",
    "order": 111,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Yes — property is in a MUD or PID",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "mudDistrict"
    ]
  },
  {
    "id": "_native_step6_112",
    "stepId": "step6",
    "order": 112,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No special assessment district",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "mudDistrict"
    ]
  },
  {
    "id": "_native_step6_113",
    "stepId": "step6",
    "order": 113,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "I'm not sure — confirm with the listing side",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "mudDistrict"
    ]
  },
  {
    "id": "_native_step6_115",
    "stepId": "step6",
    "order": 115,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Lead-Based Paint Check",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_116",
    "stepId": "step6",
    "order": 116,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Was the home built before 1978?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-lead-built",
    "stepId": "step6",
    "order": 118,
    "kind": "helper",
    "title": "💡 Lead-Based Paint Disclosure",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Lead-Based Paint Disclosure TREC Form 56-0 applies to homes built before 1978. If you are not sure, we will include it so the form is not missed.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_119",
    "stepId": "step6",
    "order": 119,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Lead-Based Paint Disclosure",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-lead-built"
    ]
  },
  {
    "id": "_native_step6_121",
    "stepId": "step6",
    "order": 121,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No / built 1978 or later No lead-based paint addendum should be needed",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_125",
    "stepId": "step6",
    "order": 125,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No / built 1978 or later",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_121"
    ]
  },
  {
    "id": "_native_step6_126",
    "stepId": "step6",
    "order": 126,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "No lead-based paint addendum should be needed",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_121"
    ]
  },
  {
    "id": "_native_step6_127",
    "stepId": "step6",
    "order": 127,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — built before 1978 TREC Form 56-0 will be included",
    "caption": "No / built 1978 or later No lead-based paint addendum should be needed",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_131",
    "stepId": "step6",
    "order": 131,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — built before 1978",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_127"
    ]
  },
  {
    "id": "_native_step6_132",
    "stepId": "step6",
    "order": 132,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "TREC Form 56-0 will be included",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_127"
    ]
  },
  {
    "id": "_native_step6_133",
    "stepId": "step6",
    "order": 133,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "I’m not sure We’ll include TREC Form 56-0",
    "caption": "Yes — built before 1978 TREC Form 56-0 will be included",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_137",
    "stepId": "step6",
    "order": 137,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "I’m not sure",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_133"
    ]
  },
  {
    "id": "_native_step6_138",
    "stepId": "step6",
    "order": 138,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "We’ll include TREC Form 56-0",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_133"
    ]
  },
  {
    "id": "leadDisclosureBox",
    "stepId": "step6",
    "order": 139,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_140",
    "stepId": "step6",
    "order": 140,
    "kind": "notice",
    "title": "TREC Form 56-0 will be included in the signing package.",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "TREC Form 56-0 will be included in the signing package. If the seller has already completed it, you can attach that PDF instead. If not, continue—the form will travel with the offer for completion.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox"
    ]
  },
  {
    "id": "_native_step6_141",
    "stepId": "step6",
    "order": 141,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "TREC Form 56-0 will be included in the signing package.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox",
      "_native_step6_140"
    ]
  },
  {
    "id": "leadDisclosureUploadPanel",
    "stepId": "step6",
    "order": 143,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox"
    ]
  },
  {
    "id": "_native_step6_144",
    "stepId": "step6",
    "order": 144,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Attach a completed TREC Form 56-0 (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox",
      "leadDisclosureUploadPanel"
    ]
  },
  {
    "id": "leadDisclosureUpload",
    "stepId": "step6",
    "order": 145,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Attach a completed TREC Form 56-0 (optional)",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox",
      "leadDisclosureUploadPanel"
    ]
  },
  {
    "id": "_native_step6_146",
    "stepId": "step6",
    "order": 146,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "block",
    "hidden": false,
    "text": "PDF only. If you do not have the completed form yet, the blank TREC form will be included automatically.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox",
      "leadDisclosureUploadPanel"
    ]
  },
  {
    "id": "leadDisclosureUploadStatus",
    "stepId": "step6",
    "order": 147,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "leadDisclosureBox",
      "leadDisclosureUploadPanel"
    ]
  },
  {
    "id": "_native_step6_149",
    "stepId": "step6",
    "order": 149,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§7B — Seller's Disclosure Notice",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_150",
    "stepId": "step6",
    "order": 150,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Have you received the Seller's Disclosure Notice?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-seller-disclosure",
    "stepId": "step6",
    "order": 152,
    "kind": "helper",
    "title": "💡 Seller's Disclosure Notice",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Seller's Disclosure Notice If the buyer has not received the Seller's Disclosure Notice, the contract can set a delivery deadline. Some sellers may be exempt. Verify before signing or sending if you are unsure.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_153",
    "stepId": "step6",
    "order": 153,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Seller's Disclosure Notice",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-seller-disclosure"
    ]
  },
  {
    "id": "_native_step6_155",
    "stepId": "step6",
    "order": 155,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — I have received it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_159",
    "stepId": "step6",
    "order": 159,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — I have received it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_155"
    ]
  },
  {
    "id": "_native_step6_160",
    "stepId": "step6",
    "order": 160,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No — I have not received it yet",
    "caption": "Yes — I have received it",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_164",
    "stepId": "step6",
    "order": 164,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No — I have not received it yet",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_160"
    ]
  },
  {
    "id": "_native_step6_165",
    "stepId": "step6",
    "order": 165,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller is exempt Estate sale, foreclosure, new construction, etc.",
    "caption": "No — I have not received it yet",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_169",
    "stepId": "step6",
    "order": 169,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Seller is exempt",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_165"
    ]
  },
  {
    "id": "_native_step6_170",
    "stepId": "step6",
    "order": 170,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Estate sale, foreclosure, new construction, etc.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_165"
    ]
  },
  {
    "id": "discDaysField",
    "stepId": "step6",
    "order": 171,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_173",
    "stepId": "step6",
    "order": 173,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Days for Seller to provide Disclosure",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "discDaysField"
    ]
  },
  {
    "id": "disclosureDays",
    "stepId": "step6",
    "order": 174,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Days for Seller to provide Disclosure",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "discDaysField"
    ]
  },
  {
    "id": "_native_step6_176",
    "stepId": "step6",
    "order": 176,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "§7I — Seller’s Water Disclosure",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "sellerWaterDisclosure",
    "stepId": "step6",
    "order": 177,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "§7I — Seller’s Water Disclosure",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_178",
    "stepId": "step6",
    "order": 178,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer has not received it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "sellerWaterDisclosure"
    ]
  },
  {
    "id": "_native_step6_179",
    "stepId": "step6",
    "order": 179,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer has received it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "sellerWaterDisclosure"
    ]
  },
  {
    "id": "_native_step6_180",
    "stepId": "step6",
    "order": 180,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller is not required to provide it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "sellerWaterDisclosure"
    ]
  },
  {
    "id": "_native_step6_181",
    "stepId": "step6",
    "order": 181,
    "kind": "text",
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Choose the exception only if the listing side confirms all conditions in §7I(3).",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "waterDisclosureDaysField",
    "stepId": "step6",
    "order": 182,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_183",
    "stepId": "step6",
    "order": 183,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Days for seller to provide the water disclosure",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "waterDisclosureDaysField"
    ]
  },
  {
    "id": "waterDisclosureDays",
    "stepId": "step6",
    "order": 184,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Days for seller to provide the water disclosure",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "waterDisclosureDaysField"
    ]
  },
  {
    "id": "sellerWaterProviderField",
    "stepId": "step6",
    "order": 185,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_186",
    "stepId": "step6",
    "order": 186,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "City, district, or water supplier",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "sellerWaterProviderField"
    ]
  },
  {
    "id": "sellerWaterProvider",
    "stepId": "step6",
    "order": 187,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "City, district, or water supplier",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "sellerWaterProviderField"
    ]
  },
  {
    "id": "_native_step6_188",
    "stepId": "step6",
    "order": 188,
    "kind": "text",
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Enter the confirmed provider name for §7I(3)(e).",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "sellerWaterProviderField"
    ]
  },
  {
    "id": "_native_step6_190",
    "stepId": "step6",
    "order": 190,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§7D — Property Condition",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_191",
    "stepId": "step6",
    "order": 191,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Property condition election",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "h-property-condition",
    "stepId": "step6",
    "order": 193,
    "kind": "helper",
    "title": "💡 “As Is” and Inspections",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 “As Is” and Inspections Selecting “As Is” does not prevent the buyer from inspecting the property during the option period. While within the option period, the buyer may perform inspections and may then propose an Amendment requesting repairs, seller credit, or other negotiated changes. The seller is not required to agree to requested changes, and the buyer should review deadlines carefully.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_194",
    "stepId": "step6",
    "order": 194,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 “As Is” and Inspections",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "h-property-condition"
    ]
  },
  {
    "id": "_native_step6_195",
    "stepId": "step6",
    "order": 195,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Many buyers start with “As Is” because it keeps the initial offer cleaner. This does not waive inspection rights during the option period.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_197",
    "stepId": "step6",
    "order": 197,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "As Is You can still inspect during the option period and later propose repairs or credits by amendment",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_201",
    "stepId": "step6",
    "order": 201,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "As Is",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_197"
    ]
  },
  {
    "id": "_native_step6_202",
    "stepId": "step6",
    "order": 202,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "You can still inspect during the option period and later propose repairs or credits by amendment",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_197"
    ]
  },
  {
    "id": "_native_step6_203",
    "stepId": "step6",
    "order": 203,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "As Is — with specific repairs required",
    "caption": "As Is You can still inspect during the option period and later propose repairs or credits by amendment",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_207",
    "stepId": "step6",
    "order": 207,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "As Is — with specific repairs required",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "_native_step6_203"
    ]
  },
  {
    "id": "repairsField",
    "stepId": "step6",
    "order": 208,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "_native_step6_210",
    "stepId": "step6",
    "order": 210,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Specific Repairs or Treatments Required",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "repairsField"
    ]
  },
  {
    "id": "repairsText",
    "stepId": "step6",
    "order": 211,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Specific Repairs or Treatments Required",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "repairsField"
    ]
  },
  {
    "id": "_native_step6_212",
    "stepId": "step6",
    "order": 212,
    "kind": "text",
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "For demolition or another material seller obligation, use attorney-approved contract language rather than relying on a short repair description.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6",
      "repairsField"
    ]
  },
  {
    "id": "hofInspectionPartners",
    "stepId": "step6",
    "order": 213,
    "kind": null,
    "title": "",
    "tag": "section",
    "display": "",
    "hidden": true,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step6"
    ]
  },
  {
    "id": "step7",
    "stepId": "step7",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step7_6",
    "stepId": "step7",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Closing date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_7",
    "stepId": "step7",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_6"
    ]
  },
  {
    "id": "_native_step7_8",
    "stepId": "step7",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Possession",
    "caption": "✓ Closing date",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_9",
    "stepId": "step7",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_8"
    ]
  },
  {
    "id": "_native_step7_10",
    "stepId": "step7",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Seller concessions",
    "caption": "✓ Possession",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_11",
    "stepId": "step7",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_10"
    ]
  },
  {
    "id": "_native_step7_13",
    "stepId": "step7",
    "order": 13,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Closing details",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_14",
    "stepId": "step7",
    "order": 14,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "A few final deal terms before review.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_15",
    "stepId": "step7",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_18",
    "stepId": "step7",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Target Closing Date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "h-closing-date",
    "stepId": "step7",
    "order": 20,
    "kind": "helper",
    "title": "💡 Closing Date",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Closing Date Choose a date that works with the lender, title company, agent, and the parties. If it falls on a weekend or banking holiday, confirm the practical funding timeline before sending.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_21",
    "stepId": "step7",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Closing Date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "h-closing-date"
    ]
  },
  {
    "id": "closingDate",
    "stepId": "step7",
    "order": 23,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_26",
    "stepId": "step7",
    "order": 26,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Possession",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "h-possession",
    "stepId": "step7",
    "order": 28,
    "kind": "helper",
    "title": "💡 Possession Timing",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Possession Timing The purchase contract provides for possession upon closing and funding unless a temporary lease applies. Use a buyer's temporary lease for occupancy before closing, or a seller's temporary lease if the seller stays after closing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_29",
    "stepId": "step7",
    "order": 29,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Possession Timing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "h-possession"
    ]
  },
  {
    "id": "possession",
    "stepId": "step7",
    "order": 30,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_31",
    "stepId": "step7",
    "order": 31,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Select...",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "possession"
    ]
  },
  {
    "id": "_native_step7_32",
    "stepId": "step7",
    "order": 32,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": true,
    "text": "Upon closing and funding",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "possession"
    ]
  },
  {
    "id": "_native_step7_33",
    "stepId": "step7",
    "order": 33,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Upon closing and funding",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "possession"
    ]
  },
  {
    "id": "_native_step7_34",
    "stepId": "step7",
    "order": 34,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Seller remains temporarily after closing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "possession"
    ]
  },
  {
    "id": "_native_step7_35",
    "stepId": "step7",
    "order": 35,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Buyer occupies temporarily before closing",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "possession"
    ]
  },
  {
    "id": "sellerSigningFields",
    "stepId": "step7",
    "order": 36,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_37",
    "stepId": "step7",
    "order": 37,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Who will sign for the seller? Each signer receives a separate invitation at the same time.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "_native_step7_39",
    "stepId": "step7",
    "order": 39,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 1 full name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "seller1Name",
    "stepId": "step7",
    "order": 40,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 1 full name",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "_native_step7_42",
    "stepId": "step7",
    "order": 42,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 1 email",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "seller1Email",
    "stepId": "step7",
    "order": 43,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 1 email",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "_native_step7_45",
    "stepId": "step7",
    "order": 45,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 2 full name (if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "seller2Name",
    "stepId": "step7",
    "order": 46,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 2 full name (if applicable)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "_native_step7_48",
    "stepId": "step7",
    "order": 48,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller 2 email (if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "seller2Email",
    "stepId": "step7",
    "order": 49,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller 2 email (if applicable)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerSigningFields"
    ]
  },
  {
    "id": "sellerTemporaryLeaseFields",
    "stepId": "step7",
    "order": 50,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_51",
    "stepId": "step7",
    "order": 51,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Seller's Temporary Residential Lease",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields"
    ]
  },
  {
    "id": "_native_step7_52",
    "stepId": "step7",
    "order": 52,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Buyers sign as landlords; sellers sign as tenants. Everyone receives a signing link at the same time.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields"
    ]
  },
  {
    "id": "_native_step7_53",
    "stepId": "step7",
    "order": 53,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields"
    ]
  },
  {
    "id": "_native_step7_55",
    "stepId": "step7",
    "order": 55,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller / tenant mailing address",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerMailAddr",
    "stepId": "step7",
    "order": 56,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller / tenant mailing address",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_58",
    "stepId": "step7",
    "order": 58,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Seller / tenant phone",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerPhone",
    "stepId": "step7",
    "order": 59,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Seller / tenant phone",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_61",
    "stepId": "step7",
    "order": 61,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Lease termination date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseTerminationDate",
    "stepId": "step7",
    "order": 62,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Lease termination date",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_64",
    "stepId": "step7",
    "order": 64,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Daily rent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseRentPerDay",
    "stepId": "step7",
    "order": 65,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Daily rent",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_67",
    "stepId": "step7",
    "order": 67,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Security deposit",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseDeposit",
    "stepId": "step7",
    "order": 68,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Security deposit",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_70",
    "stepId": "step7",
    "order": 70,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Utilities buyer / landlord will pay",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseUtilitiesPaidByBuyer",
    "stepId": "step7",
    "order": 71,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Utilities buyer / landlord will pay",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_73",
    "stepId": "step7",
    "order": 73,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Permitted pets",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeasePetsAllowed",
    "stepId": "step7",
    "order": 74,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Permitted pets",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_76",
    "stepId": "step7",
    "order": 76,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Holdover charge per day",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "sellerTemporaryLeaseHoldoverPerDay",
    "stepId": "step7",
    "order": 77,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Holdover charge per day",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields",
      "_native_step7_53"
    ]
  },
  {
    "id": "_native_step7_79",
    "stepId": "step7",
    "order": 79,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Lease special provisions",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields"
    ]
  },
  {
    "id": "sellerTemporaryLeaseSpecialProvisions",
    "stepId": "step7",
    "order": 80,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Lease special provisions",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "sellerTemporaryLeaseFields"
    ]
  },
  {
    "id": "buyerTemporaryLeaseFields",
    "stepId": "step7",
    "order": 81,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_82",
    "stepId": "step7",
    "order": 82,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Buyer's Temporary Residential Lease",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields"
    ]
  },
  {
    "id": "_native_step7_83",
    "stepId": "step7",
    "order": 83,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "For buyer occupancy before closing, for up to 90 days. The buyer is the tenant; the seller is the landlord. Enter the agreed lease terms.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields"
    ]
  },
  {
    "id": "_native_step7_84",
    "stepId": "step7",
    "order": 84,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields"
    ]
  },
  {
    "id": "_native_step7_86",
    "stepId": "step7",
    "order": 86,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Lease start date",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseStartDate",
    "stepId": "step7",
    "order": 87,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Lease start date",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "_native_step7_89",
    "stepId": "step7",
    "order": 89,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Daily rent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseRentPerDay",
    "stepId": "step7",
    "order": 90,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Daily rent",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "_native_step7_92",
    "stepId": "step7",
    "order": 92,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Total rent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseTotalRent",
    "stepId": "step7",
    "order": 93,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Total rent",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "_native_step7_95",
    "stepId": "step7",
    "order": 95,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Security deposit",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseDeposit",
    "stepId": "step7",
    "order": 96,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Security deposit",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "_native_step7_98",
    "stepId": "step7",
    "order": 98,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Utilities seller / landlord will pay",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseUtilitiesPaidBySeller",
    "stepId": "step7",
    "order": 99,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Utilities seller / landlord will pay",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "_native_step7_101",
    "stepId": "step7",
    "order": 101,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Permitted pets",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeasePetsAllowed",
    "stepId": "step7",
    "order": 102,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Permitted pets",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "_native_step7_104",
    "stepId": "step7",
    "order": 104,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Holdover charge per day",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "buyerTemporaryLeaseHoldoverPerDay",
    "stepId": "step7",
    "order": 105,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Holdover charge per day",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields",
      "_native_step7_84"
    ]
  },
  {
    "id": "_native_step7_107",
    "stepId": "step7",
    "order": 107,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Lease special provisions",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields"
    ]
  },
  {
    "id": "buyerTemporaryLeaseSpecialProvisions",
    "stepId": "step7",
    "order": 108,
    "kind": null,
    "title": "",
    "tag": "textarea",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Lease special provisions",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "buyerTemporaryLeaseFields"
    ]
  },
  {
    "id": "_native_step7_111",
    "stepId": "step7",
    "order": 111,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Title Company (optional)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "h-title-company",
    "stepId": "step7",
    "order": 113,
    "kind": "helper",
    "title": "💡 Title Company",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "💡 Title Company This is the title/escrow company requested for the transaction. Buyer and seller can negotiate title company selection. Agents may also use brokerage-preferred defaults if appropriate.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_114",
    "stepId": "step7",
    "order": 114,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "💡 Title Company",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15",
      "h-title-company"
    ]
  },
  {
    "id": "titleCompany",
    "stepId": "step7",
    "order": 115,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_15"
    ]
  },
  {
    "id": "_native_step7_117",
    "stepId": "step7",
    "order": 117,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§8 — Buyer's Agent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "homebuyerAgentQuestion",
    "stepId": "step7",
    "order": 118,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_119",
    "stepId": "step7",
    "order": 119,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Are you already working with a buyer's agent on this offer?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion"
    ]
  },
  {
    "id": "_native_step7_121",
    "stepId": "step7",
    "order": 121,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No — I'm preparing this myself Continue with the guided offer builder",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion"
    ]
  },
  {
    "id": "_native_step7_125",
    "stepId": "step7",
    "order": 125,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No — I'm preparing this myself",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion",
      "_native_step7_121"
    ]
  },
  {
    "id": "_native_step7_126",
    "stepId": "step7",
    "order": 126,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Continue with the guided offer builder",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion",
      "_native_step7_121"
    ]
  },
  {
    "id": "_native_step7_127",
    "stepId": "step7",
    "order": 127,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — I already have an agent You can still use HomeOfferFlow to organize a clear offer",
    "caption": "No — I'm preparing this myself Continue with the guided offer builder",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion"
    ]
  },
  {
    "id": "_native_step7_131",
    "stepId": "step7",
    "order": 131,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — I already have an agent",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion",
      "_native_step7_127"
    ]
  },
  {
    "id": "_native_step7_132",
    "stepId": "step7",
    "order": 132,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "You can still use HomeOfferFlow to organize a clear offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion",
      "_native_step7_127"
    ]
  },
  {
    "id": "agentSoftNote",
    "stepId": "step7",
    "order": 133,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "HomeOfferFlow can still help you organize your offer terms and prepare a clear offer package. We recommend sharing the completed offer with your agent before submitting.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homebuyerAgentQuestion"
    ]
  },
  {
    "id": "agentPathInfoHeader",
    "stepId": "step7",
    "order": 134,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_135",
    "stepId": "step7",
    "order": 135,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Your Agent Details",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentPathInfoHeader"
    ]
  },
  {
    "id": "_native_step7_136",
    "stepId": "step7",
    "order": 136,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "This information will be used in the broker information section of the offer packet.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentPathInfoHeader"
    ]
  },
  {
    "id": "agentFields",
    "stepId": "step7",
    "order": 137,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_138",
    "stepId": "step7",
    "order": 138,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields"
    ]
  },
  {
    "id": "_native_step7_141",
    "stepId": "step7",
    "order": 141,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Agent Name",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "agentName",
    "stepId": "step7",
    "order": 142,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Agent Name",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_144",
    "stepId": "step7",
    "order": 144,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "TX License No.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "agentLicense",
    "stepId": "step7",
    "order": 145,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "TX License No.",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_148",
    "stepId": "step7",
    "order": 148,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Agent Email",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "agentEmail",
    "stepId": "step7",
    "order": 149,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Agent Email",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_151",
    "stepId": "step7",
    "order": 151,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Agent Phone",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "agentPhone",
    "stepId": "step7",
    "order": 152,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Agent Phone",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_155",
    "stepId": "step7",
    "order": 155,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Brokerage / Team Name (if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_156",
    "stepId": "step7",
    "order": 156,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "(if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138",
      "_native_step7_155"
    ]
  },
  {
    "id": "agentBrokerage",
    "stepId": "step7",
    "order": 157,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Brokerage / Team Name (if applicable)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_159",
    "stepId": "step7",
    "order": 159,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Brokerage License No. (if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_160",
    "stepId": "step7",
    "order": 160,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "(if applicable)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138",
      "_native_step7_159"
    ]
  },
  {
    "id": "agentBrokerLicense",
    "stepId": "step7",
    "order": 161,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Brokerage License No. (if applicable)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "agentFields",
      "_native_step7_138"
    ]
  },
  {
    "id": "_native_step7_163",
    "stepId": "step7",
    "order": 163,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "§12B(2) — Buyer pays toward seller’s broker",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "buyerBrokerCompType",
    "stepId": "step7",
    "order": 164,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "§12B(2) — Buyer pays toward seller’s broker",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_165",
    "stepId": "step7",
    "order": 165,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "No buyer contribution",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompType"
    ]
  },
  {
    "id": "_native_step7_166",
    "stepId": "step7",
    "order": 166,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Dollar amount",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompType"
    ]
  },
  {
    "id": "_native_step7_167",
    "stepId": "step7",
    "order": 167,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "Percentage of sales price",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompType"
    ]
  },
  {
    "id": "buyerBrokerCompHelp",
    "stepId": "step7",
    "order": 168,
    "kind": "text",
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Use this for a buyer contribution to compensation the seller owes their broker. Use the buyer representation agreement for compensation the buyer owes their own broker.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "buyerBrokerCompAmountField",
    "stepId": "step7",
    "order": 169,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_170",
    "stepId": "step7",
    "order": 170,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer contribution ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompAmountField"
    ]
  },
  {
    "id": "buyerBrokerCompAmount",
    "stepId": "step7",
    "order": 171,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Buyer contribution ($)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompAmountField"
    ]
  },
  {
    "id": "buyerBrokerCompPercentField",
    "stepId": "step7",
    "order": 172,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_173",
    "stepId": "step7",
    "order": 173,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Buyer contribution (%)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompPercentField"
    ]
  },
  {
    "id": "buyerBrokerCompPercent",
    "stepId": "step7",
    "order": 174,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Buyer contribution (%)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "buyerBrokerCompPercentField"
    ]
  },
  {
    "id": "_native_step7_176",
    "stepId": "step7",
    "order": 176,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§12A(1)(c) — Seller Concessions",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "unrepresentedConcessionTip",
    "stepId": "step7",
    "order": 177,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_178",
    "stepId": "step7",
    "order": 178,
    "kind": "heading",
    "title": "",
    "tag": "h4",
    "display": "",
    "hidden": false,
    "text": "Smart negotiation idea",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "unrepresentedConcessionTip"
    ]
  },
  {
    "id": "_native_step7_179",
    "stepId": "step7",
    "order": 179,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Because you are not using a buyer’s agent, some buyers choose to request seller-paid concessions or closing cost help. This is optional and depends on the property, market, and seller.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "unrepresentedConcessionTip"
    ]
  },
  {
    "id": "_native_step7_185",
    "stepId": "step7",
    "order": 185,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Are you requesting seller concessions?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_187",
    "stepId": "step7",
    "order": 187,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No — not requesting concessions Stronger offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_191",
    "stepId": "step7",
    "order": 191,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No — not requesting concessions",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_187"
    ]
  },
  {
    "id": "_native_step7_192",
    "stepId": "step7",
    "order": 192,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Stronger offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_187"
    ]
  },
  {
    "id": "_native_step7_193",
    "stepId": "step7",
    "order": 193,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — requesting seller concessions",
    "caption": "No — not requesting concessions Stronger offer",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_197",
    "stepId": "step7",
    "order": 197,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — requesting seller concessions",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_193"
    ]
  },
  {
    "id": "concessionsField",
    "stepId": "step7",
    "order": 198,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_200",
    "stepId": "step7",
    "order": 200,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Concession Amount ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "concessionsField"
    ]
  },
  {
    "id": "concessionAmount",
    "stepId": "step7",
    "order": 201,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Concession Amount ($)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "concessionsField"
    ]
  },
  {
    "id": "_native_step7_203",
    "stepId": "step7",
    "order": 203,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "§7H — Home Warranty",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_205",
    "stepId": "step7",
    "order": 205,
    "kind": "heading",
    "title": "",
    "tag": "h4",
    "display": "",
    "hidden": false,
    "text": "Optional protection request",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_206",
    "stepId": "step7",
    "order": 206,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Many buyers request a one-year residential service contract/home warranty to help cover unexpected repair costs after closing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_211",
    "stepId": "step7",
    "order": 211,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Would you like to request a seller-paid home warranty?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_213",
    "stepId": "step7",
    "order": 213,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "No home warranty request",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_217",
    "stepId": "step7",
    "order": 217,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "No home warranty request",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_213"
    ]
  },
  {
    "id": "_native_step7_218",
    "stepId": "step7",
    "order": 218,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Yes — ask seller to pay Fills Section 7H",
    "caption": "No home warranty request",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_222",
    "stepId": "step7",
    "order": 222,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Yes — ask seller to pay",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_218"
    ]
  },
  {
    "id": "_native_step7_223",
    "stepId": "step7",
    "order": 223,
    "kind": null,
    "title": "",
    "tag": "small",
    "display": "",
    "hidden": false,
    "text": "Fills Section 7H",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "_native_step7_218"
    ]
  },
  {
    "id": "homeWarrantyField",
    "stepId": "step7",
    "order": 224,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7"
    ]
  },
  {
    "id": "_native_step7_226",
    "stepId": "step7",
    "order": 226,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Home Warranty Amount ($)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homeWarrantyField"
    ]
  },
  {
    "id": "homeWarrantyAmount",
    "stepId": "step7",
    "order": 227,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Home Warranty Amount ($)",
    "ancestors": [
      "wizardOverlay",
      "step7",
      "homeWarrantyField"
    ]
  },
  {
    "id": "step8",
    "stepId": "step8",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step8_6",
    "stepId": "step8",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Competitiveness",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "_native_step8_7",
    "stepId": "step8",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8",
      "_native_step8_6"
    ]
  },
  {
    "id": "_native_step8_8",
    "stepId": "step8",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Market leverage",
    "caption": "✓ Competitiveness",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "_native_step8_9",
    "stepId": "step8",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8",
      "_native_step8_8"
    ]
  },
  {
    "id": "_native_step8_10",
    "stepId": "step8",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Final check",
    "caption": "✓ Market leverage",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "_native_step8_11",
    "stepId": "step8",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8",
      "_native_step8_10"
    ]
  },
  {
    "id": "_native_step8_12",
    "stepId": "step8",
    "order": 12,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Review your offer",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "reviewStepDescription",
    "stepId": "step8",
    "order": 13,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Check everything carefully. Use Back to correct any field before continuing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "reviewReadyNotice",
    "stepId": "step8",
    "order": 14,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "✅ Your Texas offer package is ready to review. When you continue, you’ll review the one-time $99 checkout. After payment, HomeOfferFlow generates the documents and sends the buyer-side signing request.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "reviewSummary",
    "stepId": "step8",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "purchaseDisclosureReview",
    "stepId": "step8",
    "order": 16,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": true,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "inlineAiOfferReview",
    "stepId": "step8",
    "order": 17,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "backupReviewWarning",
    "stepId": "step8",
    "order": 18,
    "kind": "notice",
    "title": "Back-up offer selected.",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "Back-up offer selected. Confirm the listing agent has provided the first contract date and backup termination deadline before submitting.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "_native_step8_19",
    "stepId": "step8",
    "order": 19,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Back-up offer selected.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8",
      "backupReviewWarning"
    ]
  },
  {
    "id": "reviewDeliveryExpectation",
    "stepId": "step8",
    "order": 23,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "After payment, HomeOfferFlow will generate your Texas offer packet and email it to you. You may also receive a separate SignWell email for buyer-side signatures.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "reviewSigningExpectation",
    "stepId": "step8",
    "order": 24,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Buyer-side signing only: HomeOfferFlow sends buyer signatures, buyer dates, and buyer initials. Seller signatures and seller initials are handled by the seller/listing side after submission or acceptance.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "reviewRevisionExpectation",
    "stepId": "step8",
    "order": 25,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "This is a one-time generated offer packet. If the seller or listing agent asks for changes, counteroffers, amendments, or a signature request, ask the listing agent or seller side to prepare the revised documents and send them back to you for review/signature.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "_native_step8_26",
    "stepId": "step8",
    "order": 26,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Review everything carefully before signing. If you are unsure, consider using a qualified real estate agent, attorney, or professional review before moving forward.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "_native_step8_27",
    "stepId": "step8",
    "order": 27,
    "kind": "notice",
    "title": "Before you submit:",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "⚠️ Before you submit: This is a legally binding document. We strongly recommend having a licensed Texas agent or attorney review before sending.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8"
    ]
  },
  {
    "id": "_native_step8_28",
    "stepId": "step8",
    "order": 28,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Before you submit:",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step8",
      "_native_step8_27"
    ]
  },
  {
    "id": "stepSuccess",
    "stepId": "stepSuccess",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "successHeading",
    "stepId": "stepSuccess",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Your offer packet",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "successMessage",
    "stepId": "stepSuccess",
    "order": 8,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Review your document delivery and signing status below.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "successCheckoutHelp",
    "stepId": "stepSuccess",
    "order": 9,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": true,
    "text": "If your receipt or offer packet doesn’t arrive after you check spam, contact HomeOfferFlow support before starting another checkout.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "successPendingDocuments",
    "stepId": "stepSuccess",
    "order": 11,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": true,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "successBrokerageBrand",
    "stepId": "stepSuccess",
    "order": 12,
    "kind": "notice",
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "_native_stepSuccess_13",
    "stepId": "stepSuccess",
    "order": 13,
    "kind": "notice",
    "title": "Next steps",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "Next steps 1. Check the delivery email shown below for your HomeOfferFlow offer packet. 2. Watch for a separate SignWell email if buyer-side signatures are enabled. 3. Review the PDF carefully before sending, signing, or relying on it. 4. If the seller or listing agent sends revised documents later, compare them carefully before signing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "_native_stepSuccess_14",
    "stepId": "stepSuccess",
    "order": 14,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Next steps",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "_native_stepSuccess_13"
    ]
  },
  {
    "id": "successDeliveryStep",
    "stepId": "stepSuccess",
    "order": 16,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "1. Check the delivery email shown below for your HomeOfferFlow offer packet.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "_native_stepSuccess_13"
    ]
  },
  {
    "id": "successSignatureStep",
    "stepId": "stepSuccess",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "2. Watch for a separate SignWell email if buyer-side signatures are enabled.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "_native_stepSuccess_13"
    ]
  },
  {
    "id": "successRevisionStep",
    "stepId": "stepSuccess",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "4. If the seller or listing agent sends revised documents later, compare them carefully before signing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "_native_stepSuccess_13"
    ]
  },
  {
    "id": "successEmailBox",
    "stepId": "stepSuccess",
    "order": 22,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "successEmailLabel",
    "stepId": "stepSuccess",
    "order": 23,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "successEmailBox"
    ]
  },
  {
    "id": "successEmail",
    "stepId": "stepSuccess",
    "order": 24,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "successEmailBox"
    ]
  },
  {
    "id": "nowWhatPartnerJourney",
    "stepId": "stepSuccess",
    "order": 25,
    "kind": null,
    "title": "",
    "tag": "section",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "nowWhatTitle",
    "stepId": "stepSuccess",
    "order": 28,
    "kind": "heading",
    "title": "",
    "tag": "h3",
    "display": "",
    "hidden": false,
    "text": "Now what?",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "_native_stepSuccess_29",
    "stepId": "stepSuccess",
    "order": 29,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Use this as a practical checklist after your offer is sent. Local provider listings are optional resources from HomeOfferFlow—not required selections or transaction advice.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "nowWhatTimeline",
    "stepId": "stepSuccess",
    "order": 30,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "nowWhatCalendarAction",
    "stepId": "stepSuccess",
    "order": 31,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": true,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "_native_stepSuccess_33",
    "stepId": "stepSuccess",
    "order": 33,
    "kind": "heading",
    "title": "",
    "tag": "h4",
    "display": "",
    "hidden": false,
    "text": "Explore local help when you need it",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "nowWhatPartnerFilters",
    "stepId": "stepSuccess",
    "order": 34,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "flex",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "nowWhatPartnerSearch",
    "stepId": "stepSuccess",
    "order": 35,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney",
      "nowWhatPartnerFilters"
    ]
  },
  {
    "id": "nowWhatPartnerCategory",
    "stepId": "stepSuccess",
    "order": 36,
    "kind": null,
    "title": "",
    "tag": "select",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney",
      "nowWhatPartnerFilters"
    ]
  },
  {
    "id": "_native_stepSuccess_37",
    "stepId": "stepSuccess",
    "order": 37,
    "kind": null,
    "title": "",
    "tag": "option",
    "display": "",
    "hidden": false,
    "text": "All categories",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney",
      "nowWhatPartnerFilters",
      "nowWhatPartnerCategory"
    ]
  },
  {
    "id": "nowWhatPartnerDirectory",
    "stepId": "stepSuccess",
    "order": 38,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "_native_stepSuccess_40",
    "stepId": "stepSuccess",
    "order": 40,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "You are free to choose any provider or none. HomeOfferFlow does not require a provider and does not change your offer, closing, lender, title, inspection, or repair decisions.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess",
      "nowWhatPartnerJourney"
    ]
  },
  {
    "id": "successPrimaryAction",
    "stepId": "stepSuccess",
    "order": 42,
    "kind": null,
    "title": "",
    "tag": "button",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "_native_stepSuccess_44",
    "stepId": "stepSuccess",
    "order": 44,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "If you don’t see the email within a few minutes, check spam/promotions. SignWell signature requests may arrive as a separate email.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "stepSuccess"
    ]
  },
  {
    "id": "step9",
    "stepId": "step9",
    "order": 0,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay"
    ]
  },
  {
    "id": "_native_step9_6",
    "stepId": "step9",
    "order": 6,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Stripe checkout",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_7",
    "stepId": "step9",
    "order": 7,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "_native_step9_6"
    ]
  },
  {
    "id": "_native_step9_8",
    "stepId": "step9",
    "order": 8,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ PDF packet",
    "caption": "✓ Stripe checkout",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_9",
    "stepId": "step9",
    "order": 9,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "_native_step9_8"
    ]
  },
  {
    "id": "_native_step9_10",
    "stepId": "step9",
    "order": 10,
    "kind": null,
    "title": "✓",
    "tag": "span",
    "display": "",
    "hidden": false,
    "text": "✓ Signing email",
    "caption": "✓ PDF packet",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_11",
    "stepId": "step9",
    "order": 11,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "✓",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "_native_step9_10"
    ]
  },
  {
    "id": "_native_step9_12",
    "stepId": "step9",
    "order": 12,
    "kind": null,
    "title": "",
    "tag": "h2",
    "display": "",
    "hidden": false,
    "text": "Review your packet",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_13",
    "stepId": "step9",
    "order": 13,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Your self-service Texas buyer-offer packet is ready to purchase for $99.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "paymentCheckoutReturnNotice",
    "stepId": "step9",
    "order": 14,
    "kind": "notice",
    "title": "Your offer is still saved.",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "Your offer is still saved. Checkout was not completed, and no charge was made. To resume, confirm the one-time packet acknowledgement and receipt email below; payment is not restarted until you submit your application. You can review and update those details before resuming. Review confirmations and resume secure checkout",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_15",
    "stepId": "step9",
    "order": 15,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Your offer is still saved.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "paymentCheckoutReturnNotice"
    ]
  },
  {
    "id": "paymentCheckoutResumeHelp",
    "stepId": "step9",
    "order": 17,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "block",
    "hidden": false,
    "text": "You can review and update those details before resuming.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "paymentCheckoutReturnNotice"
    ]
  },
  {
    "id": "paymentCheckoutResumeButton",
    "stepId": "step9",
    "order": 18,
    "kind": null,
    "title": "",
    "tag": "button",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "You can review and update those details before resuming.",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "paymentCheckoutReturnNotice"
    ]
  },
  {
    "id": "packetGenerationRecoveryNotice",
    "stepId": "step9",
    "order": 19,
    "kind": "notice",
    "title": "Check your packet status.",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "Check your packet status. View next step",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_20",
    "stepId": "step9",
    "order": 20,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Check your packet status.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "packetGenerationRecoveryNotice"
    ]
  },
  {
    "id": "packetGenerationRecoveryMessage",
    "stepId": "step9",
    "order": 21,
    "kind": null,
    "title": "",
    "tag": "span",
    "display": "block",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "packetGenerationRecoveryNotice"
    ]
  },
  {
    "id": "packetGenerationRetryButton",
    "stepId": "step9",
    "order": 22,
    "kind": null,
    "title": "",
    "tag": "button",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "packetGenerationRecoveryNotice"
    ]
  },
  {
    "id": "plan-self",
    "stepId": "step9",
    "order": 24,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_33",
    "stepId": "step9",
    "order": 33,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "Important",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_34",
    "stepId": "step9",
    "order": 34,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "HomeOfferFlow does not include an agent, broker, or attorney review service with this purchase. Review your packet with the licensed professional of your choice before submitting if you want professional advice.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "selectedPlanDisplay",
    "stepId": "step9",
    "order": 35,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "none",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "selectedPlanName",
    "stepId": "step9",
    "order": 37,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "selectedPlanDisplay"
    ]
  },
  {
    "id": "selectedPlanPrice",
    "stepId": "step9",
    "order": 38,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "selectedPlanDisplay"
    ]
  },
  {
    "id": "_native_step9_41",
    "stepId": "step9",
    "order": 41,
    "kind": null,
    "title": "",
    "tag": "strong",
    "display": "",
    "hidden": false,
    "text": "Stripe",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "oneTimePacketAckRow",
    "stepId": "step9",
    "order": 44,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "oneTimePacketAck",
    "stepId": "step9",
    "order": 45,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "oneTimePacketAckRow"
    ]
  },
  {
    "id": "_native_step9_46",
    "stepId": "step9",
    "order": 46,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "I understand this purchase creates a one-time generated offer packet. I am responsible for reviewing any later changes, counteroffers, amendments, or signature requests before signing.",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "oneTimePacketAckRow"
    ]
  },
  {
    "id": "_native_step9_47",
    "stepId": "step9",
    "order": 47,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_49",
    "stepId": "step9",
    "order": 49,
    "kind": null,
    "title": "",
    "tag": "label",
    "display": "",
    "hidden": false,
    "text": "Email Address (receipt + download)",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "_native_step9_47"
    ]
  },
  {
    "id": "paymentEmail",
    "stepId": "step9",
    "order": 50,
    "kind": null,
    "title": "",
    "tag": "input",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "Email Address (receipt + download)",
    "ancestors": [
      "wizardOverlay",
      "step9",
      "_native_step9_47"
    ]
  },
  {
    "id": "paymentActionStatus",
    "stepId": "step9",
    "order": 51,
    "kind": null,
    "title": "",
    "tag": "div",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "payBtn",
    "stepId": "step9",
    "order": 52,
    "kind": null,
    "title": "",
    "tag": "button",
    "display": "",
    "hidden": false,
    "text": "",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  },
  {
    "id": "_native_step9_53",
    "stepId": "step9",
    "order": 53,
    "kind": "text",
    "title": "",
    "tag": "p",
    "display": "",
    "hidden": false,
    "text": "🔒 Secure checkout powered by Stripe · One-time packet purchase · All sales final",
    "caption": "",
    "ancestors": [
      "wizardOverlay",
      "step9"
    ]
  }
]);
