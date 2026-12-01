"""Prepare only uncovered consumer-notice cases, offline; never send or sign.

Original production recipient roles are retained. This is a review artifact,
not a provider request; any future invitation requires its own reserved recipe.
"""
import argparse
import hashlib
import json
from pathlib import Path

from lib import consumer_notice_signing_qa as recipe
from scripts.qa.purchase_signing_check import (
    CANONICAL_LAYOUT_FINGERPRINT_REVISION, canonical_layout_fingerprint,
)

SOURCE_SHA256 = recipe.SOURCE_SHA256
QA_REVISION = 'txr1506-missing-broker-unicode-2026-11-30-v1'
cases = recipe.cases


def build_packet(source):
    packet, fields, coverage = recipe.build_review_packet(source)
    manifest = {'qa_revision': QA_REVISION, 'source_sha256': SOURCE_SHA256,
                'packet_sha256': hashlib.sha256(packet).hexdigest(),
                'fields_sha256': hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest(),
                'layout_fingerprint_revision': CANONICAL_LAYOUT_FINGERPRINT_REVISION,
                'layout_sha256': canonical_layout_fingerprint(packet, fields, coverage),
                'cases': coverage, 'fields': fields, 'nothing_sent': True,
                'completed_provider_review': False, 'recipient_roles_remapped': False}
    return packet, manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, type=Path)
    parser.add_argument('--output-dir', required=True, type=Path)
    args = parser.parse_args()
    packet, manifest = build_packet(args.source.read_bytes())
    # Refuse reuse so a later run cannot erase annotations or prior QA evidence.
    args.output_dir.mkdir(mode=0o700, parents=True, exist_ok=False)
    for name, data in [('unsigned.pdf', packet), ('manifest.json',
                       (json.dumps(manifest, indent=2, ensure_ascii=False) + '\n').encode())]:
        path = args.output_dir / name
        with path.open('xb') as output:
            output.write(data)
        path.chmod(0o600)
    print(json.dumps({key: value for key, value in manifest.items()
                      if key not in {'cases', 'fields'}}))


if __name__ == '__main__':
    main()
