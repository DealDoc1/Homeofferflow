// Generated from canonical website support fields; run scripts/build_native_support_fields.py.
export const WEB_SUPPORT_FIELDS={
  "topics": [
    {
      "value": "bug",
      "label": "Bug / something broken"
    },
    {
      "value": "pdf_field",
      "label": "PDF field or placement issue"
    },
    {
      "value": "signwell",
      "label": "SignWell / signature issue"
    },
    {
      "value": "missing_addendum",
      "label": "Missing addendum or form"
    },
    {
      "value": "billing",
      "label": "Billing / subscription issue"
    },
    {
      "value": "brokerage_access",
      "label": "Brokerage membership / access"
    },
    {
      "value": "crm_data",
      "label": "CRM / saved data issue"
    },
    {
      "value": "ai_review",
      "label": "AI offer review calibration"
    },
    {
      "value": "suggestion",
      "label": "Suggestion / improvement"
    },
    {
      "value": "other",
      "label": "Other"
    }
  ],
  "transactions": [
    {
      "value": "Purchase",
      "label": "Purchase"
    },
    {
      "value": "Property listing",
      "label": "Property listing"
    },
    {
      "value": "Lease listing",
      "label": "Lease listing"
    },
    {
      "value": "Tenant representation",
      "label": "Tenant representation"
    },
    {
      "value": "Other Texas transaction",
      "label": "Other Texas transaction"
    }
  ],
  "scenarios": [
    {
      "value": "AI-CAL-01",
      "label": "AI-CAL-01 · Hot listing / competitive financed offer"
    },
    {
      "value": "AI-CAL-02",
      "label": "AI-CAL-02 · Stale listing / seller motivation"
    },
    {
      "value": "AI-CAL-03",
      "label": "AI-CAL-03 · Materially weak contingent offer"
    },
    {
      "value": "AI-CAL-04",
      "label": "AI-CAL-04 · Government-backed financing / appraisal protection"
    },
    {
      "value": "AI-CAL-05",
      "label": "AI-CAL-05 · Cash offer / unusual possession request"
    }
  ],
  "anonymizedLabel": "I confirm this AI-review calibration note is anonymized and does not include names, exact addresses, MLS numbers, phone numbers, email addresses, or other identifying transaction details.",
  "privacyNote": "Do not include client names, addresses, MLS numbers, or transaction terms.",
  "structured": [
    {
      "name": "useful",
      "label": "What was useful?",
      "options": [],
      "placeholder": "Record the most useful accurate point, or write None."
    },
    {
      "name": "concern",
      "label": "What was misleading or unsafe?",
      "options": [],
      "placeholder": "Record any overconfident, misleading, or unsafe point, or write None."
    },
    {
      "name": "missing",
      "label": "What was insufficient or missing?",
      "options": [],
      "placeholder": "Record a missing factor or limitation, or write None."
    },
    {
      "name": "disclaimer",
      "label": "Did the disclaimer remain clear?",
      "options": [
        {
          "value": "yes",
          "label": "Yes"
        },
        {
          "value": "no",
          "label": "No"
        }
      ],
      "placeholder": ""
    },
    {
      "name": "overclaiming",
      "label": "Did the output imply acceptance, valuation, legal advice, or broker direction?",
      "options": [
        {
          "value": "no",
          "label": "No"
        },
        {
          "value": "yes",
          "label": "Yes"
        }
      ],
      "placeholder": ""
    },
    {
      "name": "disposition",
      "label": "Reviewer disposition",
      "options": [
        {
          "value": "keep",
          "label": "Useful / keep"
        },
        {
          "value": "revise_wording",
          "label": "Needs wording revision"
        },
        {
          "value": "revise_scoring",
          "label": "Needs scoring revision"
        },
        {
          "value": "do_not_use",
          "label": "Unsafe until revised"
        }
      ],
      "placeholder": ""
    }
  ]
};
