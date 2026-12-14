"""Actual handler/Auth path, bounded owner-only reads and no store mutation."""
from copy import deepcopy
from datetime import datetime, timezone, timedelta
from io import BytesIO
import hashlib
import json
import unittest
from unittest.mock import patch
import httpx
from lib import apple_pending_purchase as service
from tests.test_subscription_lifecycle_security import portal as api

CLIENT = httpx.Client
OWNER = '11111111-1111-4111-8111-111111111111'
TOKEN = '22222222-2222-4222-8222-222222222222'
INTENT = '33333333-3333-4333-8333-333333333333'
OTHER = '44444444-4444-4444-8444-444444444444'


class ApplePendingPurchaseTests(unittest.TestCase):
    def setUp(self):
        self.settings = {'SUPABASE_URL': 'https://fictional.invalid', 'SUPABASE_SERVICE_ROLE_KEY': 'sb_secret_fictional',
            'NATIVE_APPLE_ENVIRONMENT': 'Sandbox', 'NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID': 'hof.apple.monthly',
            'NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID': 'hof.apple.annual', **{flag: 'true' for flag in service.FLAGS}}
        self.queries = []; self.requests = []; self.auth_code = 200; self.auth_owner = OWNER
        self.created = datetime.now(timezone.utc)-timedelta(hours=48)
        descriptor = {'namespace': 'hof.native-purchase.v1', 'owner': OWNER, 'token': TOKEN, 'store': 'apple',
            'environment': 'Sandbox', 'billing': 'monthly', 'product': 'hof.apple.monthly'}
        self.fingerprint = hashlib.sha256(json.dumps(descriptor, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        self.parent = {'id': INTENT, 'owner_id': OWNER, 'request_hash': self.fingerprint,
            'created_at': self.created.isoformat(), 'expires_at': (self.created+timedelta(days=1)).isoformat(),
            'closed_at': None, 'stripe_session_id': None}
        self.reservation = {'intent_id': INTENT, 'owner_id': OWNER, 'request_hash': self.fingerprint,
            'app_account_token': TOKEN, 'store': 'apple', 'environment': 'Sandbox', 'product_id': 'hof.apple.monthly',
            'billing': 'monthly', 'started_at': (self.created+timedelta(seconds=1)).isoformat(),
            'abandoned_at': None, 'google_base_plan_id': None}
        self.parents = [self.parent]; self.rows = [self.reservation]; self.last_parent = None
        self.db_status = 200; self.large = False; self.bad_json = False

    def read(self, table, query):
        self.queries.append((table, deepcopy(query)))
        self.assertEqual(query['owner_id'], 'eq.'+self.auth_owner)
        self.assertEqual(query['limit'], '2')
        if table == 'hof_native_purchase_reservations':
            self.assertEqual(query['intent_id'], 'eq.'+INTENT)
            self.assertEqual(query['select'], service.RESERVATION_FIELDS)
            return deepcopy(self.rows)
        self.assertEqual(table, 'hof_subscription_checkout_intents')
        self.assertEqual(query['closed_at'], 'is.null')
        self.assertEqual(query['select'], service.PARENT_FIELDS)
        return deepcopy(self.last_parent if 'id' in query and self.last_parent is not None else self.parents)

    def transport(self, request):
        self.requests.append(request); self.assertEqual(request.method, 'GET')
        self.assertEqual(request.url.host, 'fictional.invalid')
        if request.url.path == '/auth/v1/user':
            self.assertEqual(request.headers['authorization'], 'Bearer fictional-user')
            return httpx.Response(self.auth_code, json={'id': self.auth_owner, 'email': 'PRIVATE_AUTH_DETAIL'})
        self.assertNotIn('authorization', request.headers)
        self.assertEqual(request.headers['apikey'], 'sb_secret_fictional')
        rows = self.read(request.url.path.removeprefix('/rest/v1/'), dict(request.url.params))
        if self.large: return httpx.Response(200, content=b'x'*16385)
        if self.bad_json: return httpx.Response(200, content=b'{PRIVATE_DATABASE_DETAIL')
        return httpx.Response(self.db_status, json=rows)

    def request(self, method='GET', query='scope=native_apple_pending&nativeApplePendingVersion=1', settings=None, headers=None):
        h = object.__new__(api.handler); h.path = '/api/create-billing-portal?'+query
        h.headers = {'Authorization': 'Bearer fictional-user', **(headers or {})}; h.rfile = BytesIO(b'{}')
        result = {}; h._json = lambda code, value: result.update(status=code, payload=value)
        with patch.dict(api.os.environ, self.settings if settings is None else settings, clear=True), patch.object(
                api.httpx, 'Client', side_effect=lambda **kw: CLIENT(transport=httpx.MockTransport(self.transport), **kw)):
            getattr(h, 'do_'+method)()
        return result

    def test_read_only_owned_expired_started_context_does_not_create_or_abandon(self):
        value = self.request(); self.assertEqual(value['status'], 200)
        expected = {'nativeApplePendingVersion': 1, 'userId': OWNER, 'state': 'pending', 'purchaseStarted': False,
            'intentId': INTENT, 'requestHash': self.fingerprint, 'appAccountToken': TOKEN, 'environment': 'Sandbox',
            'productId': 'hof.apple.monthly', 'billing': 'monthly', 'createdAt': self.parent['created_at'],
            'expiresAt': self.parent['expires_at'], 'startedAt': self.reservation['started_at']}
        self.assertEqual(value['payload'], expected); self.assertEqual(len(self.requests), 4)
        self.assertNotIn('subscription', value['payload'])

    def test_absent_web_google_unstarted_attempts_return_no_private_context(self):
        for kind in ('absent', 'web', 'google', 'unstarted', 'no_reservation'):
            with self.subTest(kind=kind):
                self.setUp()
                if kind == 'absent': self.parents = []
                elif kind == 'web': self.parent['stripe_session_id'] = 'cs_fictional'
                elif kind == 'google': self.reservation['store'] = 'google'
                elif kind == 'unstarted': self.reservation['started_at'] = None
                else: self.rows = []
                value = self.request(); self.assertEqual(value['status'], 200)
                self.assertEqual(set(value['payload']), {'nativeApplePendingVersion','userId','state','purchaseStarted'})
                self.assertEqual(value['payload']['state'], 'none' if kind == 'absent' else 'unavailable')

    def test_foreign_identity_catalog_hash_marker_or_dates_fail_closed(self):
        mutations = [('parent','owner_id',OTHER),('parent','id','bad'),('parent','closed_at','2026-12-12T00:00:00Z'),
            ('parent','request_hash','a'*64),('parent','expires_at',self.parent['created_at']),
            ('parent','created_at','2099-01-01T00:00:00Z'),('parent','created_at','2026-12-12T00:00:00'),
            ('reservation','owner_id',OTHER),('reservation','intent_id',OTHER),('reservation','app_account_token',OTHER),
            ('reservation','environment','Production'),('reservation','request_hash','b'*64),
            ('reservation','product_id','unknown'),('reservation','billing','weekly'),('reservation','google_base_plan_id','base'),
            ('reservation','abandoned_at','2026-12-12T00:00:00Z'),('reservation','started_at','2099-01-01T00:00:00Z'),
            ('reservation','started_at','2020-01-01T00:00:00Z')]
        for obj, key, value in mutations:
            with self.subTest(obj=obj,key=key,value=value):
                self.setUp(); getattr(self,obj)[key] = value
                self.assertEqual(self.request()['status'],503)

    def test_changed_or_closed_parent_between_reads_is_not_recovery_authority(self):
        for replacement in ([], [{**self.parent, 'request_hash':'b'*64}], [{**self.parent,'closed_at':'2026-12-12T00:00:00Z'}]):
            self.last_parent = replacement
            self.assertEqual(self.request()['status'],503)

    def test_ambiguous_malformed_rows_or_read_failures_do_not_leak_data(self):
        for attr, value in [('parents',[self.parent,self.parent]),('rows',[self.reservation,self.reservation]),
                ('parents',{}),('rows',{}),('parents',[{}]),('rows',[{}]),('db_status',500),('large',True),('bad_json',True)]:
            with self.subTest(attr=attr):
                self.setUp();setattr(self,attr,value); result=self.request()
                self.assertEqual(result['status'],503);self.assertNotIn('PRIVATE',json.dumps(result))

    def test_auth_and_exact_flags_precede_private_reads(self):
        for flag in service.FLAGS:
            self.assertEqual(self.request(settings={**self.settings,flag:'TRUE'})['status'],503)
        self.assertEqual(self.requests,[])
        self.assertEqual(self.request(headers={'Authorization':''})['status'],401);self.assertEqual(self.requests,[])
        for code in (401,403,500):
            self.auth_code=code;self.assertEqual(self.request()['status'],401 if code in (401,403) else 503)
        self.assertEqual(self.queries,[])
        self.auth_code=200;self.auth_owner='invalid';self.assertEqual(self.request()['status'],503);self.assertEqual(self.queries,[])

    def test_strict_query_and_methods_never_fall_into_portal_creation(self):
        for query in ('scope=native_apple_pending','scope=native_apple_pending&nativeApplePendingVersion=3',
                'scope=native_apple_pending&nativeApplePendingVersion=1&userId='+OTHER,
                'scope=native_apple_pending&scope=native_apple_confirmation&nativeApplePendingVersion=1',
                'scope=native_apple_pending&nativeApplePendingVersion=1&nativeApplePendingVersion=1',
                'scope=native_apple_pending&nativeApplePendingVersion=1&x='+'x'*1024):
            self.assertEqual(self.request(query=query)['status'],400)
        for method in ('POST','PUT'):self.assertEqual(self.request(method=method)['status'],405)
        self.assertEqual(self.requests,[])

    def test_legacy_service_credential_is_server_only_and_url_rejected(self):
        settings={**self.settings,'SUPABASE_SERVICE_ROLE_KEY':'legacy-fictional'}
        original=self.transport
        def transport(request):
            if request.url.path!='/auth/v1/user':
                self.assertEqual(request.headers['authorization'],'Bearer legacy-fictional')
                return httpx.Response(200,json=self.read(request.url.path.removeprefix('/rest/v1/'),dict(request.url.params)))
            return original(request)
        with patch.object(self,'transport',transport):self.assertEqual(self.request(settings=settings)['status'],200)
        for url in ('http://fictional.invalid','https://user:password@fictional.invalid','https://fictional.invalid/path','https://fictional.invalid?x=1'):
            self.assertEqual(self.request(settings={**self.settings,'SUPABASE_URL':url})['status'],503)
