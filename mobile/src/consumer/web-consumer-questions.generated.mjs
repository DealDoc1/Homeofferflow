// Generated from canonical web document dialogs; do not edit.
export const WEB_CONSUMER_FORMS = {
  "TXR-1506": {
    "title": "TXR-1506 consumer notice",
    "introduction": "The currently approved form is ready. You will review the completed notice before sending it for signature.",
    "fields": [
      {
        "name": "consumerOne",
        "type": "text",
        "label": "Consumer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1506AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "consumerTwo",
        "type": "text",
        "label": "Consumer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1506AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "consumerRole",
        "type": "select",
        "label": "Consumer transaction role",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1506AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "buyer",
            "label": "Buyer"
          },
          {
            "value": "tenant",
            "label": "Tenant"
          },
          {
            "value": "seller",
            "label": "Seller"
          },
          {
            "value": "landlord",
            "label": "Landlord"
          },
          {
            "value": "other",
            "label": "Other"
          }
        ]
      },
      {
        "name": "additionalNotice",
        "type": "textarea",
        "label": "Other notice text (optional)",
        "required": false,
        "maxLength": 1000,
        "placeholder": "Enter only agent-confirmed text for the form's Other area.",
        "inputMode": "",
        "containers": [
          "txr1506AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "signerPlan",
        "type": "select",
        "label": "Who will sign?",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1506AgreementForm"
        ],
        "help": "Choose whether you or the broker will sign this notice with the consumer.",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "consumers_and_associate",
            "label": "You and the consumer(s)"
          },
          {
            "value": "consumers_and_broker",
            "label": "Broker and consumer(s)"
          }
        ]
      },
      {
        "name": "noticeAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the consumer will receive, read, and acknowledge this general information notice. This notice does not create representation.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1506AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1506AgreementForm": {
        "hidden": false
      },
      "txr1506DraftStatus": {
        "hidden": false
      },
      "txr1506Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "197fa8fcfbe3166583104e865737b24df3b36fe39f801108629ec02218f35741"
  },
  "TXR-1508": {
    "title": "TXR-1508 Unrepresented Customer Showing Form",
    "introduction": "The currently approved form is ready. Use this only for an unrepresented customer showing. It does not create agency, compensation, advice, or any other brokerage service. You will review the completed document before sending it for signature.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property street address and city",
        "required": true,
        "maxLength": 400,
        "placeholder": "Example: 1438 Whitaker Road, Van Alstyne, TX",
        "inputMode": "text",
        "containers": [
          "txr1508AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "customerOne",
        "type": "text",
        "label": "Customer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1508AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "otherBroker1",
        "type": "select",
        "label": "Customer 1 has another representation agreement?",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1508AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "no",
            "label": "No"
          },
          {
            "value": "yes",
            "label": "Yes"
          }
        ]
      },
      {
        "name": "customerTwo",
        "type": "text",
        "label": "Customer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1508AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "otherBroker2",
        "type": "select",
        "label": "Customer 2 has another representation agreement?",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1508AgreementForm",
          "txr1508CustomerTwoStatus"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "no",
            "label": "No"
          },
          {
            "value": "yes",
            "label": "Yes"
          }
        ]
      },
      {
        "name": "signerPlan",
        "type": "select",
        "label": "Who will sign?",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1508AgreementForm"
        ],
        "help": "Choose whether you or the broker will acknowledge this showing form.",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "associate_and_clients",
            "label": "You and the customer(s)"
          },
          {
            "value": "broker_and_clients",
            "label": "Broker and customer(s)"
          }
        ]
      },
      {
        "name": "unrepresentedAcknowledgment",
        "type": "checkbox",
        "label": "I confirm this is only for an unrepresented-customer showing: no representation, no compensation, no advice or opinions, and no other brokerage services are being promised through this document.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1508AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1508AgreementForm": {
        "hidden": false
      },
      "txr1508CustomerTwoStatus": {
        "hidden": true
      },
      "txr1508DraftStatus": {
        "hidden": false
      },
      "txr1508Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "fec783cbfb2d845f7dea24c35caad959d5ac647757789ae8cb0e33423308f520"
  },
  "TREC-62-0": {
    "title": "Remove the backup-contract contingency",
    "introduction": "Use this after the first contract has ended and Seller is notifying the backup Buyer that the contingency is removed.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property street address and city",
        "required": true,
        "maxLength": 400,
        "placeholder": "1438 Whitaker Road, Van Alstyne, TX",
        "inputMode": "text",
        "containers": [
          "trec620AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec620AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec620AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec620AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec620AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "deliveryDate",
        "type": "date",
        "label": "Date this notice will be delivered to Buyer",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec620AgreementForm"
        ],
        "help": "Do not send for signature until the delivery date is known. If delivery changes, prepare a new copy. The optional fee and earnest-money receipt sections remain blank for the escrow agent.",
        "initialValue": ""
      },
      {
        "name": "sellerNoticeAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the first contract has terminated, the backup contingency is removed, the delivery date comes from the transaction record, and the completed notice will be delivered to Buyer under the contract.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec620AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "trec620AgreementForm": {
        "hidden": false
      },
      "trec620DraftStatus": {
        "hidden": false
      },
      "trec620Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "281c8a6676cb2ad584419451d9816298a4def12722f0b82c799848bdedbd0187"
  },
  "TREC-38-8": {
    "title": "End a purchase contract",
    "introduction": "Choose the contract provision the Buyer is using. HomeOfferFlow prepares the notice; it does not decide whether a termination right exists.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property street address and city",
        "required": true,
        "maxLength": 400,
        "placeholder": "",
        "inputMode": "text",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "terminationReason:option_period",
        "type": "checkbox",
        "label": "Buyer is terminating during the unrestricted option period.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "option_period"
      },
      {
        "name": "terminationReason:buyer_approval",
        "type": "checkbox",
        "label": "Buyer cannot obtain Buyer Approval under the Third Party Financing Addendum.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "buyer_approval"
      },
      {
        "name": "terminationReason:property_approval",
        "type": "checkbox",
        "label": "The property does not satisfy Property Approval under the Third Party Financing Addendum.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "property_approval"
      },
      {
        "name": "terminationReason:hoa_documents",
        "type": "checkbox",
        "label": "Buyer is terminating under the property-owners association addendum.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "hoa_documents"
      },
      {
        "name": "terminationReason:seller_disclosure",
        "type": "checkbox",
        "label": "Buyer is terminating because of the Seller’s Disclosure Notice provision.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "seller_disclosure"
      },
      {
        "name": "terminationReason:appraisal",
        "type": "checkbox",
        "label": "Buyer is terminating under the lender-appraisal addendum.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "appraisal"
      },
      {
        "name": "terminationReason:title_objections",
        "type": "checkbox",
        "label": "Timely title objections were not cured by the end of the Cure Period.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "title_objections"
      },
      {
        "name": "terminationReason:other",
        "type": "checkbox",
        "label": "Another contract or addendum provision applies.",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "other"
      },
      {
        "name": "otherTerminationBasis",
        "type": "textarea",
        "label": "Contract paragraph or addendum provision",
        "required": false,
        "maxLength": 1200,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm",
          "trec388OtherWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "terminationAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the Buyer has chosen the stated contract right, required supporting material will be delivered with this notice, and release of earnest money is handled separately under the contract.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "trec388AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "trec388AgreementForm": {
        "hidden": false
      },
      "trec388OtherWrap": {
        "hidden": true,
        "hiddenAttribute": true
      },
      "trec388DraftStatus": {
        "hidden": false
      }
    },
    "sourceSha256": "b707dcca4d3a2832356ebe0fdb42269535bac6d0c37e184e46163c3872fe3a4a"
  },
  "TXR-1905": {
    "title": "Mineral Reservation Addendum",
    "introduction": "Answer only the choices printed on the addendum. Review mineral ownership and consequences with the appropriate professionals before signing.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property street address and city",
        "required": true,
        "maxLength": 400,
        "placeholder": "1438 Whitaker Road, Van Alstyne, TX",
        "inputMode": "text",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "reservationChoice",
        "type": "select",
        "label": "What does the seller reserve?",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "all",
            "label": "All mineral estate owned by seller"
          },
          {
            "value": "undivided_interest",
            "label": "An undivided interest"
          }
        ]
      },
      {
        "name": "undividedInterest",
        "type": "text",
        "label": "Undivided interest percentage",
        "required": false,
        "maxLength": null,
        "placeholder": "Example: 25",
        "inputMode": "decimal",
        "containers": [
          "txr1905AgreementForm",
          "txr1905InterestWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "surfaceRights",
        "type": "select",
        "label": "Surface rights",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "waived",
            "label": "Seller waives rights of ingress, egress, and reasonable use"
          },
          {
            "value": "not_waived",
            "label": "Seller does not waive those rights"
          }
        ]
      },
      {
        "name": "mineralReviewAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the parties will review these choices on the form before signing.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1905AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1905AgreementForm": {
        "hidden": false
      },
      "txr1905InterestWrap": {
        "hidden": true
      },
      "txr1905DraftStatus": {
        "hidden": false
      },
      "txr1905Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "5e07ada9dd49b7c02e042f8315dee6cdc5227e5b1921de626e7f1f13f2761108"
  },
  "TXR-1948": {
    "title": "Appraisal Right-to-Terminate Addendum",
    "introduction": "Answer the questions needed for this document. Review appraisal and financing terms with the appropriate professionals before anyone signs. This prepares a document for your review before it is sent for signature.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property address",
        "required": true,
        "maxLength": 400,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1948AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1948AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1948AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1948AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1948AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "appraisalChoice",
        "type": "select",
        "label": "Appraisal choice",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1948AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "waiver",
            "label": "Waiver"
          },
          {
            "value": "partial_waiver",
            "label": "Partial waiver"
          },
          {
            "value": "additional_right",
            "label": "Additional right to terminate"
          }
        ]
      },
      {
        "name": "partialValue",
        "type": "text",
        "label": "Partial-waiver appraisal value",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1948AgreementForm",
          "txr1948PartialWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "additionalDays",
        "type": "text",
        "label": "Termination time after effective date (days)",
        "required": false,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1948AgreementForm",
          "txr1948AdditionalWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "additionalValue",
        "type": "text",
        "label": "Appraised-value threshold",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1948AgreementForm",
          "txr1948AdditionalWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "appraisalReviewAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the parties will review the appraisal choice with appropriate professionals before signing. This is a document for review, not a recommendation or signature request.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1948AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1948AgreementForm": {
        "hidden": false
      },
      "txr1948PartialWrap": {
        "hidden": true
      },
      "txr1948AdditionalWrap": {
        "hidden": true
      },
      "txr1948DraftStatus": {
        "hidden": false
      },
      "txr1948Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "ee6d2d9037f401f3c9936d212e7a3103f7dc6f33f968d9b9938b47a1474fd1a4"
  },
  "TXR-1917": {
    "title": "Environmental Assessment Addendum",
    "introduction": "Choose the review rights requested on the form. We’ll prepare the document for your review before you choose whether to send it for signature.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property address",
        "required": true,
        "maxLength": 400,
        "placeholder": "",
        "inputMode": "text",
        "containers": [],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "terminationDays",
        "type": "text",
        "label": "Termination period (days after the contract's effective date)",
        "required": true,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "reviewType:environmental",
        "type": "checkbox",
        "label": "Environmental assessment",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": false,
        "choiceValue": "environmental"
      },
      {
        "name": "reviewType:species",
        "type": "checkbox",
        "label": "Threatened/endangered species",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": false,
        "choiceValue": "species"
      },
      {
        "name": "reviewType:wetlands",
        "type": "checkbox",
        "label": "Wetlands",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": false,
        "choiceValue": "wetlands"
      },
      {
        "name": "environmentalReviewAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the parties will review environmental terms with the appropriate professionals before signing. This is not an environmental assessment or signature request.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {},
    "sourceSha256": "60de4811441ee3290b42ef8aff0519eb0a285750249084e765d92c1853da979c"
  },
  "TXR-1954": {
    "title": "Fixture Lease Addendum",
    "introduction": "Answer the questions below, review the completed draft, then send it to the named Buyers and Sellers when ready.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property address",
        "required": true,
        "maxLength": 400,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leasedFixtureTypes:solar_panels",
        "type": "checkbox",
        "label": "Solar panels",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "solar_panels"
      },
      {
        "name": "leasedFixtureTypes:propane_tanks",
        "type": "checkbox",
        "label": "Propane tanks",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "propane_tanks"
      },
      {
        "name": "leasedFixtureTypes:water_softener",
        "type": "checkbox",
        "label": "Water softener",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "water_softener"
      },
      {
        "name": "leasedFixtureTypes:security_system",
        "type": "checkbox",
        "label": "Security system",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "security_system"
      },
      {
        "name": "leasedFixtureTypes:other",
        "type": "checkbox",
        "label": "Other",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "other"
      },
      {
        "name": "leasedFixturesOther",
        "type": "text",
        "label": "Other leased fixture (if selected)",
        "required": false,
        "maxLength": 180,
        "placeholder": "Other leased fixture (if selected)",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "assumedFixtureLeases:solar_panels",
        "type": "checkbox",
        "label": "Solar panel lease",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "solar_panels"
      },
      {
        "name": "assumedFixtureLeases:propane_tanks",
        "type": "checkbox",
        "label": "Propane tank lease",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "propane_tanks"
      },
      {
        "name": "assumedFixtureLeases:water_softener",
        "type": "checkbox",
        "label": "Water softener lease",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "water_softener"
      },
      {
        "name": "assumedFixtureLeases:security_system",
        "type": "checkbox",
        "label": "Security system lease",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "security_system"
      },
      {
        "name": "assumedFixtureLeases:other",
        "type": "checkbox",
        "label": "Other",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "other"
      },
      {
        "name": "assumedFixtureLeasesOther",
        "type": "text",
        "label": "Other assumed lease (if selected)",
        "required": false,
        "maxLength": 180,
        "placeholder": "Other assumed lease (if selected)",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerFirstCost",
        "type": "text",
        "label": "Buyer pays first (optional)",
        "required": false,
        "maxLength": 12,
        "placeholder": "$0.00",
        "inputMode": "decimal",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "removalChoice",
        "type": "select",
        "label": "Seller will remove unassumed leased fixtures:",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "will",
            "label": "Will"
          },
          {
            "value": "will_not",
            "label": "Will not"
          }
        ]
      },
      {
        "name": "deliveryChoice",
        "type": "select",
        "label": "Delivery of fixture leases",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "received",
            "label": "Buyer received copies"
          },
          {
            "value": "not_received",
            "label": "Copies due after effective date"
          },
          {
            "value": "oral_notice",
            "label": "Oral fixture-lease notice"
          }
        ]
      },
      {
        "name": "oralFixtureLeaseNotice",
        "type": "textarea",
        "label": "Oral fixture-lease notice",
        "required": false,
        "maxLength": 500,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm",
          "txr1954OralWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "fixtureLeaseReviewAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the parties will review this document before I send it for signature. HomeOfferFlow does not advise on lease terms.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1954AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1954AgreementForm": {
        "hidden": false
      },
      "txr1954OralWrap": {
        "hidden": true
      },
      "txr1954DraftStatus": {
        "hidden": false
      },
      "txr1954Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "bf457e685ca7936c99918aff6d90311c778eba9c8af7859ed1fe2ca454afb25f"
  },
  "TXR-1953": {
    "title": "Residential Lease Addendum",
    "introduction": "Answer the questions below, review the completed draft, then send it to the named Buyers and Sellers when ready.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property address",
        "required": true,
        "maxLength": 400,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leaseStatus",
        "type": "select",
        "label": "Lease status",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "termination",
            "label": "Termination of residential leases"
          },
          {
            "value": "assignment",
            "label": "Assignment and assumption"
          }
        ]
      },
      {
        "name": "deliveryChoice",
        "type": "select",
        "label": "Delivery of residential leases",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm",
          "txr1953DeliveryWrap"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "received",
            "label": "Buyer received copies"
          },
          {
            "value": "not_received",
            "label": "Copies due after effective date"
          },
          {
            "value": "oral_notice",
            "label": "Oral lease notice"
          }
        ]
      },
      {
        "name": "deliveryDays",
        "type": "text",
        "label": "Delivery termination time (days)",
        "required": false,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1953AgreementForm",
          "txr1953DaysWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "oralLeaseNotice",
        "type": "textarea",
        "label": "Oral residential-lease notice",
        "required": false,
        "maxLength": 500,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm",
          "txr1953OralWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "explanation",
        "type": "textarea",
        "label": "Explain any B(3) statement that is not accurate (optional)",
        "required": false,
        "maxLength": 1200,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "residentialLeaseReviewAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the parties will review this document before I send it for signature. HomeOfferFlow does not advise on lease terms.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1953AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1953AgreementForm": {
        "hidden": false
      },
      "txr1953DeliveryWrap": {
        "hidden": true
      },
      "txr1953DaysWrap": {
        "hidden": true
      },
      "txr1953OralWrap": {
        "hidden": true
      },
      "txr1953DraftStatus": {
        "hidden": false
      },
      "txr1953Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "7fdf351b3510e8e6ac9299d5030d1e39de4ff28dc5892ed8fef701f4880a8897"
  },
  "TXR-1919": {
    "title": "Loan Assumption Addendum",
    "introduction": "Answer the questions needed for this document. Review assumption, lender-consent, fee, rate, and release-of-liability terms with the appropriate professionals before anyone signs. This saves a private draft only.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property address",
        "required": true,
        "maxLength": 400,
        "placeholder": "",
        "inputMode": "text",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "creditDays",
        "type": "text",
        "label": "Credit documents due (days)",
        "required": true,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "creditDocument:credit_report",
        "type": "checkbox",
        "label": "Credit report",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "credit_report"
      },
      {
        "name": "creditDocument:employment",
        "type": "checkbox",
        "label": "Employment / salary verification",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "employment"
      },
      {
        "name": "creditDocument:funds",
        "type": "checkbox",
        "label": "Funds on deposit",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "funds"
      },
      {
        "name": "creditDocument:financial_statement",
        "type": "checkbox",
        "label": "Financial statement",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "financial_statement"
      },
      {
        "name": "creditDocument:other",
        "type": "checkbox",
        "label": "Other",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "other"
      },
      {
        "name": "creditOther",
        "type": "text",
        "label": "Other credit-documentation item",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm",
          "txr1919Other"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "firstLoanEnabled",
        "type": "checkbox",
        "label": "Assume first-lien loan",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false
      },
      {
        "name": "firstLoanLender",
        "type": "text",
        "label": "First-lien lender",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm",
          "txr1919First"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "firstLoanBalance",
        "type": "text",
        "label": "Unpaid balance",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919First"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "firstLoanPayment",
        "type": "text",
        "label": "Current monthly payment",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919First"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "firstAssumptionFeeCap",
        "type": "text",
        "label": "Assumption-fee cap",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919First"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "firstInterestRateCap",
        "type": "text",
        "label": "Interest-rate cap (%)",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919First"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "secondLoanEnabled",
        "type": "checkbox",
        "label": "Assume second-lien loan",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false
      },
      {
        "name": "secondLoanLender",
        "type": "text",
        "label": "Second-lien lender",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm",
          "txr1919Second"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "secondLoanBalance",
        "type": "text",
        "label": "Unpaid balance",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919Second"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "secondLoanPayment",
        "type": "text",
        "label": "Current monthly payment",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919Second"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "secondAssumptionFeeCap",
        "type": "text",
        "label": "Assumption-fee cap",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919Second"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "secondInterestRateCap",
        "type": "text",
        "label": "Interest-rate cap (%)",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm",
          "txr1919Second"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "varianceAdjustment",
        "type": "select",
        "label": "Loan-balance variance adjusts",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "cash",
            "label": "Cash payable at closing"
          },
          {
            "value": "sales_price",
            "label": "Sales Price"
          }
        ]
      },
      {
        "name": "varianceTerminationThreshold",
        "type": "text",
        "label": "Variance termination threshold",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "loanAssumptionReviewAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the parties will review loan-assumption terms with appropriate professionals before signing. This is a private draft, not a lender request or signature request.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1919AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1919AgreementForm": {
        "hidden": false
      },
      "txr1919Other": {
        "hidden": true
      },
      "txr1919First": {
        "hidden": true
      },
      "txr1919Second": {
        "hidden": true
      },
      "txr1919DraftStatus": {
        "hidden": false
      },
      "txr1919Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "8f4019857c7311726c39584cc1b5bed0fed43b728484f798f2ed56e4796fbb7b"
  },
  "TXR-1914": {
    "title": "Seller Financing Addendum",
    "introduction": "Answer only the terms printed on the source. Confirm financing, loan, tax, insurance, and escrow choices with the appropriate attorney and financial professional before anyone signs. This saves a private draft only.",
    "fields": [
      {
        "name": "propertyAddress",
        "type": "text",
        "label": "Property address",
        "required": true,
        "maxLength": 400,
        "placeholder": "",
        "inputMode": "text",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerOne",
        "type": "text",
        "label": "Buyer 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "buyerTwo",
        "type": "text",
        "label": "Buyer 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerOne",
        "type": "text",
        "label": "Seller 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "sellerTwo",
        "type": "text",
        "label": "Seller 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "creditDays",
        "type": "text",
        "label": "Credit documents due after effective date (days)",
        "required": true,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "creditDocument:credit_report",
        "type": "checkbox",
        "label": "Credit report",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "credit_report"
      },
      {
        "name": "creditDocument:employment",
        "type": "checkbox",
        "label": "Employment / salary verification",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "employment"
      },
      {
        "name": "creditDocument:funds",
        "type": "checkbox",
        "label": "Funds on deposit",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "funds"
      },
      {
        "name": "creditDocument:financial_statement",
        "type": "checkbox",
        "label": "Financial statement",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "financial_statement"
      },
      {
        "name": "creditDocument:other",
        "type": "checkbox",
        "label": "Other",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": false,
        "choiceValue": "other"
      },
      {
        "name": "creditOther",
        "type": "text",
        "label": "Other credit-documentation item",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm",
          "txr1914OtherCreditWrap"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "noteAmount",
        "type": "text",
        "label": "Promissory-note amount",
        "required": true,
        "maxLength": null,
        "placeholder": "250000",
        "inputMode": "decimal",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "interestRate",
        "type": "text",
        "label": "Annual interest rate (%)",
        "required": true,
        "maxLength": null,
        "placeholder": "6.25",
        "inputMode": "decimal",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "paymentPlan",
        "type": "select",
        "label": "Payment plan",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose the printed plan…"
          },
          {
            "value": "one_payment",
            "label": "One payment"
          },
          {
            "value": "monthly_installments",
            "label": "Monthly installments"
          },
          {
            "value": "interest_only_then_installments",
            "label": "Interest-only period, then installments"
          }
        ]
      },
      {
        "name": "onePaymentDueAfterMonths",
        "type": "text",
        "label": "Payment due after note (months)",
        "required": false,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1914AgreementForm",
          "txr1914OnePayment"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "onePaymentInterestTiming",
        "type": "select",
        "label": "Interest payable",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm",
          "txr1914OnePayment"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "maturity",
            "label": "At maturity"
          },
          {
            "value": "monthly",
            "label": "Monthly"
          },
          {
            "value": "quarterly",
            "label": "Quarterly"
          }
        ]
      },
      {
        "name": "interestOnlyMonths",
        "type": "text",
        "label": "Interest-only period (months)",
        "required": false,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1914AgreementForm",
          "txr1914Installments",
          "txr1914InterestOnlyMonths"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "installmentAmount",
        "type": "text",
        "label": "Installment amount",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "decimal",
        "containers": [
          "txr1914AgreementForm",
          "txr1914Installments"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "installmentInterestStyle",
        "type": "select",
        "label": "Installment treatment",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm",
          "txr1914Installments"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "including_interest",
            "label": "Including interest"
          },
          {
            "value": "plus_interest",
            "label": "Plus interest"
          }
        ]
      },
      {
        "name": "installmentBeginsAfterMonths",
        "type": "text",
        "label": "Installments begin after note (months)",
        "required": false,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1914AgreementForm",
          "txr1914Installments"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "payoffAfterMonths",
        "type": "text",
        "label": "Balance due after note (months)",
        "required": false,
        "maxLength": 3,
        "placeholder": "",
        "inputMode": "numeric",
        "containers": [
          "txr1914AgreementForm",
          "txr1914Installments"
        ],
        "help": "",
        "initialValue": ""
      },
      {
        "name": "propertyTransfer",
        "type": "select",
        "label": "Property transfer term",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "consent_not_required",
            "label": "Seller consent not required"
          },
          {
            "value": "consent_required",
            "label": "Seller consent required"
          }
        ]
      },
      {
        "name": "casualtyInsurance",
        "type": "select",
        "label": "Casualty insurance",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "required",
            "label": "Buyer shall obtain it"
          },
          {
            "value": "not_required",
            "label": "Buyer shall not obtain it"
          }
        ]
      },
      {
        "name": "escrow",
        "type": "select",
        "label": "Tax and insurance escrow",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "not_required",
            "label": "Escrow not required"
          },
          {
            "value": "required",
            "label": "Escrow required"
          }
        ]
      },
      {
        "name": "thirdPartyServicer",
        "type": "select",
        "label": "Third-party servicer",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm",
          "txr1914EscrowDetails"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "will",
            "label": "Will service escrow"
          },
          {
            "value": "will_not",
            "label": "Will not service escrow"
          }
        ]
      },
      {
        "name": "escrowCostPaidBy",
        "type": "select",
        "label": "Escrow-service cost",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm",
          "txr1914EscrowDetails"
        ],
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "buyer",
            "label": "Buyer pays"
          },
          {
            "value": "seller",
            "label": "Seller pays"
          }
        ]
      },
      {
        "name": "sellerFinancingReviewAcknowledgment",
        "type": "checkbox",
        "label": "I confirm the parties will review seller-financing terms with appropriate professionals before signing. This is a private draft, not a loan document or signature request.",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "containers": [
          "txr1914AgreementForm"
        ],
        "help": "",
        "initialValue": false
      }
    ],
    "containers": {
      "txr1914AgreementForm": {
        "hidden": false
      },
      "txr1914OtherCreditWrap": {
        "hidden": true
      },
      "txr1914OnePayment": {
        "hidden": true
      },
      "txr1914Installments": {
        "hidden": true
      },
      "txr1914InterestOnlyMonths": {
        "hidden": true
      },
      "txr1914EscrowDetails": {
        "hidden": true
      },
      "txr1914DraftStatus": {
        "hidden": false
      },
      "txr1914Cancel": {
        "hidden": false
      }
    },
    "sourceSha256": "4b8da650f1076142c79c54a379854b718e55f40c73e4cd3389f70600ea99d09c"
  }
};
export function applyWebConsumerConditions(formCode,{modal}){
  if(formCode === "TXR-1506" || formCode === "TREC-62-0" || formCode === "TXR-1917") return;
  if(formCode === "TXR-1508"){
    const customerTwo = modal.querySelector('[name="customerTwo"]');
    const customerTwoStatus = modal.querySelector('#txr1508CustomerTwoStatus');
    const syncCustomerTwo = () => {
      const active = !!String(customerTwo.value || '').trim();
      customerTwoStatus.style.display = active ? 'contents' : 'none';
      const select = modal.querySelector('[name="otherBroker2"]');
      select.required = active;
      if (!active) select.value = '';
    };
    syncCustomerTwo();
    return;
  }
  if(formCode === "TREC-38-8"){
    const other = modal.querySelector('[value="other"]');
    const otherWrap = modal.querySelector('#trec388OtherWrap');
    const syncOther = () => { otherWrap.hidden = !other.checked; otherWrap.querySelector('textarea').required = other.checked; };
    syncOther();
    return;
  }
  if(formCode === "TXR-1905"){

      const selected = modal.querySelector('[name="reservationChoice"]')?.value;
      const interest = modal.querySelector('[name="undividedInterest"]');
      interest.required = selected === 'undivided_interest';
      if (selected !== 'undivided_interest') interest.value = '';
      modal.querySelector('#txr1905InterestWrap').style.display = selected === 'undivided_interest' ? 'grid' : 'none';
    return;
  }
  if(formCode === "TXR-1948"){
const choice = modal.querySelector('[name="appraisalChoice"]')?.value; modal.querySelector('#txr1948PartialWrap').style.display = choice === 'partial_waiver' ? 'grid' : 'none'; modal.querySelector('#txr1948AdditionalWrap').style.display = choice === 'additional_right' ? 'grid' : 'none'; modal.querySelector('[name="partialValue"]').required = choice === 'partial_waiver'; modal.querySelector('[name="additionalDays"]').required = choice === 'additional_right'; modal.querySelector('[name="additionalValue"]').required = choice === 'additional_right';
    return;
  }
  if(formCode === "TXR-1954"){
const delivery = modal.querySelector('[name="deliveryChoice"]')?.value; modal.querySelector('#txr1954OralWrap').style.display = delivery === 'oral_notice' ? 'grid' : 'none'; modal.querySelector('[name="oralFixtureLeaseNotice"]').required = delivery === 'oral_notice';
    return;
  }
  if(formCode === "TXR-1953"){
const status = modal.querySelector('[name="leaseStatus"]')?.value, delivery = modal.querySelector('[name="deliveryChoice"]')?.value; modal.querySelector('#txr1953DeliveryWrap').style.display = status === 'assignment' ? 'block' : 'none'; modal.querySelector('#txr1953DaysWrap').style.display = status === 'assignment' && delivery === 'not_received' ? 'grid' : 'none'; modal.querySelector('#txr1953OralWrap').style.display = status === 'assignment' && delivery === 'oral_notice' ? 'grid' : 'none'; modal.querySelectorAll('[name="deliveryChoice"]').forEach(i => i.required = status === 'assignment'); modal.querySelector('[name="deliveryDays"]').required = status === 'assignment' && delivery === 'not_received'; modal.querySelector('[name="oralLeaseNotice"]').required = status === 'assignment' && delivery === 'oral_notice';
    return;
  }
  if(formCode === "TXR-1919"){
const input=n=>modal.querySelector(`[name="${n}"]`);
for(const key of ['first','second']){const on=input(`${key}LoanEnabled`).checked;modal.querySelector(`#txr1919${key[0].toUpperCase()+key.slice(1)}`).style.display=on?'grid':'none';for(const field of ['LoanLender','LoanBalance','LoanPayment','AssumptionFeeCap','InterestRateCap'])input(`${key}${field}`).required=on}const other=modal.querySelector('[value="other"]').checked;modal.querySelector('#txr1919Other').style.display=other?'grid':'none';input('creditOther').required=other
    return;
  }
  if(formCode === "TXR-1914"){
const input=name=>modal.querySelector(`[name="${name}"]`);
 const plan = input('paymentPlan').value, escrow = input('escrow').value, installment = ['monthly_installments','interest_only_then_installments'].includes(plan); modal.querySelector('#txr1914OnePayment').style.display = plan === 'one_payment' ? 'grid' : 'none'; modal.querySelector('#txr1914Installments').style.display = installment ? 'grid' : 'none'; modal.querySelector('#txr1914InterestOnlyMonths').style.display = plan === 'interest_only_then_installments' ? 'grid' : 'none'; ['onePaymentDueAfterMonths','onePaymentInterestTiming'].forEach(name => input(name).required = plan === 'one_payment'); ['installmentAmount','installmentInterestStyle','installmentBeginsAfterMonths','payoffAfterMonths'].forEach(name => input(name).required = installment); input('interestOnlyMonths').required = plan === 'interest_only_then_installments'; modal.querySelector('#txr1914EscrowDetails').style.display = escrow === 'required' ? 'grid' : 'none'; input('thirdPartyServicer').required = escrow === 'required'; input('escrowCostPaidBy').required = escrow === 'required'; const other = modal.querySelector('[value="other"]').checked; modal.querySelector('#txr1914OtherCreditWrap').style.display = other ? 'grid' : 'none'; input('creditOther').required = other;
    return;
  }
  throw Error("Choose a supported consumer form.");
}
