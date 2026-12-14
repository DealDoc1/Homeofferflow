"""Durable, owner-bound subscription checkout with explicit recovery.

Never infer that an uncertain request failed. The same intent and exact form
reuse one provider idempotency key; only fresh definitive provider state closes
an intent. No automatic POST retries or fallback to uncoordinated checkout.
"""
from datetime import datetime, timezone
import hashlib
import json
import re
import time
import uuid
from urllib.parse import urlsplit

import httpx


UNCERTAIN = 'Please try checkout again with the same plan to recover it. Checkout could not be confirmed; no automatic retry was sent.'
RECOVER = 'Please open HomeOfferFlow billing to recover your existing subscription before starting another plan.'
CONFLICT = 'Please finish or recover your original purchase before starting another plan with different plan details.'
CHANGED = 'Please try your selected plan again. The previous checkout changed, so it was not replaced.'


class CheckoutError(Exception):
    def __init__(self, status=503, message=UNCERTAIN, *, recovery=None):
        super().__init__(message)
        self.status = status
        self.recovery = recovery


def identifier(value):
    try:
        if not isinstance(value, str) or str(uuid.UUID(value)) != value or not uuid.UUID(value).int:
            raise ValueError()
        return value
    except (ValueError, AttributeError, TypeError):
        raise CheckoutError() from None


def replacement_request(body):
    flag = body.get('replacePendingCheckout', False)
    if type(flag) is not bool or not flag and 'pendingCheckoutIntentId' in body:
        raise ValueError('Review the previous checkout before replacing it.')
    if not flag:
        return None
    try:
        return identifier(body.get('pendingCheckoutIntentId'))
    except CheckoutError:
        raise ValueError('Review the previous checkout before replacing it.') from None


def provider_id(value, prefix):
    if not isinstance(value, str) or not re.fullmatch(prefix + r'_[A-Za-z0-9_]{1,200}', value):
        raise CheckoutError()
    return value


def fingerprint(form):
    if (not isinstance(form, dict) or not form or len(form) > 100
            or any(not isinstance(k, str) or not isinstance(v, str) for k, v in form.items())
            or form.get('mode') != 'subscription'):
        raise CheckoutError()
    return hashlib.sha256(json.dumps(form, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()).hexdigest()


def receipt(value, owner):
    fields = {'checkoutIntentVersion','intentId','userId','requestHash','sessionId','createdAt','expiresAt','created'}
    try:
        if (not isinstance(value, dict) or set(value) != fields
                or type(value['checkoutIntentVersion']) is not int or value['checkoutIntentVersion'] != 1
                or type(value['created']) is not bool or identifier(value['userId']) != owner
                or not isinstance(value['requestHash'], str) or not re.fullmatch('[a-f0-9]{64}', value['requestHash'])):
            raise ValueError()
        identifier(value['intentId'])
        if value['sessionId'] is not None:
            provider_id(value['sessionId'], 'cs')
        created = datetime.fromisoformat(value['createdAt'].replace('Z', '+00:00'))
        expires = datetime.fromisoformat(value['expiresAt'].replace('Z', '+00:00'))
        if (created.tzinfo is None or expires.tzinfo is None or (expires-created).total_seconds() != 86400
                or created.timestamp() > datetime.now(timezone.utc).timestamp() + 5):
            raise ValueError()
        return dict(value)
    except (KeyError, ValueError, AttributeError, TypeError, OverflowError):
        raise CheckoutError() from None


class SubscriptionCheckout:
    def __init__(self, base_url, service_headers, stripe_key, *, current_subscription, client=None):
        self.base_url = base_url.rstrip('/')
        self.service_headers = dict(service_headers)
        self.stripe_key = stripe_key
        self.current_subscription = current_subscription
        self.client = client
        self.deadline = None

    def request(self, method, url, **kwargs):
        remaining = self.deadline - time.monotonic()
        if remaining <= 0:
            raise CheckoutError()
        try:
            response = getattr(self.client, method.lower())(url, timeout=min(12, remaining), **kwargs)
            if response.status_code != 200:
                raise CheckoutError()
            return response.json()
        except Exception:
            raise CheckoutError() from None

    def rpc(self, name, payload):
        return self.request('POST', self.base_url + '/rest/v1/rpc/' + name,
                            headers=self.service_headers, json=payload)

    def stripe(self, method, path, **kwargs):
        return self.request(method, 'https://api.stripe.com/v1/' + path,
                            headers={'Authorization': 'Bearer ' + self.stripe_key, **kwargs.pop('headers', {})}, **kwargs)

    def identities(self, item):
        return {'p_owner':item['userId'], 'p_intent_id':item['intentId'], 'p_request_hash':item['requestHash']}

    def check_current(self):
        try:
            current = self.current_subscription()
            if type(current) is not bool:
                raise CheckoutError()
            if current:
                raise CheckoutError(409, RECOVER)
        except CheckoutError:
            raise
        except Exception:
            raise CheckoutError() from None

    def session(self, value, item):
        if not isinstance(value, dict):
            raise CheckoutError()
        metadata = value.get('metadata')
        if (value.get('object') != 'checkout.session' or value.get('id') != item['sessionId']
                or value.get('mode') != 'subscription' or value.get('client_reference_id') != item['userId']
                or not self.metadata_matches(metadata, item)
                or type(value.get('expires_at')) is not int
                or value['expires_at'] != int(datetime.fromisoformat(item['expiresAt'].replace('Z','+00:00')).timestamp())
                or value.get('status') not in ('open','expired','complete')
                or type(value.get('livemode')) is not bool
                or value['livemode'] != self.live_mode()):
            raise CheckoutError()
        return value

    def live_mode(self):
        if self.stripe_key.startswith('sk_live_'):
            return True
        if self.stripe_key.startswith('sk_test_'):
            return False
        raise CheckoutError()

    @staticmethod
    def metadata_matches(metadata, item):
        return (isinstance(metadata, dict) and metadata.get('user_id') == item['userId']
                and metadata.get('checkout_intent_id') == item['intentId']
                and metadata.get('checkout_request_hash') == item['requestHash'])

    def definitively_ended(self, session, item):
        if session['status'] == 'expired':
            if session.get('subscription') is not None or session.get('payment_status') != 'unpaid':
                raise CheckoutError()
            return 'expired_checkout'
        if session['status'] != 'complete':
            return None
        # Completion alone is never permission to create another subscription.
        sub_id = session.get('subscription')
        if sub_id is None:
            raise CheckoutError(409, RECOVER)
        sub_id = provider_id(sub_id, 'sub')
        customer = provider_id(session.get('customer'), 'cus')
        subscription = self.stripe('GET', 'subscriptions/' + sub_id)
        if (not isinstance(subscription, dict) or subscription.get('object') != 'subscription'
                or subscription.get('id') != sub_id or subscription.get('customer') != customer
                or type(subscription.get('livemode')) is not bool or subscription['livemode'] != self.live_mode()
                or not self.metadata_matches(subscription.get('metadata'), item)):
            raise CheckoutError()
        if subscription.get('status') in ('canceled','incomplete_expired'):
            return 'ended_subscription'
        if subscription.get('status') in ('active','trialing','past_due','incomplete','unpaid','paused'):
            raise CheckoutError(409, RECOVER)
        raise CheckoutError()

    def open_url(self, session, item, form):
        if (session.get('customer_email') != form.get('customer_email')
                or session.get('subscription') is not None or session.get('payment_status') != 'unpaid'
                or session['expires_at'] <= datetime.now(timezone.utc).timestamp()):
            raise CheckoutError()
        lines = self.stripe('GET', 'checkout/sessions/' + item['sessionId'] + '/line_items', params={'limit':2})
        if (not isinstance(lines, dict) or lines.get('object') != 'list' or lines.get('has_more') is not False
                or not isinstance(lines.get('data'), list) or len(lines['data']) != 1):
            raise CheckoutError()
        line = lines['data'][0]
        if (not isinstance(line, dict) or type(line.get('quantity')) is not int or line['quantity'] != 1
                or not isinstance(line.get('price'), dict) or line['price'].get('id') != form.get('line_items[0][price]')):
            raise CheckoutError()
        url = session.get('url')
        try:
            if (not isinstance(url, str) or not 1 <= len(url) <= 16384
                    or any(ord(char) <= 32 or ord(char) == 127 for char in url) or '\\' in url):
                raise ValueError()
            parsed = urlsplit(url)
            if (parsed.scheme != 'https' or parsed.hostname != 'checkout.stripe.com'
                    or parsed.username is not None or parsed.password is not None
                    or parsed.port not in (None,443) or not parsed.path.startswith('/')):
                raise ValueError()
        except (ValueError, AttributeError):
            raise CheckoutError() from None
        return url

    def create(self, owner, form, *, replace_intent=None):
        owner = identifier(owner)
        if replace_intent is not None:
            replace_intent = identifier(replace_intent)
        request_hash = fingerprint(form)
        if form.get('metadata[user_id]') != owner or form.get('subscription_data[metadata][user_id]') != owner:
            raise CheckoutError()
        self.live_mode()  # Refuse unsupported provider configuration before reserving.
        self.deadline = time.monotonic() + 30
        if self.client is None:
            with httpx.Client(timeout=12, follow_redirects=False) as client:
                self.client = client
                try:
                    return self.coordinate(owner, dict(form), request_hash, replace_intent=replace_intent)
                finally:
                    self.client = None
        return self.coordinate(owner, dict(form), request_hash, replace_intent=replace_intent)

    def coordinate(self, owner, form, request_hash, *, replace_intent=None):
        for _ in range(2):
            item = receipt(self.rpc('hof_reserve_subscription_checkout', {'p_owner':owner,'p_request_hash':request_hash}), owner)
            same_terms = item['requestHash'] == request_hash
            self.check_current()
            if replace_intent is not None and item['intentId'] != replace_intent:
                raise CheckoutError(409, CHANGED)
            if item['sessionId'] is None:
                if not same_terms:
                    raise CheckoutError(409, CONFLICT)
                expires_at = int(datetime.fromisoformat(item['expiresAt'].replace('Z','+00:00')).timestamp())
                if expires_at - datetime.now(timezone.utc).timestamp() < 1860:
                    raise CheckoutError()  # Never reuse a prunable provider key for unknown work.
                generated = {**form, 'expires_at':str(expires_at), 'client_reference_id':owner,
                    'metadata[checkout_intent_id]':item['intentId'], 'metadata[checkout_request_hash]':request_hash,
                    'subscription_data[metadata][checkout_intent_id]':item['intentId'],
                    'subscription_data[metadata][checkout_request_hash]':request_hash}
                key = 'hof.subscription-checkout.v1.' + hashlib.sha256((owner + ':' + item['intentId']).encode()).hexdigest()
                created = self.stripe('POST', 'checkout/sessions', data=generated, headers={'Idempotency-Key':key})
                if not isinstance(created, dict):
                    raise CheckoutError()
                session_id = provider_id(created.get('id'), 'cs')
                item['sessionId'] = session_id
                self.session(created, item)  # Validate owner before recording provider identity.
                if self.rpc('hof_attach_subscription_checkout_session', {**self.identities(item),'p_session_id':session_id}) is not True:
                    raise CheckoutError()
            # Always fetch current state; an idempotency replay can return stale open JSON.
            current = self.session(self.stripe('GET', 'checkout/sessions/' + item['sessionId']), item)
            reason = self.definitively_ended(current, item)
            if not reason and not same_terms:
                if current.get('subscription') is not None or current.get('payment_status') != 'unpaid':
                    raise CheckoutError()
                if replace_intent is None:
                    raise CheckoutError(409, CONFLICT, recovery={
                        'version':1,'intentId':item['intentId'],'canReplace':True})
                # Consent names this exact durable intent. Never cancel a subscription
                # or replace a newer checkout after another tab changed the account.
                self.check_current()
                key = 'hof.subscription-checkout.expire.v1.' + hashlib.sha256(
                    (owner + ':' + item['intentId'] + ':' + item['sessionId']).encode()).hexdigest()
                self.stripe('POST', 'checkout/sessions/' + item['sessionId'] + '/expire',
                            data={}, headers={'Idempotency-Key':key})
                current = self.session(self.stripe('GET', 'checkout/sessions/' + item['sessionId']), item)
                reason = self.definitively_ended(current, item)
                if reason != 'expired_checkout':
                    raise CheckoutError()
            if reason:
                self.check_current()
                if self.rpc('hof_close_subscription_checkout', {**self.identities(item),'p_session_id':item['sessionId'],'p_reason':reason}) is not True:
                    raise CheckoutError()
                replace_intent = None
                continue
            if not same_terms:
                raise CheckoutError(409, CONFLICT)
            self.check_current()
            return {'id':item['sessionId'], 'url':self.open_url(current, item, form)}
        raise CheckoutError()
