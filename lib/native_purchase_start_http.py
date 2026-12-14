"""Authenticated default-off first-start HTTP for a server-selected store."""
import json
import os
from urllib.parse import urlsplit
import httpx
from lib.google_purchase_recovery_http import _object, _RpcError


def serve(handler, *, store):
    if store not in ('apple', 'google'):
        raise ValueError('Choose a supported app store.')
    version = 'nativeAppleStartVersion' if store == 'apple' else 'nativeGoogleStartVersion'
    label = 'App Store' if store == 'apple' else 'Google Play'
    invalid = 'Choose a valid ' + label + ' plan and confirm before continuing.'
    unavailable = {version: 1, 'error': 'The purchase attempt could not be confirmed. Check your subscription before trying again.'}
    flags = (('ENABLE_NATIVE_APPLE_PURCHASE_START', 'ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION', 'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY')
             if store == 'apple' else ('ENABLE_NATIVE_GOOGLE_PURCHASE_START', 'ENABLE_NATIVE_GOOGLE_PURCHASE_CONFIRMATION',
                 'ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY', 'ENABLE_NATIVE_GOOGLE_COMPLETION', 'ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT'))
    if any(os.environ.get(flag) != 'true' for flag in flags):
        handler._json(503, unavailable); return
    try:
        if store == 'apple':
            from lib import apple_purchase_start as service
        else:
            from lib import google_purchase_start as service
    except Exception:
        handler._json(503, unavailable); return
    try:
        length = int(handler.headers.get('Content-Length', '0'))
        if not 1 <= length <= 4096:
            handler._json(413, {version: 1, 'error': invalid}); return
        if (handler.headers.get('Content-Type', '').split(';')[0].strip().lower() != 'application/json'
                or handler.headers.get('Transfer-Encoding') or handler.headers.get('Content-Encoding', 'identity') != 'identity'):
            raise ValueError()
        raw = handler.rfile.read(length)
        if len(raw) != length:
            raise ValueError()
        request = json.loads(raw, object_pairs_hook=_object, parse_constant=lambda _: (_ for _ in ()).throw(ValueError()))
        service.request_plan(request)
    except Exception:
        handler._json(400, {version: 1, 'error': invalid}); return
    try:
        url = os.environ.get('SUPABASE_URL', '').rstrip('/')
        parsed = urlsplit(url)
        key = (os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or os.environ.get('SUPABASE_SERVICE_KEY')
               or os.environ.get('SUPABASE_SECRET_KEY') or '')
        if (not key or parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password
                or parsed.path or parsed.query or parsed.fragment):
            raise ValueError()
        authorization = handler.headers.get('Authorization', handler.headers.get('authorization', ''))
        if not authorization.startswith('Bearer ') or not 1 <= len(authorization[7:]) <= 8192:
            handler._json(401, {version: 1, 'error': 'Sign in before choosing your subscription.'}); return
        with httpx.Client(timeout=12, follow_redirects=False, trust_env=False) as client:
            auth = client.get(url + '/auth/v1/user', headers={'apikey': key, 'Authorization': authorization})
        if auth.status_code in (401, 403):
            handler._json(401, {version: 1, 'error': 'Sign in before choosing your subscription.'}); return
        if auth.status_code != 200 or len(auth.content) > 32768 or not isinstance(auth.json(), dict):
            raise ValueError()
        user = {'id': service._identity(auth.json().get('id'))}
        headers = {'apikey': key, 'Content-Type': 'application/json'}
        if not key.startswith('sb_secret_'):
            headers['Authorization'] = 'Bearer ' + key
        allowed = {'hof_effective_agent_subscription', 'hof_get_or_create_store_account', 'hof_begin_native_purchase',
                   'hof_reserve_native_purchase' if store == 'apple' else 'hof_reserve_google_purchase_v2'}

        def rpc(name, payload):
            if name not in allowed or payload.get('p_owner') != user['id']:
                raise _RpcError()
            with httpx.Client(timeout=12, follow_redirects=False, trust_env=False) as client:
                response = client.post(url + '/rest/v1/rpc/' + name, headers=headers, json=payload)
            if len(response.content) > 16384:
                raise _RpcError()
            if response.status_code != 200:
                try: code = response.json().get('code')
                except Exception: code = None
                raise _RpcError(code if code == '55000' else None)
            return response.json()

        value = service.start(user, request, rpc, env=dict(os.environ))
        handler._json(200, value)
    except service.StartError as error:
        handler._json(error.status_code, {version: 1, 'error': str(error)})
    except Exception:
        handler._json(503, unavailable)
