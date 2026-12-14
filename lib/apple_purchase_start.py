"""Default-off owned Apple first start. No SDK, provider HTTP or access grant."""
import re
from lib import apple_transaction_verification as receipts, apple_subscription_status as status
from lib.native_purchase_start import reserve_and_begin
from lib.store_purchase_ownership import _identity

FLAGS = ('ENABLE_NATIVE_APPLE_PURCHASE_START', 'ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION',
         'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY')


class StartError(ValueError):
    def __init__(self, status_code=503):
        self.status_code = status_code if status_code in (400, 409) else 503
        super().__init__({
            400: 'Choose a valid App Store plan and confirm before continuing.',
            409: 'Check your current subscription or recover the existing purchase before trying again.',
        }.get(self.status_code, 'The purchase attempt could not be confirmed. Check your subscription before trying again.'))


def request_plan(value):
    if (not isinstance(value, dict) or set(value) != {'nativeAppleStartVersion', 'billing', 'productId', 'confirmed'}
            or type(value['nativeAppleStartVersion']) is not int or value['nativeAppleStartVersion'] != 1
            or value['confirmed'] is not True or value['billing'] not in ('monthly', 'annual')
            or not isinstance(value['productId'], str)
            or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,254}', value['productId'])):
        raise StartError(400)
    return value['billing'], value['productId']


def start(user, request, rpc, *, env):
    billing, product = request_plan(request)
    try:
        settings = dict(env)
        if any(settings.get(flag) != 'true' for flag in FLAGS):
            raise StartError()
        owner = _identity((user or {}).get('id'))
        environment, apple_id, catalog = receipts._context(settings)
        # Constructors/root hashing validate local readiness only: no Apple or
        # OCSP request and no database slot/identity write before these succeed.
        status._client(settings, environment, '1')
        receipts._verifier(environment, apple_id)
        if catalog.get(product) != billing:
            raise StartError(409)
        account, reservation, ready = reserve_and_begin(owner, 'apple', environment, billing, rpc,
            env=settings, error_type=StartError)
        result = {'nativeAppleStartVersion': 1, 'userId': owner, 'intentId': reservation.intent_id,
            'requestHash': reservation.request_hash, 'environment': environment, 'productId': reservation.product_id,
            'billing': reservation.billing, 'createdAt': reservation.created_at, 'expiresAt': reservation.expires_at,
            'launchState': 'ready' if ready else 'recovery_required', 'purchaseStarted': False}
        if ready:
            result['appAccountToken'] = account.app_account_token
        return result
    except StartError:
        raise
    except Exception:
        raise StartError() from None
