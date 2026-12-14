"""Identity of prepared answers plus the source/render versions shown in review."""
from lib.email_delivery import payload_fingerprint
from lib.packet_generation import packet_answers_hash


def packet_review_identity(offer):
    return payload_fingerprint({'answers': packet_answers_hash(offer),
        'sources': offer.get('_signing_source_hashes'),
        'renderers': offer.get('_signing_render_revisions')})
