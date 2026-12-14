"""Real SDK request/signature/OCSP through intercepted HTTP; no live Apple calls."""
from copy import deepcopy
from dataclasses import FrozenInstanceError
from datetime import datetime, timezone, timedelta
from email.utils import format_datetime
import json
import time
import unittest
from unittest.mock import patch

import httpx
import jwt
from cryptography.hazmat.primitives import serialization
from lib import apple_subscription_status as status, apple_transaction_verification as apple
from lib.store_purchase_ownership import AppleOwnershipBinding
from tests.test_apple_transaction_verification import Chain, TOKEN, OTHER, SETTINGS, sdk

OWNER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
ISSUER = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'


class AppleSubscriptionStatusTests(unittest.TestCase):
    def setUp(self):
        self.chain = Chain()
        apple._verifier.cache_clear();self.addCleanup(apple._verifier.cache_clear)
        self.env = {**SETTINGS, 'NATIVE_APPLE_API_KEY_ID': 'QA00000001', 'NATIVE_APPLE_API_ISSUER_ID': ISSUER,
                    'NATIVE_APPLE_API_PRIVATE_KEY': self.chain.leaf_key.private_bytes(serialization.Encoding.PEM,
                        serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()}
        self.binding = AppleOwnershipBinding(OWNER, TOKEN, 'Sandbox', '20000000000000000', 'a' * 64, '2026-12-10T12:00:00Z')
        self.events = [];self.code = 200;self.raw = None;self.without_length = False
        self.headers = {'date': format_datetime(datetime.now(timezone.utc), usegmt=True), 'content-type': 'application/json'}
        self.set_body()
        self.http = httpx.Client(transport=httpx.MockTransport(self.handle));self.addCleanup(self.http.close)
        self.enterContext(patch.object(status.httpx, 'stream', side_effect=self.http.stream))
        self.enterContext(patch.object(apple, '_roots', side_effect=self.chain.roots))
        self.ocsp = self.enterContext(patch.object(sdk.requests, 'post', side_effect=self.chain.response))

    def set_body(self, code=1, tx=None, renewal=None, environment='Sandbox'):
        now = int(time.time() * 1000)
        self.tx = self.chain.payload(environment=environment, **(tx or {}))
        self.renewal = {'originalTransactionId': self.binding.original_transaction_id,
                        'productId': self.tx['productId'], 'environment': environment,
                        'autoRenewStatus': 1, 'isInBillingRetryPeriod': False, 'signedDate': now,
                        'appAccountToken': TOKEN, **(renewal or {})}
        self.body = {'environment': environment, 'bundleId': apple.BUNDLE_ID, 'appAppleId': 1234567890,
                     'data': [{'subscriptionGroupIdentifier': '1234567', 'lastTransactions': [{
                         'originalTransactionId': self.binding.original_transaction_id, 'status': code,
                         'signedTransactionInfo': self.chain.sign(self.tx), 'signedRenewalInfo': self.chain.sign(self.renewal)}]}]}

    def handle(self, request):
        self.events.append(request)
        response = httpx.Response(self.code, content=self.raw if self.raw is not None else json.dumps(self.body).encode(), headers=self.headers)
        if self.without_length:del response.headers['content-length']
        return response

    def read(self, **kwargs):
        return status.read_current_subscription(OWNER, self.binding, env=kwargs.get('env', self.env))

    def test_actual_sdk_get_uses_fresh_es256_auth_and_signed_transaction_renewal_without_grant(self):
        result = self.read()
        self.assertEqual(len(self.events), 1);self.assertEqual(self.ocsp.call_count, 2)
        request = self.events[0]
        self.assertEqual(str(request.url), 'https://api.storekit-sandbox.apple.com/inApps/v1/subscriptions/20000000000000000')
        self.assertEqual(request.method, 'GET');self.assertEqual(request.content, b'')
        self.assertEqual(request.headers['cache-control'], 'no-store, no-cache')
        self.assertEqual(request.headers['accept-encoding'], 'identity')
        bearer = request.headers['authorization'].removeprefix('Bearer ')
        claims = jwt.decode(bearer, self.chain.leaf_key.public_key(), algorithms=['ES256'], audience='appstoreconnect-v1', issuer=ISSUER)
        self.assertEqual(claims['bid'], apple.BUNDLE_ID);self.assertEqual(claims['exp'] - claims['iat'], 300)
        self.assertEqual(jwt.get_unverified_header(bearer)['kid'], 'QA00000001')
        self.assertEqual(result.state, 'active');self.assertTrue(result.provider_allows_access)
        self.assertFalse(result.production_access_eligible);self.assertFalse(result.access_granted)
        self.assertNotIn(OWNER, repr(result));self.assertNotIn(TOKEN, repr(result))
        with self.assertRaises(FrozenInstanceError):result.state = 'revoked'

    def test_production_checks_numeric_app_id_and_fixed_production_host_without_sandbox_fallback(self):
        from dataclasses import replace
        self.env.update(NATIVE_APPLE_ENVIRONMENT='Production', NATIVE_APPLE_APP_ID='1234567890')
        self.binding = replace(self.binding, environment='Production');self.set_body(environment='Production')
        self.assertTrue(self.read().production_access_eligible)
        self.assertTrue(str(self.events[0].url).startswith('https://api.storekit.apple.com/'))
        self.body['appAppleId'] = '1234567890'
        with self.assertRaises(status.AppleStatusError):self.read()
        self.assertEqual(len(self.events), 2)
        self.assertTrue(all('sandbox' not in str(request.url) for request in self.events))

    def test_all_provider_states_grace_and_cancel_at_period_end_are_distinct(self):
        now = int(time.time() * 1000)
        cases = [(1, {}, {'autoRenewStatus': 0}, 'active', True),
                 (2, {'expiresDate': now - 1000}, {}, 'expired', False),
                 (3, {'expiresDate': now - 1000}, {'isInBillingRetryPeriod': True}, 'billing_retry', False),
                 (4, {'expiresDate': now - 1000}, {'isInBillingRetryPeriod': True, 'gracePeriodExpiresDate': now + 600000}, 'grace_period', True),
                 (5, {'revocationDate': now - 1000}, {}, 'revoked', False),
                 (1, {'isUpgraded': True}, {}, 'superseded', False),
                 (1, {'revocationDate': now - 1000}, {}, 'revoked', False)]
        for code, tx, renewal, state, allowed in cases:
            with self.subTest(state=state):
                self.set_body(code, tx, renewal);result = self.read()
                self.assertEqual(result.state, state);self.assertEqual(result.provider_allows_access, allowed)
                self.assertEqual(result.access_until_ms is not None, allowed);self.assertFalse(result.access_granted)

    def test_inconsistent_active_or_unproven_expired_grace_cannot_allow_access(self):
        now = int(time.time() * 1000)
        cases = [(1, {'expiresDate': now - 1000}, {}),
                 (4, {'expiresDate': now - 1000}, {'isInBillingRetryPeriod': True}),
                 (4, {'expiresDate': now - 1000}, {'isInBillingRetryPeriod': True, 'gracePeriodExpiresDate': now - 1}),
                 (4, {'expiresDate': now - 1000}, {'isInBillingRetryPeriod': False, 'gracePeriodExpiresDate': now + 600000}),
                 (4, {}, {'isInBillingRetryPeriod': True, 'gracePeriodExpiresDate': now + 600000})]
        for code, tx, renewal in cases:
            self.set_body(code, tx, renewal)
            with self.assertRaises(status.AppleStatusError):self.read()

    def test_renewal_signature_owner_original_product_environment_and_types_are_required(self):
        changes = [{'originalTransactionId': '99999'}, {'productId': 'other.sku'}, {'appAccountToken': OTHER},
                   {'environment': 'Production'}, {'autoRenewStatus': True}, {'autoRenewStatus': '1'},
                   {'isInBillingRetryPeriod': 1}, {'gracePeriodExpiresDate': '1234'},
                   {'signedDate': int(time.time() * 1000) + 600000}]
        for change in changes:
            self.set_body(renewal=change)
            with self.subTest(field=list(change)), self.assertRaises(status.AppleStatusError):self.read()
        self.set_body();item = self.body['data'][0]['lastTransactions'][0]
        item['signedRenewalInfo'] = self.chain.sign({**self.renewal, 'appAccountToken': OTHER})
        with self.assertRaises(status.AppleStatusError):self.read()
        # The token is optional in older renewal JWS; the transaction token is mandatory.
        del self.renewal['appAccountToken'];item['signedRenewalInfo'] = self.chain.sign(self.renewal)
        self.assertTrue(self.read().provider_allows_access)
        item['signedRenewalInfo'] = 'tampered.jws.value'
        with self.assertRaises(status.AppleStatusError):self.read()

    def test_latest_transaction_must_match_immutable_original_and_account(self):
        for change in ({'originalTransactionId': '99999'}, {'appAccountToken': OTHER}):
            self.set_body(tx=change)
            with self.assertRaises(status.AppleStatusError):self.read()

    def test_missing_duplicate_malformed_or_unknown_status_never_becomes_no_subscription(self):
        original = deepcopy(self.body)
        bodies = [None, [], {}, {**original, 'data': []}, {**original, 'environment': 'Production'},
                  {**original, 'bundleId': 'other.app'}, {**original, 'data': original['data'] * 2}]
        for value in (True, '1', 0, 6, None):
            body = deepcopy(original);body['data'][0]['lastTransactions'][0]['status'] = value;bodies.append(body)
        body = deepcopy(original);body['data'][0]['lastTransactions'] *= 2;bodies.append(body)
        body = deepcopy(original);body['data'][0]['lastTransactions'][0]['originalTransactionId'] = '99999';bodies.append(body)
        for body in bodies:
            self.body = body
            with self.subTest(body_type=type(body).__name__), self.assertRaises(status.AppleStatusError):self.read()

    def test_http_error_redirect_outage_stale_date_or_wrong_content_is_not_cached_or_retried(self):
        for code in (301, 401, 403, 404, 429, 500):
            self.code = code;before = len(self.events)
            with self.assertRaises(status.AppleStatusError) as error:self.read()
            self.assertEqual(len(self.events), before + 1);self.assertIsNone(error.exception.__cause__)
        self.code = 200
        for change in ({'date': ''}, {'date': format_datetime(datetime.now(timezone.utc) - timedelta(hours=1), usegmt=True)},
                       {'content-type': 'text/html'}, {'content-encoding': 'gzip'}, {'content-length': '999999999'},
                       {'content-length': 'not-a-number'}, {'content-length': '1'}):
            original = dict(self.headers);self.headers.update(change)
            with self.assertRaises(status.AppleStatusError):self.read()
            self.headers = original
        self.assertEqual(self.ocsp.call_count, 0)

    def test_body_bounds_duplicate_json_and_nonfinite_constants_are_rejected(self):
        for raw in (b'x' * (status.MAX_STATUS_BYTES + 1), b'{"data":[],"data":[]}', b'{"status":NaN}', b'not-json'):
            self.raw = raw;self.without_length = True
            with self.assertRaises(status.AppleStatusError):self.read()
        self.assertEqual(self.ocsp.call_count, 0)

    def test_missing_or_invalid_api_credentials_never_attempt_http_or_ocsp(self):
        cases = [{'NATIVE_APPLE_API_PRIVATE_KEY': ''}, {'NATIVE_APPLE_API_PRIVATE_KEY': 'bad'},
                 {'NATIVE_APPLE_API_ISSUER_ID': OTHER.upper()}, {'NATIVE_APPLE_API_KEY_ID': 'short'},
                 {'NATIVE_APPLE_ENVIRONMENT': 'LocalTesting'}]
        for change in cases:
            with self.subTest(fields=list(change)), self.assertRaises(status.AppleStatusError):self.read(env={**self.env, **change})
        self.assertEqual(self.events, []);self.assertEqual(self.ocsp.call_count, 0)

    def test_foreign_untyped_or_wrong_environment_binding_stops_before_network(self):
        from dataclasses import replace
        for binding in ({}, replace(self.binding, user_id=OTHER), replace(self.binding, environment='Production'),
                        replace(self.binding, original_transaction_id='../other')):
            with self.assertRaises(status.AppleStatusError):
                status.read_current_subscription(OWNER, binding, env=self.env)
        self.assertEqual(self.events, []);self.assertEqual(self.ocsp.call_count, 0)

    def test_private_client_refuses_mutating_or_alternate_requests_before_network(self):
        client = status._client(self.env, 'Sandbox', self.binding.original_transaction_id)
        url = status.HOSTS['Sandbox'] + '/inApps/v1/subscriptions/' + self.binding.original_transaction_id
        for method, destination, params, body in (('POST', url, {}, {}), ('GET', 'https://other.invalid', {}, None),
                                                 ('GET', url, {'status': [1]}, None)):
            with self.assertRaises(status.AppleStatusError):client._execute_request(method, destination, params, {}, body, None)
        self.assertEqual(self.events, [])

    def test_transport_timeout_is_sanitized_and_never_retried(self):
        with patch.object(status.httpx, 'stream', side_effect=httpx.ReadTimeout('PRIVATE provider URL and key')) as stream:
            with self.assertRaises(status.AppleStatusError) as error:self.read()
            stream.assert_called_once()
        self.assertIsNone(error.exception.__cause__);self.assertNotIn('PRIVATE', str(error.exception))

    def test_elapsed_verification_cannot_return_stale_active_snapshot(self):
        with patch.object(status.time, 'monotonic', return_value=0) as clock:
            def slow_ocsp(*args, **kwargs):
                clock.return_value = 91
                return self.chain.response(*args, **kwargs)
            with patch.object(sdk.requests, 'post', side_effect=slow_ocsp), self.assertRaises(status.AppleStatusError):self.read()

    def test_other_subscription_identity_cannot_override_the_owned_expired_subscription(self):
        self.set_body(2, {'expiresDate': int(time.time() * 1000) - 1000})
        self.body['data'][0]['lastTransactions'].append({'originalTransactionId': '9999999', 'status': 1,
                                                       'signedTransactionInfo': 'unrelated-not-consumed'})
        result = self.read()
        self.assertEqual(result.state, 'expired');self.assertFalse(result.provider_allows_access)

    def test_signed_duplicate_renewal_keys_and_oversized_group_inventory_fail(self):
        payload = json.dumps(self.renewal)[:-1] + ',"autoRenewStatus":1}'
        signed = jwt.api_jws.encode(payload.encode(), self.chain.leaf_key, algorithm='ES256',
                                    headers=jwt.get_unverified_header(self.chain.sign()))
        self.body['data'][0]['lastTransactions'][0]['signedRenewalInfo'] = signed
        with self.assertRaises(status.AppleStatusError):self.read()
        self.set_body()
        self.body['data'] = [dict(self.body['data'][0], subscriptionGroupIdentifier=str(i+1)) for i in range(21)]
        with self.assertRaises(status.AppleStatusError):self.read()


if __name__ == '__main__':
    unittest.main()
