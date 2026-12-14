"""Bounded, literal owner-scoped history search; no SQL or customer text output."""
import re
import unicodedata


def search_filter(value):
    if not isinstance(value, str) or not 1 <= len(value) <= 200 or any(ord(c) < 32 for c in value):
        raise ValueError('Search by client name or form number, using up to 200 characters.')
    value = unicodedata.normalize('NFC', value.strip())
    # Letters and numbers only enter the PostgREST grammar. Split form codes so
    # TXR1507, TXR-1507 and TXR 1507 find the same form. Never pass raw operators.
    tokens = list(dict.fromkeys(re.findall(r'[^\W\d_]+|\d+', value, re.UNICODE)))
    if not tokens or len(tokens) > 8 or any(len(token) > 64 for token in tokens):
        raise ValueError('Use up to eight short name or form-number search terms.')
    fields = ['form_code'] + ['client_names->>' + str(i) for i in range(4)]
    expression = '(' + ','.join('or(' + ','.join(field + '.ilike.*' + token + '*' for field in fields) + ')' for token in tokens) + ')'
    return value, expression
