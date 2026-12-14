"""Real official Apple SDK crypto/OCSP path with fictional in-memory certificates.

Only trust-root loading and OCSP HTTP responses are replaced. Production roots
reject every fixture. No real purchase, key, account, API or network operation.
"""
import base64
from dataclasses import FrozenInstanceError
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import time
import unittest
from unittest.mock import Mock, patch

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509 import ocsp
from cryptography.x509.oid import AuthorityInformationAccessOID, NameOID, ObjectIdentifier
import jwt
from appstoreserverlibrary import signed_data_verifier as sdk
from lib import apple_transaction_verification as apple

TOKEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
SETTINGS = {'NATIVE_APPLE_ENVIRONMENT': 'Sandbox',
            'NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID': 'fictional.agent.monthly',
            'NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID': 'fictional.agent.annual'}


class Chain:
    def __init__(self, *, leaf_oid=True, intermediate_oid=True, expired=False):
        self.now = datetime.now(timezone.utc)
        self.root_key, self.intermediate_key, self.leaf_key = [ec.generate_private_key(ec.SECP256R1()) for _ in range(3)]
        self.root = self.certificate('Fictional QA Root', self.root_key, self.root_key, None, ca=True)
        self.intermediate = self.certificate('Fictional QA Intermediate', self.intermediate_key, self.root_key, self.root,
                                             ca=True, oid='1.2.840.113635.100.6.2.1' if intermediate_oid else None)
        self.leaf = self.certificate('Fictional QA Receipt', self.leaf_key, self.intermediate_key, self.intermediate,
                                    ca=False, oid='1.2.840.113635.100.6.11.1' if leaf_oid else None, expired=expired)

    def certificate(self, name, key, issuer_key, issuer, *, ca, oid=None, expired=False):
        subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, name)])
        builder = (x509.CertificateBuilder().subject_name(subject).issuer_name(issuer.subject if issuer else subject)
                   .public_key(key.public_key()).serial_number(x509.random_serial_number())
                   .not_valid_before(self.now - timedelta(days=2))
                   .not_valid_after(self.now + timedelta(days=-1 if expired else 2))
                   .add_extension(x509.BasicConstraints(ca=ca, path_length=None), critical=True)
                   .add_extension(x509.KeyUsage(digital_signature=True, content_commitment=False, key_encipherment=False,
                                               data_encipherment=False, key_agreement=False, key_cert_sign=ca, crl_sign=ca,
                                               encipher_only=None, decipher_only=None), critical=True)
                   .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
                   .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(issuer_key.public_key()), critical=False))
        if issuer:
            builder = builder.add_extension(x509.AuthorityInformationAccess([
                x509.AccessDescription(AuthorityInformationAccessOID.OCSP, x509.UniformResourceIdentifier('https://fictional-ocsp.invalid/status'))]), critical=False)
        if oid:
            builder = builder.add_extension(x509.UnrecognizedExtension(ObjectIdentifier(oid), b'\x05\x00'), critical=False)
        return builder.sign(issuer_key, hashes.SHA256())

    def roots(self):
        return [self.root.public_bytes(serialization.Encoding.DER)]

    def payload(self, **changes):
        now = int(time.time() * 1000)
        return {'transactionId': '20000000000000001', 'originalTransactionId': '20000000000000000',
                'bundleId': apple.BUNDLE_ID, 'productId': SETTINGS['NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID'],
                'environment': 'Sandbox', 'type': 'Auto-Renewable Subscription',
                'quantity': 1, 'inAppOwnershipType': 'PURCHASED', 'appAccountToken': TOKEN,
                'purchaseDate': now - 10000, 'expiresDate': now + 3600000, 'signedDate': now, **changes}

    def sign(self, payload=None):
        certs = [base64.b64encode(cert.public_bytes(serialization.Encoding.DER)).decode()
                 for cert in (self.leaf, self.intermediate, self.root)]
        return jwt.encode(self.payload() if payload is None else payload, self.leaf_key, algorithm='ES256', headers={'x5c': certs})

    def response(self, url, *, headers, data, timeout, status=ocsp.OCSPCertStatus.GOOD, stale=False):
        assert url == 'https://fictional-ocsp.invalid/status' and timeout == 30
        request = ocsp.load_der_ocsp_request(data)
        cert, issuer, key = ((self.leaf, self.intermediate, self.intermediate_key)
                             if request.serial_number == self.leaf.serial_number else
                             (self.intermediate, self.root, self.root_key))
        builder = (ocsp.OCSPResponseBuilder().add_response(cert=cert, issuer=issuer, algorithm=hashes.SHA256(),
                    cert_status=status, this_update=self.now - timedelta(minutes=1),
                    next_update=self.now + timedelta(minutes=-5 if stale else 5),
                    revocation_time=self.now - timedelta(minutes=1) if status == ocsp.OCSPCertStatus.REVOKED else None,
                    revocation_reason=x509.ReasonFlags.key_compromise if status == ocsp.OCSPCertStatus.REVOKED else None)
                   .responder_id(ocsp.OCSPResponderEncoding.HASH, issuer))
        return Mock(status_code=200, content=builder.sign(key, hashes.SHA256()).public_bytes(serialization.Encoding.DER))


class AppleTransactionVerificationTests(unittest.TestCase):
    def setUp(self):
        self.chain = Chain()
        apple._verifier.cache_clear()
        self.addCleanup(apple._verifier.cache_clear)

    def verify(self, value=None, *, env=None, owner=TOKEN):
        return apple.verify_transaction(self.chain.sign() if value is None else value,
                                        expected_app_account_token=owner, env=SETTINGS if env is None else env)

    def trusted(self):
        return patch.object(apple, '_roots', side_effect=self.chain.roots)

    def test_real_sdk_chain_signature_ocsp_and_account_bound_evidence_without_access_grant(self):
        signed = self.chain.sign()
        with self.trusted(), patch.object(sdk.requests, 'post', side_effect=self.chain.response) as post:
            result = self.verify(signed)
            self.assertEqual(post.call_count, 2)
            self.assertEqual(result.transaction_id, '20000000000000001')
            self.assertEqual(result.app_account_token, TOKEN)
            self.assertEqual(result.billing, 'monthly')
            self.assertEqual(result.receipt_sha256, hashlib.sha256(signed.encode()).hexdigest())
            self.assertFalse(result.current_entitlement_verified)
            self.assertNotIn(TOKEN, repr(result))
            self.assertNotIn(result.transaction_id, repr(result))
            with self.assertRaises(FrozenInstanceError):
                result.billing = 'annual'
            # Official SDK cache reuses only verified chains, never payload checks.
            self.verify(self.chain.sign(self.chain.payload(productId=SETTINGS['NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID'])))
            self.assertEqual(post.call_count, 2)
            with self.assertRaises(apple.AppleReceiptError):
                self.verify(self.chain.sign(self.chain.payload(appAccountToken=OTHER)))

    def test_production_roots_reject_fictional_chain_before_any_ocsp_destination(self):
        with patch.object(sdk.requests, 'post') as post:
            with self.assertRaises(apple.AppleReceiptError):
                self.verify()
            post.assert_not_called()

    def test_trust_assets_are_exact_official_der_ca_roots_and_tampering_fails(self):
        roots = apple._roots()
        self.assertEqual(len(roots), 2)
        for value in roots:
            cert = x509.load_der_x509_certificate(value)
            cert.verify_directly_issued_by(cert)
            self.assertTrue(cert.extensions.get_extension_for_class(x509.BasicConstraints).value.ca)
            self.assertEqual(cert.subject, cert.issuer)
        with patch.object(Path, 'read_bytes', return_value=b'changed'):
            with self.assertRaises(apple.AppleReceiptError):
                apple._roots()

    def test_untrusted_config_missing_products_or_owner_never_reaches_sdk(self):
        configs = [{}, {**SETTINGS, 'NATIVE_APPLE_ENVIRONMENT': 'Xcode'},
                   {**SETTINGS, 'NATIVE_APPLE_ENVIRONMENT': 'LocalTesting'},
                   {**SETTINGS, 'NATIVE_APPLE_ENVIRONMENT': 'Production'},
                   {**SETTINGS, 'NATIVE_APPLE_APP_ID': True},
                   {**SETTINGS, 'NATIVE_APPLE_APP_ID': '-1'},
                   {**SETTINGS, 'NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID': ''}]
        with patch.object(apple, 'SignedDataVerifier') as factory:
            for env in configs:
                with self.subTest(env=list(env)), self.assertRaises(apple.AppleReceiptError):
                    self.verify(env=env)
            for owner in ('', None, '0' * 32, 'not-an-account'):
                with self.subTest(owner=owner), self.assertRaises(apple.AppleReceiptError):
                    self.verify(owner=owner)
            factory.assert_not_called()

    def test_production_requires_numeric_app_id_and_never_falls_back_to_sandbox(self):
        with self.trusted(), patch.object(sdk.requests, 'post', side_effect=self.chain.response):
            env = {**SETTINGS, 'NATIVE_APPLE_ENVIRONMENT': 'Production', 'NATIVE_APPLE_APP_ID': '1234567890'}
            with self.assertRaises(apple.AppleReceiptError):
                self.verify(env=env)  # A valid Sandbox JWS is never accepted as Production.
            result = self.verify(self.chain.sign(self.chain.payload(environment='Production')), env=env)
            self.assertEqual(result.environment, 'Production')
            self.assertFalse(result.current_entitlement_verified)

    def test_signed_wrong_app_product_owner_type_ids_dates_and_original_json_types_fail(self):
        invalid = [{'bundleId': 'other.app'}, {'productId': 'unknown'}, {'appAccountToken': OTHER},
                   {'appAccountToken': None}, {'type': 'Consumable'}, {'inAppOwnershipType': 'FAMILY_SHARED'},
                   {'transactionId': 20000000000000001}, {'originalTransactionId': ''},
                   {'quantity': True}, {'quantity': '1'}, {'quantity': 2},
                   {'purchaseDate': '1000'}, {'purchaseDate': True}, {'signedDate': int(time.time() * 1000) + 600000},
                   {'expiresDate': 1}, {'expiresDate': None}, {'isUpgraded': 'false'},
                   {'revocationDate': 1}, {'revocationDate': True}]
        with self.trusted(), patch.object(sdk.requests, 'post', side_effect=self.chain.response):
            for change in invalid:
                with self.subTest(field=list(change)), self.assertRaises(apple.AppleReceiptError) as error:
                    self.verify(self.chain.sign(self.chain.payload(**change)))
                self.assertEqual(str(error.exception), 'Apple purchase could not be verified. No access was changed.')
                self.assertIsNone(error.exception.__cause__)

    def test_historical_expired_revoked_and_upgraded_receipts_remain_identity_only_for_restore(self):
        now = int(time.time() * 1000)
        with self.trusted(), patch.object(sdk.requests, 'post', side_effect=self.chain.response):
            for extra in ({}, {'revocationDate': now - 1000}, {'isUpgraded': True}):
                result = self.verify(self.chain.sign(self.chain.payload(purchaseDate=now - 86400000,
                                                                       expiresDate=now - 3600000, **extra)))
                self.assertFalse(result.current_entitlement_verified)
                self.assertLess(result.expires_ms, now)

    def test_invalid_signature_unsigned_oversize_and_malformed_receipts_do_not_pass(self):
        signed = self.chain.sign()
        parts = signed.split('.')
        changed = json.loads(base64.urlsafe_b64decode(parts[1] + '=' * (-len(parts[1]) % 4)))
        changed['productId'] = SETTINGS['NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID']
        parts[1] = base64.urlsafe_b64encode(json.dumps(changed).encode()).decode().rstrip('=')
        values = ['.'.join(parts), jwt.encode(self.chain.payload(), key=None, algorithm='none'),
                  'a' * (apple.MAX_JWS_BYTES + 1), 'not.jws', None, b'private-fixture']
        with self.trusted(), patch.object(sdk.requests, 'post', side_effect=self.chain.response):
            for value in values:
                with self.subTest(kind=type(value).__name__), self.assertRaises(apple.AppleReceiptError):
                    self.verify(value if value is not None else '')

    def test_real_ocsp_revoked_unknown_stale_outage_or_forged_body_never_passes(self):
        replies = [lambda *a, **kw: self.chain.response(*a, **kw, status=ocsp.OCSPCertStatus.REVOKED),
                   lambda *a, **kw: self.chain.response(*a, **kw, status=ocsp.OCSPCertStatus.UNKNOWN),
                   lambda *a, **kw: self.chain.response(*a, **kw, stale=True),
                   lambda *a, **kw: Mock(status_code=503),
                   lambda *a, **kw: Mock(status_code=200, content=b'forged'),
                   lambda *a, **kw: (_ for _ in ()).throw(sdk.requests.exceptions.Timeout('private-provider-detail'))]
        with self.trusted():
            for reply in replies:
                apple._verifier.cache_clear()
                with patch.object(sdk.requests, 'post', side_effect=reply), self.assertRaises(apple.AppleReceiptError) as error:
                    self.verify()
                self.assertNotIn('private-provider-detail', str(error.exception))

    def test_leaf_ocsp_revocation_and_forged_ocsp_signature_fail_after_valid_intermediate(self):
        for forged in (False, True):
            apple._verifier.cache_clear()
            count = []
            def reply(*args, **kwargs):
                count.append(1)
                if len(count) == 1:
                    return self.chain.response(*args, **kwargs)
                if not forged:
                    return self.chain.response(*args, **kwargs, status=ocsp.OCSPCertStatus.REVOKED)
                response = self.chain.response(*args, **kwargs)
                # Change the real DER signature while preserving response structure.
                response.content = response.content[:-1] + bytes([response.content[-1] ^ 1])
                return response
            with self.trusted(), patch.object(sdk.requests, 'post', side_effect=reply), self.assertRaises(apple.AppleReceiptError):
                self.verify()
            self.assertEqual(len(count), 2)

    def test_duplicate_signed_json_keys_cannot_hide_coerced_or_conflicting_terms(self):
        payload = self.chain.payload()
        encoded = json.dumps(payload)
        encoded = encoded[:-1] + ',"quantity":1}'
        signed = jwt.api_jws.encode(encoded.encode(), self.chain.leaf_key, algorithm='ES256',
                                    headers=jwt.get_unverified_header(self.chain.sign()))
        with self.trusted(), patch.object(sdk.requests, 'post', side_effect=self.chain.response), self.assertRaises(apple.AppleReceiptError):
            self.verify(signed)

    def test_factory_always_enables_online_checks_and_uses_fixed_app_and_pinned_roots(self):
        for environment, apple_id in (('Sandbox', None), ('Production', 1234567890)):
            with patch.object(apple, 'SignedDataVerifier') as factory:
                apple._verifier(environment, apple_id)
                arguments = factory.call_args.args
                self.assertEqual(arguments[0], apple._roots())
                self.assertIs(arguments[1], True)
                self.assertEqual(arguments[2].value, environment)
                self.assertEqual(arguments[3:], (apple.BUNDLE_ID, apple_id))

    def test_missing_apple_extensions_or_expired_leaf_fail_before_ocsp(self):
        for options in ({'leaf_oid': False}, {'intermediate_oid': False}, {'expired': True}):
            self.chain = Chain(**options)
            apple._verifier.cache_clear()
            with self.trusted(), patch.object(sdk.requests, 'post') as post, self.assertRaises(apple.AppleReceiptError):
                self.verify()
            post.assert_not_called()


if __name__ == '__main__':
    unittest.main()
