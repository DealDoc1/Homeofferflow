from pathlib import Path
import json
import subprocess
import unittest

from lib import txr_1102 as lease
from tests.test_txr_1102 import sample

ROOT=Path(__file__).resolve().parents[1]


def node(code,*args):
    return subprocess.run(['node',*args,'-e',code],cwd=ROOT,capture_output=True,text=True,check=True).stdout


class LeaseInterviewTests(unittest.TestCase):
    def test_runtime_account_and_save_guards(self):
        result=subprocess.run(['node','--test','tests/txr1102_interview.runtime.cjs'],cwd=ROOT,capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)

    def test_browser_constants_match_the_authoritative_server_contract(self):
        actual=json.loads(node('console.log(JSON.stringify(require("./assets/txr1102-interview.js")))'))
        for key,expected in [('textLimits',lease.TEXT_LIMITS),('noticeLimits',lease.NOTICE_CONTACT_LIMITS),
                             ('preferenceTextLimits',lease.PREFERENCE_TEXT_LIMITS),('preferenceChoices',lease.PREFERENCE_CHOICES),
                             ('preferenceIntegers',lease.PREFERENCE_INTEGERS),('preferenceAmounts',lease.PREFERENCE_AMOUNTS),
                             ('documentChoices',lease.DOCUMENT_CHOICES)]:
            with self.subTest(key=key):self.assertEqual(actual[key],json.loads(json.dumps(expected)))
        for key,expected in lease.CHOICES.items():
            values=[row[0] for row in actual['choices'][key]]
            if key=='internet_display':values.append('not_applicable')
            self.assertEqual(values,list(expected))

    def test_collected_answers_pass_real_server_validation_across_material_branches(self):
        for changes in [{},dict(fee_scope='broker_only',cobroker_basis='',cobroker_amount='',fee_basis='other',fee_amount='',fee_other='No fee',built_before_1978='no'),
                        dict(make_ready='broker_reimbursed',make_ready_limit='0',make_ready_service_fee='0',mls_filing='delayed',mls_delay_days='3',mls_delay_purpose='Landlord preparation'),
                        dict(include_rental_preferences=True,rent_due='other',rent_due_other='Fifth day',animals='permitted',animal_deposit='100',initial_late_basis='flat',initial_late_amount='0',yard='named_contractor',yard_contractor='QA Yard Service')]:
            answers=sample(**changes);names=answers.pop('client_names')
            values={**answers,'landlord_one':names[0],'landlord_two':names[1],
                    'include_rental_preferences':'yes' if answers.get('include_rental_preferences') else 'no'}
            source='const m=require("./assets/txr1102-interview.js"),v='+json.dumps(values)+';console.log(JSON.stringify(m.collect({get:k=>v[k]??"",getAll:k=>v[k]||[]})));'
            collected=json.loads(node(source))
            with self.subTest(changes=changes):
                parsed=lease.validate_answers({**collected['agreementData'],'client_names':collected['clientNames']})
                self.assertEqual(parsed['property_address'],answers['property_address'])
                self.assertEqual(parsed['include_rental_preferences'],bool(answers.get('include_rental_preferences')))

    def test_lease_asset_saved_edit_and_address_callbacks_are_connected_without_enabling_dispatch(self):
        html=(ROOT/'index.html').read_text()
        self.assertIn('src="/assets/txr1102-interview.js"',html)
        self.assertIn('await root.hofOpenTxr1102Draft?.({ agreementId: agreement.id })',html)
        self.assertIn("input.closest('#txr1102InterviewForm')",html)
        self.assertIn('fillLeaseListingAddressFields(components, input.name)',html)
        source=(ROOT/'assets/txr1102-interview.js').read_text()
        self.assertNotIn('send_txr_agreement_for_signature',source)
        self.assertNotIn('localStorage',source)
        self.assertIn('No, leave rental preferences blank',source)
