"""Owned Apple start through the actual handler/Auth and private RPC protocol."""
from copy import deepcopy
from datetime import datetime, timezone, timedelta
from io import BytesIO
import json
import unittest
from unittest.mock import patch
import httpx
from lib import apple_purchase_start as service, agent_subscription
from tests import test_apple_subscription_status as fixtures
from tests.test_native_purchase_eligibility import projection
from tests.test_subscription_lifecycle_security import portal as api

CLIENT = httpx.Client
OWNER, TOKEN, OTHER = fixtures.OWNER, fixtures.TOKEN, fixtures.OTHER
INTENT = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'


class ApplePurchaseStartTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.AppleSubscriptionStatusTests(); self.f.setUp(); self.addCleanup(self.f.doCleanups)
        self.settings = {**self.f.env, **{flag: 'true' for flag in service.FLAGS},
            'SUPABASE_URL': 'https://fictional.invalid', 'SUPABASE_SERVICE_ROLE_KEY': 'sb_secret_fictional'}
        self.value = {'nativeAppleStartVersion': 1, 'billing': 'monthly', 'confirmed': True,
            'productId': self.settings['NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID']}
        self.snapshot = {**projection(), 'userId': OWNER}
        self.calls = []; self.http = []; self.saved = None; self.fail_at = None; self.sql_conflict = False
        self.age = 0; self.replay = False; self.code = 200; self.change = {}

    def rpc(self, name, args):
        self.calls.append((name, deepcopy(args))); self.assertEqual(args['p_owner'], OWNER)
        now = datetime.now(timezone.utc)
        if name == 'hof_effective_agent_subscription': value = deepcopy(self.snapshot)
        elif name == 'hof_get_or_create_store_account':
            value = {'storeAccountVersion': 1, 'created': False, 'userId': OWNER,
                'appAccountToken': TOKEN, 'createdAt': '2026-12-10T00:00:00Z'}
        elif name == 'hof_reserve_native_purchase':
            self.assertEqual(args['p_store'], 'apple'); self.assertNotIn('p_base_plan_id', args)
            if self.saved is None:
                created = now - timedelta(seconds=self.age)
                self.saved = {'nativePurchaseReservationVersion': 1, 'created': True, 'userId': OWNER,
                    'intentId': INTENT, 'requestHash': args['p_request_hash'], 'appAccountToken': TOKEN,
                    'store': 'apple', 'environment': args['p_environment'], 'productId': args['p_product_id'], 'billing': args['p_billing'],
                    'createdAt': created.isoformat(), 'expiresAt': (created+timedelta(days=1)).isoformat(), 'startedAt': None}
            value = deepcopy(self.saved)
        elif name == 'hof_begin_native_purchase':
            self.assertEqual(args, {'p_owner': OWNER, 'p_intent': INTENT, 'p_request_hash': self.saved['requestHash'], 'p_app_account_token': TOKEN})
            replay = self.replay or self.saved['startedAt'] is not None
            self.saved['startedAt'] = self.saved['startedAt'] or now.isoformat()
            value = {'nativePurchaseStartVersion': 1, 'userId': OWNER, 'intentId': INTENT, 'requestHash': args['p_request_hash'],
                'newlyStarted': not replay, 'startedAt': self.saved['startedAt']}
        else: self.fail('Unexpected RPC')
        if name == self.fail_at:
            error = TimeoutError('PRIVATE_DATABASE_DETAIL')
            if self.sql_conflict: error.sql_code = '55000'
            raise error
        return {**value, **self.change.get(name, {})}

    def transport(self, request):
        self.http.append(request); self.assertEqual(request.url.host, 'fictional.invalid')
        if request.url.path == '/auth/v1/user':
            self.assertEqual(request.method, 'GET'); self.assertEqual(request.headers['authorization'], 'Bearer fictional-user')
            return httpx.Response(self.code, json={'id': OWNER, 'user_metadata': {'id': OTHER}})
        self.assertEqual(request.method, 'POST'); self.assertNotIn('authorization', request.headers)
        self.assertEqual(request.headers['apikey'], 'sb_secret_fictional')
        try: value = self.rpc(request.url.path.rsplit('/', 1)[-1], json.loads(request.content))
        except TimeoutError as error:
            return httpx.Response(409 if self.sql_conflict else 500, json={'code': getattr(error, 'sql_code', 'PRIVATE'), 'message': 'PRIVATE'})
        return httpx.Response(200, json=value)

    def request(self, *, body=None, raw=None, settings=None, headers=None, method='POST', suffix=''):
        data = raw if raw is not None else json.dumps(self.value if body is None else body).encode()
        h = object.__new__(api.handler); h.path = '/api/create-billing-portal?scope=native_apple_purchase_start'+suffix
        h.rfile = BytesIO(data); h.headers = {'Authorization': 'Bearer fictional-user', 'Content-Type': 'application/json',
            'Content-Length': str(len(data)), **(headers or {})}
        result = {}; h._json = lambda code, payload: result.update(status=code, payload=payload)
        with patch.dict(api.os.environ, self.settings if settings is None else settings, clear=True), patch.object(
                api.httpx, 'Client', side_effect=lambda **kw: CLIENT(transport=httpx.MockTransport(self.transport), **kw)):
            getattr(h, 'do_'+method)()
        self.assertEqual(result['payload']['nativeAppleStartVersion'], 1)
        self.assertEqual(self.f.events, []); self.assertEqual(self.f.ocsp.call_count, 0)
        return result

    def test_owned_catalog_start_and_repeat_share_one_attempt_without_charge_or_access(self):
        first = self.request(); self.assertEqual(first['status'], 200)
        value = first['payload']; self.assertEqual(value['launchState'], 'ready'); self.assertEqual(value['appAccountToken'], TOKEN)
        self.assertFalse(value['purchaseStarted']); self.assertNotIn('basePlanId', value); self.assertNotIn('subscription', value)
        self.assertEqual([n for n, _ in self.calls], ['hof_effective_agent_subscription', 'hof_get_or_create_store_account',
            'hof_reserve_native_purchase', 'hof_begin_native_purchase'])
        self.calls.clear(); repeated = self.request()['payload']; self.assertEqual(repeated['launchState'], 'recovery_required')
        self.assertEqual(repeated['requestHash'], value['requestHash']); self.assertNotIn('appAccountToken', repeated)
        self.assertNotIn('hof_begin_native_purchase', [n for n, _ in self.calls])

    def test_each_exact_flag_disables_before_auth(self):
        for flag in service.FLAGS:
            self.assertEqual(self.request(settings={**self.settings, flag: 'TRUE'})['status'], 503)
        self.assertEqual(self.http, [])

    def test_typed_confirmed_plan_only_no_client_owner_environment_prices_or_commitment_authority(self):
        for changes in ({'nativeAppleStartVersion': True}, {'billing': 'weekly'}, {'confirmed': 1}, {'confirmed': False},
                {'productId': 'bad/sku'}, {'userId': OTHER}, {'environment': 'Production'}, {'basePlanId': 'annual'},
                {'commitment': 'annual'}, {'requestHash': 'a'*64}, {'price': '$0'}):
            self.assertEqual(self.request(body={**self.value, **changes})['status'], 400)
        self.assertEqual(self.http, [])

    def test_short_compressed_chunked_duplicate_nonfinite_or_oversized_json_never_authenticates(self):
        for raw in (b'{"confirmed":true,"confirmed":true}', b'null', b'[]', b'{"x":NaN}', b'\xff'):
            self.assertEqual(self.request(raw=raw)['status'], 400)
        self.assertEqual(self.request(raw=b' '*4097)['status'], 413)
        for headers in ({'Content-Length': '4096'}, {'Content-Type': 'text/plain'}, {'Content-Encoding': 'gzip'}, {'Transfer-Encoding': 'chunked'}):
            self.assertEqual(self.request(headers=headers)['status'], 400)
        self.assertEqual(self.http, [])

    def test_method_and_query_guards_do_not_fall_through_to_stripe(self):
        for method in ('GET', 'PUT'): self.assertEqual(self.request(method=method)['status'], 405)
        for suffix in ('&scope=native_apple_purchase_start', '&extra=1', '&scope=native_google_purchase_start', '&scope=native_apple_recovery'):
            self.assertEqual(self.request(suffix=suffix)['status'], 400)
        self.assertEqual(self.http, [])

    def test_actual_auth_rejection_or_missing_bearer_never_reaches_identity_write(self):
        self.assertEqual(self.request(headers={'Authorization': ''})['status'], 401)
        for code, expected in ((401, 401), (403, 401), (500, 503)):
            self.code = code; self.assertEqual(self.request()['status'], expected)
        self.assertEqual(self.calls, [])

    def test_provider_credentials_roots_and_stale_choice_fail_before_identity_write(self):
        for changes in ({'NATIVE_APPLE_API_PRIVATE_KEY': 'bad'}, {'NATIVE_APPLE_API_KEY_ID': 'bad'},
                {'NATIVE_APPLE_API_ISSUER_ID': 'bad'}, {'NATIVE_APPLE_ENVIRONMENT': 'Production', 'NATIVE_APPLE_APP_ID': ''}):
            self.assertEqual(self.request(settings={**self.settings, **changes})['status'], 503)
        self.assertEqual(self.request(body={**self.value, 'productId': 'com.other.plan'})['status'], 409)
        self.assertEqual(self.calls, [])

    def test_production_annual_uses_only_server_environment_and_product_mapping(self):
        settings = {**self.settings, 'NATIVE_APPLE_ENVIRONMENT': 'Production', 'NATIVE_APPLE_APP_ID': '1234567890'}
        result = self.request(settings=settings, body={**self.value, 'billing': 'annual',
            'productId': self.settings['NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID']})
        self.assertEqual(result['status'], 200); self.assertEqual(result['payload']['environment'], 'Production')
        self.assertEqual(result['payload']['billing'], 'annual'); self.assertNotIn('subscription', result['payload'])

    def test_current_access_including_free_and_uncertain_billing_cannot_reserve(self):
        for status in agent_subscription.RECOVERABLE_SUBSCRIPTION_STATUSES:
            self.snapshot = {**projection(status), 'userId': OWNER}; self.assertEqual(self.request()['status'], 409)
        self.snapshot = {**projection(verification=True), 'userId': OWNER}; self.assertEqual(self.request()['status'], 409)
        self.assertTrue(all(n == 'hof_effective_agent_subscription' for n, _ in self.calls))

    def test_foreign_malformed_and_unverifiable_snapshots_do_not_become_eligibility(self):
        for value in ({}, {**projection(), 'userId': OTHER}, {**projection(), 'userId': OWNER, 'verificationRequired': 0}):
            self.snapshot = value; self.assertEqual(self.request()['status'], 503)
        self.assertTrue(all(n == 'hof_effective_agent_subscription' for n, _ in self.calls))

    def test_near_expired_attempt_and_database_replay_require_recovery(self):
        for age in (86401, 86101):
            self.saved = None; self.age = age; self.assertEqual(self.request()['payload']['launchState'], 'recovery_required')
        self.assertNotIn('hof_begin_native_purchase', [n for n, _ in self.calls])
        self.saved = None; self.age = 0; self.replay = True
        self.assertEqual(self.request()['payload']['launchState'], 'recovery_required')

    def test_lost_reply_at_each_stage_never_retries_resets_or_reports_ready(self):
        for name in ('hof_effective_agent_subscription', 'hof_get_or_create_store_account', 'hof_reserve_native_purchase', 'hof_begin_native_purchase'):
            self.calls.clear(); self.saved = None; self.fail_at = name; result = self.request()
            self.assertEqual(result['status'], 503); self.assertNotIn('launchState', result['payload'])
            self.assertEqual([n for n, _ in self.calls].count(name), 1); self.assertEqual(self.calls[-1][0], name)
            self.assertNotIn('PRIVATE', json.dumps(result))
        self.fail_at = None; self.assertEqual(self.request()['payload']['launchState'], 'recovery_required')

    def test_atomic_database_conflict_maps_to_safe409(self):
        self.fail_at = 'hof_begin_native_purchase'; self.sql_conflict = True
        result = self.request(); self.assertEqual(result['status'], 409); self.assertNotIn('PRIVATE', json.dumps(result))

    def test_foreign_or_invalid_account_reserve_and_start_receipts_cannot_authorize_launch(self):
        for name, changes in (('hof_get_or_create_store_account', {'userId': OTHER}),
                ('hof_reserve_native_purchase', {'nativePurchaseReservationVersion': True}),
                ('hof_reserve_native_purchase', {'store': 'google'}), ('hof_reserve_native_purchase', {'productId': 'foreign'}),
                ('hof_begin_native_purchase', {'userId': OTHER}), ('hof_begin_native_purchase', {'newlyStarted': 1})):
            self.saved = None; self.change = {name: changes}; self.assertEqual(self.request()['status'], 503)


if __name__ == '__main__': unittest.main()
