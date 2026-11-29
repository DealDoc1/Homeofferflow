import ast
import importlib.util
import hashlib
import hmac
import io
import json
import time
import os
from pathlib import Path
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
WEBHOOK_PATH = ROOT / "api" / "stripe-webhook" / "index.py"


def read_test_secret(environment):
    source = ast.parse(WEBHOOK_PATH.read_text(encoding="utf-8"))
    assignment = next(
        node for node in source.body
        if isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == "STRIPE_TEST_WEBHOOK_SECRET"
                for target in node.targets)
    )
    expression = compile(ast.Expression(assignment.value), str(WEBHOOK_PATH), "eval")

    class Environment:
        environ = environment

    return eval(expression, {"os": Environment})


class StripeTestWebhookConfigurationTests(unittest.TestCase):
    def test_explicit_test_secret_takes_precedence_over_legacy_alias(self):
        with patch.dict(os.environ, {
            "STRIPE_TEST_WEBHOOK_SECRET": "explicit-test-secret",
            "STRIPE_WEBHOOK_SECRET": "legacy-test-secret",
        }):
            value = read_test_secret(os.environ)

        self.assertEqual(value, "explicit-test-secret")

    def test_legacy_test_secret_remains_a_compatibility_fallback(self):
        with patch.dict(os.environ, {
            "STRIPE_TEST_WEBHOOK_SECRET": "",
            "STRIPE_WEBHOOK_SECRET": "legacy-test-secret",
        }):
            value = read_test_secret(os.environ)

        self.assertEqual(value, "legacy-test-secret")

    def test_real_handler_uses_configured_secret_without_any_live_mutation(self):
        for legacy_only in (False, True):
            environment = {
                "VERCEL_ENV": "production",
                "STRIPE_SUBSCRIPTION_WEBHOOK_SECRET": "fixture-live-secret",
                "STRIPE_TEST_WEBHOOK_SECRET": "" if legacy_only else "fixture-dedicated-secret",
                "STRIPE_WEBHOOK_SECRET": "fixture-legacy-secret",
                # Even an accidentally enabled flag cannot permit production QA writes.
                "STRIPE_WEBHOOK_ALLOW_TEST_EVENTS": "true",
            }
            selected = "fixture-legacy-secret" if legacy_only else "fixture-dedicated-secret"
            with patch.dict(os.environ, environment, clear=True):
                spec = importlib.util.spec_from_file_location("configured_stripe_webhook", WEBHOOK_PATH)
                module = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(module)
                for live, key, expected in ((False, selected, 200), (True, selected, 400),
                                             (False, "fixture-invalid-secret", 400)):
                    with self.subTest(legacy_only=legacy_only, live=live, expected=expected):
                        raw = json.dumps({"id": "evt_fictional_config", "livemode": live,
                                          "type": "invoice.paid", "data": {"object": {}}}).encode()
                        stamp = str(int(time.time()))
                        signature = hmac.new(key.encode(), stamp.encode()+b"."+raw, hashlib.sha256).hexdigest()
                        request = module.handler.__new__(module.handler)
                        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": f"t={stamp},v1={signature}"}
                        request.rfile = io.BytesIO(raw)
                        request._claim_webhook_event = lambda *_: self.fail("Must not write the ledger")
                        request._handle_invoice_status = lambda *_: self.fail("Must not update billing")
                        result = {}
                        request._send_json = lambda code, body: result.update(code=code, body=body)
                        with patch("builtins.print"):
                            request.do_POST()
                        self.assertEqual(result["code"], expected)
                        if expected == 200:
                            self.assertEqual(result["body"], {"received": True, "ignored": True})


if __name__ == "__main__":
    unittest.main()
