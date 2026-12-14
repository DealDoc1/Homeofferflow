"""Read-only native purchase discovery, with no store action or entitlement write.

Eligibility is a snapshot, never an authorization to purchase. Version 1 cannot
enable purchase or restore until store verification and durable ownership exist.
"""
import os
import re
from lib import agent_subscription

VERSION = 1
PRODUCT_ENV = {
    'apple': ('NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID', 'NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID'),
    'google': ('NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID', 'NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID'),
}


def products(store, env):
    values = [env.get(name, '') for name in PRODUCT_ENV[store]]
    if values == ['', '']:
        return []
    if (any(not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,254}', value)
            or value.startswith(('sk_live_', 'sk_test_', 'rk_live_', 'rk_test_', 'whsec_', 'sb_secret_', 'eyJ', 'price_'))
            for value in values) or len(set(values)) != 2):
        raise RuntimeError('Store product configuration could not be verified.')
    return [{'plan':'agent','billing':billing,'productId':value}
            for billing,value in zip(('monthly','annual'),values)]


def google_products(env):
    names=(*PRODUCT_ENV['google'],'NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID','NATIVE_GOOGLE_AGENT_ANNUAL_BASE_PLAN_ID')
    if all(env.get(name,'')=='' for name in names):return []
    from lib.google_subscription_status import _catalog
    _,catalog=_catalog(env)
    if any(row['productId'].startswith(('sk_live_','sk_test_','rk_live_','rk_test_','whsec_','sb_secret_','eyJ','price_')) for row in catalog):
        raise RuntimeError('Store product configuration could not be verified.')
    return [{'plan':'agent',**row} for row in catalog]


def load(user, store, read_effective, pending_rows, *, env=None,version=1):
    if store not in PRODUCT_ENV or type(version) is not int or version not in (1,2) or version==2 and store!='google':
        raise ValueError('Choose a supported app store.')
    owner = agent_subscription._probe_owner((user or {}).get('id'))
    settings = os.environ if env is None else env
    configured = google_products(settings) if version==2 else products(store, settings)
    snapshot = read_effective(owner)
    row = agent_subscription.effective_subscription_result(owner, snapshot)
    if row and row['status'] in agent_subscription.ACCESS_SUBSCRIPTION_STATUSES:
        decision = 'has_access'
    elif snapshot['verificationRequired'] or row and row['status'] in agent_subscription.RECOVERABLE_SUBSCRIPTION_STATUSES:
        decision = 'billing_recovery_required'
    else:
        decision = 'eligible'
    if decision == 'eligible':
        pending = pending_rows({'owner_id':'eq.'+owner,'closed_at':'is.null','select':'id,owner_id,closed_at','limit':'2'})
        if not isinstance(pending, list) or len(pending) > 1:
            raise RuntimeError('Current checkout could not be verified.')
        if pending:
            row = pending[0]
            if (not isinstance(row, dict) or row.get('owner_id') != owner
                    or 'closed_at' not in row or row['closed_at'] is not None):
                raise RuntimeError('Current checkout could not be verified.')
            agent_subscription._probe_owner(row.get('id'))
            decision = 'checkout_pending'
    result = {'nativePurchaseEligibilityVersion':version,'userId':owner,'store':store,
            'decision':decision,'productsConfigured':bool(configured),'products':configured,
            'purchaseAvailable':False,'restoreAvailable':False}
    # Optional additive capability. Older clients keep discovery-only behavior;
    # configuration never enables a store purchase or a restore operation.
    if store == 'apple' and configured and settings.get('ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY') == 'true':
        result.update(appleRecoveryVersion=1, appleRecoveryAvailable=True)
        if settings.get('ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION') == 'true':
            result.update(applePendingRecoveryVersion=1, applePendingRecoveryAvailable=True,
                appleQueueContextVersion=2,appleQueueConfirmationVersion=1,appleQueueRecoveryAvailable=True)
    if version==2 and configured and all(settings.get(flag)=='true' for flag in (
            'ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY','ENABLE_NATIVE_GOOGLE_COMPLETION','ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT')):
        result.update(googleRecoveryVersion=1,googleRecoveryAvailable=True)
    return result
