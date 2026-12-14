"""Typed native amendment answers over the existing web parser/storage shape.

No rendering, source authorization, signing or database access lives here.
"""
from copy import deepcopy
from datetime import datetime

FIELDS = {
    'propertyAddress': 'property_address', 'buyerNames': 'buyer_names', 'sellerNames': 'seller_names',
    'changes': 'changes', 'priceCash': ('sales_price', 'cash'), 'priceFinancing': ('sales_price', 'financing'),
    'repairsText': 'repairs_text', 'closingDate': 'closing_date', 'sellerExpense': 'seller_expense',
    'settlementExpenses': 'settlement_expenses', 'lenderRepairSeller': ('lender_repairs', 'seller'),
    'lenderRepairBuyer': ('lender_repairs', 'buyer'), 'optionFee': ('option_extension', 'fee'),
    'optionExtensionDate': ('option_extension', 'date'), 'optionFeeCredited': ('option_extension', 'credited'),
    'buyerApprovalDate': 'buyer_approval_date', 'otherModifications': 'other_modifications',
    'amendmentReviewAcknowledgment': 'amendment_review_acknowledgment',
}
SECTIONS = {'sales_price', 'repairs', 'closing_date', 'seller_expense', 'settlement_expenses',
            'lender_repairs', 'option_extension', 'option_waiver', 'buyer_approval_date', 'other'}
CONDITIONAL = {'repairs_text': 'repairs', 'other_modifications': 'other', **{key: key for key in SECTIONS}}


def validate_types(answers):
    if not isinstance(answers, dict) or set(answers) != set(FIELDS):
        raise ValueError('Provide only the amendment answers.')
    for key, value in answers.items():
        if key in {'amendmentReviewAcknowledgment', 'optionFeeCredited'}:
            if type(value) is not bool:
                raise ValueError('Choose the amendment acknowledgement and credit choice explicitly.')
        elif key in {'buyerNames', 'sellerNames'}:
            if not isinstance(value, list) or not 1 <= len(value) <= 2 or any(not isinstance(item, str) for item in value):
                raise ValueError('Provide one or two names for each party.')
        elif key == 'changes':
            if not isinstance(value, list) or not 1 <= len(value) <= 10 or any(not isinstance(item, str) for item in value):
                raise ValueError('Choose the agreed amendment changes.')
        elif key == 'settlementExpenses':
            if not isinstance(value, dict) or set(value) != {'seller', 'buyer'}:
                raise ValueError('Provide only Seller and Buyer settlement entries.')
            for entry in value.values():
                if not isinstance(entry, dict) or set(entry) != {'type', 'value'} or any(not isinstance(item, str) for item in entry.values()):
                    raise ValueError('Provide only the settlement measure and value.')
        elif not isinstance(value, str):
            raise ValueError('Use text for amendment entries.')


def project(stored):
    """Hydrate printed terms, without inventing values for unselected sections."""
    changes = stored['changes']
    if (not isinstance(changes, list) or not changes or any(not isinstance(code, str) or code not in SECTIONS for code in changes)
            or len(set(changes)) != len(changes)):
        raise ValueError('The saved amendment changes are invalid.')
    answers = {}
    for name, path in FIELDS.items():
        root = path[0] if isinstance(path, tuple) else path
        section = CONDITIONAL.get(root)
        if section and section not in changes:
            value = False if name == 'optionFeeCredited' else {'seller': {'type': '', 'value': ''}, 'buyer': {'type': '', 'value': ''}} if name == 'settlementExpenses' else ''
        else:
            value = stored
            for key in path if isinstance(path, tuple) else (path,):
                value = value[key]
            if name in {'closingDate', 'optionExtensionDate', 'buyerApprovalDate'}:
                value = datetime.strptime(value, '%m/%d/%Y').strftime('%Y-%m-%d')
        answers[name] = deepcopy(value)
    validate_types(answers)
    return answers
