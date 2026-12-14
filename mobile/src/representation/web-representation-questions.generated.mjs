// Generated from canonical representation dialogs in index.html; do not edit.
export const WEB_REPRESENTATION_FORMS = {
  "TXR-1507": {
    "title": "Straightforward representation agreement",
    "fields": [
      {
        "name": "clientOne",
        "type": "text",
        "label": "Client 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "clientTwo",
        "type": "text",
        "label": "Client 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "marketArea",
        "type": "textarea",
        "label": "Market Area (required)",
        "required": true,
        "maxLength": 800,
        "placeholder": "Example: Collin and Denton Counties, Texas",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "termStart",
        "type": "date",
        "label": "Term begins",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "termEnd",
        "type": "date",
        "label": "Term ends",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "serviceLevel",
        "type": "radio",
        "label": "Services",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "full_services",
            "label": "Full Services"
          },
          {
            "value": "showing_services",
            "label": "Showing Services"
          }
        ]
      },
      {
        "name": "showingFee",
        "type": "text",
        "label": "Showing Services execution fee",
        "required": false,
        "maxLength": null,
        "placeholder": "Required only for Showing Services",
        "inputMode": "decimal",
        "container": "txr1507ShowingFeeWrap",
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "purchasePercentage",
        "type": "text",
        "label": "Purchase compensation %",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": true,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "purchaseFlatFee",
        "type": "text",
        "label": "Purchase flat fee",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": true,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leaseOneMonthPercentage",
        "type": "text",
        "label": "Lease: % of one month’s rent",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": true,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leaseTotalRentsPercentage",
        "type": "text",
        "label": "Lease: % of all rents",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": true,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leaseFlatFee",
        "type": "text",
        "label": "Lease flat fee",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": true,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "intermediary",
        "type": "select",
        "label": "Intermediary choice",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": true,
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "authorized",
            "label": "Client authorizes intermediary"
          },
          {
            "value": "not_authorized",
            "label": "Client does not authorize intermediary"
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
        "container": null,
        "fullService": false,
        "help": "Choose whether you or the broker will sign this agreement with the client.",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "clients_and_associate",
            "label": "You and the client(s)"
          },
          {
            "value": "clients_and_broker",
            "label": "Broker and client(s)"
          }
        ]
      }
    ],
    "containers": {
      "txr1507AgreementForm": {
        "hidden": false
      },
      "txr1507ShowingFeeWrap": {
        "hidden": true
      },
      "txr1507ShowingScope": {
        "hidden": true
      },
      "txr1507DraftStatus": {
        "hidden": false
      },
      "txr1507Cancel": {
        "hidden": false
      }
    },
    "notices": [
      {
        "id": "txr1507ShowingScope",
        "text": "Showing Services uses only the showing fee. Purchase and lease compensation and intermediary terms do not apply."
      }
    ],
    "sourceSha256": "df255ab57dfa80b2257b40c50e2a3952336ad2bd1882748ece8ed5de363d41fb"
  },
  "TXR-1501": {
    "title": "Detailed representation agreement",
    "fields": [
      {
        "name": "clientOne",
        "type": "text",
        "label": "Client 1 full name",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "clientTwo",
        "type": "text",
        "label": "Client 2 full name (optional)",
        "required": false,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "clientAddress",
        "type": "text",
        "label": "Client mailing address",
        "required": true,
        "maxLength": 300,
        "placeholder": "",
        "inputMode": "text",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "clientCityStateZip",
        "type": "text",
        "label": "City, State, ZIP",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "clientPhone",
        "type": "text",
        "label": "Client phone",
        "required": true,
        "maxLength": 80,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "clientEmail",
        "type": "email",
        "label": "Client email",
        "required": true,
        "maxLength": 180,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "marketArea",
        "type": "textarea",
        "label": "Market Area (required)",
        "required": true,
        "maxLength": 800,
        "placeholder": "Example: Collin and Denton Counties, Texas",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "termStart",
        "type": "date",
        "label": "Term begins",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "termEnd",
        "type": "date",
        "label": "Term ends",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "purchasePercentage",
        "type": "text",
        "label": "Purchase compensation %",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "purchaseFlatFee",
        "type": "text",
        "label": "Purchase flat fee",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leaseOneMonthPercentage",
        "type": "text",
        "label": "Lease: % of one month’s rent",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leaseTotalRentsPercentage",
        "type": "text",
        "label": "Lease: % of all rents",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "leaseFlatFee",
        "type": "text",
        "label": "Lease flat fee",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "retainerAmount",
        "type": "text",
        "label": "Retainer (optional)",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "decimal",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "retainerTreatment",
        "type": "select",
        "label": "Retainer treatment",
        "required": false,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": "txr1501RetainerWrap",
        "fullService": false,
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "apply",
            "label": "Apply toward other fees"
          },
          {
            "value": "not_apply",
            "label": "Do not apply toward other fees"
          }
        ]
      },
      {
        "name": "protectionDays",
        "type": "text",
        "label": "Protection period days (optional)",
        "required": false,
        "maxLength": null,
        "placeholder": "Enter only if broker-approved",
        "inputMode": "numeric",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "paymentCounty",
        "type": "text",
        "label": "Payment county",
        "required": true,
        "maxLength": 100,
        "placeholder": "Example: Collin",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": ""
      },
      {
        "name": "intermediary",
        "type": "select",
        "label": "Intermediary choice",
        "required": true,
        "maxLength": null,
        "placeholder": "",
        "inputMode": "",
        "container": null,
        "fullService": false,
        "help": "",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "authorized",
            "label": "Client authorizes intermediary"
          },
          {
            "value": "not_authorized",
            "label": "Client does not authorize intermediary"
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
        "container": null,
        "fullService": false,
        "help": "Choose whether you or the broker will sign this agreement with the client.",
        "initialValue": "",
        "options": [
          {
            "value": "",
            "label": "Choose one…"
          },
          {
            "value": "clients_and_associate",
            "label": "You and the client(s)"
          },
          {
            "value": "clients_and_broker",
            "label": "Broker and client(s)"
          }
        ]
      }
    ],
    "containers": {
      "txr1501AgreementForm": {
        "hidden": false
      },
      "txr1501RetainerWrap": {
        "hidden": true
      },
      "txr1501DraftStatus": {
        "hidden": false
      },
      "txr1501Cancel": {
        "hidden": false
      }
    },
    "notices": [],
    "sourceSha256": "3b80f8877a834d1a61b187f55510c8e39f8a48b2da8fb3d6add08e72db2610c1"
  }
};
export function applyWebRepresentationConditions(formCode,{modal}){
  if(formCode==="TXR-1507"){
    function syncServiceQuestions() {
      const selected = modal.querySelector('input[name="serviceLevel"]:checked');
      const showing = selected?.value === 'showing_services';
      const full = selected?.value === 'full_services';
      const fee = modal.querySelector('[name="showingFee"]');
      fee.required = showing;
      fee.disabled = !showing;
      modal.querySelector('#txr1507ShowingFeeWrap').style.display = showing ? 'grid' : 'none';
      modal.querySelector('#txr1507ShowingScope').style.display = showing ? 'block' : 'none';
      modal.querySelectorAll('[data-txr1507-full-services]').forEach(label => {
        label.style.display = full ? 'grid' : 'none';
        label.querySelectorAll('input, select').forEach(field => { field.disabled = !full; });
      });
      modal.querySelector('[name="intermediary"]').required = full;
    }
    syncServiceQuestions();
    return;
  }
  if(formCode==="TXR-1501"){
    const retainer = modal.querySelector('[name="retainerAmount"]');
    const syncRetainer = () => {
      const active = !!String(retainer.value || '').trim();
      const wrap = modal.querySelector('#txr1501RetainerWrap');
      const select = modal.querySelector('[name="retainerTreatment"]');
      wrap.style.display = active ? 'grid' : 'none'; select.required = active;
      if (!active) select.value = '';
    };
    syncRetainer();
    return;
  }
  throw new Error("Choose a supported representation agreement.");
}
