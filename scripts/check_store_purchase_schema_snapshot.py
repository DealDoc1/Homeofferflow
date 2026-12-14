"""Compare catalog-only, service-owned store identity/reservation contract."""
import json

CONTRACT='hof-store-purchase-schema-v13'
KEYS={'contract','tables','routines','routineOverloads','snapshotPermissions','legacyFields'}


def compare(snapshot,expected):
    if (not isinstance(expected,dict) or set(expected)!=KEYS or expected.get('contract')!=CONTRACT
            or not isinstance(expected.get('tables'),list) or len(expected['tables'])!=9
            or any(not isinstance(item,dict) or item.get('exists') is not True for item in expected['tables'])
            or {item.get('name') for item in expected['tables']}!={'public.hof_store_accounts','public.hof_apple_subscription_owners','public.hof_native_purchase_reservations','public.hof_store_entitlements','public.hof_store_verification_windows','public.hof_store_verification_leases','public.hof_google_subscription_owners','public.hof_google_purchase_acknowledgements','public.hof_google_store_entitlements'}):
        raise ValueError('Invalid store purchase schema contract.')
    if not isinstance(snapshot,dict) or snapshot.get('contract')!=CONTRACT:
        raise ValueError('Store purchase schema contract unavailable.')
    return [key for key in sorted(KEYS) if json.dumps(snapshot.get(key),sort_keys=True,allow_nan=False)!=json.dumps(expected[key],sort_keys=True,allow_nan=False)] + (['unexpected_fields'] if set(snapshot)-KEYS else [])
