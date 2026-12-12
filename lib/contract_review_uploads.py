"""Owned, bounded private PDF staging. Never accept a client download URL.

Signed Storage uploads last two hours. Retain the object/metadata until those
capabilities expire: deleting early would permit late uploads to recreate an
untracked object. Daily cleanup and preparation-time cleanup use the Storage API,
verify absence, then release capacity. Model dispatch is claimed at most once.
"""
from datetime import datetime, timezone, timedelta
import hashlib
import re
import uuid
from urllib.parse import urlsplit, parse_qs

import httpx

VERSION = 1
BUCKET = 'contract-review-uploads'
MAX_BYTES = 20 * 1024 * 1024
MAX_JSON_BYTES = 12_000
TABLE = 'hof_contract_review_uploads'
ACTIONS = {'prepare_upload', 'review_upload', 'discard_upload'}


class UploadError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def identifier(value):
    try:
        result = uuid.UUID(value)
        if not result.int:
            raise ValueError()
        return str(result)
    except (ValueError, TypeError, AttributeError):
        raise UploadError(400, 'Choose a valid saved contract upload.') from None


def validate_prepare(data):
    if (not isinstance(data,dict) or set(data)!={'contractUploadVersion','action','byteSize','sha256'}
        or type(data['contractUploadVersion']) is not int or data['contractUploadVersion']!=VERSION
        or data['action']!='prepare_upload' or type(data['byteSize']) is not int or not 5<=data['byteSize']<=MAX_BYTES
        or not isinstance(data['sha256'],str) or not re.fullmatch(r'[0-9a-f]{64}',data['sha256'])):
        raise UploadError(400,'Choose a PDF up to 20 MB and confirm its upload details.')


class ContractReviewUploads:
    def __init__(self, base_url, service_headers, *, now=None):
        self.base_url = base_url.rstrip('/')
        self.headers = service_headers
        self.now = now or (lambda: datetime.now(timezone.utc))

    def request(self, method, path, **kwargs):
        response = httpx.request(method, self.base_url + path, headers=self.headers, timeout=12.0, follow_redirects=False, **kwargs)
        response.raise_for_status()
        return response

    def row(self, value, owner=None, upload_id=None):
        if not isinstance(value, dict):
            raise RuntimeError('Contract upload metadata unavailable.')
        try:
            item = {key: value[key] for key in ('id','owner_id','byte_size','sha256','status','created_at','cleanup_after')}
            if (identifier(item['id']) != item['id'] or identifier(item['owner_id']) != item['owner_id']
                or owner is not None and item['owner_id'] != owner or upload_id is not None and item['id'] != upload_id
                or type(item['byte_size']) is not int or not 5 <= item['byte_size'] <= MAX_BYTES
                or not isinstance(item['sha256'],str) or not re.fullmatch(r'[0-9a-f]{64}',item['sha256'])
                or item['status'] not in {'pending','processing','completed','failed','cancelled'}):
                raise ValueError()
            for key in ('created_at','cleanup_after'):
                stamp = datetime.fromisoformat(item[key].replace('Z','+00:00'))
                if stamp.tzinfo is None:
                    raise ValueError()
            created = datetime.fromisoformat(item['created_at'].replace('Z','+00:00'))
            cleanup = datetime.fromisoformat(item['cleanup_after'].replace('Z','+00:00'))
            if not 7500 <= (cleanup-created).total_seconds() <= 7800 or created > self.now() + timedelta(seconds=5):
                raise ValueError()
            return item
        except (KeyError, ValueError, TypeError, AttributeError, UploadError):
            raise RuntimeError('Contract upload metadata unavailable.') from None

    @staticmethod
    def path(row):
        return f"{row['owner_id']}/{row['id']}.pdf"

    def load(self, owner, upload_id):
        owner, upload_id = identifier(owner), identifier(upload_id)
        rows = self.request('GET','/rest/v1/'+TABLE,params={'owner_id':'eq.'+owner,'id':'eq.'+upload_id,'select':'*','limit':2}).json()
        if not isinstance(rows,list) or len(rows)!=1:
            raise UploadError(404,'This contract upload is unavailable. Choose the PDF again.')
        return self.row(rows[0],owner,upload_id)

    def cleanup(self):
        # Ten reserved slots bounds each cleanup run. Failure retains records and
        # blocks further capacity rather than silently accumulating stored files.
        rows = self.request('GET','/rest/v1/'+TABLE,params={'cleanup_after':'lte.'+self.now().isoformat(),'order':'cleanup_after.asc','select':'*','limit':10}).json()
        if not isinstance(rows,list) or len(rows)>10:
            raise RuntimeError('Contract cleanup unavailable.')
        if rows:
            bucket=self.request('GET','/storage/v1/bucket/'+BUCKET).json()
            if (not isinstance(bucket,dict) or bucket.get('id')!=BUCKET
                or bucket.get('versioning_status') != 'DISABLED'):
                raise RuntimeError('Versioned contract uploads require cleanup verification.')
        removed=0
        for value in rows:
            row=self.row(value)
            if datetime.fromisoformat(row['cleanup_after'].replace('Z','+00:00'))>self.now():
                raise RuntimeError('Contract cleanup deadline changed.')
            path=self.path(row)
            self.request('DELETE','/storage/v1/object/'+BUCKET,json={'prefixes':[path]})
            entries=self.request('POST','/storage/v1/object/list/'+BUCKET,json={'prefix':row['owner_id'],'search':row['id']+'.pdf','limit':2,'offset':0}).json()
            if not isinstance(entries,list) or entries:
                raise RuntimeError('Contract cleanup could not confirm file removal.')
            self.request('DELETE','/rest/v1/'+TABLE,params={'id':'eq.'+row['id'],'owner_id':'eq.'+row['owner_id'],'cleanup_after':'lte.'+self.now().isoformat()})
            remaining=self.request('GET','/rest/v1/'+TABLE,params={'id':'eq.'+row['id'],'select':'id','limit':1}).json()
            if remaining!=[]:
                raise RuntimeError('Contract cleanup could not confirm metadata removal.')
            removed+=1
        return removed

    def prepare(self, owner, data):
        owner=identifier(owner)
        validate_prepare(data)
        self.cleanup()
        bucket=self.request('GET','/storage/v1/bucket/'+BUCKET).json()
        if (not isinstance(bucket,dict) or bucket.get('id')!=BUCKET or bucket.get('public') is not False
            or type(bucket.get('file_size_limit')) is not int or bucket['file_size_limit']!=MAX_BYTES
            or bucket.get('allowed_mime_types')!=['application/pdf']
            or bucket.get('versioning_status') != 'DISABLED'):
            raise RuntimeError('Private contract upload storage unavailable.')
        upload_id=str(uuid.uuid4())
        rows=self.request('POST','/rest/v1/rpc/hof_reserve_contract_review_upload',json={'p_id':upload_id,'p_owner':owner,'p_bytes':data['byteSize'],'p_sha256':data['sha256']}).json()
        if rows==[]:
            raise UploadError(429,'Temporary upload capacity is full. Try again after cleanup.')
        if not isinstance(rows,list) or len(rows)!=1:
            raise RuntimeError('Contract upload reservation unavailable.')
        row=self.row(rows[0],owner,upload_id)
        if row['status']!='pending' or row['byte_size']!=data['byteSize'] or row['sha256']!=data['sha256']:
            raise RuntimeError('Contract upload reservation unavailable.')
        created=datetime.fromisoformat(row['created_at'].replace('Z','+00:00'))
        if (self.now()-created).total_seconds()>60:
            raise RuntimeError('Contract upload reservation expired.')
        signed=self.request('POST','/storage/v1/object/upload/sign/'+BUCKET+'/'+self.path(row),json={}).json()
        token=signed.get('token') if isinstance(signed,dict) else None
        if isinstance(signed,dict) and 'url' in signed:
            url=urlsplit(signed['url'])
            query=parse_qs(url.query,strict_parsing=True)
            if (url.scheme or url.netloc or url.fragment
                or url.path!='/object/upload/sign/'+BUCKET+'/'+self.path(row)
                or set(query)!={'token'} or len(query['token'])!=1
                or token is not None and token!=query['token'][0]):
                raise RuntimeError('Contract upload capability unavailable.')
            token=query['token'][0]
        if not isinstance(token,str) or not 1<=len(token)<=8192:
            raise RuntimeError('Contract upload capability unavailable.')
        return {'contractUploadVersion':VERSION,'uploadId':upload_id,'maxPdfBytes':MAX_BYTES,
                'upload':{'bucket':BUCKET,'path':self.path(row),'token':token}}

    def transition(self,row,status):
        # Conditional PATCH is the durable at-most-once model dispatch claim.
        response=httpx.patch(self.base_url+'/rest/v1/'+TABLE,headers={**self.headers,'Prefer':'return=representation'},
            params={'id':'eq.'+row['id'],'owner_id':'eq.'+row['owner_id'],'status':'eq.'+row['status']},
            json={'status':status},timeout=12.0,follow_redirects=False)
        response.raise_for_status();rows=response.json()
        if not isinstance(rows,list) or len(rows)!=1:
            raise UploadError(409,'This review was already started or closed. No automatic retry was sent.')
        result=self.row(rows[0],row['owner_id'],row['id'])
        if result!={**row,'status':status}:
            raise RuntimeError('Contract review state unavailable.')
        return result

    def download(self,row):
        expected=row['byte_size'];body=bytearray()
        try:
            with httpx.stream('GET',self.base_url+'/storage/v1/object/'+BUCKET+'/'+self.path(row),headers=self.headers,timeout=25.0,follow_redirects=False) as response:
                response.raise_for_status()
                length=response.headers.get('Content-Length')
                if (response.headers.get('Content-Type','').split(';')[0].strip().lower()!='application/pdf'
                    or length is not None and (not re.fullmatch(r'[0-9]+',length) or int(length)!=expected)):
                    raise UploadError(400,'The uploaded PDF could not be verified. Choose it again.')
                for chunk in response.iter_bytes(chunk_size=64*1024):
                    if len(body)+len(chunk)>expected:
                        raise UploadError(400,'The uploaded PDF exceeded its confirmed size.')
                    body.extend(chunk)
            if len(body)!=expected or hashlib.sha256(body).hexdigest()!=row['sha256'] or not body.startswith(b'%PDF-'):
                raise UploadError(400,'The uploaded PDF did not match the file selected for review.')
            return bytes(body)
        finally:
            body[:]=b'\0'*len(body)

    def review(self,owner,data,*,page_count,allowance,review_pdf,api_key):
        if not isinstance(data,dict) or set(data)!={'contractUploadVersion','action','uploadId'} or type(data['contractUploadVersion']) is not int or data['contractUploadVersion']!=VERSION or data['action']!='review_upload':
            raise UploadError(400,'Choose the saved contract upload to review.')
        row=self.load(owner,data['uploadId'])
        if row['status']!='pending' or datetime.fromisoformat(row['cleanup_after'].replace('Z','+00:00'))-timedelta(minutes=10)<=self.now():
            raise UploadError(409,'This review was already started, closed or expired. No automatic retry was sent.')
        # Claim before downloading: invalid or concurrent requests must not
        # repeatedly download the same large object at workspace expense.
        claimed=self.transition(row,'processing')
        try:
            pdf=self.download(claimed)
            try:
                pages=page_count(pdf,max_bytes=MAX_BYTES)
            except ValueError as exc:
                raise UploadError(400,str(exc)) from None
            if not allowance(claimed['owner_id']):
                raise UploadError(429,'The contract review limit was reached. Try again later.')
            result=review_pdf(pdf,pages,api_key=api_key,max_input_tokens=100_000)
        except Exception:
            self.transition(claimed,'failed')
            raise
        self.transition(claimed,'completed')
        return result

    def discard(self,owner,data):
        if not isinstance(data,dict) or set(data)!={'contractUploadVersion','action','uploadId'} or type(data['contractUploadVersion']) is not int or data['contractUploadVersion']!=VERSION or data['action']!='discard_upload':
            raise UploadError(400,'Choose the saved contract upload to close.')
        row=self.load(owner,data['uploadId'])
        if row['status']=='pending':
            row=self.transition(row,'cancelled')
        if row['status']=='processing':
            raise UploadError(409,'A review already started. It may still use a review allowance.')
        return {'contractUploadVersion':VERSION,'closed':True,'cleanupPending':True}
