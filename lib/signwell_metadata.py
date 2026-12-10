"""Encode provider metadata without changing the internal package contract.

SignWell accepts string-valued metadata. Internal structured values still bind
preview confirmations and delivery recovery. Large values travel as a digest;
the original structured data stays in the owner-scoped application record.
"""
from hashlib import sha256
import json


def provider_payload(payload):
    """Return a transport copy; leave PDFs, fields and caller data untouched."""
    if not isinstance(payload, dict):
        raise ValueError('The signing request is invalid.')
    if 'metadata' not in payload:
        return dict(payload)
    metadata = payload['metadata']
    if not isinstance(metadata, dict) or len(metadata) > 50:
        raise ValueError('The signing metadata is invalid.')
    encoded = {}
    for key, value in metadata.items():
        if not isinstance(key, str) or not key or len(key) > 40:
            raise ValueError('The signing metadata is invalid.')
        try:
            text = value if isinstance(value, str) else json.dumps(
                value, sort_keys=True, separators=(',', ':'), allow_nan=False)
        except (ValueError, TypeError, OverflowError):
            raise ValueError('The signing metadata is invalid.') from None
        encoded[key] = text if len(text) <= 500 else 'sha256:' + sha256(text.encode()).hexdigest()
    return {**payload, 'metadata': encoded}
