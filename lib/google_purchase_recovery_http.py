"""Authenticated, default-off recovery for an existing owned Google Play purchase."""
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
    def __init__(self,handler,confirmation=False):
        self.confirmation=confirmation
        self.headers=handler.headers
        self.rfile=handler.rfile
        self._json=handler._json

    def do_POST(self):
        version='nativeGoogleConfirmationVersion' if self.confirmation else 'nativeGoogleRecoveryVersion'
        unavailable={version:1,'error':('Google Play purchase confirmation could not be completed. Recover the existing purchase before trying again.'
            if self.confirmation else 'Google Play purchase recovery could not be confirmed. No new purchase was started.')}
        invalid='Choose a valid Google Play purchase to confirm.' if self.confirmation else 'Choose a valid saved purchase to refresh.'
        sign_in='Sign in before confirming your purchase.' if self.confirmation else 'Sign in before refreshing your purchase.'
        if any(os.environ.get(flag)!='true' for flag in (('ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY','ENABLE_NATIVE_GOOGLE_COMPLETION','ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT')
            +(('ENABLE_NATIVE_GOOGLE_PURCHASE_CONFIRMATION',) if self.confirmation else ()))):
            self._json(503,unavailable);return
        try:
            if self.confirmation:
                from lib import google_purchase_confirmation as recovery
                validate=recovery.request_purchase;operate=recovery.confirm;error_type=recovery.ConfirmationError
            else:
                from lib import google_purchase_recovery as recovery
                validate=recovery.request_intent;operate=recovery.recover;error_type=recovery.RecoveryError
        except Exception:
            self._json(503,unavailable);return
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 1<=length<=(8192 if self.confirmation else 4096):
                self._json(413,{version:1,'error':invalid});return
            if self.headers.get('Content-Type','').split(';')[0].strip().lower()!='application/json':raise ValueError()
            if self.headers.get('Transfer-Encoding') or self.headers.get('Content-Encoding','identity')!='identity':raise ValueError()
            data=self.rfile.read(length)
            if len(data)!=length:raise ValueError()
            request=json.loads(data,object_pairs_hook=_object,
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
                self._json(401,{version:1,'error':sign_in});return
            with httpx.Client(timeout=12,follow_redirects=False,trust_env=False) as client:
                auth=client.get(url+'/auth/v1/user',headers={'apikey':key,'Authorization':authorization})
            if auth.status_code in (401,403):
                self._json(401,{version:1,'error':sign_in});return
            if auth.status_code!=200 or len(auth.content)>32768 or not isinstance(auth.json(),dict):raise ValueError()
            user={'id':recovery._identity(auth.json().get('id'))}
            headers={'apikey':key,'Content-Type':'application/json'}
            if not key.startswith('sb_secret_'):headers['Authorization']='Bearer '+key
            allowed={'hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement',
                'hof_apply_google_entitlement','hof_finish_store_verification','hof_effective_agent_subscription'}
            allowed.update({'hof_claim_google_initial_verification','hof_bind_google_subscription_owner','hof_adopt_google_initial_check'}
                if self.confirmation else {'hof_google_purchase_recovery_context','hof_get_google_subscription_owner','hof_prepare_google_purchase_check'})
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


def serve(handler,*,confirmation=False):
    _Request(handler,confirmation=confirmation).do_POST()
