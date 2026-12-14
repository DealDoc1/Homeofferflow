"""Read-only paid-invoice history for the verified account. No Stripe mutations."""
from datetime import datetime, timezone
import re
import hashlib
import json
import uuid
import urllib.parse

VERSION = 1
PAGE_SIZE = 10
INVOICE_ID = re.compile(r"in_[A-Za-z0-9]{1,160}\Z")
CUSTOMER_ID = re.compile(r"cus_[A-Za-z0-9]{1,160}\Z")


class BillingHistoryError(Exception):
    def __init__(self, status=503):
        super().__init__("Paid invoice history could not be checked. Try again.")
        self.status = status


def invoice_pdf_url(value):
    try:
        if not isinstance(value, str) or len(value) > 8192 or re.search(r'[\x00-\x20\x7f\\]', value):
            raise ValueError()
        parsed = urllib.parse.urlsplit(value)
        if (parsed.scheme != 'https' or parsed.hostname not in {'pay.stripe.com', 'invoice.stripe.com', 'files.stripe.com'} or parsed.username is not None or parsed.password is not None
                or parsed.port not in (None, 443) or parsed.fragment or not parsed.path.startswith('/')):
            raise ValueError()
        return value
    except (ValueError, TypeError, AttributeError):
        raise BillingHistoryError() from None


def _date(value, nullable=False):
    if value is None and nullable:
        return None
    if type(value) is not int or not 1 <= value <= 253402300799:
        raise BillingHistoryError()
    return datetime.fromtimestamp(value, timezone.utc).isoformat().replace('+00:00', 'Z')


def _invoice(value, customer, expected_id=None):
    if (not isinstance(value, dict) or value.get('object') != 'invoice'
            or not isinstance(value.get('id'), str) or not INVOICE_ID.fullmatch(value['id'])
            or expected_id is not None and value['id'] != expected_id
            or value.get('customer') != customer or value.get('status') != 'paid'
            or type(value.get('amount_paid')) is not int or not 0 <= value['amount_paid'] <= 9007199254740991
            or not isinstance(value.get('currency'), str) or not re.fullmatch(r'[a-z]{3}', value['currency'])
            or value.get('number') is not None and (not isinstance(value['number'], str)
                or len(value['number']) > 128 or re.search(r'[\x00-\x1f\x7f]', value['number']))
            or not isinstance(value.get('status_transitions'), dict)):
        raise BillingHistoryError()
    projected = {'invoiceId': value['id'], 'number': value.get('number'),
            'currency': value['currency'], 'amountPaid': value['amount_paid'],
            'createdAt': _date(value.get('created')),
            'paidAt': _date(value['status_transitions'].get('paid_at'), nullable=True)}

    # A display-details hash binds later PDF access to the reviewed invoice.
    # No URL, email, customer identifier or private metadata enters this receipt.
    projected['detailsHash'] = hashlib.sha256(json.dumps(projected,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()
    try:
        invoice_pdf_url(value.get('invoice_pdf'))
        projected['pdfAvailable'] = True
    except BillingHistoryError:
        projected['pdfAvailable'] = False
    return projected


def billing_customer(user,get_rows):
    try:
        owner = str(uuid.UUID(str((user or {}).get('id') or '')))
        if not uuid.UUID(owner).int:
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise BillingHistoryError(401) from None
    rows = get_rows({'user_id':'eq.'+owner,'select':'user_id,stripe_customer_id','limit':'2'})
    if not isinstance(rows,list) or len(rows)>1 or rows and (not isinstance(rows[0],dict) or rows[0].get('user_id')!=owner):
        raise BillingHistoryError()
    if not rows or rows[0].get('stripe_customer_id') in (None,''):
        return owner,None
    customer=rows[0]['stripe_customer_id']
    if not isinstance(customer,str) or not CUSTOMER_ID.fullmatch(customer):
        raise BillingHistoryError()
    return owner,customer


def load_history(user, request, get_rows, stripe_get):
    """Callbacks are trusted server transports, never client URLs or customer IDs."""
    try:
        owner = str(uuid.UUID(str((user or {}).get('id') or '')))
        if not uuid.UUID(owner).int:
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise BillingHistoryError(401) from None
    if (not isinstance(request, dict) or not {'action','nativeBillingHistoryVersion'} <= request.keys()
            or set(request) - {'action','nativeBillingHistoryVersion','cursor'}
            or request['action'] != 'load_native_billing_history'
            or type(request['nativeBillingHistoryVersion']) is not int or request['nativeBillingHistoryVersion'] != VERSION):
        raise BillingHistoryError(400)
    cursor = request.get('cursor')
    if cursor is not None and (not isinstance(cursor, str) or not INVOICE_ID.fullmatch(cursor)):
        raise BillingHistoryError(400)
    owner,customer = billing_customer(user,get_rows)
    result = {'nativeBillingHistoryVersion': VERSION, 'userId': owner, 'invoices': [], 'hasMore': False,
              'nextCursor': None, 'hasBillingProfile': False}
    if not customer:
        if cursor is not None:
            raise BillingHistoryError(409)
        return result
    if cursor is not None:
        # Verify ownership of the pagination boundary rather than letting a
        # caller probe another customer's invoice as a starting_after cursor.
        _invoice(stripe_get('/v1/invoices/'+cursor, {}), customer, expected_id=cursor)
    params = {'customer': customer, 'status': 'paid', 'limit': PAGE_SIZE}
    if cursor is not None:
        params['starting_after'] = cursor
    page = stripe_get('/v1/invoices', params)
    if (not isinstance(page, dict) or page.get('object') != 'list' or type(page.get('has_more')) is not bool
            or not isinstance(page.get('data'), list) or len(page['data']) > PAGE_SIZE
            or page['has_more'] and not page['data']):
        raise BillingHistoryError()
    invoices = [_invoice(row, customer) for row in page['data']]
    ids = [row['invoiceId'] for row in invoices]
    if len(ids) != len(set(ids)) or cursor in ids:
        raise BillingHistoryError()
    return {**result, 'invoices': invoices, 'hasMore': page['has_more'], 'hasBillingProfile': True,
            'nextCursor': ids[-1] if page['has_more'] else None}
