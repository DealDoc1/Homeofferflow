"""Read-only Google Play evidence. No endpoint, binding, acknowledgement or access.

Only explicit server credentials are used. No ADC/file discovery, retries, token
cache, linked-token traversal, customer metadata authority or provider mutation.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import json
import os
import re
import time
from urllib.parse import quote, parse_qs

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from google.oauth2.service_account import Credentials

from lib.native_purchase_eligibility import PRODUCT_ENV
from lib.store_purchase_ownership import StoreAccountIdentity, _identity

PACKAGE_NAME='com.homeofferflow.agent'
TOKEN_URI='https://oauth2.googleapis.com/token'
SCOPE='https://www.googleapis.com/auth/androidpublisher'
API_ROOT='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'
STATES={'SUBSCRIPTION_STATE_'+name:short for name,short in (
 ('PENDING','pending'),('ACTIVE','active'),('PAUSED','paused'),('IN_GRACE_PERIOD','grace_period'),
 ('ON_HOLD','on_hold'),('CANCELED','canceled'),('EXPIRED','expired'),('PENDING_PURCHASE_CANCELED','pending_canceled'))}


class GoogleStatusError(ValueError):
    def __init__(self):
        super().__init__('Current Google Play subscription could not be verified. No access was changed.')


@dataclass(frozen=True,repr=False)
class GoogleSubscriptionSnapshot:
    user_id: str
    environment: str
    package_name: str
    purchase_token_sha256: str
    linked_purchase_token_sha256: str | None
    product_id: str
    base_plan_id: str
    billing: str
    state: str
    provider_allows_access: bool
    access_until_ms: int | None
    auto_renew_enabled: bool
    acknowledged: bool
    checked_at_ms: int
    app_account_token_sha256: str

    @property
    def access_granted(self):
        return False

    @property
    def production_access_eligible(self):
        # A replacement still needs its immutable linked ownership checked; an
        # initial pending acknowledgement needs a separate coordinated mutation.
        return (self.environment=='Production' and self.provider_allows_access
                and self.acknowledged and self.linked_purchase_token_sha256 is None)

    def __repr__(self):
        return 'GoogleSubscriptionSnapshot(access_granted=False)'


def _unique(pairs):
    value={}
    for key,item in pairs:
        if key in value:raise GoogleStatusError()
        value[key]=item
    return value


def _token(value):
    if not isinstance(value,str) or not re.fullmatch(r'[A-Za-z0-9._~+=/-]{16,4096}',value):
        raise GoogleStatusError()
    return value


def _stamp(value):
    if (not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})',value)):
        raise GoogleStatusError()
    parsed=datetime.fromisoformat(value.replace('Z','+00:00'))
    if not 1970<=parsed.year<=2199 or parsed.tzinfo is None:raise GoogleStatusError()
    return int(parsed.timestamp()*1000)


def _private_trace(_event,details):
    # These diagnostic dictionaries are created from Trace.return_value/exception
    # in pinned httpcore. Do not alter started-event connection arguments: those
    # same dictionaries can be consumed by the actual network operation.
    for field in ('return_value','exception'):
        if field in details:details[field]='<private>'


def _request(method,url,*,headers,body=None,reader):
    started=time.monotonic()
    common={'Accept':'application/json','Accept-Encoding':'identity','Cache-Control':'no-store, no-cache','Pragma':'no-cache'}
    # Client.stream logs full request URLs at INFO. Google purchase tokens are
    # part of that URL. Use the public transport API without Client URL logging;
    # its request-local trace strips debug details before pinned httpcore logs.
    # No process-wide logger filters/levels or unrelated requests are changed.
    request=httpx.Request(method,url,headers={**common,**headers},content=body,extensions={
        'timeout':{phase:15.0 for phase in ('connect','read','write','pool')},
        'trace':_private_trace})
    with httpx.HTTPTransport(verify=True,trust_env=False,retries=0) as transport:
        response=transport.handle_request(request)
        try:
            return reader(response,started)
        finally:
            response.close()


def _json_request(method,url,*,headers,body=None,max_bytes):
    return _request(method,url,headers=headers,body=body,reader=lambda response,started:_bounded_json(response,started,max_bytes))


def _bounded_json(response,started,max_bytes):
    if (response.status_code!=200 or response.headers.get('content-type','').split(';')[0].strip().lower()!='application/json'
            or response.headers.get('content-encoding','') not in ('','identity')):raise GoogleStatusError()
    date=parsedate_to_datetime(response.headers.get('date',''))
    if date.tzinfo is None or abs(date.timestamp()-time.time())>300:raise GoogleStatusError()
    length=response.headers.get('content-length')
    if length is not None and (not re.fullmatch(r'[0-9]{1,9}',length) or int(length)>max_bytes):raise GoogleStatusError()
    data=bytearray()
    for chunk in response.iter_bytes(chunk_size=16384):
        if len(data)+len(chunk)>max_bytes or time.monotonic()-started>20:raise GoogleStatusError()
        data.extend(chunk)
    if length is not None and len(data)!=int(length):raise GoogleStatusError()
    value=json.loads(data,object_pairs_hook=_unique,parse_constant=lambda _:(_ for _ in ()).throw(GoogleStatusError()))
    if not isinstance(value,dict):raise GoogleStatusError()
    return value


class _Reply:
    status=200
    headers={'content-type':'application/json'}
    def __init__(self,value):self.data=json.dumps(value,separators=(',',':')).encode()


class _OAuthRequest:
    def __init__(self):self.used=False
    def __call__(self,url,method='GET',body=None,headers=None,**kwargs):
        if self.used or url!=TOKEN_URI or method!='POST' or not isinstance(body,(str,bytes)) or len(body)>16384:raise GoogleStatusError()
        self.used=True
        form=parse_qs(body.decode() if isinstance(body,bytes) else body,strict_parsing=True)
        if (set(form)!={'assertion','grant_type'} or any(len(v)!=1 for v in form.values())
                or form['grant_type']!=['urn:ietf:params:oauth:grant-type:jwt-bearer']):raise GoogleStatusError()
        value=_json_request('POST',TOKEN_URI,headers={'Content-Type':'application/x-www-form-urlencoded'},body=body,max_bytes=16384)
        token=value.get('access_token')
        if (not isinstance(token,str) or not 16<=len(token)<=8192 or not re.fullmatch(r'[A-Za-z0-9._~+/-]+=*',token)
                or value.get('token_type')!='Bearer' or type(value.get('expires_in')) is not int
                or not 60<=value['expires_in']<=3600):raise GoogleStatusError()
        return _Reply({'access_token':token,'token_type':'Bearer','expires_in':value['expires_in']})


def _catalog(settings):
    environment=settings.get('NATIVE_GOOGLE_ENVIRONMENT')
    if environment not in ('Production','Sandbox'):raise GoogleStatusError()
    catalog=[]
    # Google identifies billing terms by product/base-plan pair. One product
    # may legitimately have monthly and annual base plans; never guess cadence
    # from product ID alone or impose the discovery-v1 distinct-SKU restriction.
    for billing,name in zip(('monthly','annual'),PRODUCT_ENV['google']):
        product=settings.get(name)
        base=settings.get('NATIVE_GOOGLE_AGENT_'+billing.upper()+'_BASE_PLAN_ID')
        if (not isinstance(product,str) or not re.fullmatch(r'[a-z0-9][a-z0-9_.]{0,39}',product)
                or not isinstance(base,str) or not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?',base)):raise GoogleStatusError()
        catalog.append({'billing':billing,'productId':product,'basePlanId':base})
    if len({(row['productId'],row['basePlanId']) for row in catalog})!=2:raise GoogleStatusError()
    return environment,catalog


def _configuration(settings):
    environment,catalog=_catalog(settings)
    email=settings.get('NATIVE_GOOGLE_SERVICE_ACCOUNT_EMAIL')
    key_id=settings.get('NATIVE_GOOGLE_SERVICE_ACCOUNT_KEY_ID')
    pem=settings.get('NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY')
    if (not isinstance(email,str) or not re.fullmatch(r'[a-z0-9][a-z0-9._-]{1,128}@[a-z][a-z0-9-]{4,100}\.iam\.gserviceaccount\.com',email)
            or not isinstance(key_id,str) or not re.fullmatch(r'[a-f0-9]{40}',key_id)
            or not isinstance(pem,str) or not 1<=len(pem)<=10000):raise GoogleStatusError()
    key=serialization.load_pem_private_key(pem.encode(),password=None)
    if not isinstance(key,rsa.RSAPrivateKey) or not 2048<=key.key_size<=4096:raise GoogleStatusError()
    credentials=Credentials.from_service_account_info({'type':'service_account','client_email':email,
        'private_key':pem,'private_key_id':key_id,'token_uri':TOKEN_URI,'universe_domain':'googleapis.com'},scopes=[SCOPE])
    return environment,catalog,credentials


def read_current_subscription(user_id,account,purchase_token,*,env=None):
    """Fresh provider observation; future coordinator MUST bind token ownership.

    No DB/entitlement/acknowledgement write, route or linked-token HTTP traversal.
    Subscription state alone cannot free or complete a financial reservation.
    """
    try:
        owner=_identity(user_id)
        if type(account) is not StoreAccountIdentity or account.user_id!=owner:raise GoogleStatusError()
        expected_account=_identity(account.app_account_token)
        token=_token(purchase_token)
        settings=dict(os.environ if env is None else env)
        environment,catalog,credentials=_configuration(settings)
        started=time.monotonic()
        credentials.refresh(_OAuthRequest())
        if time.monotonic()-started>25:raise GoogleStatusError()
        url=API_ROOT+PACKAGE_NAME+'/purchases/subscriptionsv2/tokens/'+quote(token,safe='')
        value=_json_request('GET',url,headers={'Authorization':'Bearer '+credentials.token},max_bytes=65536)
        now=int(time.time()*1000)
        if time.monotonic()-started>45 or value.get('kind')!='androidpublisher#subscriptionPurchaseV2':raise GoogleStatusError()
        external=value.get('externalAccountIdentifiers')
        if not isinstance(external,dict) or external.get('obfuscatedExternalAccountId')!=expected_account:raise GoogleStatusError()
        test=value.get('testPurchase')
        if test is not None and test!={}:raise GoogleStatusError()
        actual_environment='Sandbox' if test=={} else 'Production'
        if environment!=actual_environment:raise GoogleStatusError()
        state=STATES.get(value.get('subscriptionState'))
        if state is None:raise GoogleStatusError()
        ack=value.get('acknowledgementState')
        if ack not in ('ACKNOWLEDGEMENT_STATE_PENDING','ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'):raise GoogleStatusError()
        lines=value.get('lineItems')
        if not isinstance(lines,list) or len(lines)!=1 or not isinstance(lines[0],dict):raise GoogleStatusError()
        item=lines[0];offer=item.get('offerDetails')
        matched=[row for row in catalog if row['productId']==item.get('productId') and isinstance(offer,dict) and row['basePlanId']==offer.get('basePlanId')]
        if len(matched)!=1 or 'prepaidPlan' in item:raise GoogleStatusError()
        plan=item.get('autoRenewingPlan')
        if not isinstance(plan,dict) or type(plan.get('autoRenewEnabled',False)) is not bool:raise GoogleStatusError()
        renew=plan.get('autoRenewEnabled',False)
        if state=='active' and not renew or state=='canceled' and renew:raise GoogleStatusError()
        expiry=_stamp(item['expiryTime']) if item.get('expiryTime') is not None else None
        start=_stamp(value['startTime']) if value.get('startTime') is not None else None
        if start is not None and (start>now+300000 or expiry is not None and expiry<start):raise GoogleStatusError()
        if state not in ('pending','pending_canceled') and (start is None or expiry is None):raise GoogleStatusError()
        allows=state in ('active','grace_period','canceled')
        if allows and (expiry is None or expiry<=now) or state=='expired' and expiry>now:raise GoogleStatusError()
        linked=value.get('linkedPurchaseToken')
        if linked is not None:
            linked=_token(linked)
            if linked==token:raise GoogleStatusError()
        digest=lambda v:hashlib.sha256(v.encode()).hexdigest()
        selected=matched[0]
        return GoogleSubscriptionSnapshot(owner,environment,PACKAGE_NAME,digest(token),digest(linked) if linked else None,
            selected['productId'],selected['basePlanId'],selected['billing'],state,allows,expiry if allows else None,
            renew,ack=='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',now,digest(expected_account))
    except Exception:
        raise GoogleStatusError() from None
