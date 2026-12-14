"""Private original Stripe invoice bytes. Never accept a client download URL."""
import hashlib
import re
import urllib.parse
import time

import httpx
from lib import native_billing_history as history

VERSION = 1
MAX_BYTES = 10 * 1024 * 1024


safe_url = history.invoice_pdf_url

def download_original(url):
    """Bound body and every redirect; never attach service/auth credentials."""
    current = safe_url(url)
    body = bytearray()
    started = time.monotonic()
    def deadline():
        if time.monotonic()-started > 20:
            raise history.BillingHistoryError()
    try:
        with httpx.Client(timeout=5, follow_redirects=False) as client:
            for hop in range(4):
                deadline()
                with client.stream('GET', current, headers={'Accept':'application/pdf','Accept-Encoding':'identity'}) as response:
                    deadline()
                    if response.status_code in {301,302,303,307,308}:
                        if hop == 3:
                            raise history.BillingHistoryError()
                        location = response.headers.get('location')
                        if not isinstance(location, str) or not location:
                            raise history.BillingHistoryError()
                        current = safe_url(urllib.parse.urljoin(current, location))
                        continue
                    if response.status_code != 200 or response.headers.get('content-type','').split(';')[0].strip().lower() != 'application/pdf':
                        raise history.BillingHistoryError()
                    if response.headers.get('content-encoding','identity').lower() not in ('identity',''):
                        raise history.BillingHistoryError()
                    length = response.headers.get('content-length')
                    if length is not None and (not re.fullmatch(r'[0-9]+',length) or not 5 <= int(length) <= MAX_BYTES):
                        raise history.BillingHistoryError()
                    for chunk in response.iter_bytes(chunk_size=65536):
                        deadline()
                        if len(body) + len(chunk) > MAX_BYTES:
                            raise history.BillingHistoryError()
                        body.extend(chunk)
                    if (len(body) < 5 or not body.startswith(b'%PDF-')
                            or length is not None and len(body) != int(length)):
                        raise history.BillingHistoryError()
                    deadline()
                    return bytes(body)
        raise history.BillingHistoryError()
    except Exception:
        raise history.BillingHistoryError() from None
    finally:
        body[:] = b'\0' * len(body)


def load_original(user, request, get_rows, stripe_get, download_pdf=download_original):
    if (not isinstance(request, dict) or set(request) != {'nativeBillingPdfVersion','invoiceId','detailsHash'}
            or type(request['nativeBillingPdfVersion']) is not int or request['nativeBillingPdfVersion'] != VERSION
            or not isinstance(request['invoiceId'],str) or not history.INVOICE_ID.fullmatch(request['invoiceId'])
            or not isinstance(request['detailsHash'],str) or not re.fullmatch(r'[a-f0-9]{64}',request['detailsHash'])):
        raise history.BillingHistoryError(400)
    owner,customer = history.billing_customer(user,get_rows)
    if not customer:
        raise history.BillingHistoryError(404)
    invoice_id = request['invoiceId']
    original = stripe_get('/v1/invoices/'+invoice_id,{})
    details = history._invoice(original,customer,expected_id=invoice_id)
    if details['detailsHash'] != request['detailsHash']:
        raise history.BillingHistoryError(409)
    if not details['pdfAvailable']:
        raise history.BillingHistoryError(404)
    source_url = safe_url(original.get('invoice_pdf'))
    pdf = download_pdf(source_url)
    if not isinstance(pdf,bytes) or not 5 <= len(pdf) <= MAX_BYTES or not pdf.startswith(b'%PDF-'):
        raise history.BillingHistoryError()
    # Invoice ownership, displayed details and PDF availability still match after
    # transfer. No refund/credit/paid-state inference is made from PDF contents.
    latest = stripe_get('/v1/invoices/'+invoice_id,{})
    if history._invoice(latest,customer,expected_id=invoice_id) != details:
        raise history.BillingHistoryError(409)
    return {'invoiceId':invoice_id,'detailsHash':details['detailsHash'],'sha256':hashlib.sha256(pdf).hexdigest(),'bytes':pdf}
