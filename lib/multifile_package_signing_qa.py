"""Pinned separate-file specimen only. No key lookup, customer inputs or network."""
from copy import deepcopy
import base64
from hashlib import sha256
from io import BytesIO
import json
from pypdf import PdfReader, PdfWriter
from lib import buyer_representation_signing_qa as buyer, agent_document_package
from lib.representation_package import compose_representation_package
from lib.txr_1507 import render_txr_1507, build_signwell_fields_txr1507
from lib.txr_1506 import render_txr_1506, build_signwell_fields_txr1506
from lib.signwell_qa_transport import TRANSPORT_REVISION

QA_OPERATOR_EMAILS = buyer.QA_OPERATOR_EMAILS
QA_REVISION = 'separate-file-package-provider-2026-12-10-v2'
PREVIOUS_REVISION = 'separate-file-package-provider-2026-12-10-v1'
PREVIOUS_RUN_ID = 'f9e1c1e5-7c00-418c-bb37-2b81f1cdef7b'
QA_SCENARIO = 'separate-file-package-provider'
REVIEWED_SOURCE_COMMIT = 'b7e3886aabbe6374d92c89b10c4a64d552f681d9'
DOCUMENT_PREFIX = 'QA ONLY - separate buyer agreement and notice - '
QA_TITLE = 'Separate-file buyer package provider check'
QA_DESCRIPTION = 'Fictional agreement/IABS and notice as two files; completed PDF review required.'
RENDER_REVISION = 'separate-source-envelope-2026-12-10-v1'
TEST_LABEL = 'separate-file package signing'
VERIFY_DRAFT = True
QA_RECIPIENTS = (
    {'id':'1','name':'QA Buyer One','email':'andrewchri@gmail.com'},
    {'id':'associate','name':'QA Professional','email':'brewbqinfo@gmail.com'},
)
# Pinned actual-source PDFs/field map; equal to the prepared customer-path QA specimen.
FILE_SHA256 = ('02f78245049380744983256bc198a435cd47ed8c7b6fdb835a7bea8d835ad0e8', '9b92534083dadeb7516b6e5033e31191e72f78ea1f1dc6e3e329394823e16b89')
LAYOUT_SHA256 = '8dc35f706451c749fc7557be4bb57d334cf3a24227f154360566499d9961e44f'
PACKET_SHA256 = '0a399e317f90b09f9e80e6a59976a26a308eeca93edd4457abd1046371d58d3b'


def _build(sources):
    expected = {**buyer.SOURCE_HASHES, 'IABS': buyer.IABS_SHA256}
    if (not isinstance(sources,dict) or set(sources)!=set(expected)
            or any(not isinstance(sources[key],bytes) or sha256(sources[key]).hexdigest()!=digest for key,digest in expected.items())):
        raise ValueError('The separate-file QA sources differ from the reviewed PDFs.')
    agreement,notice,roles=buyer.case_data('ordinary')
    agreement.update(purchase_percentage='3')
    canonical={**agreement,'_for_signing':True,'compensation':{key:agreement.get(key,'') for key in (
        'purchase_percentage','purchase_flat_fee','lease_one_month_percentage','lease_total_rents_percentage','lease_flat_fee')}}
    notice.update(consumer_role='buyer',notice_acknowledgment=True)
    brokerage={'legal_name':'Fictional QA Brokerage','license_number':'0000000'}
    profile={'name':'Fictional QA Associate','license_number':'0000000'}
    primary=render_txr_1507(sources['TXR1507'],canonical,brokerage,profile)
    notice_pdf=render_txr_1506(sources['TXR1506'],notice,brokerage)
    primary_fields=build_signwell_fields_txr1507(canonical,client_count=1,page_count=len(PdfReader(BytesIO(primary)).pages))
    notice_fields=build_signwell_fields_txr1506(notice,client_count=1,page_count=len(PdfReader(BytesIO(notice_pdf)).pages))[0]
    first=compose_representation_package(primary,primary_fields,recipients=roles,information_documents=[('IABS',sources['IABS'])])
    documents=[{'form_code':'TXR-1507','source_revision':'qa-primary','pdf_bytes':first.pdf,'fields':first.fields[0]},
               {'form_code':'TXR-1506','source_revision':'qa-notice','pdf_bytes':notice_pdf,'fields':notice_fields}]
    payload=agent_document_package.build_multifile_envelope(documents,[list(deepcopy(QA_RECIPIENTS)),list(deepcopy(QA_RECIPIENTS))],package_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',test_mode=True)
    # This is not a customer package. Do not give customer webhook handlers a
    # fabricated database identity to look up; fields/files use the same builder.
    del payload['metadata']['custom_document_package_id']
    payload['name']=DOCUMENT_PREFIX+REVIEWED_SOURCE_COMMIT[:12]
    payload.update(reminders=False,with_signature_page=False)
    payload['subject']='TEST ONLY: separate buyer agreement and consumer notice'
    payload['message']='Fictional nonbinding QA only. Sign both separate documents independently. The saved IABS is informational with no signature fields.'
    payload['metadata'].update(qa_kind='separate-file-package',qa_revision=QA_REVISION,release_sha=REVIEWED_SOURCE_COMMIT,
        qa_transport_revision=TRANSPORT_REVISION,information_document_codes=['IABS'],information_document_hashes={'IABS':expected['IABS']})
    hashes=[sha256(item['pdf_bytes']).hexdigest() for item in documents]
    layout=sha256(json.dumps({'sources':expected,'files':hashes,'fields':payload['fields']},sort_keys=True,separators=(',',':')).encode()).hexdigest()
    payload['metadata']['layout_sha256']=layout
    writer=PdfWriter();cases=[];offset=0
    for item in documents:
        pages=PdfReader(BytesIO(item['pdf_bytes'])).pages
        for page in pages:writer.add_page(page)
        cases.append({'case':item['form_code'],'source_pages':list(range(1,len(pages)+1)),
                      'output_pages':list(range(offset+1,offset+len(pages)+1)),'field_count':len(item['fields'])})
        offset+=len(pages)
    output=BytesIO();writer.write(output)
    from lib.signwell_metadata import provider_payload
    return output.getvalue(),provider_payload(payload),cases,hashes,layout


def build(sources):
    packet,payload,cases,hashes,layout=_build(sources)
    if (tuple(hashes)!=FILE_SHA256 or layout!=LAYOUT_SHA256 or sha256(packet).hexdigest()!=PACKET_SHA256):
        raise ValueError('The separate-file QA layout differs from its reviewed specimen. Nothing was sent.')
    return packet,payload,cases
