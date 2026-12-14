"""Persist actual owned Google evidence before ending its reservation; default off.

Private coordinator consumer executes inside the current verification lease. Shared
access and packet APIs read the effective projection, never this receipt alone.
No route, SDK, discovery activation, provider refund or retry is introduced.
"""
from dataclasses import dataclass
from datetime import datetime,timezone

from lib import google_purchase_acknowledgement as acknowledgement
from lib.native_purchase_reservation import _stamp


class GoogleCompletionError(ValueError):
    def __init__(self,status_code=503):
        self.status_code=status_code if status_code in (409,429) else 503
        super().__init__('Google Play purchase completion could not be confirmed. Recover the existing purchase before trying again.')


@dataclass(frozen=True,repr=False)
class StoredGoogleEntitlement:
    user_id: str
    intent_id: str
    environment: str
    purchase_token_sha256: str
    product_id: str
    base_plan_id: str
    billing: str
    state: str
    acknowledged: bool
    valid_until: str | None
    checked_at: str
    applied: bool
    production_access_eligible: bool

    @property
    def access_granted(self):return False

    def __repr__(self):return 'StoredGoogleEntitlement(access_granted=False)'


def _milliseconds(value):
    if value is None:return None
    if type(value) is not int:raise GoogleCompletionError()
    return datetime.fromtimestamp(value/1000,timezone.utc).isoformat(timespec='milliseconds')


def _persist(result,binding,check,account,rpc,env):
    if (type(result) is not acknowledgement.GoogleAcknowledgementResult or result.user_id!=binding.user_id
            or result.intent_id!=binding.intent_id or result.environment!=binding.environment or result.check_nonce!=check.nonce):
        raise GoogleCompletionError()
    evidence=acknowledgement._evidence(binding,account,check,result.evidence)
    if evidence.acknowledged and result.state!='acknowledged':raise GoogleCompletionError()
    value=rpc('hof_apply_google_entitlement',{'p_owner':binding.user_id,'p_intent':binding.intent_id,
        'p_environment':binding.environment,'p_token_sha256':binding.purchase_token_sha256,'p_check_nonce':check.nonce,
        'p_lease_token':check.lease_token,'p_product':evidence.product_id,'p_base_plan':evidence.base_plan_id,
        'p_billing':evidence.billing,'p_state':evidence.state,'p_acknowledged':evidence.acknowledged,
        'p_valid_until':_milliseconds(evidence.access_until_ms),'p_auto_renew':evidence.auto_renew_enabled,
        'p_checked_at':_milliseconds(evidence.checked_at_ms)})
    expected={'googleStoreEntitlementVersion':1,'userId':binding.user_id,'intentId':binding.intent_id,
        'environment':binding.environment,'purchaseTokenSha256':binding.purchase_token_sha256,'productId':evidence.product_id,
        'basePlanId':evidence.base_plan_id,'billing':evidence.billing,'state':evidence.state,'acknowledged':evidence.acknowledged}
    if (not isinstance(value,dict) or type(value.get('googleStoreEntitlementVersion')) is not int
            or any(value.get(k)!=v for k,v in expected.items()) or type(value.get('acknowledged')) is not bool
            or value.get('accessGranted') is not False or type(value.get('applied')) is not bool
            or type(value.get('productionAccessEligible')) is not bool
            or _stamp(value.get('checkedAt')).timestamp()!=evidence.checked_at_ms/1000):raise GoogleCompletionError()
    valid=value.get('validUntil')
    if (valid is None)!=(evidence.access_until_ms is None):raise GoogleCompletionError()
    if valid is not None and _stamp(valid).timestamp()!=evidence.access_until_ms/1000:raise GoogleCompletionError()
    eligible=(evidence.environment=='Production' and evidence.acknowledged and evidence.provider_allows_access
        and evidence.access_until_ms>int(datetime.now(timezone.utc).timestamp()*1000))
    if value['productionAccessEligible'] is not eligible:raise GoogleCompletionError()
    return StoredGoogleEntitlement(binding.user_id,binding.intent_id,binding.environment,binding.purchase_token_sha256,
        evidence.product_id,evidence.base_plan_id,evidence.billing,evidence.state,evidence.acknowledged,valid,
        value['checkedAt'],value['applied'],value['productionAccessEligible'])


def complete_owned_google(user,account,token_hash,rpc,*,env):
    """Actual provider + immutable ownership + active lease, no caller evidence."""
    try:
        if env.get('ENABLE_NATIVE_GOOGLE_COMPLETION')!='true':raise GoogleCompletionError()
        return acknowledgement._run_owned_check(user,account,token_hash,rpc,env=env,_consume=_persist)
    except acknowledgement.GoogleAcknowledgementError as error:
        raise GoogleCompletionError(error.status_code) from None
    except Exception:raise GoogleCompletionError() from None
