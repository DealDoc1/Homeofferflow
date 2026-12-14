"""First-start HTTP/Auth/typed RPC workflow; all traffic intercepted."""
from copy import deepcopy
from datetime import datetime, timezone, timedelta
from io import BytesIO
import json
import unittest
from unittest.mock import patch

import httpx
from lib import google_purchase_start as service, agent_subscription
from tests import test_google_subscription_status as provider
from tests.test_google_purchase_ownership import keys
from tests.test_native_purchase_eligibility import projection
from tests.test_subscription_lifecycle_security import portal as api

CLIENT = httpx.Client
OWNER, ACCOUNT, OTHER = provider.OWNER, provider.ACCOUNT, provider.OTHER
INTENT = 'ffffffff-ffff-4fff-8fff-ffffffffffff'


class GooglePurchaseStartTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        provider.GoogleSubscriptionStatusTests.setUpClass()

    def setUp(self):
        self.fixture = provider.GoogleSubscriptionStatusTests()
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        self.settings = {**self.fixture.env, **keys(), **{flag: 'true' for flag in service.FLAGS},
            'SUPABASE_URL': 'https://fictional.invalid', 'SUPABASE_SERVICE_ROLE_KEY': 'sb_secret_fictional'}
        self.value = {'nativeGoogleStartVersion': 1, 'billing': 'monthly', 'confirmed': True,
            'productId': 'hof.google.monthly', 'basePlanId': 'monthly'}
        self.snapshot = {**projection(), 'userId': OWNER}
        self.http = []; self.calls = []; self.change = {}; self.saved = None
        self.age = 0; self.fail_at = None; self.code = 200; self.sql_conflict = False; self.begin_replay = False

    def rpc(self, name, args):
        self.calls.append((name, deepcopy(args)))
        self.assertEqual(args['p_owner'], OWNER)
        now = datetime.now(timezone.utc)
        if name == 'hof_effective_agent_subscription':
            value = deepcopy(self.snapshot)
        elif name == 'hof_get_or_create_store_account':
            value = {'storeAccountVersion': 1, 'created': False, 'userId': OWNER,
                'appAccountToken': ACCOUNT, 'createdAt': '2026-12-10T00:00:00Z'}
        elif name == 'hof_reserve_google_purchase_v2':
            if self.saved is None:
                created = now - timedelta(seconds=self.age)
                self.saved = {'nativePurchaseReservationVersion': 2, 'created': True, 'userId': OWNER,
                    'intentId': INTENT, 'requestHash': args['p_request_hash'], 'appAccountToken': ACCOUNT,
                    'store': 'google', 'environment': args['p_environment'], 'productId': args['p_product_id'],
                    'basePlanId': args['p_base_plan_id'], 'billing': args['p_billing'],
                    'createdAt': created.isoformat(), 'expiresAt': (created + timedelta(days=1)).isoformat(), 'startedAt': None}
            value = deepcopy(self.saved)
        elif name == 'hof_begin_native_purchase':
            self.assertEqual(args['p_intent'], INTENT)
            self.assertEqual(args['p_request_hash'], self.saved['requestHash'])
            self.assertEqual(args['p_app_account_token'], ACCOUNT)
            replay = self.saved['startedAt'] is not None or self.begin_replay
            self.saved['startedAt'] = self.saved['startedAt'] or now.isoformat()
            value = {'nativePurchaseStartVersion': 1, 'userId': OWNER, 'intentId': INTENT,
                'requestHash': args['p_request_hash'], 'newlyStarted': not replay, 'startedAt': self.saved['startedAt']}
        else:
            self.fail('Unexpected RPC')
        if name == self.fail_at:
            error = TimeoutError('PRIVATE_DATABASE_DETAIL')
            if self.sql_conflict: error.sql_code = '55000'
            raise error
        return {**value, **self.change.get(name, {})}

    def transport(self, request):
        self.http.append(request)
        self.assertEqual(request.url.host, 'fictional.invalid')
        if request.url.path == '/auth/v1/user':
            self.assertEqual(request.method, 'GET')
            self.assertEqual(request.headers['authorization'], 'Bearer fictional-user')
            return httpx.Response(self.code, json={'id': OWNER, 'user_metadata': {'id': OTHER}})
        self.assertEqual(request.method, 'POST')
        self.assertNotIn('authorization', request.headers)
        self.assertEqual(request.headers['apikey'], 'sb_secret_fictional')
        try:
            value = self.rpc(request.url.path.rsplit('/', 1)[-1], json.loads(request.content))
        except TimeoutError as error:
            return httpx.Response(409 if self.sql_conflict else 500,
                json={'code': getattr(error, 'sql_code', 'PRIVATE'), 'message': 'PRIVATE_DATABASE_DETAIL'})
        return httpx.Response(200, json=value)

    def request(self, *, body=None, raw=None, settings=None, headers=None, method='POST', suffix=''):
        raw = raw if raw is not None else json.dumps(self.value if body is None else body).encode()
        h = object.__new__(api.handler)
        h.path = '/api/create-billing-portal?scope=native_google_purchase_start' + suffix
        h.rfile = BytesIO(raw)
        h.headers = {'Authorization': 'Bearer fictional-user', 'Content-Type': 'application/json',
            'Content-Length': str(len(raw)), **(headers or {})}
        result = {}; h._json = lambda code, payload: result.update(status=code, payload=payload)
        with patch.dict(api.os.environ, self.settings if settings is None else settings, clear=True), patch.object(
                api.httpx, 'Client', side_effect=lambda **kw: CLIENT(transport=httpx.MockTransport(self.transport), **kw)):
            getattr(h, 'do_' + method)()
        self.assertEqual(result['payload']['nativeGoogleStartVersion'], 1)
        self.assertEqual(self.fixture.requests, [], 'Start must not call Google/OAuth')
        return result

    def test_verified_owner_exact_catalog_and_once_only_start_no_charge_or_access(self):
        result = self.request()
        self.assertEqual(result['status'], 200)
        value = result['payload']
        self.assertEqual(value['launchState'], 'ready')
        self.assertEqual(value['appAccountToken'], ACCOUNT)
        self.assertFalse(value['purchaseStarted'])
        self.assertEqual([name for name, _ in self.calls], ['hof_effective_agent_subscription',
            'hof_get_or_create_store_account', 'hof_reserve_google_purchase_v2', 'hof_begin_native_purchase'])
        self.assertEqual((value['productId'], value['basePlanId'], value['billing']), ('hof.google.monthly', 'monthly', 'monthly'))
        self.assertNotIn('subscription', value)
        self.assertNotIn('PRIVATE', json.dumps(result))

    def test_repeated_or_lost_start_preserves_attempt_without_second_launch(self):
        first = self.request()['payload']
        self.calls.clear()
        second = self.request()['payload']
        self.assertEqual(second['launchState'], 'recovery_required')
        self.assertNotIn('appAccountToken', second)
        self.assertEqual((first['intentId'], first['requestHash']), (second['intentId'], second['requestHash']))
        self.assertNotIn('hof_begin_native_purchase', [name for name, _ in self.calls])

    def test_database_replay_between_reserve_and_begin_is_recovery_only(self):
        self.begin_replay = True
        value = self.request()['payload']
        self.assertEqual(value['launchState'], 'recovery_required')
        self.assertNotIn('appAccountToken', value)

    def test_each_flag_is_exact_and_checked_before_auth_or_rpc(self):
        for flag in service.FLAGS:
            for value in ('false', 'TRUE', ''):
                self.assertEqual(self.request(settings={**self.settings, flag: value})['status'], 503)
        self.assertEqual(self.http, [])

    def test_only_explicit_exact_plan_selection_no_owner_or_server_authority(self):
        for changes in ({'nativeGoogleStartVersion': True}, {'confirmed': 1}, {'confirmed': False},
                {'billing': 'weekly'}, {'productId': 'bad/sku'}, {'basePlanId': ''},
                {'userId': OTHER}, {'environment': 'Sandbox'}, {'requestHash': 'a' * 64},
                {'price': '$0'}, {'acknowledged': True}):
            self.assertEqual(self.request(body={**self.value, **changes})['status'], 400)
        self.assertEqual(self.http, [])

    def test_changed_server_catalog_refuses_stale_client_choice_before_writes(self):
        result = self.request(body={**self.value, 'basePlanId': 'old-plan'})
        self.assertEqual(result['status'], 409)
        self.assertEqual(self.calls, [])

    def test_alternate_annual_and_sandbox_are_bound_to_server_configuration(self):
        result = self.request(body={**self.value, 'billing': 'annual', 'productId': 'hof.google.annual', 'basePlanId': 'annual'},
            settings={**self.settings, 'NATIVE_GOOGLE_ENVIRONMENT': 'Sandbox'})
        self.assertEqual(result['status'], 200)
        self.assertEqual(result['payload']['environment'], 'Sandbox')
        self.assertEqual(result['payload']['billing'], 'annual')
        self.assertNotIn('subscription', result['payload'])

    def test_no_get_put_or_ambiguous_query_can_reach_billing(self):
        for method in ('GET', 'PUT'):
            self.assertEqual(self.request(method=method)['status'], 405)
        for suffix in ('&scope=native_google_purchase_start', '&extra=1', '&scope=native_google_confirmation', '&scope=native_google_recovery'):
            self.assertEqual(self.request(suffix=suffix)['status'], 400)
        self.assertEqual(self.http, [])

    def test_duplicate_nan_short_compressed_chunked_and_large_bodies_before_auth(self):
        for raw in (b'{"confirmed":true,"confirmed":true}', b'{"value":NaN}', b'[]', b'null', b'\xff'):
            self.assertEqual(self.request(raw=raw)['status'], 400)
        self.assertEqual(self.request(raw=b' ' * 4097)['status'], 413)
        for headers in ({'Content-Encoding': 'gzip'}, {'Transfer-Encoding': 'chunked'},
                {'Content-Length': '4096'}, {'Content-Type': 'text/plain'}):
            self.assertEqual(self.request(headers=headers)['status'], 400)
        self.assertEqual(self.http, [])

    def test_auth_rejections_and_invalid_config_cannot_reserve(self):
        self.assertEqual(self.request(headers={'Authorization': ''})['status'], 401)
        for code, expected in ((401, 401), (403, 401), (500, 503)):
            self.code = code
            self.assertEqual(self.request()['status'], expected)
        self.assertEqual(self.calls, [])

    def test_crypto_configuration_checked_before_any_identity_write(self):
        for changes in ({'NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY': 'bad'}, {'NATIVE_STORE_TOKEN_KEYS_JSON': '{}'},
                {'NATIVE_STORE_TOKEN_ACTIVE_KEY_ID': 'missing'}, {'NATIVE_GOOGLE_ENVIRONMENT': 'bad'}):
            self.assertEqual(self.request(settings={**self.settings, **changes})['status'], 503)
        self.assertEqual(self.calls, [])

    def test_current_access_and_uncertain_billing_refuse_before_identity_write(self):
        for status in agent_subscription.RECOVERABLE_SUBSCRIPTION_STATUSES:
            self.snapshot = {**projection(status), 'userId': OWNER}
            self.assertEqual(self.request()['status'], 409)
        self.snapshot = {**projection(verification=True), 'userId': OWNER}
        self.assertEqual(self.request()['status'], 409)
        self.assertTrue(all(name == 'hof_effective_agent_subscription' for name, _ in self.calls))

    def test_unknown_or_foreign_projection_is_never_eligibility(self):
        for snapshot in ({}, {**projection(), 'userId': OTHER}, {**projection(), 'userId': OWNER, 'verificationRequired': 0}):
            self.snapshot = snapshot
            self.assertEqual(self.request()['status'], 503)
        self.assertTrue(all(name == 'hof_effective_agent_subscription' for name, _ in self.calls))

    def test_expired_or_nearly_expired_attempt_is_not_started_or_replaced(self):
        for age in (86401, 86101):
            self.saved = None; self.age = age
            result = self.request()
            self.assertEqual(result['payload']['launchState'], 'recovery_required')
        self.assertNotIn('hof_begin_native_purchase', [name for name, _ in self.calls])

    def test_lost_replies_not_retried_abandoned_or_reported_ready(self):
        for name in ('hof_effective_agent_subscription', 'hof_get_or_create_store_account',
                'hof_reserve_google_purchase_v2', 'hof_begin_native_purchase'):
            self.calls.clear(); self.saved = None; self.fail_at = name
            result = self.request()
            self.assertEqual(result['status'], 503)
            self.assertNotIn('launchState', result['payload'])
            self.assertEqual([n for n, _ in self.calls].count(name), 1)
            self.assertEqual(self.calls[-1][0], name)
        self.fail_at = None
        self.assertEqual(self.request()['payload']['launchState'], 'recovery_required')

    def test_atomic_database_conflict_is_sanitized_and_not_retried(self):
        self.fail_at = 'hof_begin_native_purchase'; self.sql_conflict = True
        result = self.request()
        self.assertEqual(result['status'], 409)
        self.assertNotIn('PRIVATE', json.dumps(result))

    def test_wrong_account_reservation_and_begin_receipts_never_authorize_launch(self):
        for name, changes in (
                ('hof_get_or_create_store_account', {'userId': OTHER}),
                ('hof_reserve_google_purchase_v2', {'basePlanId': 'foreign'}),
                ('hof_reserve_google_purchase_v2', {'nativePurchaseReservationVersion': True}),
                ('hof_begin_native_purchase', {'userId': OTHER}),
                ('hof_begin_native_purchase', {'newlyStarted': 1})):
            self.saved = None; self.change = {name: changes}
            self.assertEqual(self.request()['status'], 503)


if __name__ == '__main__':
    unittest.main()
