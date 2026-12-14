// Generated from assets/txr1101-interview.js and txr1102-interview.js; do not edit.
export const WEB_LISTING_FORMS = {
  "TXR-1101": {
    "title": "Prepare a sale listing agreement",
    "steps": [
      {
        "id": "0",
        "title": "Who is selling, and which property?"
      },
      {
        "id": "1",
        "title": "What are the agreed listing terms?"
      },
      {
        "id": "2",
        "title": "How should the property be marketed?"
      },
      {
        "id": "3",
        "title": "What should the agreement reflect?"
      },
      {
        "id": "4",
        "title": "Which related documents are needed?"
      },
      {
        "id": "5",
        "title": "Review before preparing"
      }
    ],
    "fields": [
      {
        "name": "seller_one",
        "type": "text",
        "label": "Seller 1 full legal name",
        "step": "0",
        "required": true,
        "maxLength": 300,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "seller_two",
        "type": "text",
        "label": "Seller 2 full legal name (optional)",
        "step": "0",
        "required": false,
        "maxLength": 300,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "client_email",
        "type": "email",
        "label": "Seller 1 email (optional)",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "client_email_2",
        "type": "email",
        "label": "Seller 2 email (optional)",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "property_address",
        "type": "text",
        "label": "Property address",
        "step": "0",
        "required": true,
        "maxLength": 400,
        "inputMode": "text",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "client_address",
        "type": "text",
        "label": "Seller mailing address",
        "step": "0",
        "required": false,
        "maxLength": 300,
        "inputMode": "text",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "client_city_state_zip",
        "type": "text",
        "label": "Seller city, state and ZIP",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "client_phone",
        "type": "text",
        "label": "Seller phone",
        "step": "0",
        "required": false,
        "maxLength": 80,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "lot",
        "type": "text",
        "label": "Lot",
        "step": "0",
        "required": false,
        "maxLength": 150,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "block",
        "type": "text",
        "label": "Block",
        "step": "0",
        "required": false,
        "maxLength": 150,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "subdivision",
        "type": "text",
        "label": "Subdivision",
        "step": "0",
        "required": false,
        "maxLength": 600,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "city",
        "type": "text",
        "label": "City",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "county",
        "type": "text",
        "label": "County",
        "step": "0",
        "required": false,
        "maxLength": 120,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Seller contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_address",
        "type": "text",
        "label": "Brokerage mailing address",
        "step": "0",
        "required": false,
        "maxLength": 300,
        "inputMode": "text",
        "conditions": [],
        "details": [
          "Brokerage contact details"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_city_state_zip",
        "type": "text",
        "label": "Brokerage city, state and ZIP",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage contact details"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_phone",
        "type": "tel",
        "label": "Brokerage phone",
        "step": "0",
        "required": false,
        "maxLength": 80,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage contact details"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_email",
        "type": "email",
        "label": "Brokerage notice email",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage contact details"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_email_2",
        "type": "email",
        "label": "Additional brokerage notice email (optional)",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage contact details"
        ],
        "initialValue": ""
      },
      {
        "name": "listing_price",
        "type": "text",
        "label": "Listing price ($)",
        "step": "1",
        "required": true,
        "maxLength": 300,
        "inputMode": "decimal",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "term_start",
        "type": "date",
        "label": "Listing starts",
        "step": "1",
        "required": true,
        "maxLength": 300,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "term_end",
        "type": "date",
        "label": "Listing ends",
        "step": "1",
        "required": true,
        "maxLength": 300,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "fee_basis",
        "type": "select",
        "label": "How is the listing broker’s fee calculated?",
        "step": "1",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "percentage",
            "label": "Percentage"
          },
          {
            "value": "flat",
            "label": "Dollar amount"
          },
          {
            "value": "none",
            "label": "Other compensation only"
          }
        ]
      },
      {
        "name": "fee_amount",
        "type": "text",
        "label": "Agreed listing broker fee",
        "step": "1",
        "required": true,
        "maxLength": 300,
        "inputMode": "decimal",
        "conditions": [
          "fee"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "additional_fee_basis",
        "type": "select",
        "label": "Will the seller pay the listing broker an additional fee if the buyer is unrepresented?",
        "step": "1",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "none",
            "label": "No additional amount"
          },
          {
            "value": "percentage",
            "label": "Additional percentage"
          },
          {
            "value": "flat",
            "label": "Additional dollar amount"
          }
        ]
      },
      {
        "name": "additional_fee_amount",
        "type": "text",
        "label": "Additional listing broker fee",
        "step": "1",
        "required": true,
        "maxLength": 300,
        "inputMode": "decimal",
        "conditions": [
          "additional_fee"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "other_compensation",
        "type": "textarea",
        "label": "Other agreed listing compensation (optional)",
        "step": "1",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "other_fees",
        "type": "textarea",
        "label": "Other fees (optional)",
        "step": "1",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Other fees and protection period"
        ],
        "initialValue": ""
      },
      {
        "name": "protection_days",
        "type": "text",
        "label": "Protection period (days)",
        "step": "1",
        "required": false,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Other fees and protection period"
        ],
        "initialValue": ""
      },
      {
        "name": "payment_county",
        "type": "text",
        "label": "County where compensation is paid",
        "step": "1",
        "required": false,
        "maxLength": 120,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Other fees and protection period"
        ],
        "initialValue": ""
      },
      {
        "name": "mls_filing",
        "type": "select",
        "label": "When should the listing be filed in the MLS?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "standard",
            "label": "Within the required MLS deadline"
          },
          {
            "value": "delayed",
            "label": "After an agreed delay"
          },
          {
            "value": "none",
            "label": "Do not file in the MLS"
          }
        ]
      },
      {
        "name": "mls_delay_days",
        "type": "text",
        "label": "Delay (days)",
        "step": "2",
        "required": true,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [
          "delay"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "mls_delay_purpose",
        "type": "textarea",
        "label": "Purpose of the delay",
        "step": "2",
        "required": false,
        "maxLength": 1500,
        "inputMode": "",
        "conditions": [
          "delay"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "internet_display",
        "type": "select",
        "label": "What may be displayed online?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "internet"
        ],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "full",
            "label": "Show the listing and address"
          },
          {
            "value": "hide_address",
            "label": "Hide the property address"
          },
          {
            "value": "hide_listing",
            "label": "Do not display the listing online"
          }
        ]
      },
      {
        "name": "keybox",
        "type": "select",
        "label": "May a keybox be used?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "scheduling_companies",
        "type": "text",
        "label": "Showing service or scheduling company (optional)",
        "step": "2",
        "required": false,
        "maxLength": 800,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "financing",
        "type": "checkbox",
        "label": "Which financing options may be advertised?",
        "step": "2",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": [],
        "options": [
          {
            "value": "conventional",
            "label": "Conventional"
          },
          {
            "value": "va",
            "label": "VA"
          },
          {
            "value": "fha",
            "label": "FHA"
          },
          {
            "value": "cash",
            "label": "Cash"
          },
          {
            "value": "texas_veterans",
            "label": "Texas Veterans Land Program"
          },
          {
            "value": "owner",
            "label": "Owner financing"
          },
          {
            "value": "other",
            "label": "Other"
          }
        ]
      },
      {
        "name": "disclose_buyer_expenses",
        "type": "select",
        "label": "Does the seller authorize the listing broker to disclose that the seller will consider paying buyer expenses?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "hoa",
        "type": "select",
        "label": "Is the property subject to mandatory owners’ association membership?",
        "step": "3",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "intermediary",
        "type": "select",
        "label": "If the broker also represents a buyer, what does the seller authorize?",
        "step": "3",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "authorized",
            "label": "Authorize intermediary representation"
          },
          {
            "value": "not_authorized",
            "label": "Do not authorize intermediary representation"
          }
        ]
      },
      {
        "name": "foreign_person",
        "type": "select",
        "label": "Is the seller a foreign person for federal tax purposes?",
        "step": "3",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "unanswered",
            "label": "Not yet confirmed"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "exclusions",
        "type": "textarea",
        "label": "Items excluded from the sale (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "financial_exceptions",
        "type": "textarea",
        "label": "Exceptions to the seller’s financial representations (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Exceptions, liens and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "liens",
        "type": "textarea",
        "label": "Known liens or encumbrances to identify (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Exceptions, liens and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "relocation_entity",
        "type": "textarea",
        "label": "Employer, relocation company or other entity providing sale benefits (optional)",
        "step": "3",
        "required": false,
        "maxLength": 500,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Exceptions, liens and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "districts",
        "type": "textarea",
        "label": "Districts identified by the seller (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Exceptions, liens and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "special_provisions",
        "type": "textarea",
        "label": "Special provisions supplied by the parties or their attorney (optional)",
        "step": "3",
        "required": false,
        "maxLength": 4000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Exceptions, liens and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "built_before_1978",
        "type": "select",
        "label": "Was the home built before 1978?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "unanswered",
        "options": [
          {
            "value": "unanswered",
            "label": "Not yet confirmed"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "request_hoa_information",
        "type": "select",
        "label": "Is an owners’ association information request needed?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "hoa"
        ],
        "details": [],
        "initialValue": "unanswered",
        "options": [
          {
            "value": "unanswered",
            "label": "Not yet confirmed"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "lead_knowledge",
        "type": "select",
        "label": "What has the seller confirmed about lead-based paint or hazards?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "lead"
        ],
        "details": [
          "Lead-based paint disclosure"
        ],
        "initialValue": "unanswered",
        "options": [
          {
            "value": "unanswered",
            "label": "Seller will complete in SignWell"
          },
          {
            "value": "known",
            "label": "Known lead-based paint or hazards"
          },
          {
            "value": "none",
            "label": "Seller has no actual knowledge"
          }
        ]
      },
      {
        "name": "lead_knowledge_details",
        "type": "textarea",
        "label": "Seller’s explanation, if known (optional)",
        "step": "4",
        "required": false,
        "maxLength": 4000,
        "inputMode": "",
        "conditions": [
          "lead"
        ],
        "details": [
          "Lead-based paint disclosure"
        ],
        "initialValue": ""
      },
      {
        "name": "lead_records",
        "type": "select",
        "label": "What has the seller confirmed about records and reports?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "lead"
        ],
        "details": [
          "Lead-based paint disclosure"
        ],
        "initialValue": "unanswered",
        "options": [
          {
            "value": "unanswered",
            "label": "Seller will complete in SignWell"
          },
          {
            "value": "provided",
            "label": "All available records and reports have been provided to the purchaser"
          },
          {
            "value": "none",
            "label": "Seller has no reports or records"
          }
        ]
      },
      {
        "name": "lead_records_details",
        "type": "textarea",
        "label": "Records and reports provided to the purchaser (optional)",
        "step": "4",
        "required": false,
        "maxLength": 4000,
        "inputMode": "",
        "conditions": [
          "lead"
        ],
        "details": [
          "Lead-based paint disclosure"
        ],
        "initialValue": ""
      },
      {
        "name": "addenda",
        "type": "checkbox",
        "label": "Documents that apply",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Review the related-document checklist"
        ],
        "initialValue": [],
        "options": [
          {
            "value": "A",
            "label": "Information About Brokerage Services"
          },
          {
            "value": "B",
            "label": "Seller’s Disclosure Notice"
          },
          {
            "value": "C",
            "label": "Lead-based paint disclosure"
          },
          {
            "value": "D",
            "label": "Existing survey affidavit or declaration"
          },
          {
            "value": "E",
            "label": "Water or statutory tax district notice"
          },
          {
            "value": "F",
            "label": "Public improvement district notice"
          },
          {
            "value": "G",
            "label": "Owners’ association information request"
          },
          {
            "value": "H",
            "label": "Mortgage information request"
          },
          {
            "value": "I",
            "label": "Mineral clause information"
          },
          {
            "value": "J",
            "label": "On-site sewer information"
          },
          {
            "value": "K",
            "label": "Property insurance information"
          },
          {
            "value": "L",
            "label": "Flood hazard information"
          },
          {
            "value": "M",
            "label": "Condominium listing addendum"
          },
          {
            "value": "N",
            "label": "Tenant keybox authorization"
          },
          {
            "value": "O",
            "label": "Authorization to disclose and advertise information"
          },
          {
            "value": "P",
            "label": "Groundwater and surface water rights disclosure"
          }
        ]
      },
      {
        "name": "other_documents",
        "type": "textarea",
        "label": "Other related documents (optional)",
        "step": "4",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "signer_plan",
        "type": "select",
        "label": "Who will sign for the brokerage?",
        "step": "5",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "clients_and_associate",
            "label": "Seller(s) and me as the broker’s associate"
          },
          {
            "value": "clients_and_broker",
            "label": "Seller(s) and the broker"
          }
        ]
      }
    ],
    "notes": [
      {
        "text": "Check the brokerage name and license in your account profile.",
        "step": "0",
        "conditions": []
      },
      {
        "text": "Review the brokerage’s notice details. Changes here apply only to this agreement.",
        "step": "0",
        "conditions": []
      },
      {
        "text": "Compensation is negotiable. Enter the fee agreed with the seller for the listing broker’s services. Handle any buyer-broker compensation separately with your broker.",
        "step": "1",
        "conditions": []
      },
      {
        "text": "This choice is about permission to disclose. The seller can negotiate any contribution amount separately.",
        "step": "2",
        "conditions": []
      },
      {
        "text": "Tax status must come from the seller. You can save now if it is not yet confirmed; it must be answered before sending.",
        "step": "3",
        "conditions": []
      },
      {
        "text": "Unconfirmed answers can be completed by the seller during signing. Only enter facts the seller has supplied. Buyer choices and receipts stay blank.",
        "step": "4",
        "conditions": [
          "lead"
        ]
      },
      {
        "text": "Select the documents that apply. Your saved IABS is included when selected and available. Missing documents are shown separately and do not stop you from preparing the listing.",
        "step": "4",
        "conditions": []
      },
      {
        "text": "Review the completed PDF and confirm each recipient in your saved documents. Nothing is sent from this interview.",
        "step": "5",
        "conditions": []
      }
    ],
    "sourceSha256": "277a9a8678c3b8fe9b42c8072f39d67c7676e9e547293deaa6ba67273fb4abc3"
  },
  "TXR-1102": {
    "title": "Prepare a lease listing agreement",
    "steps": [
      {
        "id": "0",
        "title": "Who is the landlord, and which property?"
      },
      {
        "id": "1",
        "title": "What are the agreed terms and compensation?"
      },
      {
        "id": "2",
        "title": "How should the property be marketed?"
      },
      {
        "id": "3",
        "title": "What should the property agreement reflect?"
      },
      {
        "id": "4",
        "title": "Which related documents and rental preferences apply?"
      },
      {
        "id": "5",
        "title": "Review before preparing"
      }
    ],
    "fields": [
      {
        "name": "landlord_one",
        "type": "text",
        "label": "Landlord 1 full legal name",
        "step": "0",
        "required": true,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "landlord_two",
        "type": "text",
        "label": "Landlord 2 full legal name (optional)",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "client_email",
        "type": "email",
        "label": "Landlord 1 email (optional)",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "client_email_2",
        "type": "email",
        "label": "Landlord 2 email (optional)",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "property_address",
        "type": "text",
        "label": "Rental property address",
        "step": "0",
        "required": true,
        "maxLength": 400,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "client_address",
        "type": "text",
        "label": "Landlord mailing address",
        "step": "0",
        "required": false,
        "maxLength": 300,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "client_city_state_zip",
        "type": "text",
        "label": "Landlord city, state and ZIP",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "client_phone",
        "type": "text",
        "label": "Landlord phone",
        "step": "0",
        "required": false,
        "maxLength": 80,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "lot",
        "type": "text",
        "label": "Lot",
        "step": "0",
        "required": false,
        "maxLength": 150,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "block",
        "type": "text",
        "label": "Block",
        "step": "0",
        "required": false,
        "maxLength": 150,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "subdivision",
        "type": "text",
        "label": "Subdivision",
        "step": "0",
        "required": false,
        "maxLength": 600,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "city",
        "type": "text",
        "label": "City",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "county",
        "type": "text",
        "label": "County",
        "step": "0",
        "required": false,
        "maxLength": 120,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Contact and legal description"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_address",
        "type": "text",
        "label": "Mailing address",
        "step": "0",
        "required": false,
        "maxLength": 300,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage notice contacts"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_city_state_zip",
        "type": "text",
        "label": "City, state and ZIP",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage notice contacts"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_phone",
        "type": "text",
        "label": "Phone",
        "step": "0",
        "required": false,
        "maxLength": 80,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage notice contacts"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_email",
        "type": "email",
        "label": "Notice email",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage notice contacts"
        ],
        "initialValue": ""
      },
      {
        "name": "broker_notice_email_2",
        "type": "email",
        "label": "Additional notice email (optional)",
        "step": "0",
        "required": false,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Brokerage notice contacts"
        ],
        "initialValue": ""
      },
      {
        "name": "listing_price",
        "type": "text",
        "label": "Monthly rent ($)",
        "step": "1",
        "required": true,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "lease_min_months",
        "type": "text",
        "label": "Minimum lease term (months)",
        "step": "1",
        "required": true,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "lease_max_months",
        "type": "text",
        "label": "Maximum lease term (months)",
        "step": "1",
        "required": true,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "term_start",
        "type": "date",
        "label": "Listing starts",
        "step": "1",
        "required": true,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "term_end",
        "type": "date",
        "label": "Listing ends",
        "step": "1",
        "required": true,
        "maxLength": 180,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "fee_scope",
        "type": "select",
        "label": "What does the listing compensation cover?",
        "step": "1",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "with_other_broker",
            "label": "Total compensation includes another broker’s share"
          },
          {
            "value": "broker_only",
            "label": "Listing broker compensation only"
          }
        ]
      },
      {
        "name": "fee_basis",
        "type": "select",
        "label": "How is the listing fee calculated?",
        "step": "1",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "month_percentage",
            "label": "Percentage of one month’s rent"
          },
          {
            "value": "total_percentage",
            "label": "Percentage of total rent for the lease term"
          },
          {
            "value": "other",
            "label": "Other agreed compensation"
          }
        ]
      },
      {
        "name": "fee_amount",
        "type": "text",
        "label": "Agreed percentage",
        "step": "1",
        "required": true,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "fee_amount"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "fee_other",
        "type": "textarea",
        "label": "Describe the agreed compensation",
        "step": "1",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [
          "fee_other"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "cobroker_basis",
        "type": "select",
        "label": "How is the other broker’s share calculated?",
        "step": "1",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "cobroker"
        ],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "month_percentage",
            "label": "Percentage of one month’s rent"
          },
          {
            "value": "total_percentage",
            "label": "Percentage of total rent for the lease term"
          },
          {
            "value": "flat",
            "label": "Dollar amount"
          }
        ]
      },
      {
        "name": "cobroker_amount",
        "type": "text",
        "label": "Other broker’s share",
        "step": "1",
        "required": true,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "cobroker"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "renewal_basis",
        "type": "select",
        "label": "Compensation if a lease is renewed or extended",
        "step": "1",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "month_percentage",
            "label": "Percentage of one month’s rent"
          },
          {
            "value": "total_percentage",
            "label": "Percentage of total rent for the renewal"
          },
          {
            "value": "other",
            "label": "Other agreed compensation"
          }
        ]
      },
      {
        "name": "renewal_amount",
        "type": "text",
        "label": "Agreed percentage",
        "step": "1",
        "required": true,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "renewal_amount"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "renewal_other",
        "type": "textarea",
        "label": "Describe the agreed compensation",
        "step": "1",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [
          "renewal_other"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "sale_fee_basis",
        "type": "select",
        "label": "Compensation if the property is sold",
        "step": "1",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "percentage",
            "label": "Percentage of the sales price"
          },
          {
            "value": "other",
            "label": "Other agreed compensation"
          }
        ]
      },
      {
        "name": "sale_fee_amount",
        "type": "text",
        "label": "Agreed percentage",
        "step": "1",
        "required": true,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "sale_fee_amount"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "sale_fee_other",
        "type": "textarea",
        "label": "Describe the agreed compensation",
        "step": "1",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [
          "sale_fee_other"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "reimbursable_expenses",
        "type": "textarea",
        "label": "Agreed reimbursable expenses (optional)",
        "step": "1",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Expenses and protection period"
        ],
        "initialValue": ""
      },
      {
        "name": "protection_days",
        "type": "text",
        "label": "Protection period (days)",
        "step": "1",
        "required": false,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Expenses and protection period"
        ],
        "initialValue": ""
      },
      {
        "name": "payment_county",
        "type": "text",
        "label": "County where compensation is paid",
        "step": "1",
        "required": false,
        "maxLength": 120,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Expenses and protection period"
        ],
        "initialValue": ""
      },
      {
        "name": "mls_filing",
        "type": "select",
        "label": "When should the listing be filed in the MLS?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "standard",
            "label": "Within the required MLS deadline"
          },
          {
            "value": "delayed",
            "label": "After an agreed delay"
          },
          {
            "value": "none",
            "label": "Do not file in the MLS"
          }
        ]
      },
      {
        "name": "mls_delay_days",
        "type": "text",
        "label": "Delay (days)",
        "step": "2",
        "required": true,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [
          "delay"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "mls_delay_purpose",
        "type": "textarea",
        "label": "Purpose of the delay",
        "step": "2",
        "required": false,
        "maxLength": 1500,
        "inputMode": "",
        "conditions": [
          "delay"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "internet_display",
        "type": "select",
        "label": "What may be displayed online?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "internet"
        ],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "full",
            "label": "Show the listing and address"
          },
          {
            "value": "hide_address",
            "label": "Hide the property address"
          },
          {
            "value": "hide_listing",
            "label": "Do not display the listing online"
          }
        ]
      },
      {
        "name": "keybox",
        "type": "select",
        "label": "May a keybox be used?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "scheduling_companies",
        "type": "text",
        "label": "Showing service or scheduling company (optional)",
        "step": "2",
        "required": false,
        "maxLength": 800,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "intermediary",
        "type": "select",
        "label": "If the broker also represents a tenant, what does the landlord authorize?",
        "step": "2",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "authorized",
            "label": "Authorize intermediary representation"
          },
          {
            "value": "not_authorized",
            "label": "Do not authorize intermediary representation"
          }
        ]
      },
      {
        "name": "hoa",
        "type": "select",
        "label": "Is mandatory owners’ association membership required?",
        "step": "3",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "make_ready",
        "type": "select",
        "label": "What make-ready work may the broker arrange?",
        "step": "3",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "not_authorized",
            "label": "No make-ready authority"
          },
          {
            "value": "landlord_pays",
            "label": "Landlord pays providers directly"
          },
          {
            "value": "broker_reimbursed",
            "label": "Broker pays and landlord reimburses"
          }
        ]
      },
      {
        "name": "make_ready_limit",
        "type": "text",
        "label": "Maximum authorized make-ready spending ($)",
        "step": "3",
        "required": true,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "make_ready"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "make_ready_service_fee",
        "type": "textarea",
        "label": "Agreed make-ready service fee, including zero",
        "step": "3",
        "required": false,
        "maxLength": 1500,
        "inputMode": "",
        "conditions": [
          "make_ready"
        ],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "non_real_estate_items",
        "type": "textarea",
        "label": "Included appliances or other non-real-estate items (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "exclusions",
        "type": "textarea",
        "label": "Items excluded from the lease (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "financial_exceptions",
        "type": "textarea",
        "label": "Financial-obligation exceptions (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Landlord representations and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "liens",
        "type": "textarea",
        "label": "Liens or encumbrances (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Landlord representations and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "common_area_fees",
        "type": "textarea",
        "label": "Optional common-area fees (optional)",
        "step": "3",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Landlord representations and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "health_safety_conditions",
        "type": "textarea",
        "label": "Health or safety conditions supplied by the landlord (optional)",
        "step": "3",
        "required": false,
        "maxLength": 3000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Landlord representations and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "special_provisions",
        "type": "textarea",
        "label": "Special provisions supplied by the parties or their attorney (optional)",
        "step": "3",
        "required": false,
        "maxLength": 4000,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Landlord representations and additional terms"
        ],
        "initialValue": ""
      },
      {
        "name": "built_before_1978",
        "type": "select",
        "label": "Was the home built before 1978?",
        "step": "4",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "unanswered",
            "label": "Not yet confirmed"
          },
          {
            "value": "yes",
            "label": "Yes"
          },
          {
            "value": "no",
            "label": "No"
          }
        ]
      },
      {
        "name": "addenda",
        "type": "checkbox",
        "label": "Documents that apply",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [
          "Related-document checklist"
        ],
        "initialValue": [],
        "options": [
          {
            "value": "A",
            "label": "Information About Brokerage Services"
          },
          {
            "value": "D",
            "label": "Owners’ association information request"
          },
          {
            "value": "E",
            "label": "Special flood hazard information"
          },
          {
            "value": "F",
            "label": "Condominium listing addendum"
          },
          {
            "value": "G",
            "label": "Tenant keybox authorization"
          },
          {
            "value": "H",
            "label": "On-site sewer information"
          },
          {
            "value": "I",
            "label": "IRS Form W-9 or W-8"
          },
          {
            "value": "J",
            "label": "Owner’s authorization for unescorted access"
          },
          {
            "value": "K",
            "label": "Assistance-animal information for landlords"
          }
        ]
      },
      {
        "name": "other_documents",
        "type": "textarea",
        "label": "Other related documents (optional)",
        "step": "4",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": ""
      },
      {
        "name": "include_rental_preferences",
        "type": "select",
        "label": "Include the landlord’s proposed rental preferences?",
        "step": "4",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "no",
            "label": "No, leave rental preferences blank"
          },
          {
            "value": "yes",
            "label": "Yes, enter the landlord’s preferences"
          }
        ]
      },
      {
        "name": "rent_due",
        "type": "select",
        "label": "When is rent due?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Rent, deposit and utilities"
        ],
        "initialValue": "unspecified",
        "options": [
          {
            "value": "unspecified",
            "label": "Not yet specified"
          },
          {
            "value": "first",
            "label": "First day of each month"
          },
          {
            "value": "other",
            "label": "Other arrangement"
          }
        ]
      },
      {
        "name": "rent_due_other",
        "type": "textarea",
        "label": "Other rent due date",
        "step": "4",
        "required": false,
        "maxLength": 300,
        "inputMode": "",
        "conditions": [
          "preferences",
          "pref_rent_due"
        ],
        "details": [
          "Rent, deposit and utilities"
        ],
        "initialValue": ""
      },
      {
        "name": "security_deposit",
        "type": "text",
        "label": "Security deposit ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Rent, deposit and utilities"
        ],
        "initialValue": ""
      },
      {
        "name": "utilities_exceptions",
        "type": "textarea",
        "label": "Utility payment exceptions",
        "step": "4",
        "required": false,
        "maxLength": 1500,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Rent, deposit and utilities"
        ],
        "initialValue": ""
      },
      {
        "name": "late_after_days",
        "type": "text",
        "label": "Late charge begins after how many days?",
        "step": "4",
        "required": false,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Late charges"
        ],
        "initialValue": ""
      },
      {
        "name": "initial_late_basis",
        "type": "select",
        "label": "Initial late-charge basis",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Late charges"
        ],
        "initialValue": "unspecified",
        "options": [
          {
            "value": "unspecified",
            "label": "Not yet specified"
          },
          {
            "value": "flat",
            "label": "Dollar amount"
          },
          {
            "value": "percentage",
            "label": "Percentage"
          }
        ]
      },
      {
        "name": "initial_late_amount",
        "type": "text",
        "label": "Initial late charge (amount)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences",
          "pref_late"
        ],
        "details": [
          "Late charges"
        ],
        "initialValue": ""
      },
      {
        "name": "daily_late_amount",
        "type": "text",
        "label": "Daily late charge ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Late charges"
        ],
        "initialValue": ""
      },
      {
        "name": "animals",
        "type": "select",
        "label": "Are animals permitted?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Animals"
        ],
        "initialValue": "unspecified",
        "options": [
          {
            "value": "unspecified",
            "label": "Not yet specified"
          },
          {
            "value": "not_permitted",
            "label": "Not permitted"
          },
          {
            "value": "permitted",
            "label": "Permitted"
          }
        ]
      },
      {
        "name": "animal_restrictions",
        "type": "textarea",
        "label": "Animal restrictions",
        "step": "4",
        "required": false,
        "maxLength": 1500,
        "inputMode": "",
        "conditions": [
          "preferences",
          "pref_animals"
        ],
        "details": [
          "Animals"
        ],
        "initialValue": ""
      },
      {
        "name": "animal_deposit",
        "type": "text",
        "label": "Animal deposit ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences",
          "pref_animals"
        ],
        "details": [
          "Animals"
        ],
        "initialValue": ""
      },
      {
        "name": "animal_monthly_rent",
        "type": "text",
        "label": "Additional monthly animal rent ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences",
          "pref_animals"
        ],
        "details": [
          "Animals"
        ],
        "initialValue": ""
      },
      {
        "name": "animal_one_time_fee",
        "type": "text",
        "label": "One-time animal payment ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences",
          "pref_animals"
        ],
        "details": [
          "Animals"
        ],
        "initialValue": ""
      },
      {
        "name": "animal_violation_initial",
        "type": "text",
        "label": "Initial animal-violation charge ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Animals"
        ],
        "initialValue": ""
      },
      {
        "name": "animal_violation_daily",
        "type": "text",
        "label": "Daily animal-violation charge ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Animals"
        ],
        "initialValue": ""
      },
      {
        "name": "yard",
        "type": "select",
        "label": "Who maintains the yard?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Yard and pool care"
        ],
        "initialValue": "unspecified",
        "options": [
          {
            "value": "unspecified",
            "label": "Not yet specified"
          },
          {
            "value": "landlord",
            "label": "Landlord"
          },
          {
            "value": "tenant",
            "label": "Tenant"
          },
          {
            "value": "tenant_contractor",
            "label": "Tenant arranges a contractor"
          },
          {
            "value": "named_contractor",
            "label": "Named contractor"
          }
        ]
      },
      {
        "name": "yard_contractor",
        "type": "textarea",
        "label": "Named yard contractor",
        "step": "4",
        "required": false,
        "maxLength": 400,
        "inputMode": "",
        "conditions": [
          "preferences",
          "pref_yard"
        ],
        "details": [
          "Yard and pool care"
        ],
        "initialValue": ""
      },
      {
        "name": "pool",
        "type": "select",
        "label": "Who maintains the pool or spa?",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Yard and pool care"
        ],
        "initialValue": "unspecified",
        "options": [
          {
            "value": "unspecified",
            "label": "Not yet specified"
          },
          {
            "value": "landlord",
            "label": "Landlord"
          },
          {
            "value": "tenant",
            "label": "Tenant"
          },
          {
            "value": "tenant_contractor",
            "label": "Tenant arranges a contractor"
          },
          {
            "value": "named_contractor",
            "label": "Named contractor"
          },
          {
            "value": "other",
            "label": "Other arrangement"
          }
        ]
      },
      {
        "name": "pool_contractor",
        "type": "textarea",
        "label": "Named pool or spa contractor",
        "step": "4",
        "required": false,
        "maxLength": 400,
        "inputMode": "",
        "conditions": [
          "preferences",
          "pref_pool_contractor"
        ],
        "details": [
          "Yard and pool care"
        ],
        "initialValue": ""
      },
      {
        "name": "pool_other",
        "type": "textarea",
        "label": "Other pool or spa arrangement",
        "step": "4",
        "required": false,
        "maxLength": 1000,
        "inputMode": "",
        "conditions": [
          "preferences",
          "pref_pool_other"
        ],
        "details": [
          "Yard and pool care"
        ],
        "initialValue": ""
      },
      {
        "name": "guests_days",
        "type": "text",
        "label": "Maximum guest days",
        "step": "4",
        "required": false,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Occupancy, keybox and condition report"
        ],
        "initialValue": ""
      },
      {
        "name": "vehicle_count",
        "type": "text",
        "label": "Number of vehicles",
        "step": "4",
        "required": false,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Occupancy, keybox and condition report"
        ],
        "initialValue": ""
      },
      {
        "name": "keybox_last_days",
        "type": "text",
        "label": "Keybox authorization during the last how many days?",
        "step": "4",
        "required": false,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Occupancy, keybox and condition report"
        ],
        "initialValue": ""
      },
      {
        "name": "keybox_withdrawal_fee",
        "type": "text",
        "label": "Early keybox withdrawal fee ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Occupancy, keybox and condition report"
        ],
        "initialValue": ""
      },
      {
        "name": "inventory_days",
        "type": "text",
        "label": "Days to deliver the inventory and condition form",
        "step": "4",
        "required": false,
        "maxLength": 4,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Occupancy, keybox and condition report"
        ],
        "initialValue": ""
      },
      {
        "name": "trip_charge",
        "type": "text",
        "label": "Trip charge ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Repairs and insurance"
        ],
        "initialValue": ""
      },
      {
        "name": "repair_phone",
        "type": "textarea",
        "label": "Emergency repair phone",
        "step": "4",
        "required": false,
        "maxLength": 100,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Repairs and insurance"
        ],
        "initialValue": ""
      },
      {
        "name": "unrepaired_items",
        "type": "textarea",
        "label": "Items excluded from repairs",
        "step": "4",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Repairs and insurance"
        ],
        "initialValue": ""
      },
      {
        "name": "liability_insurance",
        "type": "text",
        "label": "Liability insurance amount ($)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Repairs and insurance"
        ],
        "initialValue": ""
      },
      {
        "name": "tenant_replacement_basis",
        "type": "select",
        "label": "Tenant-procured replacement fee basis",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Replacement tenants"
        ],
        "initialValue": "unspecified",
        "options": [
          {
            "value": "unspecified",
            "label": "Not yet specified"
          },
          {
            "value": "flat",
            "label": "Dollar amount"
          },
          {
            "value": "percentage",
            "label": "Percentage"
          }
        ]
      },
      {
        "name": "tenant_replacement_amount",
        "type": "text",
        "label": "Tenant-procured replacement fee (amount)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences",
          "pref_tenant_replacement"
        ],
        "details": [
          "Replacement tenants"
        ],
        "initialValue": ""
      },
      {
        "name": "landlord_replacement_basis",
        "type": "select",
        "label": "Landlord-procured replacement fee basis",
        "step": "4",
        "required": false,
        "maxLength": null,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Replacement tenants"
        ],
        "initialValue": "unspecified",
        "options": [
          {
            "value": "unspecified",
            "label": "Not yet specified"
          },
          {
            "value": "flat",
            "label": "Dollar amount"
          },
          {
            "value": "percentage",
            "label": "Percentage"
          }
        ]
      },
      {
        "name": "landlord_replacement_amount",
        "type": "text",
        "label": "Landlord-procured replacement fee (amount)",
        "step": "4",
        "required": false,
        "maxLength": 180,
        "inputMode": "decimal",
        "conditions": [
          "preferences",
          "pref_landlord_replacement"
        ],
        "details": [
          "Replacement tenants"
        ],
        "initialValue": ""
      },
      {
        "name": "lease_special_provisions",
        "type": "textarea",
        "label": "Special provisions supplied by the parties or their attorney",
        "step": "4",
        "required": false,
        "maxLength": 3000,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Additional rental preferences"
        ],
        "initialValue": ""
      },
      {
        "name": "lease_other",
        "type": "textarea",
        "label": "Other lease preferences",
        "step": "4",
        "required": false,
        "maxLength": 2000,
        "inputMode": "",
        "conditions": [
          "preferences"
        ],
        "details": [
          "Additional rental preferences"
        ],
        "initialValue": ""
      },
      {
        "name": "signer_plan",
        "type": "select",
        "label": "Who will sign for the brokerage?",
        "step": "5",
        "required": true,
        "maxLength": null,
        "inputMode": "",
        "conditions": [],
        "details": [],
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one"
          },
          {
            "value": "clients_and_associate",
            "label": "Landlord(s) and me as the broker’s associate"
          },
          {
            "value": "clients_and_broker",
            "label": "Landlord(s) and the broker"
          }
        ]
      }
    ],
    "notes": [
      {
        "text": "Check the brokerage name and license in your profile. — review the notice contacts for this agreement.",
        "step": "0",
        "conditions": []
      },
      {
        "text": "Compensation is negotiable. Enter the amounts agreed with the landlord, including zero when applicable.",
        "step": "1",
        "conditions": []
      },
      {
        "text": "Rental flood disclosure is always requested. Lease lead disclosure stays requested until the home is confirmed to be newer. Landlords complete unconfirmed disclosure answers during signing. Tenant signatures, receipt acknowledgements, and delivery of reports or pamphlets remain separate.",
        "step": "4",
        "conditions": []
      },
      {
        "text": "Your own saved IABS is included when selected and available. Missing documents stay pending for separate preparation.",
        "step": "4",
        "conditions": []
      },
      {
        "text": "These are landlord preferences, not an executed tenant lease. Leave unagreed terms unspecified. Confirm applicable requirements with your broker.",
        "step": "4",
        "conditions": [
          "preferences"
        ]
      },
      {
        "text": "Nothing is sent from this interview. Review the completed PDF and pending documents before requesting signatures.",
        "step": "5",
        "conditions": []
      }
    ],
    "sourceSha256": "66349ca79cc2eb6a0580100d3ef0a05d8f5bd0eda15ecf34b19900e7145ac9a3"
  }
};
const rules1101=(()=>{
const module={exports:{}};
(function (root) {
  'use strict';
  const FORM_CODE = 'TXR-1101';
  const noticeLimits = {address:300,city_state_zip:180,phone:80,email:180,email_2:180};
  const leadChoices = {
    knowledge:[['unanswered','Seller will complete in SignWell'],['known','Known lead-based paint or hazards'],['none','Seller has no actual knowledge']],
    records:[['unanswered','Seller will complete in SignWell'],['provided','All available records and reports have been provided to the purchaser'],['none','Seller has no reports or records']]
  };
  const textLimits = {
    client_address:300, client_city_state_zip:180, client_phone:80, client_email:180, client_email_2:180,
    property_address:400, lot:150, block:150, subdivision:600, city:180, county:120,
    exclusions:2000, other_compensation:2000, other_fees:2000, payment_county:120,
    mls_delay_purpose:1500, scheduling_companies:800, financial_exceptions:2000,
    liens:2000, relocation_entity:500, districts:2000, special_provisions:4000, other_documents:2000
  };
  const choices = {
    hoa:[['yes','Yes'],['no','No']],
    fee_basis:[['percentage','Percentage'],['flat','Dollar amount'],['none','Other compensation only']],
    additional_fee_basis:[['none','No additional amount'],['percentage','Additional percentage'],['flat','Additional dollar amount']],
    disclose_buyer_expenses:[['yes','Yes'],['no','No']],
    mls_filing:[['standard','Within the required MLS deadline'],['delayed','After an agreed delay'],['none','Do not file in the MLS']],
    internet_display:[['full','Show the listing and address'],['hide_address','Hide the property address'],['hide_listing','Do not display the listing online']],
    keybox:[['yes','Yes'],['no','No']],
    intermediary:[['authorized','Authorize intermediary representation'],['not_authorized','Do not authorize intermediary representation']],
    foreign_person:[['unanswered','Not yet confirmed'],['yes','Yes'],['no','No']],
    signer_plan:[['clients_and_associate','Seller(s) and me as the broker’s associate'],['clients_and_broker','Seller(s) and the broker']]
  };
  const financing = [['conventional','Conventional'],['va','VA'],['fha','FHA'],['cash','Cash'],
    ['texas_veterans','Texas Veterans Land Program'],['owner','Owner financing'],['other','Other']];
  // These selections identify Paragraph 19 documents, not attachments or seller answers.
  const documentChoices = [
    ['A','Information About Brokerage Services'], ['B','Seller’s Disclosure Notice'],
    ['C','Lead-based paint disclosure'], ['D','Existing survey affidavit or declaration'],
    ['E','Water or statutory tax district notice'], ['F','Public improvement district notice'],
    ['G','Owners’ association information request'], ['H','Mortgage information request'],
    ['I','Mineral clause information'], ['J','On-site sewer information'],
    ['K','Property insurance information'], ['L','Flood hazard information'],
    ['M','Condominium listing addendum'], ['N','Tenant keybox authorization'],
    ['O','Authorization to disclose and advertise information'], ['P','Groundwater and surface water rights disclosure']
  ];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const capture = () => ({id:root.hofAuth?.session?.user?.id, epoch:root.__hofAccountProfileEpoch || 0});
  const current = actor => Boolean(actor.id) && actor.id === root.hofAuth?.session?.user?.id && actor.epoch === (root.__hofAccountProfileEpoch || 0);
  const activeAgent = () => Boolean(root.hofAuth?.session?.user) && ['agent','broker','brokerage_admin','broker_admin','owner','team_lead']
    .includes(String(root.hofAuth?.role || root.hofAuth?.authoritativeProfile?.role || '').toLowerCase());

  function collect(values) {
    const get = name => String(values.get(name) ?? '').trim();
    const answers = {};
    Object.keys(textLimits).forEach(key => { answers[key] = get(key); });
    Object.keys(choices).forEach(key => { answers[key] = get(key); });
    ['term_start','term_end','listing_price','fee_amount','additional_fee_amount','protection_days','mls_delay_days']
      .forEach(key => { answers[key] = get(key); });
    ['listing_price','fee_amount','additional_fee_amount'].forEach(key => { answers[key] = answers[key].replace(/,/g,''); });
    for (const prefix of ['fee','additional_fee']) if (answers[prefix+'_basis'] === 'none') answers[prefix+'_amount'] = '';
    if (answers.mls_filing !== 'delayed') { answers.mls_delay_days = ''; answers.mls_delay_purpose = ''; }
    if (answers.mls_filing === 'none') answers.internet_display = 'not_applicable';
    answers.financing = values.getAll('financing');
    answers.addenda = values.getAll('addenda');
    answers.built_before_1978 = get('built_before_1978') || 'unanswered';
    answers.request_hoa_information = get('request_hoa_information') || 'unanswered';
    answers.broker_notice_contacts = Object.fromEntries(Object.keys(noticeLimits).map(key => [key,get('broker_notice_'+key)]));
    answers.lead_disclosure = {knowledge:get('lead_knowledge') || 'unanswered',records:get('lead_records') || 'unanswered',
      knowledge_details:get('lead_knowledge_details'),records_details:get('lead_records_details')};
    // Do not mark a document based on unknown age, an unchecked box, or an inferred seller answer.
    if (get('built_before_1978') === 'yes' && !answers.addenda.includes('C')) answers.addenda.push('C');
    if (answers.hoa === 'yes' && get('request_hoa_information') === 'yes' && !answers.addenda.includes('G')) answers.addenda.push('G');
    answers.addenda.sort();
    return {clientNames:[get('seller_one'),get('seller_two')].filter(Boolean), agreementData:answers};
  }

  function prefill(workspace, saved, context) {
    const initial = saved ? {...saved.agreement_data, seller_one:saved.client_names?.[0] || '', seller_two:saved.client_names?.[1] || ''}
      : {property_address:workspace?.property_address || '', seller_one:workspace?.seller_names?.[0] || '', seller_two:workspace?.seller_names?.[1] || ''};
    const contacts = saved?.agreement_data?.broker_notice_contacts ?? context?.noticeContacts;
    if (contacts) Object.keys(noticeLimits).forEach(key => { initial['broker_notice_'+key] = String(contacts[key] || ''); });
    const lead = saved?.agreement_data?.lead_disclosure || {};
    for (const key of ['knowledge','records']) {
      initial['lead_'+key] = lead[key] || 'unanswered';
      initial['lead_'+key+'_details'] = lead[key+'_details'] || '';
    }
    return initial;
  }

  function validateTerms(payload) {
    const a = payload.agreementData;
    if (!payload.clientNames.length) return 'Enter the seller’s full name.';
    if (a.term_end < a.term_start) return 'The listing end date must be on or after its start date.';
    if (!/^\d+(?:\.\d{1,2})?$/.test(a.listing_price) || !(Number(a.listing_price) > 0)) return 'Enter a listing price greater than zero with no more than two decimal places.';
    for (const prefix of ['fee','additional_fee']) {
      if (a[prefix+'_basis'] !== 'none') {
        const amount = a[prefix+'_amount'], places = a[prefix+'_basis'] === 'percentage' ? 4 : 2;
        if (!new RegExp('^\\d+(?:\\.\\d{1,'+places+'})?$').test(amount) ||
            (a[prefix+'_basis'] === 'percentage' && Number(amount) > 100)) return 'Check the agreed compensation amount. Enter zero explicitly if applicable.';
      }
    }
    if (a.fee_basis === 'none' && a.additional_fee_basis === 'none' && !a.other_compensation) return 'Enter the agreed compensation, including zero if applicable.';
    if (a.mls_filing === 'delayed' && (!(Number(a.mls_delay_days) >= 1) || !a.mls_delay_purpose)) return 'Enter the MLS delay and its purpose.';
    return '';
  }

  // Pure answer mapping is shared with isolated runtime tests, not a browser data store.
  if (typeof module !== 'undefined' && module.exports) module.exports = {collect,prefill,validateTerms,choices,textLimits,noticeLimits,documentChoices};

})(Object.freeze({}));
return Object.freeze(module.exports);
})();
const rules1102=(()=>{
const module={exports:{}};
(function(root) {
  'use strict';
  const textLimits = {"client_address":300,"client_city_state_zip":180,"client_phone":80,"client_email":180,"client_email_2":180,"property_address":400,"lot":150,"block":150,"subdivision":600,"city":180,"county":120,"non_real_estate_items":2000,"exclusions":2000,"fee_other":2000,"renewal_other":2000,"sale_fee_other":2000,"reimbursable_expenses":2000,"payment_county":120,"mls_delay_purpose":1500,"scheduling_companies":800,"make_ready_service_fee":1500,"financial_exceptions":2000,"liens":2000,"common_area_fees":2000,"health_safety_conditions":3000,"special_provisions":4000,"other_documents":2000};
  const noticeLimits = {"address":300,"city_state_zip":180,"phone":80,"email":180,"email_2":180};
  const preferenceTextLimits = {"rent_due_other":300,"animal_restrictions":1500,"utilities_exceptions":1500,"yard_contractor":400,"pool_contractor":400,"pool_other":1000,"repair_phone":100,"unrepaired_items":2000,"lease_special_provisions":3000,"lease_other":2000};
  const preferenceChoices = {"rent_due":["first","other"],"initial_late_basis":["flat","percentage"],"animals":["not_permitted","permitted"],"yard":["landlord","tenant","tenant_contractor","named_contractor"],"pool":["landlord","tenant","tenant_contractor","named_contractor","other"],"tenant_replacement_basis":["flat","percentage"],"landlord_replacement_basis":["flat","percentage"]};
  const preferenceIntegers = ["late_after_days","guests_days","vehicle_count","keybox_last_days","inventory_days"];
  const preferenceAmounts = ["initial_late_amount","daily_late_amount","animal_deposit","animal_monthly_rent","animal_one_time_fee","animal_violation_initial","animal_violation_daily","security_deposit","trip_charge","keybox_withdrawal_fee","liability_insurance","tenant_replacement_amount","landlord_replacement_amount"];
  const documentChoices = [["A","Information About Brokerage Services"],["B","Rental flood disclosure"],["C","Lead-based paint disclosure for a lease"],["D","Owners’ association information request"],["E","Special flood hazard information"],["F","Condominium listing addendum"],["G","Tenant keybox authorization"],["H","On-site sewer information"],["I","IRS Form W-9 or W-8"],["J","Owner’s authorization for unescorted access"],["K","Assistance-animal information for landlords"],["L","Other related documents"]];
  const preferenceLabels = {"rent_due_other":"Rent due date","late_after_days":"Late-charge timing","initial_late_amount":"Initial late charge","daily_late_amount":"Daily late charge","animal_restrictions":"Animal restrictions","animal_deposit":"Animal deposit","animal_monthly_rent":"Additional monthly rent","animal_one_time_fee":"One-time animal payment","animal_violation_initial":"Initial animal-violation charge","animal_violation_daily":"Daily animal-violation charge","security_deposit":"Security deposit","utilities_exceptions":"Utility payment exceptions","guests_days":"Guest days","vehicle_count":"Number of vehicles","trip_charge":"Trip charge","keybox_last_days":"Keybox authorization period","keybox_withdrawal_fee":"Early keybox withdrawal fee","inventory_days":"Condition-form delivery period","yard_contractor":"Named yard contractor","pool_contractor":"Named pool or spa contractor","pool_other":"Other pool or spa arrangement","repair_phone":"Emergency repair phone","unrepaired_items":"Items excluded from repairs","liability_insurance":"Liability insurance amount","tenant_replacement_amount":"Tenant-procured replacement fee","landlord_replacement_amount":"Landlord-procured replacement fee","lease_special_provisions":"special provisions","lease_other":"Other lease preferences"};
  const choices = {
    hoa:[['yes','Yes'],['no','No']],
    fee_scope:[['with_other_broker','Total compensation includes another broker’s share'],['broker_only','Listing broker compensation only']],
    fee_basis:[['month_percentage','Percentage of one month’s rent'],['total_percentage','Percentage of total rent for the lease term'],['other','Other agreed compensation']],
    renewal_basis:[['month_percentage','Percentage of one month’s rent'],['total_percentage','Percentage of total rent for the renewal'],['other','Other agreed compensation']],
    sale_fee_basis:[['percentage','Percentage of the sales price'],['other','Other agreed compensation']],
    cobroker_basis:[['month_percentage','Percentage of one month’s rent'],['total_percentage','Percentage of total rent for the lease term'],['flat','Dollar amount']],
    mls_filing:[['standard','Within the required MLS deadline'],['delayed','After an agreed delay'],['none','Do not file in the MLS']],
    internet_display:[['full','Show the listing and address'],['hide_address','Hide the property address'],['hide_listing','Do not display the listing online']],
    keybox:[['yes','Yes'],['no','No']],
    intermediary:[['authorized','Authorize intermediary representation'],['not_authorized','Do not authorize intermediary representation']],
    make_ready:[['not_authorized','No make-ready authority'],['landlord_pays','Landlord pays providers directly'],['broker_reimbursed','Broker pays and landlord reimburses']],
    signer_plan:[['clients_and_associate','Landlord(s) and me as the broker’s associate'],['clients_and_broker','Landlord(s) and the broker']]
  };
  const scalarKeys=['term_start','term_end','listing_price','lease_min_months','lease_max_months','fee_amount','cobroker_amount','renewal_amount','sale_fee_amount','protection_days','mls_delay_days','make_ready_limit'];
  const preferenceKeys=[...Object.keys(preferenceTextLimits),...Object.keys(preferenceChoices),...preferenceIntegers,...preferenceAmounts];
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function collect(values) {
    const get=key=>String(values.get(key)??'').trim(), a={};
    [...Object.keys(textLimits),...Object.keys(choices),...scalarKeys].forEach(key=>{a[key]=get(key);});
    ['listing_price','fee_amount','cobroker_amount','renewal_amount','sale_fee_amount','make_ready_limit'].forEach(key=>{a[key]=a[key].replace(/,/g,'');});
    for(const prefix of ['fee','renewal','sale_fee']) {
      if(a[prefix+'_basis']==='other')a[prefix+'_amount']='';else a[prefix+'_other']='';
    }
    if(a.fee_scope!=='with_other_broker'){a.cobroker_basis='';a.cobroker_amount='';}
    if(a.mls_filing!=='delayed'){a.mls_delay_days='';a.mls_delay_purpose='';}
    if(a.mls_filing==='none')a.internet_display='not_applicable';
    if(a.make_ready==='not_authorized'){a.make_ready_limit='';a.make_ready_service_fee='';}
    a.broker_notice_contacts=Object.fromEntries(Object.keys(noticeLimits).map(key=>[key,get('broker_notice_'+key)]));
    a.built_before_1978=get('built_before_1978')||'unanswered';
    const selected=new Set(values.getAll('addenda'));selected.add('B');
    if(a.built_before_1978==='no')selected.delete('C');else selected.add('C');
    if(a.other_documents)selected.add('L');else selected.delete('L');
    a.addenda=[...selected].sort();
    a.include_rental_preferences=get('include_rental_preferences')==='yes';
    if(a.include_rental_preferences) {
      preferenceKeys.forEach(key=>{a[key]=get(key)||(preferenceChoices[key]?'unspecified':'');});
      preferenceAmounts.forEach(key=>{a[key]=a[key].replace(/,/g,'');});
      for(const [key,choice,detail] of [['rent_due','other','rent_due_other'],['yard','named_contractor','yard_contractor'],['pool','named_contractor','pool_contractor'],['pool','other','pool_other']])if(a[key]!==choice)a[detail]='';
      if(a.animals!=='permitted')for(const key of ['animal_restrictions','animal_deposit','animal_monthly_rent','animal_one_time_fee'])a[key]='';
    }
    return {clientNames:[get('landlord_one'),get('landlord_two')].filter(Boolean),agreementData:a};
  }
  function prefill(workspace,saved,context) {
    const a=saved?{...saved.agreement_data,landlord_one:saved.client_names?.[0]||'',landlord_two:saved.client_names?.[1]||''}
      :{property_address:workspace?.property_address||'',landlord_one:workspace?.seller_names?.[0]||'',landlord_two:workspace?.seller_names?.[1]||''};
    const contacts=saved?.agreement_data?.broker_notice_contacts??context?.noticeContacts;
    if(contacts)Object.keys(noticeLimits).forEach(key=>{a['broker_notice_'+key]=String(contacts[key]||'');});
    a.built_before_1978=a.built_before_1978||'unanswered';
    a.include_rental_preferences=saved?.agreement_data?.include_rental_preferences?'yes':'no';
    return a;
  }
  function validateTerms(payload) {
    const a=payload.agreementData;
    if(!payload.clientNames.length)return 'Enter the landlord’s full legal name.';
    if(!a.term_start||!a.term_end||a.term_end<a.term_start)return 'Check the listing start and end dates.';
    if(!/^\d+(?:\.\d{1,2})?$/.test(a.listing_price)||Number(a.listing_price)<=0)return 'Enter monthly rent greater than zero, with no more than two decimal places.';
    if(!/^\d{1,4}$/.test(a.lease_min_months)||!/^\d{1,4}$/.test(a.lease_max_months)||Number(a.lease_min_months)<1||Number(a.lease_max_months)<Number(a.lease_min_months))return 'Enter a valid minimum and maximum lease term in months.';
    for(const prefix of ['fee','renewal','sale_fee']) {
      if(a[prefix+'_basis']==='other') {if(!a[prefix+'_other'])return 'Describe the agreed '+(prefix==='sale_fee'?'sale':prefix==='fee'?'listing':'renewal')+' compensation.';}
      else if(!/^\d+(?:\.\d{1,4})?$/.test(a[prefix+'_amount'])||Number(a[prefix+'_amount'])>9999.9999)return 'Enter the agreed compensation percentage, including zero if applicable.';
    }
    if(a.fee_scope==='with_other_broker') {
      if(!a.cobroker_basis||!/^\d+(?:\.\d{1,4})?$/.test(a.cobroker_amount))return 'Check the other broker’s compensation.';
      if(a.cobroker_basis===a.fee_basis&&Number(a.cobroker_amount)>Number(a.fee_amount))return 'The other broker’s share cannot exceed the total compensation on the same basis.';
    }
    if(a.mls_filing==='delayed'&&(!/^\d{1,4}$/.test(a.mls_delay_days)||Number(a.mls_delay_days)<1||!a.mls_delay_purpose))return 'Enter the MLS delay and its purpose.';
    if(a.make_ready!=='not_authorized'&&(!a.make_ready_limit||!a.make_ready_service_fee))return 'Enter the make-ready limit and agreed service fee, including zero if applicable.';
    return '';
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={collect,prefill,validateTerms,textLimits,noticeLimits,choices,preferenceTextLimits,preferenceChoices,preferenceIntegers,preferenceAmounts,documentChoices};

})(Object.freeze({}));
return Object.freeze(module.exports);
})();
export const WEB_LISTING_RULES=Object.freeze({"TXR-1101":rules1101,"TXR-1102":rules1102});
export function applyWebListingConditions(formCode,{form,busy=false,uncertain=false}){
const get=name=>form.elements.namedItem(name)?.value||"";
if(formCode==="TXR-1101"){
    const sync = () => {
      const lead = form.querySelector('[name="addenda"][value="C"]');
      if (get('built_before_1978') === 'yes') lead.checked = true;
      const conditions = {fee:get('fee_basis') && get('fee_basis') !== 'none', additional_fee:get('additional_fee_basis') && get('additional_fee_basis') !== 'none',
        delay:get('mls_filing') === 'delayed', internet:get('mls_filing') && get('mls_filing') !== 'none', hoa:get('hoa') === 'yes',lead:lead.checked};
      form.querySelectorAll('[data-condition]').forEach(panel => {
        const visible = Boolean(conditions[panel.dataset.condition]);
        panel.hidden = !visible; panel.style.display = visible ? '' : 'none';
        panel.querySelectorAll('input,select,textarea').forEach(control => { control.disabled = !visible || busy || uncertain; });
      });
      form.elements.namedItem('mls_delay_purpose').required = conditions.delay;
      form.querySelector('[data-fee-unit]').textContent = get('fee_basis') === 'percentage' ? 'Enter the agreed percentage of the sales price.' : 'Enter the agreed dollar amount, including zero if applicable.';
      // Pre-1978 age requires the lead disclosure selection; do not let an unchecked checklist erase it.
    };
sync();return;
}
if(formCode==="TXR-1102"){
    function sync() {
      const conditions={cobroker:get('fee_scope')==='with_other_broker',delay:get('mls_filing')==='delayed',internet:get('mls_filing')&&get('mls_filing')!=='none',make_ready:get('make_ready')&&get('make_ready')!=='not_authorized',preferences:get('include_rental_preferences')==='yes'};
      const prefs=get('include_rental_preferences')==='yes';
      Object.assign(conditions,{pref_rent_due:prefs&&get('rent_due')==='other',pref_animals:prefs&&get('animals')==='permitted',pref_yard:prefs&&get('yard')==='named_contractor',pref_pool_contractor:prefs&&get('pool')==='named_contractor',pref_pool_other:prefs&&get('pool')==='other',pref_late:prefs&&get('initial_late_basis')!=='unspecified',pref_tenant_replacement:prefs&&get('tenant_replacement_basis')!=='unspecified',pref_landlord_replacement:prefs&&get('landlord_replacement_basis')!=='unspecified'});
      for(const key of ['fee','renewal','sale_fee']){conditions[key+'_amount']=get(key+'_basis')&&get(key+'_basis')!=='other';conditions[key+'_other']=get(key+'_basis')==='other';}
      form.querySelectorAll('[data-condition]').forEach(panel=>{panel.hidden=!conditions[panel.dataset.condition];panel.querySelectorAll('input,select,textarea').forEach(control=>{control.disabled=panel.hidden||busy||uncertain;});});
      form.elements.namedItem('mls_delay_purpose').required=conditions.delay;
      form.elements.namedItem('make_ready_service_fee').required=Boolean(conditions.make_ready);
      for(const key of ['fee','renewal','sale_fee'])form.elements.namedItem(key+'_other').required=Boolean(conditions[key+'_other']);
    }
sync();return;
}
throw new Error("Choose a supported listing agreement.");
}
