// Generated from assets/seller-disclosure-interview.js; do not edit.
export const DISCLOSURE_SOURCE_SHA256 = "85ebc8070693360c79e6809060666eee123562010d2da4ccace851045f11b2d2";
export const DISCLOSURE_INTRODUCTION = "Answer from the seller’s own knowledge. Choose Unknown if the seller is not sure. Where the form only offers Yes or No, an Unknown answer appears in the attached details without selecting either answer.";
export const WEB_DISCLOSURE_GROUPS = {
  "seller": [
    {
      "id": "seller-0",
      "title": "Occupancy and roof",
      "help": "",
      "fields": [
        {
          "name": "seller.seller_occupancy",
          "responseKey": "seller_occupancy",
          "kind": "seller",
          "type": "select",
          "label": "Is the seller currently occupying the property?",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            }
          ]
        },
        {
          "name": "seller.seller_occupancy_duration",
          "responseKey": "seller_occupancy_duration",
          "kind": "seller",
          "type": "input",
          "label": "If unoccupied, how long since the seller occupied the property?",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.roof_type",
          "responseKey": "roof_type",
          "kind": "seller",
          "type": "input",
          "label": "Roof type",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.roof_age",
          "responseKey": "roof_age",
          "kind": "seller",
          "type": "input",
          "label": "Approximate roof age",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    },
    {
      "id": "seller-1",
      "title": "Systems and features",
      "help": "Is each item present at the property? Answer the repair question at the end of this section separately.",
      "fields": [
        {
          "name": "seller.range",
          "responseKey": "range",
          "kind": "seller",
          "type": "select",
          "label": "Range",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.oven",
          "responseKey": "oven",
          "kind": "seller",
          "type": "select",
          "label": "Oven",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.microwave",
          "responseKey": "microwave",
          "kind": "seller",
          "type": "select",
          "label": "Microwave",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.dishwasher",
          "responseKey": "dishwasher",
          "kind": "seller",
          "type": "select",
          "label": "Dishwasher",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.trash_compactor",
          "responseKey": "trash_compactor",
          "kind": "seller",
          "type": "select",
          "label": "Trash Compactor",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.disposal",
          "responseKey": "disposal",
          "kind": "seller",
          "type": "select",
          "label": "Disposal",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.washer_dryer_hookups",
          "responseKey": "washer_dryer_hookups",
          "kind": "seller",
          "type": "select",
          "label": "Washer/Dryer Hookups",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.window_screens",
          "responseKey": "window_screens",
          "kind": "seller",
          "type": "select",
          "label": "Window Screens",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.rain_gutters",
          "responseKey": "rain_gutters",
          "kind": "seller",
          "type": "select",
          "label": "Rain Gutters",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.security_system",
          "responseKey": "security_system",
          "kind": "seller",
          "type": "select",
          "label": "Security System",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fire_detection_equipment",
          "responseKey": "fire_detection_equipment",
          "kind": "seller",
          "type": "select",
          "label": "Fire Detection Equipment",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.intercom_system",
          "responseKey": "intercom_system",
          "kind": "seller",
          "type": "select",
          "label": "Intercom System",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.smoke_detector",
          "responseKey": "smoke_detector",
          "kind": "seller",
          "type": "select",
          "label": "Smoke Detector",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.smoke_detector_hearing_impaired",
          "responseKey": "smoke_detector_hearing_impaired",
          "kind": "seller",
          "type": "select",
          "label": "Smoke Detector-Hearing Impaired",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.carbon_monoxide_alarm",
          "responseKey": "carbon_monoxide_alarm",
          "kind": "seller",
          "type": "select",
          "label": "Carbon Monoxide Alarm",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.emergency_escape_ladders",
          "responseKey": "emergency_escape_ladders",
          "kind": "seller",
          "type": "select",
          "label": "Emergency Escape Ladder(s)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.tv_antenna",
          "responseKey": "tv_antenna",
          "kind": "seller",
          "type": "select",
          "label": "TV Antenna",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.cable_tv_wiring",
          "responseKey": "cable_tv_wiring",
          "kind": "seller",
          "type": "select",
          "label": "Cable TV Wiring",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.satellite_dish",
          "responseKey": "satellite_dish",
          "kind": "seller",
          "type": "select",
          "label": "Satellite Dish",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.ceiling_fans",
          "responseKey": "ceiling_fans",
          "kind": "seller",
          "type": "select",
          "label": "Ceiling Fan(s)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.attic_fans",
          "responseKey": "attic_fans",
          "kind": "seller",
          "type": "select",
          "label": "Attic Fan(s)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.exhaust_fans",
          "responseKey": "exhaust_fans",
          "kind": "seller",
          "type": "select",
          "label": "Exhaust Fan(s)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.central_ac",
          "responseKey": "central_ac",
          "kind": "seller",
          "type": "select",
          "label": "Central A/C",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.central_heating",
          "responseKey": "central_heating",
          "kind": "seller",
          "type": "select",
          "label": "Central Heating",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.wall_window_ac",
          "responseKey": "wall_window_ac",
          "kind": "seller",
          "type": "select",
          "label": "Wall/Window A/C",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.plumbing_system",
          "responseKey": "plumbing_system",
          "kind": "seller",
          "type": "select",
          "label": "Plumbing System",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.septic_system",
          "responseKey": "septic_system",
          "kind": "seller",
          "type": "select",
          "label": "Septic System",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.public_sewer_system",
          "responseKey": "public_sewer_system",
          "kind": "seller",
          "type": "select",
          "label": "Public Sewer System",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.patio_decking",
          "responseKey": "patio_decking",
          "kind": "seller",
          "type": "select",
          "label": "Patio/Decking",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.outdoor_grill",
          "responseKey": "outdoor_grill",
          "kind": "seller",
          "type": "select",
          "label": "Outdoor Grill",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fences",
          "responseKey": "fences",
          "kind": "seller",
          "type": "select",
          "label": "Fences",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.pool",
          "responseKey": "pool",
          "kind": "seller",
          "type": "select",
          "label": "Pool",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.sauna",
          "responseKey": "sauna",
          "kind": "seller",
          "type": "select",
          "label": "Sauna",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.spa",
          "responseKey": "spa",
          "kind": "seller",
          "type": "select",
          "label": "Spa",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.hot_tub",
          "responseKey": "hot_tub",
          "kind": "seller",
          "type": "select",
          "label": "Hot Tub",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.pool_equipment",
          "responseKey": "pool_equipment",
          "kind": "seller",
          "type": "select",
          "label": "Pool Equipment",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.pool_heater",
          "responseKey": "pool_heater",
          "kind": "seller",
          "type": "select",
          "label": "Pool Heater",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.automatic_lawn_sprinkler_system",
          "responseKey": "automatic_lawn_sprinkler_system",
          "kind": "seller",
          "type": "select",
          "label": "Automatic Lawn Sprinkler System",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fireplace_wood_burning",
          "responseKey": "fireplace_wood_burning",
          "kind": "seller",
          "type": "select",
          "label": "Fireplace(s) & Chimney (Wood burning)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fireplace_mock",
          "responseKey": "fireplace_mock",
          "kind": "seller",
          "type": "select",
          "label": "Fireplace(s) & Chimney (Mock)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.natural_gas_lines",
          "responseKey": "natural_gas_lines",
          "kind": "seller",
          "type": "select",
          "label": "Natural Gas Lines",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.gas_fixtures",
          "responseKey": "gas_fixtures",
          "kind": "seller",
          "type": "select",
          "label": "Gas Fixtures",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.lp_community",
          "responseKey": "lp_community",
          "kind": "seller",
          "type": "select",
          "label": "LP Community (Captive)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.lp_on_property",
          "responseKey": "lp_on_property",
          "kind": "seller",
          "type": "select",
          "label": "LP on Property",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fuel_gas_black_iron",
          "responseKey": "fuel_gas_black_iron",
          "kind": "seller",
          "type": "select",
          "label": "Fuel Gas: Black Iron Pipe",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fuel_gas_corrugated_steel",
          "responseKey": "fuel_gas_corrugated_steel",
          "kind": "seller",
          "type": "select",
          "label": "Fuel Gas: Corrugated Stainless Steel Tubing",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fuel_gas_copper",
          "responseKey": "fuel_gas_copper",
          "kind": "seller",
          "type": "select",
          "label": "Fuel Gas: Copper",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.garage_attached",
          "responseKey": "garage_attached",
          "kind": "seller",
          "type": "select",
          "label": "Garage Attached",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.garage_not_attached",
          "responseKey": "garage_not_attached",
          "kind": "seller",
          "type": "select",
          "label": "Garage Not Attached",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.carport",
          "responseKey": "carport",
          "kind": "seller",
          "type": "select",
          "label": "Carport",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.garage_opener_electronic",
          "responseKey": "garage_opener_electronic",
          "kind": "seller",
          "type": "select",
          "label": "Garage Door Opener Electronic",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.garage_opener_controls",
          "responseKey": "garage_opener_controls",
          "kind": "seller",
          "type": "select",
          "label": "Garage Door Opener Control(s)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.water_heater_gas",
          "responseKey": "water_heater_gas",
          "kind": "seller",
          "type": "select",
          "label": "Water Heater Gas",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.water_heater_electric",
          "responseKey": "water_heater_electric",
          "kind": "seller",
          "type": "select",
          "label": "Water Heater Electric",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.water_supply_city",
          "responseKey": "water_supply_city",
          "kind": "seller",
          "type": "select",
          "label": "Water Supply City",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.water_supply_well",
          "responseKey": "water_supply_well",
          "kind": "seller",
          "type": "select",
          "label": "Water Supply Well",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.water_supply_mud",
          "responseKey": "water_supply_mud",
          "kind": "seller",
          "type": "select",
          "label": "Water Supply MUD",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.water_supply_coop",
          "responseKey": "water_supply_coop",
          "kind": "seller",
          "type": "select",
          "label": "Water Supply Co-op",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.liquid_propane_gas",
          "responseKey": "liquid_propane_gas",
          "kind": "seller",
          "type": "select",
          "label": "Liquid propane gas",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.fuel_gas_piping",
          "responseKey": "fuel_gas_piping",
          "kind": "seller",
          "type": "select",
          "label": "Fuel gas piping",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.property_items_condition_issue",
          "responseKey": "property_items_condition_issue",
          "kind": "seller",
          "type": "select",
          "label": "Are any listed items not working, defective, or in need of repair?",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.property_item_condition_description",
          "responseKey": "property_item_condition_description",
          "kind": "seller",
          "type": "textarea",
          "label": "Describe any listed items that are not working or need repair.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    },
    {
      "id": "seller-2",
      "title": "Known defects",
      "help": "Are you aware of defects or malfunctions in any of these items?",
      "fields": [
        {
          "name": "seller.defect_interior_walls",
          "responseKey": "defect_interior_walls",
          "kind": "seller",
          "type": "select",
          "label": "Interior walls",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_ceilings",
          "responseKey": "defect_ceilings",
          "kind": "seller",
          "type": "select",
          "label": "Ceilings",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_floors",
          "responseKey": "defect_floors",
          "kind": "seller",
          "type": "select",
          "label": "Floors",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_exterior_walls",
          "responseKey": "defect_exterior_walls",
          "kind": "seller",
          "type": "select",
          "label": "Exterior walls",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_doors",
          "responseKey": "defect_doors",
          "kind": "seller",
          "type": "select",
          "label": "Doors",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_windows",
          "responseKey": "defect_windows",
          "kind": "seller",
          "type": "select",
          "label": "Windows",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_roof",
          "responseKey": "defect_roof",
          "kind": "seller",
          "type": "select",
          "label": "Roof",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_foundation_slabs",
          "responseKey": "defect_foundation_slabs",
          "kind": "seller",
          "type": "select",
          "label": "Foundation/slabs",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_sidewalks",
          "responseKey": "defect_sidewalks",
          "kind": "seller",
          "type": "select",
          "label": "Sidewalks",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_walls_fences",
          "responseKey": "defect_walls_fences",
          "kind": "seller",
          "type": "select",
          "label": "Walls/fences",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_driveways",
          "responseKey": "defect_driveways",
          "kind": "seller",
          "type": "select",
          "label": "Driveways",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_intercom",
          "responseKey": "defect_intercom",
          "kind": "seller",
          "type": "select",
          "label": "Intercom",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_plumbing_sewers_septics",
          "responseKey": "defect_plumbing_sewers_septics",
          "kind": "seller",
          "type": "select",
          "label": "Plumbing/sewers/septics",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_electrical_systems",
          "responseKey": "defect_electrical_systems",
          "kind": "seller",
          "type": "select",
          "label": "Electrical systems",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_lighting_fixtures",
          "responseKey": "defect_lighting_fixtures",
          "kind": "seller",
          "type": "select",
          "label": "Lighting fixtures",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.defect_other_structural_components",
          "responseKey": "defect_other_structural_components",
          "kind": "seller",
          "type": "select",
          "label": "Other structural components",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.other_structural_description",
          "responseKey": "other_structural_description",
          "kind": "seller",
          "type": "textarea",
          "label": "Identify any other structural components.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.known_defects_explanation",
          "responseKey": "known_defects_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Explain any known defects or malfunctions.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    },
    {
      "id": "seller-3",
      "title": "Conditions",
      "help": "Are you aware of any of these conditions at the property?",
      "fields": [
        {
          "name": "seller.active_termites",
          "responseKey": "active_termites",
          "kind": "seller",
          "type": "select",
          "label": "Active termites",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.previous_structural_or_roof_repair",
          "responseKey": "previous_structural_or_roof_repair",
          "kind": "seller",
          "type": "select",
          "label": "Previous structural/roof repair",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.termite_or_wood_rot_needing_repair",
          "responseKey": "termite_or_wood_rot_needing_repair",
          "kind": "seller",
          "type": "select",
          "label": "Termite/wood rot needing repair",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.hazardous_toxic_waste",
          "responseKey": "hazardous_toxic_waste",
          "kind": "seller",
          "type": "select",
          "label": "Hazardous/toxic waste",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.previous_termite_damage",
          "responseKey": "previous_termite_damage",
          "kind": "seller",
          "type": "select",
          "label": "Previous termite damage",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.asbestos_components",
          "responseKey": "asbestos_components",
          "kind": "seller",
          "type": "select",
          "label": "Asbestos components",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.previous_termite_treatment",
          "responseKey": "previous_termite_treatment",
          "kind": "seller",
          "type": "select",
          "label": "Previous termite treatment",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.urea_formaldehyde_insulation",
          "responseKey": "urea_formaldehyde_insulation",
          "kind": "seller",
          "type": "select",
          "label": "Urea-formaldehyde insulation",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.improper_drainage",
          "responseKey": "improper_drainage",
          "kind": "seller",
          "type": "select",
          "label": "Improper drainage",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.radon_gas",
          "responseKey": "radon_gas",
          "kind": "seller",
          "type": "select",
          "label": "Radon gas",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.water_damage_not_flood",
          "responseKey": "water_damage_not_flood",
          "kind": "seller",
          "type": "select",
          "label": "Water damage (not flood)",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.lead_based_paint",
          "responseKey": "lead_based_paint",
          "kind": "seller",
          "type": "select",
          "label": "Lead-based paint",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.landfill_settling_soil_movement_fault_lines",
          "responseKey": "landfill_settling_soil_movement_fault_lines",
          "kind": "seller",
          "type": "select",
          "label": "Landfill/settling/soil movement/fault lines",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.aluminum_wiring",
          "responseKey": "aluminum_wiring",
          "kind": "seller",
          "type": "select",
          "label": "Aluminum wiring",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.single_blockable_main_drain",
          "responseKey": "single_blockable_main_drain",
          "kind": "seller",
          "type": "select",
          "label": "Single blockable main drain",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.previous_fires",
          "responseKey": "previous_fires",
          "kind": "seller",
          "type": "select",
          "label": "Previous fires",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.unplatted_easements",
          "responseKey": "unplatted_easements",
          "kind": "seller",
          "type": "select",
          "label": "Unplatted easements",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.subsurface_structure_or_pits",
          "responseKey": "subsurface_structure_or_pits",
          "kind": "seller",
          "type": "select",
          "label": "Subsurface structure or pits",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.previous_methamphetamine_use",
          "responseKey": "previous_methamphetamine_use",
          "kind": "seller",
          "type": "select",
          "label": "Previous methamphetamine use",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.conditions_explanation",
          "responseKey": "conditions_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Explain any conditions the seller identified.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    },
    {
      "id": "seller-4",
      "title": "Flood and repairs",
      "help": "",
      "fields": [
        {
          "name": "seller.property_needs_repair",
          "responseKey": "property_needs_repair",
          "kind": "seller",
          "type": "select",
          "label": "Property needs repair",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.working_smoke_detectors",
          "responseKey": "working_smoke_detectors",
          "kind": "seller",
          "type": "select",
          "label": "Working smoke detectors",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.present_flood_insurance",
          "responseKey": "present_flood_insurance",
          "kind": "seller",
          "type": "select",
          "label": "Present flood insurance coverage",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.previous_reservoir_release_flooding",
          "responseKey": "previous_reservoir_release_flooding",
          "kind": "seller",
          "type": "select",
          "label": "Previous reservoir release flooding",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.previous_natural_flood_water_penetration",
          "responseKey": "previous_natural_flood_water_penetration",
          "kind": "seller",
          "type": "select",
          "label": "Previous natural-flood water penetration",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.in_100_year_floodplain",
          "responseKey": "in_100_year_floodplain",
          "kind": "seller",
          "type": "select",
          "label": "In 100-year floodplain",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.in_500_year_floodplain",
          "responseKey": "in_500_year_floodplain",
          "kind": "seller",
          "type": "select",
          "label": "In 500-year floodplain",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.in_floodway",
          "responseKey": "in_floodway",
          "kind": "seller",
          "type": "select",
          "label": "In a floodway",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.in_flood_pool",
          "responseKey": "in_flood_pool",
          "kind": "seller",
          "type": "select",
          "label": "In a flood pool",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.in_reservoir",
          "responseKey": "in_reservoir",
          "kind": "seller",
          "type": "select",
          "label": "In a reservoir",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.filed_flood_claim",
          "responseKey": "filed_flood_claim",
          "kind": "seller",
          "type": "select",
          "label": "Filed flood claim",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.received_fema_or_sba_assistance",
          "responseKey": "received_fema_or_sba_assistance",
          "kind": "seller",
          "type": "select",
          "label": "Received FEMA/SBA assistance",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.in_100_year_floodplain_extent",
          "responseKey": "in_100_year_floodplain_extent",
          "kind": "seller",
          "type": "select",
          "label": "100-year floodplain extent, if Yes",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "wholly",
              "label": "Wholly"
            },
            {
              "value": "partly",
              "label": "Partly"
            }
          ]
        },
        {
          "name": "seller.in_500_year_floodplain_extent",
          "responseKey": "in_500_year_floodplain_extent",
          "kind": "seller",
          "type": "select",
          "label": "500-year floodplain extent, if Yes",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "wholly",
              "label": "Wholly"
            },
            {
              "value": "partly",
              "label": "Partly"
            }
          ]
        },
        {
          "name": "seller.in_floodway_extent",
          "responseKey": "in_floodway_extent",
          "kind": "seller",
          "type": "select",
          "label": "Floodway extent, if Yes",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "wholly",
              "label": "Wholly"
            },
            {
              "value": "partly",
              "label": "Partly"
            }
          ]
        },
        {
          "name": "seller.in_flood_pool_extent",
          "responseKey": "in_flood_pool_extent",
          "kind": "seller",
          "type": "select",
          "label": "Flood pool extent, if Yes",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "wholly",
              "label": "Wholly"
            },
            {
              "value": "partly",
              "label": "Partly"
            }
          ]
        },
        {
          "name": "seller.in_reservoir_extent",
          "responseKey": "in_reservoir_extent",
          "kind": "seller",
          "type": "select",
          "label": "Reservoir extent, if Yes",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "wholly",
              "label": "Wholly"
            },
            {
              "value": "partly",
              "label": "Partly"
            }
          ]
        },
        {
          "name": "seller.smoke_detector_explanation",
          "responseKey": "smoke_detector_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Explain a No or Unknown answer about working smoke detectors.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.repair_explanation",
          "responseKey": "repair_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Describe any items, equipment, or systems that need repair.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.flood_history_explanation",
          "responseKey": "flood_history_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Explain the flood history or flood-area answers.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.flood_claim_explanation",
          "responseKey": "flood_claim_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Explain any flood insurance claims.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.fema_assistance_explanation",
          "responseKey": "fema_assistance_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Explain any FEMA or SBA flood assistance.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.repairs_flood_explanation",
          "responseKey": "repairs_flood_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Other repairs or flood information (if needed).",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    },
    {
      "id": "seller-5",
      "title": "Additional disclosures",
      "help": "",
      "fields": [
        {
          "name": "seller.unpermitted_modifications",
          "responseKey": "unpermitted_modifications",
          "kind": "seller",
          "type": "select",
          "label": "Unpermitted modifications",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.hoa_assessments",
          "responseKey": "hoa_assessments",
          "kind": "seller",
          "type": "select",
          "label": "HOA assessments",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.common_area",
          "responseKey": "common_area",
          "kind": "seller",
          "type": "select",
          "label": "Common area",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.deed_or_ordinance_violations",
          "responseKey": "deed_or_ordinance_violations",
          "kind": "seller",
          "type": "select",
          "label": "Deed/ordinance violations",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.property_lawsuits",
          "responseKey": "property_lawsuits",
          "kind": "seller",
          "type": "select",
          "label": "Property lawsuits",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.health_or_safety_condition",
          "responseKey": "health_or_safety_condition",
          "kind": "seller",
          "type": "select",
          "label": "Health/safety condition",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.large_rainwater_system",
          "responseKey": "large_rainwater_system",
          "kind": "seller",
          "type": "select",
          "label": "Large rainwater system",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.groundwater_or_subsidence_district",
          "responseKey": "groundwater_or_subsidence_district",
          "kind": "seller",
          "type": "select",
          "label": "Groundwater/subsidence district",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.conservation_easements",
          "responseKey": "conservation_easements",
          "kind": "seller",
          "type": "select",
          "label": "Conservation easements",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.covered_by_insurance",
          "responseKey": "covered_by_insurance",
          "kind": "seller",
          "type": "select",
          "label": "Covered by insurance",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.covered_by_windstorm_insurance",
          "responseKey": "covered_by_windstorm_insurance",
          "kind": "seller",
          "type": "select",
          "label": "Covered by windstorm insurance",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.unable_to_insure",
          "responseKey": "unable_to_insure",
          "kind": "seller",
          "type": "select",
          "label": "Unable to insure",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.private_road_maintenance",
          "responseKey": "private_road_maintenance",
          "kind": "seller",
          "type": "select",
          "label": "Private-road maintenance",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.storage_tanks",
          "responseKey": "storage_tanks",
          "kind": "seller",
          "type": "select",
          "label": "Storage tanks",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.large_aboveground_storage_tanks",
          "responseKey": "large_aboveground_storage_tanks",
          "kind": "seller",
          "type": "select",
          "label": "Large aboveground storage tanks",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "seller.additional_disclosures_explanation",
          "responseKey": "additional_disclosures_explanation",
          "kind": "seller",
          "type": "textarea",
          "label": "Explain any additional disclosures the seller identified.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "seller.notes",
          "responseKey": "notes",
          "kind": "seller",
          "type": "textarea",
          "label": "Other seller information (if needed).",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    }
  ],
  "water": [
    {
      "id": "water-0",
      "title": "TREC-61-0 water rights",
      "help": "",
      "fields": [
        {
          "name": "water.in_groundwater_district",
          "responseKey": "in_groundwater_district",
          "kind": "water",
          "type": "select",
          "label": "In groundwater conservation district",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "water.water_wells_known",
          "responseKey": "water_wells_known",
          "kind": "water",
          "type": "select",
          "label": "Water wells known",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "water.water_well_on_another_property",
          "responseKey": "water_well_on_another_property",
          "kind": "water",
          "type": "select",
          "label": "Water well on another property",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "water.water_well_relies_on_outside_rights",
          "responseKey": "water_well_relies_on_outside_rights",
          "kind": "water",
          "type": "select",
          "label": "Relies on outside groundwater rights",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "water.groundwater_rights_severed_sold_leased",
          "responseKey": "groundwater_rights_severed_sold_leased",
          "kind": "water",
          "type": "select",
          "label": "Groundwater rights severed/sold/leased",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "water.surface_water_right",
          "responseKey": "surface_water_right",
          "kind": "water",
          "type": "select",
          "label": "Surface-water right",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        },
        {
          "name": "water.pond_lake_or_water_tank",
          "responseKey": "pond_lake_or_water_tank",
          "kind": "water",
          "type": "select",
          "label": "Pond/lake/water tank",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "Y",
              "label": "Yes (Y)"
            },
            {
              "value": "N",
              "label": "No (N)"
            },
            {
              "value": "U",
              "label": "Unknown (U)"
            }
          ]
        }
      ]
    },
    {
      "id": "water-1",
      "title": "District and well details",
      "help": "",
      "fields": [
        {
          "name": "water.well_ownership",
          "responseKey": "well_ownership",
          "kind": "water",
          "type": "select",
          "label": "Water-well ownership",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": "",
          "options": [
            {
              "value": "",
              "label": "—"
            },
            {
              "value": "seller_only",
              "label": "All wells are owned or operated solely by the seller for this property"
            },
            {
              "value": "other",
              "label": "Other owners, beneficiaries, or agreements"
            }
          ]
        },
        {
          "name": "water.water_well_count_total",
          "responseKey": "water_well_count_total",
          "kind": "water",
          "type": "input",
          "label": "Total known wells",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.water_well_count_in_use",
          "responseKey": "water_well_count_in_use",
          "kind": "water",
          "type": "input",
          "label": "Wells currently in use",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.water_well_count_capped",
          "responseKey": "water_well_count_capped",
          "kind": "water",
          "type": "input",
          "label": "Wells capped, covered, plugged, or abandoned",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.groundwater_district_name",
          "responseKey": "groundwater_district_name",
          "kind": "water",
          "type": "input",
          "label": "Groundwater district name",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.groundwater_district_website",
          "responseKey": "groundwater_district_website",
          "kind": "water",
          "type": "input",
          "label": "District website",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.water_well_permits",
          "responseKey": "water_well_permits",
          "kind": "water",
          "type": "textarea",
          "label": "Well registrations or permit numbers",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.well_description",
          "responseKey": "well_description",
          "kind": "water",
          "type": "textarea",
          "label": "Identify the well",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.well_owners_operators",
          "responseKey": "well_owners_operators",
          "kind": "water",
          "type": "textarea",
          "label": "Well owners or operators",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.well_beneficiary",
          "responseKey": "well_beneficiary",
          "kind": "water",
          "type": "textarea",
          "label": "Well beneficiary",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.well_agreement",
          "responseKey": "well_agreement",
          "kind": "water",
          "type": "textarea",
          "label": "Well agreement or understanding",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    },
    {
      "id": "water-2",
      "title": "Other groundwater rights",
      "help": "",
      "fields": [
        {
          "name": "water.other_property_well_explanation",
          "responseKey": "other_property_well_explanation",
          "kind": "water",
          "type": "textarea",
          "label": "Describe the well on another property and any water-access agreement.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.outside_groundwater_explanation",
          "responseKey": "outside_groundwater_explanation",
          "kind": "water",
          "type": "textarea",
          "label": "Describe any groundwater rights outside the property.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.severed_groundwater_explanation",
          "responseKey": "severed_groundwater_explanation",
          "kind": "water",
          "type": "textarea",
          "label": "Describe any groundwater rights severed, sold, or leased.",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.other_water_well_rights_explanation",
          "responseKey": "other_water_well_rights_explanation",
          "kind": "water",
          "type": "textarea",
          "label": "Other water-well rights information (if needed).",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    },
    {
      "id": "water-3",
      "title": "Surface-water details",
      "help": "",
      "fields": [
        {
          "name": "water.surface_water_right_number",
          "responseKey": "surface_water_right_number",
          "kind": "water",
          "type": "input",
          "label": "Surface-water permit, filing, or adjudication number",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.surface_water_ownership",
          "responseKey": "surface_water_ownership",
          "kind": "water",
          "type": "textarea",
          "label": "Other owners and their respective interests",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        },
        {
          "name": "water.notes",
          "responseKey": "notes",
          "kind": "water",
          "type": "textarea",
          "label": "Other water-rights information (if needed).",
          "required": false,
          "maxLength": 3000,
          "initialValue": "",
          "help": ""
        }
      ]
    }
  ]
};
const responseGroups = WEB_DISCLOSURE_GROUPS.seller.map(group => [group.title, group.fields.filter(field => field.options?.some(option => option.value === 'Y')).map(field => [field.responseKey, field.label])]);
export const disclosureDetailRelevant = function disclosureDetailRelevant(kind, key, seller, water) {
    const yes = value => value === 'Y';
    const groupYes = title => (responseGroups.find(group => group[0] === title)?.[1] || [])
      .some(([field]) => yes(seller[field]));
    if (kind === 'seller') {
      if (key.endsWith('_extent')) return yes(seller[key.slice(0, -7)]);
      if (key === 'seller_occupancy_duration') return seller.seller_occupancy === 'N';
      if (key === 'property_item_condition_description') return yes(seller.property_items_condition_issue);
      if (key === 'other_structural_description') return yes(seller.defect_other_structural_components);
      if (key === 'known_defects_explanation') return groupYes('Known defects');
      if (key === 'conditions_explanation') return groupYes('Conditions');
      if (key === 'smoke_detector_explanation') return ['N', 'U'].includes(seller.working_smoke_detectors);
      if (key === 'repair_explanation') return yes(seller.property_needs_repair);
      if (key === 'flood_history_explanation') return ['present_flood_insurance', 'previous_reservoir_release_flooding',
        'previous_natural_flood_water_penetration', 'in_100_year_floodplain', 'in_500_year_floodplain',
        'in_floodway', 'in_flood_pool', 'in_reservoir'].some(field => yes(seller[field]));
      if (key === 'flood_claim_explanation') return yes(seller.filed_flood_claim);
      if (key === 'fema_assistance_explanation') return yes(seller.received_fema_or_sba_assistance);
      if (key === 'additional_disclosures_explanation') return groupYes('Additional disclosures');
      if (key === 'repairs_flood_explanation') return false; // Retain older combined notes only when populated.
    } else {
      if (['groundwater_district_name', 'groundwater_district_website'].includes(key)) return yes(water.in_groundwater_district);
      if (['water_well_count_total', 'water_well_count_in_use', 'water_well_count_capped',
        'water_well_permits', 'well_ownership'].includes(key)) return yes(water.water_wells_known);
      if (['well_description', 'well_owners_operators', 'well_beneficiary', 'well_agreement'].includes(key))
        return yes(water.water_wells_known) && water.well_ownership === 'other';
      if (key === 'other_property_well_explanation') return yes(water.water_well_on_another_property);
      if (key === 'outside_groundwater_explanation') return yes(water.water_well_relies_on_outside_rights);
      if (key === 'severed_groundwater_explanation') return yes(water.groundwater_rights_severed_sold_leased);
      if (['surface_water_right_number', 'surface_water_ownership'].includes(key)) return yes(water.surface_water_right);
      if (key === 'other_water_well_rights_explanation') return false;
    }
    return null; // Ordinary questions and optional additional notes stay available.
  };
