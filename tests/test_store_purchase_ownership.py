"""Server identity orchestration with actual SDK crypto; no hosted calls."""
from dataclasses import FrozenInstanceError, replace
from copy import deepcopy
import hashlib
import unittest
from unittest.mock import Mock, patch

from lib import store_purchase_ownership as ownership
from lib import apple_transaction_verification as apple
from tests.test_apple_transaction_verification import Chain, TOKEN, OTHER, SETTINGS, sdk

OWNER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
FOREIGN = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
STAMP = '2026-12-10T12:00:00+00:00'


def account(**changes):
    return {'storeAccountVersion': 1, 'userId': OWNER, 'appAccountToken': TOKEN,
            'createdAt': STAMP, 'created': False, **changes}


def binding(**changes):
    return {'appleOwnershipVersion': 1, 'userId': OWNER, 'appAccountToken': TOKEN,
            'environment': 'Sandbox', 'originalTransactionId': '20000000000000000',
            'firstReceiptSha256': 'a' * 64, 'createdAt': STAMP, 'created': False, **changes}


class StorePurchaseOwnershipTests(unittest.TestCase):
    def setUp(self):
        self.chain = Chain()
        apple._verifier.cache_clear()
        self.addCleanup(apple._verifier.cache_clear)
        self.identity = ownership.StoreAccountIdentity(OWNER, TOKEN, STAMP)
        self.evidence = apple.VerifiedAppleTransactionEvidence('Sandbox', SETTINGS['NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID'],
            'monthly', '20000000000000001', '20000000000000000', TOKEN, 1000, 2000, 1500, None, False, 'a' * 64)

    def test_account_rpc_uses_only_verified_owner_and_returns_private_frozen_identity(self):
        rpc = Mock(return_value={**account(), 'privateExtra': 'never projected'})
        value = ownership.get_account(OWNER, rpc)
        rpc.assert_called_once_with('hof_get_or_create_store_account', {'p_owner': OWNER})
        self.assertEqual(value.app_account_token, TOKEN)
        self.assertNotIn(OWNER, repr(value));self.assertNotIn(TOKEN, repr(value))
        self.assertFalse(hasattr(value, 'privateExtra'))
        with self.assertRaises(FrozenInstanceError):
            value.app_account_token = OTHER

    def test_unknown_foreign_malformed_account_receipts_are_not_a_new_identity(self):
        bad = [None, [], [account()], {}, account(userId=FOREIGN), account(storeAccountVersion=True),
               account(appAccountToken=OWNER.upper()), account(appAccountToken='0' * 32),
               account(created='true'), account(createdAt='not-a-date'), account(createdAt='2026-12-10'),
               account(createdAt='9999-12-31T12:00:00Z')]
        for value in bad:
            with self.subTest(value_type=type(value).__name__), self.assertRaises(ownership.StoreOwnershipError):
                ownership.get_account(OWNER, Mock(return_value=value))
        with patch.object(ownership, '_identity', side_effect=RuntimeError('private')):
            rpc = Mock()
            with self.assertRaises(ownership.StoreOwnershipError):
                ownership.get_account(OWNER, rpc)
            rpc.assert_not_called()

    def test_binding_requires_typed_owner_token_environment_and_identity_before_rpc(self):
        bad = [(FOREIGN, self.identity, self.evidence, 'Sandbox'),
               (OWNER, account(), self.evidence, 'Sandbox'),
               (OWNER, self.identity, {}, 'Sandbox'),
               (OWNER, self.identity, replace(self.evidence, app_account_token=OTHER), 'Sandbox'),
               (OWNER, self.identity, self.evidence, 'Production'),
               (OWNER, self.identity, self.evidence, 'Xcode'),
               (OWNER, self.identity, replace(self.evidence, original_transaction_id=20000000000000000), 'Sandbox'),
               (OWNER, self.identity, replace(self.evidence, receipt_sha256='changed'), 'Sandbox')]
        for owner, identity, evidence, environment in bad:
            with self.subTest(owner=owner, environment=environment):
                rpc = Mock()
                with self.assertRaises(ownership.StoreOwnershipError):
                    ownership.bind_apple(owner, identity, evidence, rpc, expected_environment=environment)
                rpc.assert_not_called()

    def test_binding_projects_identity_only_and_retains_original_proof_on_renewal(self):
        response = binding(firstReceiptSha256='b' * 64, privateExtra='ignored')
        original = deepcopy(response)
        rpc = Mock(return_value=response)
        value = ownership.bind_apple(OWNER, self.identity, self.evidence, rpc, expected_environment='Sandbox')
        rpc.assert_called_once_with('hof_bind_apple_subscription_owner', {
            'p_owner': OWNER, 'p_app_account_token': TOKEN, 'p_environment': 'Sandbox',
            'p_original_transaction_id': self.evidence.original_transaction_id, 'p_receipt_sha256': 'a' * 64})
        self.assertEqual(value.first_receipt_sha256, 'b' * 64)
        self.assertFalse(value.current_entitlement_verified)
        self.assertNotIn(TOKEN, repr(value));self.assertNotIn('20000000', repr(value))
        self.assertFalse(hasattr(value, 'privateExtra'));self.assertEqual(response, original)

    def test_foreign_stale_or_inconsistent_binding_response_never_grants_access(self):
        invalid = [None, [], {}, binding(userId=FOREIGN), binding(appAccountToken=OTHER),
                   binding(environment='Production'), binding(originalTransactionId='999'),
                   binding(firstReceiptSha256='bad'), binding(appleOwnershipVersion=True),
                   binding(created=True, firstReceiptSha256='b' * 64), binding(createdAt='bad')]
        for value in invalid:
            with self.subTest(value_type=type(value).__name__), self.assertRaises(ownership.StoreOwnershipError):
                ownership.bind_apple(OWNER, self.identity, self.evidence, Mock(return_value=value), expected_environment='Sandbox')

    def test_actual_signed_verification_uses_database_token_before_binding(self):
        signed = self.chain.sign()
        calls = []
        def rpc(name, body):
            calls.append((name, body))
            return account() if name == 'hof_get_or_create_store_account' else binding(
                created=True, firstReceiptSha256=hashlib.sha256(signed.encode()).hexdigest())
        with patch.object(apple, '_roots', side_effect=self.chain.roots), patch.object(sdk.requests, 'post', side_effect=self.chain.response):
            value = ownership.verify_and_bind_apple_identity(OWNER, signed, rpc, env=SETTINGS)
        self.assertEqual([name for name, _ in calls], ['hof_get_or_create_store_account', 'hof_bind_apple_subscription_owner'])
        self.assertEqual(calls[1][1]['p_app_account_token'], TOKEN)
        self.assertEqual(calls[1][1]['p_receipt_sha256'], hashlib.sha256(signed.encode()).hexdigest())
        self.assertFalse(value.current_entitlement_verified)
        self.assertNotIn(signed, repr(value))

    def test_wrong_signed_account_or_invalid_signature_never_reaches_binding_rpc(self):
        values = [self.chain.sign(self.chain.payload(appAccountToken=OTHER)), 'bad.jws.receipt']
        with patch.object(apple, '_roots', side_effect=self.chain.roots), patch.object(sdk.requests, 'post', side_effect=self.chain.response):
            for signed in values:
                rpc = Mock(return_value=account())
                with self.assertRaises(ownership.StoreOwnershipError):
                    ownership.verify_and_bind_apple_identity(OWNER, signed, rpc, env=SETTINGS)
                self.assertEqual(rpc.call_count, 1)
                self.assertEqual(rpc.call_args.args[0], 'hof_get_or_create_store_account')

    def test_lost_account_or_binding_reply_is_sanitized_without_automatic_retry_or_fallback(self):
        signed = self.chain.sign()
        for lose_account in (True, False):
            rpc = Mock(side_effect=RuntimeError('PRIVATE database URL') if lose_account else
                       [account(), RuntimeError('PRIVATE database URL')])
            with patch.object(apple, '_roots', side_effect=self.chain.roots), patch.object(sdk.requests, 'post', side_effect=self.chain.response):
                with self.assertRaises(ownership.StoreOwnershipError) as error:
                    ownership.verify_and_bind_apple_identity(OWNER, signed, rpc, env=SETTINGS)
            self.assertEqual(rpc.call_count, 1 if lose_account else 2)
            self.assertIsNone(error.exception.__cause__)
            self.assertNotIn('PRIVATE', str(error.exception));self.assertNotIn(TOKEN, str(error.exception))

    def test_no_server_environment_means_no_rpc_or_provider_work(self):
        rpc = Mock()
        with patch.object(sdk.requests, 'post') as post, self.assertRaises(ownership.StoreOwnershipError):
            ownership.verify_and_bind_apple_identity(OWNER, self.chain.sign(), rpc, env={})
        rpc.assert_not_called();post.assert_not_called()


if __name__ == '__main__':
    unittest.main()
