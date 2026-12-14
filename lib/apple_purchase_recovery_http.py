"""Authenticated, default-off recovery for an existing owned Apple purchase."""
import json
import os
from urllib.parse import urlsplit
import httpx


class _RpcError(ValueError):
    def __init__(self,code=None):
        self.sql_code=code
        super().__init__('Purchase verification could not be confirmed.')


def _object(pairs):
    result={}
    for key,value in pairs:
        if key in result:raise ValueError()
        result[key]=value
    return result


class _Request:
    def __init__(self,handler,confirmation=False,queue_confirmation=False):
        if confirmation and queue_confirmation: raise ValueError('Choose one receipt operation.')
        self.queue_confirmation=queue_confirmation
        self.confirmation=confirmation
        self.headers=handler.headers
        self.rfile=handler.rfile
        self._json=handler._json

    def do_POST(self):
        version='nativeAppleQueueConfirmationVersion' if self.queue_confirmation else 'nativeAppleConfirmationVersion' if self.confirmation else 'nativeAppleRecoveryVersion'
        has_receipt=self.confirmation or self.queue_confirmation
        unavailable={version:1,'error':('Apple purchase confirmation could not be completed. Recover the existing purchase before trying again.'
            if has_receipt else 'Apple purchase recovery could not be confirmed. No new purchase was started.')}
        invalid='Choose a valid App Store purchase to confirm.' if has_receipt else 'Choose a valid saved purchase to refresh.'
        if any(os.environ.get(flag)!='true' for flag in ('ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY',)
                +(('ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION',) if has_receipt else ())):
            self._json(503,unavailable);return
        try:
            if self.queue_confirmation:
                from lib import apple_queue_confirmation as recovery
                validate=recovery.request_receipt;operate=recovery.confirm;error_type=recovery.QueueError
            elif self.confirmation:
                from lib import apple_purchase_confirmation as recovery
                validate=recovery.request_purchase;operate=recovery.confirm;error_type=recovery.ConfirmationError
            else:
                from lib import apple_purchase_recovery as recovery
                validate=recovery.request_intent;operate=recovery.recover;error_type=recovery.RecoveryError
        except Exception:
            self._json(503,unavailable);return
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 1<=length<=(36000 if has_receipt else 4096):
                self._json(413,{version:1,'error':invalid});return
            if (self.headers.get('Content-Type','').split(';')[0].strip().lower()!='application/json'
                    or self.headers.get('Transfer-Encoding') or self.headers.get('Content-Encoding','identity')!='identity'):raise ValueError()
            raw=self.rfile.read(length)
            if len(raw)!=length:raise ValueError()
            request=json.loads(raw,object_pairs_hook=_object,
                parse_constant=lambda _:(_ for _ in ()).throw(ValueError()))
            validate(request)
        except Exception:
            self._json(400,{version:1,'error':invalid});return
        try:
            url=os.environ.get('SUPABASE_URL','').rstrip('/')
            parsed=urlsplit(url)
            key=(os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or os.environ.get('SUPABASE_SERVICE_KEY')
                 or os.environ.get('SUPABASE_SECRET_KEY') or '')
            if (not key or parsed.scheme!='https' or not parsed.hostname or parsed.username or parsed.password
                    or parsed.path or parsed.query or parsed.fragment):raise ValueError()
            authorization=self.headers.get('Authorization',self.headers.get('authorization',''))
            if not authorization.startswith('Bearer ') or not 1<=len(authorization[7:])<=8192:
                self._json(401,{version:1,'error':'Sign in before checking your purchase.'});return
            with httpx.Client(timeout=12,follow_redirects=False,trust_env=False) as client:
                auth=client.get(url+'/auth/v1/user',headers={'apikey':key,'Authorization':authorization})
            if auth.status_code in (401,403):
                self._json(401,{version:1,'error':'Sign in before checking your purchase.'});return
            if auth.status_code!=200 or len(auth.content)>32768 or not isinstance(auth.json(),dict):raise ValueError()
            user={'id':recovery._identity(auth.json().get('id'))}
            headers={'apikey':key,'Content-Type':'application/json'}
            if not key.startswith('sb_secret_'):headers['Authorization']='Bearer '+key
            allowed={'hof_claim_apple_purchase_recovery','hof_prepare_apple_entitlement_check','hof_apply_apple_entitlement',
                'hof_effective_agent_subscription','hof_finish_apple_purchase_recovery'}
            if self.confirmation:
                allowed={'hof_claim_apple_initial_verification','hof_bind_apple_subscription_owner','hof_prepare_apple_entitlement_check',
                    'hof_apply_apple_initial_entitlement','hof_effective_agent_subscription','hof_finish_store_verification'}
            def rpc(name,payload):
                if name not in allowed or payload.get('p_owner')!=user['id']:raise _RpcError()
                with httpx.Client(timeout=12,follow_redirects=False,trust_env=False) as client:
                    response=client.post(url+'/rest/v1/rpc/'+name,headers=headers,json=payload)
                if len(response.content)>16384:raise _RpcError()
                if response.status_code!=200:
                    try:code=response.json().get('code')
                    except Exception:code=None
                    raise _RpcError(code if code=='55000' else None)
                return response.json()
            value=operate(user,request,rpc,env=dict(os.environ))
            self._json(200,value)
        except error_type as error:
            self._json(error.status_code,{version:1,'error':str(error)})
        except Exception:
            self._json(503,unavailable)


def serve(handler,*,confirmation=False,queue_confirmation=False):
    _Request(handler,confirmation=confirmation,queue_confirmation=queue_confirmation).do_POST()
