"""Actual Apple SDK/HTTP/signatures with fictional DB RPCs; no provider calls."""
from copy import deepcopy
from dataclasses import FrozenInstanceError, replace
from datetime import datetime, timezone, timedelta
import hashlib
import time
import unittest
from lib import apple_entitlement_completion as completion
from lib.native_purchase_reservation import NativePurchaseReservation
from lib.store_purchase_ownership import StoreAccountIdentity
from tests import test_apple_subscription_status as fixtures

INTENT = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
NONCE = 'ffffffff-ffff-4fff-8fff-ffffffffffff'


class AppleEntitlementCompletionTests(unittest.TestCase):
    # Reuse the intercepted HTTP/real certificate fixture without inheriting its
    # TestCase, which would silently rerun the entire provider status suite.
    set_body = fixtures.AppleSubscriptionStatusTests.set_body

    def setUp(self):
        fixtures.AppleSubscriptionStatusTests.setUp(self)
        now = datetime.now(timezone.utc)
        self.account = StoreAccountIdentity(fixtures.OWNER, fixtures.TOKEN, now.isoformat())
        self.reservation = NativePurchaseReservation(INTENT, fixtures.OWNER, 'c'*64, fixtures.TOKEN,
            'apple', 'Sandbox', self.tx['productId'], 'monthly', now.isoformat(),
            (now+timedelta(days=1)).isoformat(), now.isoformat())
        self.calls = []; self.change = {}; self.fail = None
        self.signed = self.chain.sign(self.tx)

    def handle(self, request):
        self.assertEqual([name for name, _ in self.calls],
                         ['hof_bind_apple_subscription_owner', 'hof_prepare_apple_entitlement_check'])
        return fixtures.AppleSubscriptionStatusTests.handle(self, request)

    def rpc(self, name, arguments):
        self.calls.append((name, deepcopy(arguments)))
        if name == self.fail:
            raise RuntimeError('PRIVATE credential-bearing provider details')
        if name == 'hof_bind_apple_subscription_owner':
            return {'appleOwnershipVersion': 1, 'created': True, 'userId': fixtures.OWNER,
                'appAccountToken': fixtures.TOKEN, 'environment': self.reservation.environment,
                'originalTransactionId': self.binding.original_transaction_id,
                'firstReceiptSha256': hashlib.sha256(self.signed.encode()).hexdigest(),
                'createdAt': datetime.now(timezone.utc).isoformat()}
        if name == 'hof_prepare_apple_entitlement_check':
            return {'appleEntitlementCheckVersion': 1, 'userId': fixtures.OWNER, 'intentId': INTENT,
                'environment': self.reservation.environment, 'originalTransactionId': self.binding.original_transaction_id,
                'nonce': NONCE, 'startedAt': datetime.now(timezone.utc).isoformat(),
                **self.change.get('prepare', {})}
        self.assertEqual(name, 'hof_apply_apple_entitlement')
        self.assertEqual(len(self.events), 1)
        return {'storeEntitlementVersion': 1, 'userId': fixtures.OWNER, 'intentId': INTENT,
            'environment': self.reservation.environment, 'originalTransactionId': arguments['p_original'],
            'transactionId': arguments['p_transaction'], 'productId': arguments['p_product'],
            'billing': arguments['p_billing'], 'state': arguments['p_state'],
            'validUntil': arguments['p_valid_until'], 'checkedAt': arguments['p_checked_at'],
            'applied': True, 'productionAccessEligible': self.reservation.environment == 'Production'
                and arguments['p_state'] in ('active', 'grace_period'),
            'accessGranted': False, **self.change.get('apply', {})}

    def run_completion(self, **changes):
        return completion.complete(changes.get('owner', fixtures.OWNER), changes.get('account', self.account),
            changes.get('reservation', self.reservation), changes.get('signed', self.signed), self.rpc, env=self.env)

    def reset_calls(self):
        self.calls.clear(); self.events.clear()

    def test_actual_signed_receipt_nonce_before_http_then_current_verified_snapshot_apply(self):
        result = self.run_completion()
        self.assertEqual(result.state, 'active'); self.assertFalse(result.production_access_eligible)
        self.assertFalse(result.access_granted); self.assertNotIn(fixtures.TOKEN, repr(result))
        self.assertEqual(self.calls[-1][1]['p_nonce'], NONCE)
        self.assertEqual(self.calls[-1][1]['p_product'], self.tx['productId'])
        self.assertGreaterEqual(self.ocsp.call_count, 2)
        with self.assertRaises(FrozenInstanceError): result.state = 'revoked'

    def test_production_eligibility_is_saved_without_activating_public_access(self):
        self.env.update(NATIVE_APPLE_ENVIRONMENT='Production', NATIVE_APPLE_APP_ID='1234567890')
        self.reservation = replace(self.reservation, environment='Production')
        self.set_body(environment='Production'); self.signed = self.chain.sign(self.tx)
        result = self.run_completion()
        self.assertTrue(result.production_access_eligible); self.assertFalse(result.access_granted)

    def test_client_context_and_tampered_receipt_fail_before_any_database_or_status_call(self):
        cases = [{'owner': fixtures.OTHER}, {'account': {}},
                 {'account': replace(self.account, app_account_token=fixtures.OTHER)},
                 {'reservation': replace(self.reservation, environment='Production')},
                 {'reservation': replace(self.reservation, store='google')}, {'signed': self.signed+'bad'}]
        for changes in cases:
            with self.subTest(changes=list(changes)), self.assertRaises(completion.AppleCompletionError):
                self.run_completion(**changes)
            self.assertEqual(self.calls, []); self.assertEqual(self.events, [])

    def test_malformed_or_foreign_nonce_reply_never_reaches_status_or_apply(self):
        for change in ({'appleEntitlementCheckVersion': True}, {'nonce': fixtures.OTHER.upper()},
                       {'nonce': '00000000-0000-0000-0000-000000000000'}, {'userId': fixtures.OTHER},
                       {'intentId': fixtures.OTHER}, {'environment': 'Production'},
                       {'originalTransactionId': '99999'}, {'startedAt': 'no date'},
                       {'startedAt': (datetime.now(timezone.utc)+timedelta(minutes=10)).isoformat()}):
            self.reset_calls(); self.change = {'prepare': change}
            with self.subTest(change=change), self.assertRaises(completion.AppleCompletionError): self.run_completion()
            self.assertEqual(len(self.calls), 2); self.assertEqual(self.events, [])

    def test_outage_or_lost_rpc_reply_never_retries_or_returns_fake_success(self):
        for name, expected_calls in [('hof_bind_apple_subscription_owner', 1),
                                     ('hof_prepare_apple_entitlement_check', 2), ('hof_apply_apple_entitlement', 3)]:
            self.reset_calls(); self.fail = name
            with self.assertRaises(completion.AppleCompletionError) as error: self.run_completion()
            self.assertEqual(len(self.calls), expected_calls)
            self.assertNotIn('PRIVATE', str(error.exception)); self.assertIsNone(error.exception.__cause__)
        self.fail = None; self.reset_calls(); self.code = 503
        with self.assertRaises(completion.AppleCompletionError): self.run_completion()
        self.assertEqual(len(self.calls), 2); self.assertEqual(len(self.events), 1)

    def test_projection_reply_must_match_verified_provider_snapshot_exactly(self):
        for change in ({'storeEntitlementVersion': True}, {'userId': fixtures.OTHER}, {'intentId': fixtures.OTHER},
                       {'environment': 'Production'}, {'productId': 'other'}, {'billing': 'annual'},
                       {'state': 'revoked'}, {'transactionId': '99'}, {'validUntil': None},
                       {'checkedAt': '2000-01-01T00:00:00Z'}, {'applied': 1},
                       {'productionAccessEligible': True}, {'accessGranted': True}):
            self.reset_calls(); self.change = {'apply': change}
            with self.subTest(change=change), self.assertRaises(completion.AppleCompletionError): self.run_completion()
            self.assertEqual(len(self.calls), 3)

    def test_lost_apply_reply_reconciliation_and_inactive_state_remain_unentitled(self):
        self.change = {'apply': {'applied': False}}
        self.assertFalse(self.run_completion().applied)
        self.reset_calls(); self.change = {}
        self.set_body(5, {'revocationDate': int(time.time()*1000)-1000})
        self.signed = self.chain.sign(self.tx)
        result = self.run_completion()
        self.assertEqual(result.state, 'revoked'); self.assertIsNone(result.valid_until)
        self.assertFalse(result.production_access_eligible); self.assertFalse(result.access_granted)


if __name__ == '__main__': unittest.main()
