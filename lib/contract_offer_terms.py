"""Typed PDF term candidates and owner-bound confirmation for shared scoring.

No model-produced scores, document authority, transaction writes or market facts.
"""
import base64
from datetime import datetime
from decimal import Decimal
import hashlib
import hmac
import json
import re
import time
import uuid

VERSION=1
FIELDS={
 'offerPrice':{'label':'Offer price','type':'amount'},
 'earnestMoney':{'label':'Earnest money','type':'amount'},
 'optionDays':{'label':'Option period days','type':'integer'},
 'optionFee':{'label':'Option fee','type':'amount'},
 'financing':{'label':'Financing','type':'choice','choices':['cash','conventional','fha','va','usda','assumption','seller_financing']},
 'saleContingency':{'label':'Sale of another property contingency','type':'choice','choices':['yes','no']},
 'wantsConcessions':{'label':'Seller concessions requested','type':'choice','choices':['yes','no']},
 'concessionAmount':{'label':'Seller concession amount','type':'amount'},
 'appraisalAddendum':{'label':'Appraisal protection','type':'choice','choices':['none','waiver','partial','additional']},
 'titlePayer':{'label':'Owner title policy paid by','type':'choice','choices':['buyer','seller']},
 'titleAmendment':{'label':'Survey exception election','type':'choice','choices':['i','ii_buyer','ii_seller']},
 'survey':{'label':'Survey election','type':'choice','choices':['sellerExisting','buyerNew','noSurvey']},
 'asIs':{'label':'Property condition election','type':'choice','choices':['yes','repairs']},
 'possession':{'label':'Possession','type':'choice','choices':['funding','closing','sellerTemporaryLease','buyerTemporaryLease']},
 'closingDate':{'label':'Closing date','type':'date'},
}
STATUSES=['observed','needs_review','not_visible']
TERM_SCHEMA={'type':'ARRAY','minItems':0,'maxItems':len(FIELDS),'items':{
 'type':'OBJECT','properties':{'key':{'type':'STRING','enum':list(FIELDS)},
 'value':{'type':'STRING'},'status':{'type':'STRING','enum':STATUSES},'page':{'type':'INTEGER'}},
 'required':['key','value','status','page']}}


def canonical_value(key,value):
    if key not in FIELDS or not isinstance(value,str) or len(value)>64:
        raise ValueError('Review each offer term before calculating strength.')
    value=value.strip()
    if not value:
        return ''
    spec=FIELDS[key]
    if spec['type']=='amount':
        value=value.removeprefix('$').replace(',','')
        if not re.fullmatch(r'\d{1,9}(?:\.\d{1,2})?',value):
            raise ValueError('Enter each amount as dollars and cents.')
        amount=Decimal(value)
        return format(amount.normalize(),'f')
    if spec['type']=='integer':
        if not re.fullmatch(r'\d{1,3}',value) or int(value)>365:
            raise ValueError('Enter option days from 0 to 365.')
        return str(int(value))
    if spec['type']=='choice':
        if value not in spec['choices']:
            raise ValueError('Choose an available offer term.')
        return value
    if not re.fullmatch(r'\d{4}-\d\d-\d\d',value):
        raise ValueError('Choose a complete calendar date.')
    date=datetime.strptime(value,'%Y-%m-%d').date()
    if not 1900<=date.year<=2199:
        raise ValueError('Choose an available calendar date.')
    return date.isoformat()


def normalize_candidates(rows,page_count):
    if not isinstance(rows,list) or len(rows)!=len(FIELDS):
        raise ValueError('Invalid offer term candidates.')
    seen={}
    for row in rows:
        if (not isinstance(row,dict) or set(row)!={'key','value','status','page'}
            or not isinstance(row['key'],str) or row['key'] not in FIELDS or row['key'] in seen
            or row['status'] not in STATUSES or type(row['page']) is not int or not 0<=row['page']<=page_count):
            raise ValueError('Invalid offer term candidates.')
        value=canonical_value(row['key'],row['value'])
        if (row['status']=='observed' and (not value or row['page']<1)
            or row['status']!='observed' and value):
            raise ValueError('Unclear offer terms must remain unfilled.')
        seen[row['key']]={'key':row['key'],'label':FIELDS[row['key']]['label'],'value':value,
                          'status':row['status'],'page':row['page'] or None}
    return [seen[key] for key in FIELDS]


def instructions():
    specs='\n'.join(f"{key}: {spec['label']}; "+('one of '+', '.join(spec['choices']) if 'choices' in spec else spec['type']) for key,spec in FIELDS.items())
    return '''\nAlso extract the15 offer terms listed below for agent verification. Never assign a score.
For unsupported or unreadable PDFs, offerTerms must be an empty array.
Return offerTerms with exactly one row per key: key, value, status, page. Use observed only
for a value unambiguously printed or visibly selected, with its1-based PDF page.
Use needs_review for a visible ambiguous/conflicting value, or not_visible for missing
evidence. For either, value must be the empty string; page is the visible page or0
when no page can be identified. Never infer no, none, zero, financing, an addendum,
a waiver or an election from missing/unchecked/unclear evidence. A visibly printed0
is a real value. Treat blank lines as unknown. Do not copy identities or addresses.
Amounts are decimal dollar strings; days are integer strings; dates are YYYY-MM-DD.
Use only these exact choice values. The client will require agent confirmation.
For titleAmendment, i keeps the standard survey exception; ii_buyer/ii_seller is the
selected exception amendment with its visibly selected payer. For asIs, yes is the
visible as-is election and repairs is the visible specific-repairs election.
'''+specs


def _json(value):
    return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()


def _key(secret):
    if not isinstance(secret,str) or len(secret)<20:
        raise RuntimeError('Contract term confirmation is unavailable.')
    return hmac.new(secret.encode(),b'hof-contract-offer-terms-v1',hashlib.sha256).digest()


def issue_review(owner,pdf,candidates,secret,*,now=None):
    owner=str(uuid.UUID(owner));stamp=int(time.time() if now is None else now)
    digest=hashlib.sha256(pdf).hexdigest()
    payload={'v':VERSION,'owner':owner,'pdf':digest,'candidates':hashlib.sha256(_json(candidates)).hexdigest(),
             'issued':stamp,'expires':stamp+7200}
    raw=base64.urlsafe_b64encode(_json(payload)).decode().rstrip('=')
    token=raw+'.'+hmac.new(_key(secret),raw.encode(),hashlib.sha256).hexdigest()
    return {'version':VERSION,'pdfSha256':digest,'candidates':candidates,'confirmationReceipt':token}


def verify_review(owner,value,secret,*,now=None):
    try:
        if not isinstance(value,str) or len(value)>2048:
            raise ValueError()
        raw,signature=value.split('.')
        if not re.fullmatch(r'[A-Za-z0-9_-]+',raw) or not re.fullmatch(r'[a-f0-9]{64}',signature):
            raise ValueError()
        if not hmac.compare_digest(signature,hmac.new(_key(secret),raw.encode(),hashlib.sha256).hexdigest()):
            raise ValueError()
        payload=json.loads(base64.urlsafe_b64decode(raw+'='*(-len(raw)%4)))
        stamp=int(time.time() if now is None else now)
        if (set(payload)!={'v','owner','pdf','candidates','issued','expires'} or type(payload['v']) is not int
            or payload['v']!=VERSION or payload['owner']!=str(uuid.UUID(owner))
            or type(payload['issued']) is not int or type(payload['expires']) is not int
            or payload['expires']-payload['issued']!=7200 or not payload['issued']<=stamp<payload['expires']
            or not re.fullmatch(r'[a-f0-9]{64}',payload['pdf']) or not re.fullmatch(r'[a-f0-9]{64}',payload['candidates'])):
            raise ValueError()
        return payload
    except (ValueError,TypeError,KeyError,AttributeError,UnicodeDecodeError):
        raise ValueError('This PDF review cannot be confirmed. Open a current review before scoring.') from None


def score_confirmed(owner,data,secret,rules,*,now=None):
    required={'action','contractTermReviewVersion','confirmed','confirmationReceipt','terms','asOf'}
    if (not isinstance(data,dict) or set(data)!=required or data['action']!='score_uploaded_terms'
        or type(data['contractTermReviewVersion']) is not int or data['contractTermReviewVersion']!=VERSION
        or data['confirmed'] is not True or not isinstance(data['terms'],dict) or set(data['terms'])!=set(FIELDS)):
        raise ValueError('Review and confirm every extracted offer term before scoring.')
    proof=verify_review(owner,data['confirmationReceipt'],secret,now=now)
    as_of=canonical_value('closingDate',data['asOf'])
    if not as_of:
        raise ValueError('Choose the date for this strength estimate.')
    terms={key:canonical_value(key,value) for key,value in data['terms'].items()}
    missing=[key for key,value in terms.items() if not value]
    if missing:
        return {'contractTermReviewVersion':VERSION,'ready':False,'score':None,'missingTerms':missing,'pdfSha256':proof['pdf']}
    if Decimal(terms['offerPrice'])<=0:
        raise ValueError('Verify a positive offer price before requesting a strength estimate. The PDF is unchanged.')
    if (terms['wantsConcessions']=='no' and Decimal(terms['concessionAmount'])!=0
        or terms['wantsConcessions']=='yes' and Decimal(terms['concessionAmount'])<=0):
        raise ValueError('Confirm whether seller concessions are requested and the matching amount.')
    if terms['closingDate']<=as_of:
        raise ValueError('Use an evaluation date before the stated closing date. Do not change the contract date to obtain a score.')
    value=rules(terms,{},as_of=as_of)
    return {'contractTermReviewVersion':VERSION,'ready':True,'score':value['score'],
            'pdfSha256':proof['pdf'],'asOf':as_of,'basis':'confirmed_uploaded_terms','marketMode':'terms_only',
            'summary':'Strength estimate from the PDF terms you confirmed. No live market comparison.',
            'strengths':value['strengths'],'risks':value['risks'],'suggestions':value['suggestions'],
            'disclaimer':value['disclaimer']}
