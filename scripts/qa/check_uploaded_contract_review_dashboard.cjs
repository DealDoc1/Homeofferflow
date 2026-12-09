// Fictional offline UI only: all requests intercepted; never invokes a provider.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const rootPath = path.resolve(__dirname,'../..');
const modules = process.env.HOF_UI_QA_MODULES, output = process.env.HOF_UI_QA_OUTPUT;
assert.ok(modules && path.isAbsolute(modules));
assert.ok(output && path.isAbsolute(output));
for(let p=output;;p=path.dirname(p)){
  assert.ok(!fs.existsSync(path.join(p,'.git')),'Artifacts must stay outside repositories');
  if(p===path.dirname(p))break;
}
fs.mkdirSync(output,{recursive:true,mode:0o700});
const {chromium}=require(path.join(modules,'playwright'));
const html=fs.readFileSync(path.join(rootPath,'index.html'),'utf8');
const styles=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
const ui=html.slice(html.indexOf('  function renderUploadedContractReview('),html.indexOf('  async function saveAiReviewPlaceholder(',html.indexOf('  function renderUploadedContractReview(')));
const preview=html.slice(html.indexOf('  let pdfPreviewOpener;'),html.indexOf('  async function loadPrivateDrafts(',html.indexOf('  let pdfPreviewOpener;')));
assert.ok(ui.length>1000 && preview.length>1000);
const smallPdf=execFileSync(process.env.HOF_UI_QA_PYTHON || 'python3',['-c',
  'from pypdf import PdfWriter; from io import BytesIO; import sys; p=PdfWriter(); p.add_blank_page(width=612,height=792); p.add_blank_page(width=612,height=792); b=BytesIO(); p.write(b); sys.stdout.buffer.write(b.getvalue())']);
const pdf=Buffer.concat([smallPdf,Buffer.alloc(2*1024*1024+64-smallPdf.length,32)]);
const receipt={externalRequests:0,providerRequests:0,viewports:[]};
let browser;
(async()=>{
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.HOF_UI_QA_BROWSER_PATH || undefined});
  for(const viewport of [{width:1280,height:1000},{width:390,height:844}]){
   const context=await browser.newContext({viewport,serviceWorkers:'block'});
   const page=await context.newPage();const errors=[];let reviews=0;
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!=='http://hof-ai.test'){receipt.externalRequests++;return route.abort();}
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<html><head><style>'+styles+'</style></head><body><main style="max-width:56rem;margin:auto;padding:1rem"><h1>Agent workspace</h1><div id="panel"></div></main></body></html>'});
    assert.equal(url.pathname,'/api/ai-offer-review');
    assert.equal(url.search,'?mode=contract-review');
    if(req.method()==='GET')return route.fulfill({json:{available:true}});
    assert.equal(req.method(),'POST');assert.equal(req.headers()['x-hof-contract-consent'],'true');
    assert.equal(req.headers()['content-type'],'application/pdf');assert.deepEqual(req.postDataBuffer(),pdf);
    reviews++;
    return route.fulfill({json:{form:'texas_resale',pageCount:2,checks:[
     {key:'water',label:'Water disclosure (§7I)',status:'needs_review',page:2,note:'Verify the supplier entry against the original page.'},
     {key:'execution',label:'Signature and initial lines',status:'not_visible',page:null,note:'The necessary execution page is not visible. Review the original packet.'}]}});
   });
   await page.goto('http://hof-ai.test/');
   await page.addScriptTag({content:"var root=window; var hofAuth={session:{user:{id:'qa-agent'},access_token:'fictional'},role:'agent'}; window.__hofAccountProfileEpoch=1;\n"+preview+'\n'+ui+"\nrenderUploadedContractReview(document.getElementById('panel'));"});
   await page.locator('summary').click();
   await page.locator('#hofContractReviewFile').waitFor({state:'visible'});
   await page.locator('#hofContractReviewFile').setInputFiles({name:'fictional-contract.pdf',mimeType:'application/pdf',buffer:pdf});
   await page.getByRole('button',{name:'Review with Gemini',exact:true}).click();
   assert.equal(reviews,0,'Consent is required before a request');
   await page.locator('input[name="share"]').check();
   await page.locator('#hofContractReviewFile').setInputFiles({name:'oversized.pdf',mimeType:'application/pdf',buffer:Buffer.concat([smallPdf,Buffer.alloc(3*1024*1024+1-smallPdf.length,32)])});
   await page.locator('input[name="share"]').check();
   await page.getByRole('button',{name:'Review with Gemini',exact:true}).click();
   await page.getByText('Choose a PDF up to 3 MB.',{exact:true}).waitFor();
   assert.equal(reviews,0,'Oversized file must not reach the API');
   await page.locator('#hofContractReviewFile').setInputFiles({name:'fictional-contract.pdf',mimeType:'application/pdf',buffer:pdf});
   await page.locator('input[name="share"]').check();
   await page.getByRole('button',{name:'Review with Gemini',exact:true}).click();
   await page.getByText('Review ready.',{exact:true}).waitFor();
   assert.equal(reviews,1);
   await page.locator('section[aria-label="Contract review findings"]').scrollIntoViewIfNeeded();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:path.join(output,String(viewport.width)+'-findings.png'),fullPage:true});
   await page.getByRole('button',{name:'Open PDF page 2',exact:true}).click();
   const frame=page.locator('#hofPdfPreviewModal iframe');
   if(await frame.count())assert.ok((await frame.getAttribute('src')).endsWith('#page=2'));
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('#hofPdfPreviewModal').count(),0);
   assert.equal(await page.getByRole('button',{name:'Open PDF page 2',exact:true}).evaluate(el=>el===document.activeElement),true);
   await page.getByRole('button',{name:'Open PDF page 2',exact:true}).click();
   await page.evaluate(()=>{window.__hofAccountProfileEpoch++;window.hofClearUploadedContractReview();});
   assert.equal(await page.locator('.contract-review-card').count(),0);
   assert.equal(await page.locator('#hofPdfPreviewModal').count(),0);
   assert.deepEqual(errors,[]);
   receipt.viewports.push({width:viewport.width,height:viewport.height,reviews,consentVerified:true,citedPageVerified:true,keyboardFocusReturned:true,accountCleanup:true});
   await context.close();
  }
  assert.equal(receipt.externalRequests,0);
  fs.writeFileSync(path.join(output,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
  process.stdout.write(JSON.stringify({ok:true,...receipt})+'\n');
 }finally{await browser?.close();}
})().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
