import json
import os
import re
import urllib.parse
from http.server import BaseHTTPRequestHandler

import httpx

from lib import native_billing_history, billing_invoice_pdf, native_billing_cancellation, native_purchase_eligibility

STRIPE_SECRET_KEY = os.environ.get("STRIPE_SECRET_KEY", "")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = (
    os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    or os.environ.get("SUPABASE_SERVICE_ROLE")
    or os.environ.get("SUPABASE_SERVICE_KEY")
    or ""
)


def _service_headers():
    return {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
    }


def _safe_return_url(value):
    fallback = "https://www.homeofferflow.com/"
    try:
        parsed = urllib.parse.urlparse((value or "").strip())
        hostname = (parsed.hostname or "").lower()
        allowed = (
            hostname in {"homeofferflow.com", "www.homeofferflow.com", "localhost", "127.0.0.1"}
            or hostname.endswith(".vercel.app")
        )
        if parsed.scheme not in {"http", "https"} or not allowed:
            return fallback
        port = f":{parsed.port}" if parsed.port else ""
        path = parsed.path or "/"
        query = f"?{parsed.query}" if parsed.query else ""
        return f"{parsed.scheme}://{hostname}{port}{path}{query}"
    except Exception:
        return fallback


class handler(BaseHTTPRequestHandler):
    def _json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        if status == 429:self.send_header("Retry-After", "60")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS, GET, PUT")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._json(200, {"ok": True})

    def do_GET(self):
        params = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query, keep_blank_values=True)
        if 'native_apple_queue_confirmation' in params.get('scope', []):
            self._json(405,{'nativeAppleQueueConfirmationVersion':1,'error':'Use the queued receipt confirmation action.'});return
        if 'native_apple_pending' in params.get('scope', []):
            from lib.apple_pending_purchase_http import serve
            serve(self, params)
            return
        if 'native_apple_confirmation' in params.get('scope', []):
            self._json(405,{'nativeAppleConfirmationVersion':1,'error':'Use the app purchase confirmation action.'});return
        if 'native_apple_purchase_start' in params.get('scope', []):
            self._json(405,{'nativeAppleStartVersion':1,'error':'Use the app subscription action.'});return
        if 'native_google_purchase_start' in params.get('scope', []):
            self._json(405,{'nativeGoogleStartVersion':1,'error':'Use the app subscription action.'});return
        if 'native_google_confirmation' in params.get('scope', []):
            self._json(405,{'nativeGoogleConfirmationVersion':1,'error':'Use the app purchase confirmation action.'});return
        if 'native_google_recovery' in params.get('scope', []):
            self._json(405,{'nativeGoogleRecoveryVersion':1,'error':'Use the app purchase refresh action.'})
            return
        if 'native_purchase_eligibility' in params.get('scope', []):
            self._serve_purchase_eligibility(params)
            return
        if "native_billing_cancellation" in params.get("scope", []):
            self._serve_cancellation_preview(params)
            return
        if "native_billing_invoice_pdf" in params.get("scope", []):
            self._serve_invoice_pdf(params)
            return
        if "native_billing_history" not in params.get("scope", []):
            self._json(200, {"ok": True, "route": "create-billing-portal"})
            return
        if (len(self.path) > 2048 or set(params) - {"scope", "nativeBillingHistoryVersion", "cursor"}
                or any(len(values) != 1 for values in params.values())
                or params.get("nativeBillingHistoryVersion") != ["1"]):
            self._json(400, {"nativeBillingHistoryVersion": 1, "error": "Choose a valid invoice history request."})
            return
        if not STRIPE_SECRET_KEY or not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
            self._json(503, {"nativeBillingHistoryVersion": 1, "error": "Paid invoice history is unavailable."})
            return
        try:
            user = self._verified_user(self.headers.get("authorization", ""))
            if not user:
                self._json(401, {"error": "Sign in before checking invoice history."})
                return
            request = {"action": "load_native_billing_history", "nativeBillingHistoryVersion": 1}
            if "cursor" in params:
                request["cursor"] = params["cursor"][0]
            self._respond_billing_history(user, request)
        except Exception:
            self._json(503, {"nativeBillingHistoryVersion": 1, "error": "Paid invoice history could not be checked. Try again."})

    def do_PUT(self):
        params=urllib.parse.parse_qs(urllib.parse.urlsplit(getattr(self,'path','')).query,keep_blank_values=True)
        if 'native_apple_queue_confirmation' in params.get('scope', []):
            self._json(405,{'nativeAppleQueueConfirmationVersion':1,'error':'Use the queued receipt confirmation action.'});return
        if 'native_apple_pending' in params.get('scope', []):
            self._json(405,{'nativeApplePendingVersion':1,'error':'Use the read-only existing purchase check.'});return
        if 'native_apple_confirmation' in params.get('scope', []):
            self._json(405,{'nativeAppleConfirmationVersion':1,'error':'Use the app purchase confirmation action.'});return
        if 'native_apple_purchase_start' in params.get('scope', []):
            self._json(405,{'nativeAppleStartVersion':1,'error':'Use the app subscription action.'});return
        if 'native_google_purchase_start' in params.get('scope', []):
            self._json(405,{'nativeGoogleStartVersion':1,'error':'Use the app subscription action.'});return
        try:
            length=int(self.headers.get("Content-Length","0"))
            if not 1<=length<=4096:
                raise native_billing_cancellation.CancellationError(400)
            request=json.loads(self.rfile.read(length))
            if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
                raise native_billing_cancellation.CancellationError()
            user=self._verified_user(self.headers.get("authorization",""))
            if not user:
                raise native_billing_cancellation.CancellationError(401)
            enabled=os.environ.get("ENABLE_NATIVE_BILLING_CANCELLATION","").strip().lower() in {"1","true","yes","on"}
            if enabled and not STRIPE_SECRET_KEY:
                raise native_billing_cancellation.CancellationError()
            status,result=native_billing_cancellation.confirm(user,request,self._billing_history_rows,
                self._billing_history_stripe_get,self._billing_subscription_update,STRIPE_SECRET_KEY,
                claim_review=self._billing_cancellation_claim,enabled=enabled)
            self._json(status,result)
        except native_billing_cancellation.CancellationError as exc:
            self._json(exc.status,{"nativeBillingCancellationWriteVersion":1,"error":str(exc)})
        except (ValueError,UnicodeError):
            self._json(400,{"nativeBillingCancellationWriteVersion":1,"error":"Choose a valid renewal request."})
        except Exception:
            self._json(503,{"nativeBillingCancellationWriteVersion":1,"error":"The cancellation request could not be confirmed. Check the latest renewal status before trying again."})

    def _serve_purchase_eligibility(self, params):
        if (len(self.path) > 1024 or set(params) != {'scope','nativePurchaseEligibilityVersion','store'}
                or any(len(values) != 1 for values in params.values())
                or params.get('scope') != ['native_purchase_eligibility']
                or params.get('nativePurchaseEligibilityVersion') not in (['1'],['2'])
                or params.get('nativePurchaseEligibilityVersion')==['2'] and params.get('store')!=['google']
                or params.get('store', [''])[0] not in native_purchase_eligibility.PRODUCT_ENV):
            self._json(400, {'nativePurchaseEligibilityVersion':1,'error':'Choose a valid app purchase eligibility request.'})
            return
        try:
            if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
                raise RuntimeError()
            user = self._verified_user(self.headers.get('authorization',''))
            if not user:
                self._json(401, {'nativePurchaseEligibilityVersion':1,'error':'Sign in before checking app subscription options.'})
                return
            result = native_purchase_eligibility.load(user, params['store'][0], self._effective_subscription,
                self._native_pending_checkout_rows,version=int(params['nativePurchaseEligibilityVersion'][0]))
            self._json(200, result)
        except Exception:
            self._json(503, {'nativePurchaseEligibilityVersion':1,'error':'App subscription options could not be checked. Try again.'})

    def _effective_subscription(self, owner):
        with httpx.Client(timeout=12, follow_redirects=False) as client:
            response = client.post(SUPABASE_URL + '/rest/v1/rpc/hof_effective_agent_subscription',
                                   json={'p_owner': owner}, headers=_service_headers())
        response.raise_for_status()
        return response.json()

    def _native_pending_checkout_rows(self, params):
        with httpx.Client(timeout=12, follow_redirects=False) as client:
            response = client.get(SUPABASE_URL + '/rest/v1/hof_subscription_checkout_intents',
                                  params=params, headers=_service_headers())
        response.raise_for_status()
        return response.json()

    def do_POST(self):
        request_path=getattr(self,'path','')
        params=urllib.parse.parse_qs(urllib.parse.urlsplit(request_path).query,keep_blank_values=True)
        if 'native_apple_queue_confirmation' in params.get('scope', []):
            if len(request_path)>1024 or params!={'scope':['native_apple_queue_confirmation']}:
                self._json(400,{'nativeAppleQueueConfirmationVersion':1,'error':'Choose a valid queued receipt to check.'});return
            from lib.apple_purchase_recovery_http import serve
            serve(self,queue_confirmation=True)
            return
        if 'native_apple_pending' in params.get('scope', []):
            self._json(405,{'nativeApplePendingVersion':1,'error':'Use the read-only existing purchase check.'});return
        if 'native_apple_confirmation' in params.get('scope',[]):
            if len(request_path)>1024 or params!={'scope':['native_apple_confirmation']}:
                self._json(400,{'nativeAppleConfirmationVersion':1,'error':'Choose a valid App Store purchase to confirm.'});return
            from lib.apple_purchase_recovery_http import serve
            serve(self,confirmation=True)
            return
        if 'native_apple_purchase_start' in params.get('scope',[]):
            if len(request_path)>1024 or params!={'scope':['native_apple_purchase_start']}:
                self._json(400,{'nativeAppleStartVersion':1,'error':'Choose a valid App Store plan and confirm before continuing.'});return
            from lib.native_purchase_start_http import serve
            serve(self,store='apple')
            return
        if 'native_google_purchase_start' in params.get('scope',[]):
            if len(request_path)>1024 or params!={'scope':['native_google_purchase_start']}:
                self._json(400,{'nativeGoogleStartVersion':1,'error':'Choose a valid Google Play plan and confirm before continuing.'});return
            from lib.native_purchase_start_http import serve
            serve(self,store='google')
            return
        if 'native_google_confirmation' in params.get('scope',[]):
            if len(request_path)>1024 or params!={'scope':['native_google_confirmation']}:
                self._json(400,{'nativeGoogleConfirmationVersion':1,'error':'Choose a valid Google Play purchase to confirm.'});return
            from lib.google_purchase_recovery_http import serve
            serve(self,confirmation=True)
            return
        if 'native_google_recovery' in params.get('scope',[]):
            if len(request_path)>1024 or params!={'scope':['native_google_recovery']}:
                self._json(400,{'nativeGoogleRecoveryVersion':1,'error':'Choose a valid saved purchase to refresh.'});return
            from lib.google_purchase_recovery_http import serve
            serve(self)
            return
        if 'native_apple_recovery' in params.get('scope',[]):
            if len(request_path)>1024 or params!={'scope':['native_apple_recovery']}:
                self._json(400,{'nativeAppleRecoveryVersion':1,'error':'Choose a valid saved purchase to refresh.'});return
            from lib.apple_purchase_recovery_http import serve
            serve(self)
            return
        try:
            if not STRIPE_SECRET_KEY:
                self._json(500, {"error": "Missing STRIPE_SECRET_KEY"})
                return
            if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
                self._json(500, {"error": "Billing portal is not configured."})
                return

            length = int(self.headers.get("Content-Length", 0))
            if length < 0 or length > 16000:
                self._json(413, {"error": "Billing request is too large."})
                return
            raw = self.rfile.read(length).decode("utf-8") if length else "{}"
            data = json.loads(raw or "{}")

            user = self._verified_user(self.headers.get("authorization", ""))
            if not user:
                self._json(401, {"error": "Sign in before opening billing."})
                return

            if isinstance(data, dict) and data.get("action") == "load_native_billing_history":
                self._respond_billing_history(user, data)
                return

            customer_id = self._customer_id_for_user(user["id"])
            if not customer_id:
                self._json(409, {"error": "This account does not have a Stripe billing profile yet."})
                return

            return_url = _safe_return_url(data.get("returnUrl") or data.get("return_url"))

            form = {
                "customer": customer_id,
                "return_url": return_url,
            }

            with httpx.Client(timeout=20.0) as client:
                resp = client.post(
                    "https://api.stripe.com/v1/billing_portal/sessions",
                    data=form,
                    headers={
                        "Authorization": f"Bearer {STRIPE_SECRET_KEY}",
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                )

            result = resp.json()
            if resp.status_code >= 400:
                self._json(resp.status_code, {"error": result.get("error", {}).get("message", "Stripe billing portal error"), "stripe": result})
                return

            self._json(200, {"url": result.get("url"), "id": result.get("id")})

        except Exception as e:
            self._json(500, {"error": str(e)})

    def _serve_cancellation_preview(self, params):
        try:
            if (len(self.path)>2048 or set(params)!={"scope","nativeBillingCancellationVersion"}
                    or any(len(values)!=1 for values in params.values())
                    or params["nativeBillingCancellationVersion"]!=["1"]):
                raise native_billing_cancellation.CancellationError(400)
            if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
                raise native_billing_cancellation.CancellationError()
            user=self._verified_user(self.headers.get("authorization",""))
            if not user:
                raise native_billing_cancellation.CancellationError(401)
            enabled=os.environ.get("ENABLE_NATIVE_BILLING_CANCELLATION","").strip().lower() in {"1","true","yes","on"}
            if enabled and not STRIPE_SECRET_KEY:
                raise native_billing_cancellation.CancellationError()
            result=native_billing_cancellation.preview(user,{"nativeBillingCancellationVersion":1},
                self._billing_history_rows,self._billing_history_stripe_get,STRIPE_SECRET_KEY,enabled=enabled,mutation_supported=True)
            self._json(200,result)
        except native_billing_cancellation.CancellationError as exc:
            self._json(exc.status,{"nativeBillingCancellationVersion":1,"error":str(exc)})
        except Exception:
            self._json(503,{"nativeBillingCancellationVersion":1,"error":"Renewal details could not be confirmed. Check the latest subscription before making changes."})

    def _serve_invoice_pdf(self, params):
        try:
            if (len(self.path)>2048 or set(params)!={"scope","nativeBillingPdfVersion","invoice_id","details_hash"}
                    or any(len(values)!=1 for values in params.values())
                    or params["nativeBillingPdfVersion"]!=["1"]):
                raise native_billing_history.BillingHistoryError(400)
            if not STRIPE_SECRET_KEY or not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
                raise native_billing_history.BillingHistoryError()
            user=self._verified_user(self.headers.get("authorization",""))
            if not user:
                raise native_billing_history.BillingHistoryError(401)
            result=billing_invoice_pdf.load_original(user,
                {"nativeBillingPdfVersion":1,"invoiceId":params["invoice_id"][0],"detailsHash":params["details_hash"][0]},
                self._billing_history_rows,self._billing_history_stripe_get)
        except native_billing_history.BillingHistoryError as exc:
            self._json(exc.status,{"nativeBillingPdfVersion":1,"error":"This invoice PDF could not be confirmed. Refresh invoice history and try again."})
            return
        except Exception:
            self._json(503,{"nativeBillingPdfVersion":1,"error":"This invoice PDF could not be confirmed. Refresh invoice history and try again."})
            return
        self.send_response(200)
        for key,value in {"Content-Type":"application/pdf","Content-Length":str(len(result["bytes"])),
                "Cache-Control":"private, no-store","Content-Disposition":'inline; filename="homeofferflow-invoice.pdf"',
                "X-Content-Type-Options":"nosniff","X-HOF-Billing-PDF-Version":"1",
                "X-HOF-Invoice-Id":result["invoiceId"],"X-HOF-Invoice-Details-Hash":result["detailsHash"],
                "X-HOF-PDF-SHA256":result["sha256"]}.items():
            self.send_header(key,value)
        self.end_headers()
        self.wfile.write(result["bytes"])

    def _respond_billing_history(self, user, request):
        try:
            result = native_billing_history.load_history(
                user, request, self._billing_history_rows, self._billing_history_stripe_get)
        except native_billing_history.BillingHistoryError as exc:
            self._json(exc.status, {"nativeBillingHistoryVersion": 1,
                "code": "billing_history_unavailable", "error": str(exc)})
            return
        except Exception:
            self._json(503, {"nativeBillingHistoryVersion": 1,
                "code": "billing_history_unavailable",
                "error": "Paid invoice history could not be checked. Try again."})
            return
        self._json(200, result)

    def _billing_history_rows(self, params):
        with httpx.Client(timeout=12, follow_redirects=False) as client:
            response = client.get(SUPABASE_URL + "/rest/v1/hof_subscriptions",
                                  params=params, headers=_service_headers())
        response.raise_for_status()
        return response.json()

    def _billing_cancellation_claim(self, owner, review_hash, identity_hash, request_id, expires_at):
        with httpx.Client(timeout=12,follow_redirects=False) as client:
            response=client.post(SUPABASE_URL+"/rest/v1/rpc/hof_claim_billing_cancellation_review",
                headers=_service_headers(),json={"p_owner":owner,"p_review_hash":review_hash,
                    "p_identity_hash":identity_hash,"p_request_id":request_id,"p_expires_at":expires_at})
        response.raise_for_status()
        return response.json() is True

    def _billing_subscription_update(self, subscription_id, parameters, idempotency_key):
        if (not isinstance(subscription_id,str) or not re.fullmatch(r'sub_[A-Za-z0-9]{1,160}',subscription_id)
                or parameters!={"cancel_at_period_end":"true"} or not isinstance(idempotency_key,str)
                or not re.fullmatch(r'hof\.cancel-renewal\.v1\.[a-f0-9]{64}',idempotency_key)):
            raise native_billing_cancellation.CancellationError(400)
        with httpx.Client(timeout=20,follow_redirects=False) as client:
            response=client.post("https://api.stripe.com/v1/subscriptions/"+subscription_id,data=parameters,
                headers={"Authorization":"Bearer "+STRIPE_SECRET_KEY,"Stripe-Version":"2026-11-18.endive",
                         "Idempotency-Key":idempotency_key})
        response.raise_for_status()
        return response.json()

    def _billing_history_stripe_get(self, path, params):
        with httpx.Client(timeout=12, follow_redirects=False) as client:
            response = client.get("https://api.stripe.com" + path, params=params,
                headers={"Authorization": "Bearer " + STRIPE_SECRET_KEY,
                         "Stripe-Version": "2026-11-18.endive"})
        response.raise_for_status()
        return response.json()

    def _verified_user(self, auth_header):
        if not auth_header or not auth_header.lower().startswith("bearer "):
            return None
        token = auth_header.split(" ", 1)[1].strip()
        if not token:
            return None
        with httpx.Client(timeout=12) as client:
            response = client.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={
                    "apikey": SUPABASE_SERVICE_ROLE_KEY,
                    "Authorization": f"Bearer {token}",
                },
            )
        if response.status_code != 200:
            return None
        payload = response.json()
        if not payload.get("id"):
            return None
        return {"id": str(payload["id"]), "email": str(payload.get("email") or "").strip().lower()}

    def _customer_id_for_user(self, user_id):
        with httpx.Client(timeout=12) as client:
            response = client.get(
                f"{SUPABASE_URL}/rest/v1/hof_subscriptions",
                params={
                    "user_id": f"eq.{user_id}",
                    "select": "stripe_customer_id",
                    "limit": "1",
                },
                headers=_service_headers(),
            )
        if response.status_code >= 300:
            raise RuntimeError("Could not load the billing profile.")
        rows = response.json()
        if not rows:
            return ""
        return str(rows[0].get("stripe_customer_id") or "").strip()
