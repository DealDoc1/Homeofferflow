"""Default-off owned first-start handshake. No store HTTP, charge or access grant.

The database serializes reserve/begin against other billing activity. A lost
reply is uncertain; neither this coordinator nor its client retries a start.
"""
import re

from lib import google_subscription_status as google
from lib import google_purchase_confirmation, google_purchase_ownership as ownership
from lib.native_purchase_start import reserve_and_begin
from lib.store_purchase_ownership import _identity

FLAGS = ('ENABLE_NATIVE_GOOGLE_PURCHASE_START',) + google_purchase_confirmation.FLAGS


class StartError(ValueError):
    def __init__(self, status_code=503):
        self.status_code = status_code if status_code in (400, 409) else 503
        super().__init__({
            400: 'Choose a valid Google Play plan and confirm before continuing.',
            409: 'Check your current subscription or recover the existing purchase before trying again.',
        }.get(self.status_code, 'The purchase attempt could not be confirmed. Check your subscription before trying again.'))


def request_plan(value):
    """Client selection is a consistency guard, never catalog or owner authority."""
    if (not isinstance(value, dict)
            or set(value) != {'nativeGoogleStartVersion', 'billing', 'productId', 'basePlanId', 'confirmed'}
            or type(value['nativeGoogleStartVersion']) is not int or value['nativeGoogleStartVersion'] != 1
            or value['confirmed'] is not True or value['billing'] not in ('monthly', 'annual')
            or not isinstance(value['productId'], str)
            or not re.fullmatch(r'[a-z0-9][a-z0-9_.]{0,39}', value['productId'])
            or not isinstance(value['basePlanId'], str)
            or not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', value['basePlanId'])):
        raise StartError(400)
    return value['billing'], value['productId'], value['basePlanId']


def start(user, request, rpc, *, env):
    billing, product, base_plan = request_plan(request)
    try:
        settings = dict(env)
        if any(settings.get(flag) != 'true' for flag in FLAGS):
            raise StartError()
        owner = _identity((user or {}).get('id'))
        environment, catalog, _ = google._configuration(settings)
        ownership._keys(settings)[ownership._kid(settings.get('NATIVE_STORE_TOKEN_ACTIVE_KEY_ID'))]
        if not any((row['billing'], row['productId'], row['basePlanId']) == (billing, product, base_plan) for row in catalog):
            raise StartError(409)
        account, reservation, ready = reserve_and_begin(owner, 'google', environment, billing, rpc, env=settings, error_type=StartError)
        result = {
            'nativeGoogleStartVersion': 1, 'userId': owner, 'intentId': reservation.intent_id,
            'requestHash': reservation.request_hash, 'environment': environment,
            'productId': reservation.product_id, 'basePlanId': reservation.google_base_plan_id,
            'billing': reservation.billing, 'createdAt': reservation.created_at, 'expiresAt': reservation.expires_at,
            'launchState': 'ready' if ready else 'recovery_required', 'purchaseStarted': False,
        }
        if ready:
            result['appAccountToken'] = account.app_account_token
        return result
    except StartError:
        raise
    except Exception:
        raise StartError() from None
