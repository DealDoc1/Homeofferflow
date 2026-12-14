"""Bounded normal-auth read; no service writes or provider requests."""
import os
from urllib.parse import urlsplit
import httpx
from lib import apple_pending_purchase as service
from lib.store_purchase_ownership import _identity


def serve(handler, params):
    version=params.get('nativeApplePendingVersion')
    valid=version in (['1'],['2'])
    number=2 if version==['2'] else 1
    error = {'nativeApplePendingVersion': number, 'error': str(service.PendingError())}
    if (len(handler.path) > 1024 or not valid or params != {'scope': ['native_apple_pending'], 'nativeApplePendingVersion': version}):
        handler._json(400, error); return
    if any(os.environ.get(flag) != 'true' for flag in service.FLAGS):
        handler._json(503, error); return
    try:
        url = os.environ.get('SUPABASE_URL', '').rstrip('/')
        parsed = urlsplit(url)
        key = (os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or os.environ.get('SUPABASE_SERVICE_KEY')
               or os.environ.get('SUPABASE_SECRET_KEY') or '')
        if (not key or parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password
                or parsed.path or parsed.query or parsed.fragment): raise ValueError()
        authorization = handler.headers.get('Authorization', handler.headers.get('authorization', ''))
        if not authorization.startswith('Bearer ') or not 1 <= len(authorization[7:]) <= 8192:
            handler._json(401, error); return
        headers = {'apikey': key, 'Accept': 'application/json'}
        if not key.startswith('sb_secret_'): headers['Authorization'] = 'Bearer '+key
        with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client:
            response = client.get(url+'/auth/v1/user', headers={'apikey': key, 'Authorization': authorization})
            if response.status_code in (401, 403): handler._json(401, error); return
            if response.status_code != 200 or len(response.content) > 32768: raise ValueError()
            owner = _identity(response.json().get('id'))

            def read(table, query):
                if (table not in (('hof_subscription_checkout_intents','hof_native_purchase_reservations') if number==1 else ('hof_subscription_checkout_intents','hof_native_purchase_reservations','hof_store_entitlements','hof_apple_subscription_owners'))
                        or query.get('owner_id') != 'eq.'+owner): raise ValueError()
                value = client.get(url+'/rest/v1/'+table, params=query, headers=headers)
                if value.status_code != 200 or len(value.content) > 16384: raise ValueError()
                return value.json()

            result = (service.load_queue if number==2 else service.load)({'id': owner}, read, env=dict(os.environ))
        handler._json(200, result)
    except Exception:
        handler._json(503, error)
