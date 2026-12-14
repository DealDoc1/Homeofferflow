# Apple public receipt trust roots

Downloaded directly from [Apple PKI](https://www.apple.com/certificateauthority/)
on December 10, 2026. These are public DER CA certificates, not private keys or
account credentials. Both self-signatures, CA constraints and issuer/subject
identity were verified with cryptography50.0.2 before inclusion. Runtime SHA256
pins live in apple_transaction_verification.ROOT_HASHES; changing roots requires
an explicit reviewed source change. No configurable root path or network root
download is accepted by the runtime.

| File / official source | Bytes | SHA256 |
| --- | ---: | --- |
| [AppleRootCA-G2.cer](https://www.apple.com/certificateauthority/AppleRootCA-G2.cer) | 1430 | c2b9b042dd57830e7d117dac55ac8ae19407d38e41d88f3215bc3a890444a050 |
| [AppleRootCA-G3.cer](https://www.apple.com/certificateauthority/AppleRootCA-G3.cer) | 583 | 63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179 |

Both expire in2039. The legacy Apple Inc. root is deliberately not included:
its self-signature validation returned Unsupported signature algorithm in the
tested runtime. It was not written or silently admitted without validation.
Receipts needing an unsupported chain fail closed; current Apple-signed hosted/
device receipt acceptance remains required before release. Never substitute the
fictional roots generated in tests; production pins reject those before OCSP.

Apple's official library verifies strict certificate chains, Apple certificate
extension OIDs, ES256 signatures and online revocation responses. Its bounded
15-minute chain cache is reused by the module's bounded verifier factory. The
library's current transaction payload checks bundle ID and environment, not an
appAppleId field (which is not part of that transaction payload). Production
appAppleId is required server configuration for the official verifier; no claim
that it independently binds an absent field. Current subscription status and
immutable account/transaction ownership remain separate prerequisites.
