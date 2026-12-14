// Generated from assets/trec-39-11-amendment.js. Do not hand-edit.
export const WEB_AMENDMENT = {
  "formCode": "TREC-39-11",
  "sourceSha256": "8cd58e9f6ef828132dc86f8127bb39685aacb8305ea652e61d8929a33c56ef90",
  "title": "Amend an existing contract",
  "introduction": "Select only the changes the parties have agreed to consider. HomeOfferFlow copies your entries onto TREC 39-11; it does not choose or draft terms.",
  "changeChoices": [
    [
      "sales_price",
      "Change the sales price"
    ],
    [
      "repairs",
      "Add or change Seller repairs or treatments"
    ],
    [
      "closing_date",
      "Change the closing date"
    ],
    [
      "seller_expense",
      "Change the Seller expense amount in Paragraph 12A(1)(b)"
    ],
    [
      "settlement_expenses",
      "Change Seller or Buyer settlement expenses in Paragraph 12B"
    ],
    [
      "lender_repairs",
      "Allocate lender-required repair costs"
    ],
    [
      "option_extension",
      "Extend the option period for an additional fee"
    ],
    [
      "option_waiver",
      "Waive the unrestricted option-period termination right"
    ],
    [
      "buyer_approval_date",
      "Change the Buyer Approval notice deadline"
    ],
    [
      "other",
      "Add another modification entered by the agent"
    ]
  ],
  "fields": [
    {
      "name": "propertyAddress",
      "label": "Property street address and city",
      "type": "text",
      "required": true,
      "requiredWhenVisible": false,
      "panel": null,
      "maxLength": 400,
      "inputMode": "text"
    },
    {
      "name": "buyerOne",
      "label": "Buyer 1 full name",
      "type": "text",
      "required": true,
      "requiredWhenVisible": false,
      "panel": null,
      "maxLength": 180
    },
    {
      "name": "buyerTwo",
      "label": "Buyer 2 full name (optional)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "maxLength": 180
    },
    {
      "name": "sellerOne",
      "label": "Seller 1 full name",
      "type": "text",
      "required": true,
      "requiredWhenVisible": false,
      "panel": null,
      "maxLength": 180
    },
    {
      "name": "sellerTwo",
      "label": "Seller 2 full name (optional)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "maxLength": 180
    },
    {
      "name": "amendmentChange:sales_price",
      "label": "Change the sales price",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "sales_price"
    },
    {
      "name": "amendmentChange:repairs",
      "label": "Add or change Seller repairs or treatments",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "repairs"
    },
    {
      "name": "amendmentChange:closing_date",
      "label": "Change the closing date",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "closing_date"
    },
    {
      "name": "amendmentChange:seller_expense",
      "label": "Change the Seller expense amount in Paragraph 12A(1)(b)",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "seller_expense"
    },
    {
      "name": "amendmentChange:settlement_expenses",
      "label": "Change Seller or Buyer settlement expenses in Paragraph 12B",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "settlement_expenses"
    },
    {
      "name": "amendmentChange:lender_repairs",
      "label": "Allocate lender-required repair costs",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "lender_repairs"
    },
    {
      "name": "amendmentChange:option_extension",
      "label": "Extend the option period for an additional fee",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "option_extension"
    },
    {
      "name": "amendmentChange:option_waiver",
      "label": "Waive the unrestricted option-period termination right",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "option_waiver"
    },
    {
      "name": "amendmentChange:buyer_approval_date",
      "label": "Change the Buyer Approval notice deadline",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "buyer_approval_date"
    },
    {
      "name": "amendmentChange:other",
      "label": "Add another modification entered by the agent",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": null,
      "choiceValue": "other"
    },
    {
      "name": "priceCash",
      "label": "Cash portion ($)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "sales_price",
      "inputMode": "decimal"
    },
    {
      "name": "priceFinancing",
      "label": "Financing portion ($)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "sales_price",
      "inputMode": "decimal"
    },
    {
      "name": "repairsText",
      "label": "Repairs and treatments Seller will complete",
      "type": "textarea",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "repairs",
      "maxLength": 3000
    },
    {
      "name": "closingDate",
      "label": "New closing date",
      "type": "date",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "closing_date"
    },
    {
      "name": "sellerExpense",
      "label": "Amended Seller expense amount ($)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "seller_expense",
      "inputMode": "decimal"
    },
    {
      "name": "sellerSettlementIncluded",
      "label": "Change Seller amount",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": "settlement_expenses"
    },
    {
      "name": "sellerSettlementType",
      "label": "Seller measure",
      "type": "select",
      "required": false,
      "requiredWhenVisible": false,
      "panel": "settlement_expenses",
      "options": [
        {
          "value": "",
          "label": "Choose one"
        },
        {
          "value": "amount",
          "label": "Dollar amount"
        },
        {
          "value": "percent",
          "label": "Percentage"
        }
      ]
    },
    {
      "name": "sellerSettlementValue",
      "label": "Seller measure — Value",
      "type": "text",
      "required": false,
      "requiredWhenVisible": false,
      "panel": "settlement_expenses",
      "placeholder": "Value",
      "inputMode": "decimal"
    },
    {
      "name": "buyerSettlementIncluded",
      "label": "Change Buyer amount",
      "type": "checkbox",
      "required": false,
      "requiredWhenVisible": false,
      "panel": "settlement_expenses"
    },
    {
      "name": "buyerSettlementType",
      "label": "Buyer measure",
      "type": "select",
      "required": false,
      "requiredWhenVisible": false,
      "panel": "settlement_expenses",
      "options": [
        {
          "value": "",
          "label": "Choose one"
        },
        {
          "value": "amount",
          "label": "Dollar amount"
        },
        {
          "value": "percent",
          "label": "Percentage"
        }
      ]
    },
    {
      "name": "buyerSettlementValue",
      "label": "Buyer measure — Value",
      "type": "text",
      "required": false,
      "requiredWhenVisible": false,
      "panel": "settlement_expenses",
      "placeholder": "Value",
      "inputMode": "decimal"
    },
    {
      "name": "lenderRepairSeller",
      "label": "Paid by Seller ($)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "lender_repairs",
      "placeholder": "Use 0 when none",
      "inputMode": "decimal"
    },
    {
      "name": "lenderRepairBuyer",
      "label": "Paid by Buyer ($)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "lender_repairs",
      "placeholder": "Use 0 when none",
      "inputMode": "decimal"
    },
    {
      "name": "optionFee",
      "label": "Additional option fee ($)",
      "type": "text",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "option_extension",
      "inputMode": "decimal"
    },
    {
      "name": "optionExtensionDate",
      "label": "New deadline",
      "type": "date",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "option_extension"
    },
    {
      "name": "optionFeeCredited",
      "label": "Credit the additional option fee to the sales price?",
      "type": "select",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "option_extension",
      "options": [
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
      "name": "buyerApprovalDate",
      "label": "New Buyer Approval notice deadline",
      "type": "date",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "buyer_approval_date"
    },
    {
      "name": "otherModifications",
      "label": "Other modifications",
      "type": "textarea",
      "required": false,
      "requiredWhenVisible": true,
      "panel": "other",
      "maxLength": 3000,
      "help": "Enter the parties’ exact factual terms. Agents may not draft legal language."
    },
    {
      "name": "amendmentReviewAcknowledgment",
      "label": "I confirm the parties selected these changes and will review the completed amendment before signing. Legal advice or custom drafting should come from an attorney.",
      "type": "checkbox",
      "required": true,
      "requiredWhenVisible": false,
      "panel": null
    }
  ],
  "panels": [
    {
      "id": "sales_price",
      "title": "Amended sales price"
    },
    {
      "id": "repairs",
      "title": "Repairs and treatments Seller will complete"
    },
    {
      "id": "closing_date",
      "title": "New closing date"
    },
    {
      "id": "seller_expense",
      "title": "Amended Seller expense amount ($)"
    },
    {
      "id": "settlement_expenses",
      "title": "Paragraph 12B settlement expenses"
    },
    {
      "id": "lender_repairs",
      "title": "Lender-required repair costs"
    },
    {
      "id": "option_extension",
      "title": "Option-period extension"
    },
    {
      "id": "buyer_approval_date",
      "title": "New Buyer Approval notice deadline"
    },
    {
      "id": "other",
      "title": "Other modifications"
    }
  ]
};

  function moneyTotal(form) {
    const amount = value => Number(String(value || '').replace(/,/g, '').trim() || 0);
    const cash = amount(form.elements.priceCash.value);
    const financing = amount(form.elements.priceFinancing.value);
    const output = form.querySelector('#trec3911PriceTotal');
    output.textContent = Number.isFinite(cash + financing)
      ? (cash + financing).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
      : '$0.00';
  }
  function bindConditionalFields(form) {
    const selected = key => form.querySelector(`[name="amendmentChange"][value="${key}"]`)?.checked;
    const sync = () => {
      form.querySelectorAll('[data-change-panel]').forEach(panel => {
        const visible = selected(panel.dataset.changePanel);
        panel.hidden = !visible;
        // Shared form labels use display:grid, which overrides the browser's
        // default [hidden] rule. Keep unselected questions out of the layout.
        panel.style.display = visible ? '' : 'none';
        panel.querySelectorAll('[data-required-when-visible]').forEach(field => { field.required = visible; });
      });
      const extension = form.querySelector('[value="option_extension"]');
      const waiver = form.querySelector('[value="option_waiver"]');
      if (extension.checked) {
        waiver.checked = false;
        waiver.disabled = true;
        extension.disabled = false;
      } else if (waiver.checked) {
        extension.checked = false;
        extension.disabled = true;
        waiver.disabled = false;
      } else {
        extension.disabled = false;
        waiver.disabled = false;
      }
      ['seller', 'buyer'].forEach(party => {
        const included = form.elements[`${party}SettlementIncluded`].checked;
        const type = form.elements[`${party}SettlementType`];
        const value = form.elements[`${party}SettlementValue`];
        type.disabled = !included; value.disabled = !included;
        type.required = selected('settlement_expenses') && included;
        value.required = selected('settlement_expenses') && included;
      });
      moneyTotal(form);
    };
    form.addEventListener('change', sync);
    form.elements.priceCash.addEventListener('input', () => moneyTotal(form));
    form.elements.priceFinancing.addEventListener('input', () => moneyTotal(form));
    sync();
  }
export {bindConditionalFields as bindWebAmendmentConditions};
