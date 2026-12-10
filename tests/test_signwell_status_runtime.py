"""Exercise the real status API and dashboard classifiers with offline fixtures."""
import json
from pathlib import Path
import subprocess
import unittest


ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text()
FRONTEND = (
    HTML[HTML.index('  function getOfferBestStatus'):HTML.index('  function offerStatusClass')]
    + '\nconst cleanStatus=o=>cleanOfferStatus(getOfferBestStatus(o));\n'
    + HTML[HTML.index('  function bucketForOffer(o)'):HTML.index('  function nextAction(o)')]
)
EARLY_NORMALIZERS = HTML[HTML.index('  window.cleanOfferStatus = function(status)'):HTML.index('  window.offerStatusClass = function(status)')]


class SignwellStatusRuntimeTests(unittest.TestCase):
    def test_refresh_preserves_timeline_saved_while_provider_check_is_pending(self):
        self.run_js('''
          const older = {updatedAt:'2026-11-18T10:00:00+00:00',effectiveDate:'2026-11-18'};
          const newer = {updatedAt:'2026-11-18T11:00:00+00:00',effectiveDate:'2026-11-19'};
          for (const timeline of [undefined, older]) {
            offerData = {transactionTracking:timeline, packetKey:'retained'};
            committedTimelineRevision = newer.updatedAt;
            const conflict = await run('offerId', {status:'sent'});
            assert.equal(conflict.code,409);
            assert.match(conflict.body.error,/Refresh again/);
            assert.equal(eventWrites.length,0);

            offerData.transactionTracking = newer;
            const retry = await run('offerId', {status:'sent'});
            assert.equal(retry.code,200);
            assert.deepEqual(writes[0].payload.offer_data.transactionTracking,newer);
            assert.equal(writes[0].payload.offer_data.packetKey,'retained');
            assert.equal(eventWrites.length,1);
          }
        ''')

    def test_stale_refresh_is_rejected_instead_of_overwriting_retry_or_completion(self):
        self.run_js('''
          rejectStaleWrite = true;
          for (const kind of ['offerId', 'agreementId', 'sellerDisclosureId']) {
            const res = await run(kind, {status:'draft'});
            assert.equal(res.code,409);
            assert.match(res.body.error,/changed while its status was being checked/);
            assert.equal(res.body.ok,undefined);
          }
        ''')

    def run_js(self, scenario):
        setup = r'''
          const assert = require('node:assert/strict');
          const vm = require('node:vm');
          const source = require('node:fs').readFileSync(SOURCE_PATH,'utf8');
          const writes = [], providerCalls = [], providerErrorLogs = [], eventWrites = [];
          let offerData = {}, committedTimelineRevision;
          let savedSignwellStatus = null, allowAuth = true;
          let providerDocument = {}, providerDocumentFailure = null, providerDocumentRawText = null, providerPdfFailure = null,
            allowRead = true, rejectStaleWrite = false, savedOfferStatus = 'draft', sellerExtras = {};
          const response = (data, ok=true, status=ok?200:403, bodyText=null) => ({ok,status,
            json:async()=>data,text:async()=>bodyText===null?JSON.stringify(data):bodyText,
            arrayBuffer:async()=>Buffer.from('%PDF-test')});
          const tables={offerId:'hof_offers',agreementId:'hof_standalone_agreements',
            sellerDisclosureId:'hof_seller_disclosure_drafts',
            customDocumentPackageId:'hof_custom_document_packages'};
          const fetch = async (url,options={}) => {
            if (url.includes('/auth/v1/user')) return response({id:'owner',email:'owner@example.com'}, allowAuth);
            if (url.startsWith('https://www.signwell.com/')) {
              providerCalls.push({url,options});
              if (url.includes('/completed_pdf') && providerPdfFailure) {
                return response(null,false,providerPdfFailure.status,providerPdfFailure.body);
              }
              if (!url.includes('/completed_pdf') && providerDocumentFailure) {
                return response(null,false,providerDocumentFailure.status,providerDocumentFailure.body);
              }
              if (!url.includes('/completed_pdf') && providerDocumentRawText !== null) {
                return response(null,true,200,providerDocumentRawText);
              }
              return response(providerDocument);
            }
            const table=Object.values(tables).find(name=>url.includes('/'+name+'?'));
            if (table) {
              assert.ok(url.includes(table==='hof_offers'?'user_id=eq.owner':'agent_user_id=eq.owner'));
              if (options.method==='PATCH') {
                if (table !== 'hof_offers') {
                  assert.ok(url.includes('updated_at=eq.2026-09-15T10%3A00%3A00Z'));
                  assert.ok(url.includes('signwell_document_id=eq.provider-doc'));
                  assert.ok(url.includes('status=eq.draft'));
                } else {
                  assert.ok(url.includes('last_updated=eq.2026-09-15T10%3A00%3A00Z'));
                  assert.ok(url.includes('signwell_document_id=eq.provider-doc'));
                }
                const payload=JSON.parse(options.body);
                writes.push({url,payload});
                if (rejectStaleWrite) return response([]);
                if (table==='hof_offers' && committedTimelineRevision !== undefined) {
                  const filter = new URL(url).searchParams.get('offer_data->transactionTracking->>updatedAt');
                  const revision = offerData.transactionTracking?.updatedAt;
                  assert.equal(filter, revision == null ? 'is.null' : 'eq.'+revision);
                  if (filter !== 'eq.'+committedTimelineRevision) return response([]);
                }
                return response([{id:'packet',...payload}]);
              }
              return response(allowRead?[{id:'packet',user_id:'owner',agent_user_id:'owner',
                signwell_document_id:'provider-doc',status:table==='hof_offers'?savedOfferStatus:'draft',updated_at:'2026-09-15T10:00:00Z',last_updated:'2026-09-15T10:00:00Z',offer_data:offerData,agreement_data:{},signwell_status:savedSignwellStatus,...(table==='hof_seller_disclosure_drafts'?sellerExtras:{})}]:[]);
            }
            if (url.endsWith('/hof_offer_events')) { eventWrites.push(options.body); return response(null); }
            throw new Error('Unexpected request: '+url);
          };
          const context={module:{exports:{}},process:{env:{SUPABASE_URL:'https://database.example',
            SUPABASE_SERVICE_ROLE_KEY:'test-only',SIGNWELL_API_KEY:'test-only'}},
            fetch,Buffer,require,console:{error(...args){providerErrorLogs.push(args)}}};
          vm.runInNewContext(source,context);
          const run = async (kind,doc,action='refresh_status',extra={})=>{
            providerDocument=doc; writes.length=0; providerCalls.length=0; providerErrorLogs.length=0; eventWrites.length=0;
            const res={status(code){this.code=code;return this},json(body){this.body=body;return this},
              headers:{},setHeader(name,value){this.headers[name]=value;return this},send(body){this.body=body;return this}};
            await context.module.exports({method:'POST',headers:{authorization:'Bearer test-token'},
              body:{[kind]:'packet',action,...extra}},res);
            assert.ok(providerCalls.every(call=>(call.options.method||'GET')==='GET'));
            return res;
          };
        '''.replace('SOURCE_PATH', json.dumps(str(ROOT / 'api/signwell-status.js')))
        result = subprocess.run(['node', '-e', setup + FRONTEND + '\nconst window={};\n' + EARLY_NORMALIZERS + '\n(async()=>{\n' + scenario
                                 + '\n})().catch(e=>{console.error(e);process.exitCode=1});'],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_native_status_only_returns_safe_counts_and_keeps_the_web_response_compatible(self):
        self.run_js('''
          savedSignwellStatus='Email Delivery Bounced';
          const signers=[
            {name:'First Buyer',email:'fixture@example.test',status:'signed'},
            {name:'Second Buyer',status:'awaiting_signature'},
            {name:'Internal Copy',role:'copy_only',status:'complete'}
          ];
          const document={status:'pending',recipients:[],signers};
          const compact=await run('offerId',document,'refresh_status',{responseShape:'status_only'});
          assert.equal(compact.code,200);
          assert.equal(compact.headers['Cache-Control'],'private, no-store');
          assert.deepEqual(JSON.parse(JSON.stringify(compact.body)),{
            ok:true,offerId:'packet',status:'Partially Signed',
            emailDeliveryBounced:true,signerProgress:{completed:1,total:2}
          });
          assert.equal(writes.length,1);
          assert.equal(eventWrites.length,1);
          const standard=await run('offerId',{status:'pending',recipients:signers});
          assert.equal(standard.code,200);
          assert.equal(standard.body.recipientStatuses[0].name,'First Buyer');
          assert.equal(standard.body.signerProgress,undefined);
          const noSigners=await run('offerId',{status:'sent',recipients:[signers[2]]},'refresh_status',{responseShape:'status_only'});
          assert.equal(noSigners.body.signerProgress,null);
        ''')

    def test_native_status_only_supports_session_expiry_and_keeps_offer_ownership(self):
        self.run_js('''
          allowAuth=false;
          const expired=await run('offerId',{},'refresh_status',{responseShape:'status_only'});
          assert.equal(expired.code,401);
          assert.match(expired.body.error,/Sign in again/);
          assert.equal(providerCalls.length,0);
          assert.equal(writes.length,0);
          allowAuth=true;
          allowRead=false;
          const denied=await run('offerId',{},'refresh_status',{responseShape:'status_only'});
          assert.equal(denied.code,400);
          assert.doesNotMatch(denied.body.error,/access denied|Supabase/);
          assert.equal(providerCalls.length,0);
          assert.equal(writes.length,0);
        ''')

    def test_prepare_disclosure_attachment_is_completed_owned_property_matched_and_read_only(self):
        self.run_js('''
          sellerExtras={property_address:'123 QA Road, Dallas, TX 75201',buyer_names:[],disclosure_source_revision:'05-04-2026'};
          const property={address:'123 QA Road',city:'Dallas',state:'TX',zip:'75201'};
          const document={status:'completed',test_mode:false,metadata:{seller_disclosure_draft_id:'packet',form_code:'TREC-55-1'}};
          let r=await run('sellerDisclosureId',document,'prepare_purchase_disclosure',{property});
          assert.equal(r.code,200);assert.equal(writes.length,0);assert.equal(providerCalls.length,2);
          assert.equal(r.body.attachment.type,'seller_disclosure');
          assert.equal(r.body.attachment.homeOfferFlowDisclosureReceipt.sourceDisclosureId,'packet');
          assert.equal(r.body.attachment.homeOfferFlowDisclosureReceipt.hasWaterRights,false);
          assert.equal(Buffer.from(r.body.attachment.base64,'base64').toString(),'%PDF-test');
          for (const changed of [{...document,status:'sent'},{...document,test_mode:true},{...document,metadata:{}}]) {
            r=await run('sellerDisclosureId',changed,'prepare_purchase_disclosure',{property});
            assert.equal(r.code,400);assert.equal(writes.length,0);assert.equal(providerCalls.length,1);
          }
          r=await run('sellerDisclosureId',document,'prepare_purchase_disclosure',{property:{...property,address:'124 QA Road'}});
          assert.equal(r.code,400);assert.equal(providerCalls.length,1);
          sellerExtras.buyer_names=['Already acknowledged'];
          r=await run('sellerDisclosureId',document,'prepare_purchase_disclosure',{property});
          assert.equal(r.code,400);assert.equal(providerCalls.length,1);
          allowRead=false;
          r=await run('sellerDisclosureId',document,'prepare_purchase_disclosure',{property});
          assert.equal(r.code,400);assert.equal(providerCalls.length,0);assert.equal(writes.length,0);
        ''')

    def test_draft_is_never_persisted_as_sent_or_shown_awaiting_signature(self):
        self.run_js('''
          for (const kind of Object.keys(tables)) {
            for (const status of ['draft','created','saved']) {
              const res=await run(kind,{status});
              assert.equal(res.code,200);
              assert.equal(res.body.status,'Draft - not sent');
              assert.equal(writes[0].payload.status,kind==='offerId'?'Generated':'draft');
              assert.equal(writes[0].payload.signwell_status,'Draft - not sent');
              assert.equal(writes[0].payload.signed_at,undefined);
            }
          }
          const offer={signwell_document_id:'provider-doc',signwell_status:'Draft - not sent',
            offer_data:{signwell:{response:{status:'completed'}}}};
          assert.equal(getOfferBestStatus(offer),'Draft - not sent');
          assert.equal(bucketForOffer(offer),'generated');
          assert.equal(signingLabel(offer),'Not sent yet');
          assert.equal(getOfferSigningBucket(offer),'');
        ''')

    def test_unknown_or_empty_provider_result_never_changes_saved_status(self):
        self.run_js('''
          for (const kind of Object.keys(tables)) {
            for (const doc of [{},{status:'unsigned'},{status:'not sent'},
              {status:'not completed'},{status:'future-state',recipients:[{status:'completed'}]}]) {
              const res=await run(kind,doc);
              assert.equal(res.code,400);
              assert.equal(writes.length,0);
            }
          }
          for (const status of ['not completed','not signed','unsigned']) {
            const offer={signwell_status:status,signwell_document_id:'doc'};
            assert.notEqual(bucketForOffer(offer),'signed');
            assert.notEqual(getOfferSigningBucket(offer),'signed');
          }
        ''')

    def test_partial_document_and_individual_signature_never_complete_packet(self):
        self.run_js('''
          for (const kind of Object.keys(tables)) {
            for (const status of ['pending','in_progress','signed','document_signed']) {
              const res=await run(kind,{status,recipients:[{status:'signed'}]});
              assert.equal(res.code,200);
              assert.equal(res.body.status,'Partially Signed');
              assert.notEqual(writes[0].payload.status,'signed');
              assert.equal(writes[0].payload.signed_at,undefined);
            }
          }
          const offer={signwell_status:'Partially Signed',signwell_document_id:'provider-doc',
            offer_data:{signwell:{response:{status:'completed'}}}};
          assert.equal(bucketForOffer(offer),'signing');
          assert.equal(signingLabel(offer),'Partially signed');
          for (const status of ['signed', 'document_signed']) {
            const rawOffer={status:'Signed',signwell_status:status,signwell_document_id:'provider-doc'};
            assert.equal(getOfferSigningBucket(rawOffer),'partial');
            assert.equal(bucketForOffer(rawOffer),'signing');
          }
          assert.equal(getOfferSigningBucket({status:'Signed'}),'signed');
        ''')

    def test_missing_signer_status_and_cc_only_cannot_unlock_completed_pdf(self):
        self.run_js('''
          for (const kind of Object.keys(tables)) {
            for (const recipients of [[{status:'completed'},{}],
              [{status:'signed'},{status:'signed'}],[{status:'completed',role:'cc'}]]) {
              const res=await run(kind,{recipients},'download_completed_pdf');
              assert.equal(res.code,400);
              assert.equal(writes.length,0);
              assert.equal(providerCalls.length,1);
            }
          }
        ''')

    def test_document_completion_still_updates_owned_packet_and_allows_download(self):
        self.run_js('''
          for (const kind of Object.keys(tables)) {
            const res=await run(kind,{status:'completed'});
            assert.equal(res.code,200);
            assert.equal(res.body.status,'Buyer Signatures Complete');
            assert.equal(writes[0].payload.status,kind==='offerId'?'Signed':'signed');
            const download=await run(kind,{status:'completed'},'download_completed_pdf');
            assert.equal(download.code,200);
            assert.equal(writes.length,0);
            assert.ok(providerCalls[1].url.includes('/completed_pdf?'));
          }
          assert.equal(cleanOfferStatus('Buyer Signatures Complete'),'Buyer Signatures Complete');
        ''')

    def test_sent_and_cancelled_have_distinct_noncompletion_states(self):
        self.run_js('''
          for (const kind of Object.keys(tables)) {
            assert.equal((await run(kind,{status:'sent'})).body.status,'Awaiting Buyer Signature');
            const res=await run(kind,{status:'canceled'});
            assert.equal(res.body.status,'Cancelled');
            if(kind!=='offerId') assert.equal(writes[0].payload.status,'void');
          }
          assert.equal(bucketForOffer({signwell_status:'Cancelled',signwell_document_id:'doc'}),'inactive');
        ''')

    def test_ownership_denial_prevents_provider_access_and_database_write(self):
        self.run_js('''
          allowRead=false;
          for (const kind of Object.keys(tables)) {
            const res=await run(kind,{status:'completed'});
            assert.equal(res.code,400);
            assert.equal(providerCalls.length,0);
            assert.equal(writes.length,0);
          }
        ''')

    def test_offer_refresh_uses_database_supported_lifecycle_values(self):
        self.run_js('''
          for (const [provider,expected] of Object.entries({sent:'Sent for Signature',
            viewed:'Buyer Viewed',pending:'Partially Signed',declined:'Rejected',canceled:'Rejected',expired:'Expired'})) {
            const res=await run('offerId',{status:provider,recipients:[{status:'signed'}]});
            assert.equal(res.code,200);
            assert.equal(writes[0].payload.status,expected);
          }
        ''')

    def test_unconfirmed_pending_never_updates_saved_state_or_claims_dispatch(self):
        self.run_js('''
          for (const kind of Object.keys(tables)) {
            for (const recipients of [[],[{status:'pending'}],[{status:'awaiting_signature'}],
                [{embedded_signing_url:'https://example.test/sign'}],
                [{role:'copy_only',status:'signed'}]]) {
              for (const extra of [{},{responseShape:'status_only'}]) {
                const res=await run(kind,{status:'pending',recipients},'refresh_status',extra);
                assert.equal(res.code,400);
                assert.equal(res.body.ok,undefined);
                assert.equal(writes.length,0);
                assert.equal(eventWrites.length,0);
              }
            }
            const recovered=await run(kind,{status:'pending',recipients:[{status:'signed'}]});
            assert.equal(recovered.code,200);
            assert.equal(recovered.body.status,'Partially Signed');
            assert.equal(writes.length,1);
          }
        ''')

    def test_offer_refresh_cannot_regress_completion_or_business_progress(self):
        self.run_js('''
          for (const saved of ['Signed','Buyer Signed','Buyer Signatures Complete','Rejected','Expired']) {
            savedOfferStatus=saved;
            const res=await run('offerId',{status:'draft'});
            assert.equal(res.code,400); assert.equal(writes.length,0);
          }
          for (const saved of ['Submitted','Accepted','Deleted']) {
            savedOfferStatus=saved;
            const res=await run('offerId',{status:'completed'});
            assert.equal(res.code,200); assert.equal(writes[0].payload.status,saved);
            assert.equal(writes[0].payload.signwell_status,'Buyer Signatures Complete');
          }
        ''')

    def test_early_dashboard_normalizers_preserve_partial_and_unconfirmed_states(self):
        self.run_js('''
          assert.equal(window.cleanOfferStatus('Partially Signed'),'Partially Buyer Signed');
          assert.equal(window.cleanOfferStatus('Draft - not sent'),'Draft - not sent');
          assert.notEqual(window.cleanOfferStatus('not completed'),'Buyer Signed');
          assert.notEqual(window.cleanOfferStatus('unsigned'),'Buyer Signed');
          assert.equal(window.getOfferBestStatus({signwell_status:'Partially Signed',
            offer_data:{signwell:{response:{status:'completed'}}}}),'Partially Signed');
        ''')


if __name__ == '__main__':
    unittest.main()


    def test_custom_package_status_refresh_is_owner_scoped_and_downloads_completed_pdf(self):
        self.run_js('''
          const res=await run('customDocumentPackageId',{status:'completed'});
          assert.equal(res.code,200);
          assert.equal(res.body.customDocumentPackageId,'packet');
          assert.equal(res.body.documentId,null);
          assert.equal(res.body.updatedOffer,null);
          assert.ok(!JSON.stringify(res.body).includes('provider-doc'));
          assert.equal(res.body.status,'Buyer Signatures Complete');
          assert.equal(res.headers['Cache-Control'],'private, no-store');
          assert.equal(writes[0].payload.status,'signed');
          assert.equal(writes[0].payload.signwell_status,'Buyer Signatures Complete');
          assert.equal(writes[0].payload.signed_at !== undefined,true);
          assert.ok(writes[0].url.includes('/hof_custom_document_packages?'));
          assert.ok(writes[0].url.includes('agent_user_id=eq.owner'));
          assert.ok(writes[0].url.includes('updated_at=eq.2026-09-15T10%3A00%3A00Z'));
          assert.ok(writes[0].url.includes('signwell_document_id=eq.provider-doc'));
          const download=await run('customDocumentPackageId',{status:'completed'},'download_completed_pdf');
          assert.equal(download.code,200);
          assert.equal(download.body.toString(),'%PDF-test');
          assert.equal(download.headers['Content-Disposition'],'attachment; filename="homeofferflow-completed-custom-document-package.pdf"');
          assert.equal(writes.length,0);
          allowRead=false;
          const denied=await run('customDocumentPackageId',{status:'completed'});
          assert.equal(denied.code,400);
          assert.equal(providerCalls.length,0);
          assert.equal(writes.length,0);
          const invalidAction=await run('customDocumentPackageId',{status:'completed'},'send_again');
          assert.equal(invalidAction.code,400);
          assert.equal(providerCalls.length,0);
          assert.equal(writes.length,0);
        ''')



    def test_provider_error_bodies_stay_private_for_status_and_pdf_failures(self):
        self.run_js('''
          const documentSecret='provider-document-secret-qa';
          providerDocumentFailure={status:503,body:documentSecret};
          let res=await run('offerId',{status:'sent'});
          assert.equal(res.code,502);
          assert.match(res.body.error,/couldn’t load the signature status/i);
          assert.ok(!JSON.stringify(res.body).includes(documentSecret));
          assert.ok(!JSON.stringify(providerErrorLogs).includes(documentSecret));
          assert.equal(writes.length,0);

          providerDocumentFailure=null;
          providerDocumentRawText='provider-malformed-response-qa';
          res=await run('offerId',{status:'sent'});
          assert.equal(res.code,502);
          assert.match(res.body.error,/unreadable status/i);
          assert.ok(!JSON.stringify(res.body).includes(providerDocumentRawText));
          assert.ok(!JSON.stringify(providerErrorLogs).includes(providerDocumentRawText));
          assert.equal(writes.length,0);
          providerDocumentRawText=null;

          const pdfSecret='provider-pdf-secret-qa';
          providerPdfFailure={status:503,body:pdfSecret};
          res=await run('offerId',{status:'completed'},'download_completed_pdf');
          assert.equal(res.code,502);
          assert.match(res.body.error,/not ready to download/i);
          assert.ok(!JSON.stringify(res.body).includes(pdfSecret));
          assert.ok(!JSON.stringify(providerErrorLogs).includes(pdfSecret));
          assert.equal(writes.length,0);
          assert.equal(providerCalls.length,2);
        ''')
