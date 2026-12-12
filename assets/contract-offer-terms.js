(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.hofContractOfferTerms=api;
})(typeof window==='object'?window:null,function(){
  'use strict';
  const ENDPOINT='/api/ai-offer-review?mode=contract-review';
  const yesNo=[['yes','Yes'],['no','No']];
  const fields=[
    ['offerPrice','Offer price','amount'],['earnestMoney','Earnest money','amount'],
    ['optionDays','Option period days','integer'],['optionFee','Option fee','amount'],
    ['financing','Financing','choice',[['cash','Cash'],['conventional','Conventional'],['fha','FHA'],['va','VA'],['usda','USDA'],['assumption','Loan assumption'],['seller_financing','Seller financing']]],
    ['saleContingency','Sale of another property contingency','choice',yesNo],
    ['wantsConcessions','Seller concessions requested','choice',yesNo],
    ['concessionAmount','Seller concession amount','amount'],
    ['appraisalAddendum','Appraisal addendum','choice',[['none','No appraisal addendum'],['waiver','Waiver'],['partial','Partial waiver'],['additional','Additional right to terminate']]],
    ['titlePayer','Owner title policy paid by','choice',[['buyer','Buyer'],['seller','Seller']]],
    ['titleAmendment','Survey exception election','choice',[['i','Standard exception (i)'],['ii_buyer','Amended (ii) — buyer pays'],['ii_seller','Amended (ii) — seller pays']]],
    ['survey','Survey election','choice',[['sellerExisting','Existing seller survey'],['buyerNew','New survey — buyer expense'],['noSurvey','No survey']]],
    ['asIs','Property condition election','choice',[['yes','As is'],['repairs','Specific repairs']]],
    ['possession','Possession','choice',[['funding','Upon closing and funding'],['closing','Upon closing and funding (legacy)'],['sellerTemporaryLease','Seller remains temporarily after closing'],['buyerTemporaryLease','Buyer occupies temporarily before closing']]],
    ['closingDate','Closing date','date']
  ];
  function candidates(review){
    const proof=review?.termReview;
    if(review?.contractTermReviewVersion!==1||proof?.version!==1||!Number.isInteger(review.pageCount)||review.pageCount<1||review.pageCount>100
      ||!Array.isArray(proof.candidates)||proof.candidates.length!==fields.length
      ||!/^[a-f0-9]{64}$/.test(proof.pdfSha256)||typeof proof.confirmationReceipt!=='string'||proof.confirmationReceipt.length>2048||!proof.confirmationReceipt)throw Error('The extracted terms could not be verified. Review the original PDF.');
    const rows=new Map();
    for(const row of proof.candidates){
      const spec=fields.find(f=>f[0]===row?.key);
      if(!spec||rows.has(row.key)||!['observed','needs_review','not_visible'].includes(row.status)||typeof row.value!=='string'||row.value.length>64
        ||!(row.page===null||(Number.isInteger(row.page)&&row.page>=1&&row.page<=review.pageCount))
        ||(row.status==='observed'&&(!row.value||row.page===null))||(row.status!=='observed'&&row.value!==''))throw Error('The extracted terms could not be verified. Review the original PDF.');
      if(row.value&&((spec[2]==='choice'&&!spec[3].some(c=>c[0]===row.value))
        ||(spec[2]==='amount'&&!/^\d{1,9}(?:\.\d{1,2})?$/.test(row.value))
        ||(spec[2]==='integer'&&(!/^\d{1,3}$/.test(row.value)||Number(row.value)>365))
        ||(spec[2]==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(row.value))))throw Error('The extracted terms could not be verified. Review the original PDF.');
      rows.set(row.key,{key:row.key,value:row.value,status:row.status,page:row.page});
    }
    return rows;
  }
  async function mount({host,review,file,isCurrent,headers,openPage,fetchImpl=fetch,cryptoImpl=globalThis.crypto,documentImpl=document}){
    const rows=candidates(review),proof=review.termReview;
    let copy;
    try{
      copy=new Uint8Array(await file.arrayBuffer());
      if(!isCurrent())return()=>{};
      const digest=new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',copy));
      const hash=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');digest.fill(0);
      if(hash!==proof.pdfSha256)throw Error('The extracted terms do not match this PDF. Choose the correct file before continuing.');
      if(!isCurrent())return()=>{};
    }finally{copy?.fill(0);}
    let disposed=false,generation=0,controller,timer;
    const current=()=>!disposed&&isCurrent();
    const make=(tag,text,cls)=>{const node=documentImpl.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
    const section=make('section',null,'hof-contract-terms');
    const heading=make('h4','Verify PDF terms for Offer Strength');
    const intro=make('p',`Document: ${file.name}. Verify each value against the original PDF and attachments. Fill missing terms only when you can verify them; never change contract terms to improve a score.`);
    const details=make('details');details.append(make('summary','Review and confirm extracted terms'));
    const form=make('form');form.noValidate=false;
    const grid=make('div',null,'hof-contract-terms-grid'),inputs=new Map();
    const status=make('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const result=make('section');result.setAttribute('aria-label','Uploaded contract strength');result.hidden=true;
    const confirmation=make('input');confirmation.type='checkbox';confirmation.required=true;
    const confirmLabel=make('label',null,'hof-contract-confirm');confirmLabel.append(confirmation,make('span','I verified all terms against this PDF and its attachments. Calculate a separate strength estimate; keep my saved offer unchanged.'));
    const calculate=make('button','Calculate uploaded contract strength');calculate.type='submit';calculate.disabled=true;
    const invalidate=()=>{
      generation++;controller?.abort();controller=null;clearTimeout(timer);
      confirmation.checked=false;calculate.disabled=true;result.replaceChildren();result.hidden=true;
      status.textContent='Terms changed. Verify and confirm them again to calculate strength.';
    };
    for(const spec of fields){
      const [key,label,type,choices]=spec,row=rows.get(key),wrapper=make('div',null,'field'),labelNode=make('label',label);
      const control=make(type==='choice'?'select':'input');control.id=`hofContractTerm-${key}`;control.name=key;control.required=true;
      labelNode.htmlFor=control.id;
      if(type==='choice'){
        const blank=make('option','Verify and choose…');blank.value='';control.append(blank);
        for(const [value,text] of choices){const option=make('option',text);option.value=value;control.append(option);}
      }else{
        control.type=type==='date'?'date':'text';control.maxLength=64;
        if(type!=='date')control.inputMode=type==='integer'?'numeric':'decimal';
      }
      control.value=row.value;
      const evidence=make('small',row.status==='observed'?'Extracted — verify against original':row.status==='needs_review'?'Unclear in PDF — verify and fill':'Not visible — verify before filling');
      evidence.id=`${control.id}-evidence`;control.setAttribute('aria-describedby',evidence.id);
      wrapper.append(labelNode,control,evidence);
      if(row.page){
        const page=make('button',`Open PDF page ${row.page}`,'btn-secondary');page.type='button';page.addEventListener('click',()=>{if(current())openPage(row.page,page);});wrapper.append(page);
      }
      control.addEventListener('input',invalidate);control.addEventListener('change',invalidate);inputs.set(key,control);grid.append(wrapper);
    }
    const dateField=make('div',null,'field'),dateLabel=make('label','Evaluate strength as of'),asOf=make('input');
    asOf.type='date';asOf.required=true;asOf.id='hofContractScoreDate';dateLabel.htmlFor=asOf.id;
    const today=new Date();asOf.value=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
    asOf.addEventListener('input',invalidate);asOf.addEventListener('change',invalidate);
    dateField.append(dateLabel,asOf,make('small','For a historical contract, use the actual evaluation date before its closing date.'));
    confirmation.addEventListener('change',()=>{if(current()){generation++;controller?.abort();controller=null;clearTimeout(timer);result.replaceChildren();result.hidden=true;calculate.disabled=!confirmation.checked;status.textContent='';}});
    form.append(grid,dateField,confirmLabel,make('p','A terms-based estimate without a live market comparison. No additional AI generation is used to calculate it.'),calculate,status);
    details.append(form);section.append(heading,intro,details,result);host.append(section);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!current()||controller||confirmation.checked!==true)return;
      const terms=Object.fromEntries([...inputs].map(([key,input])=>[key,input.value.trim()]));
      const missing=[...inputs].find(([key])=>!terms[key]);
      if(missing||!asOf.value){status.textContent='Verify and fill every term and the evaluation date before scoring.';(missing?.[1]||asOf).focus();return;}
      const revision=++generation;controller=new AbortController();const active=controller;
      timer=setTimeout(()=>active.abort(),30000);calculate.disabled=true;result.replaceChildren();result.hidden=true;status.textContent='Calculating from confirmed terms…';
      try{
        const response=await fetchImpl(ENDPOINT,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:active.signal,
          headers:{...headers(),'Content-Type':'application/json','X-HOF-Contract-Consent':'true','X-HOF-Contract-Term-Review':'1'},
          body:JSON.stringify({action:'score_uploaded_terms',contractTermReviewVersion:1,confirmed:true,confirmationReceipt:proof.confirmationReceipt,terms,asOf:asOf.value})});
        if(!current()||generation!==revision||active.signal.aborted)return;
        if(Number(response.headers?.get?.('Content-Length')||0)>32768)throw Error();
        const value=await response.json();if(!current()||generation!==revision||active.signal.aborted)return;
        if(!response.ok){status.textContent=response.status===400&&typeof value.error==='string'&&value.error.length<=300?value.error:'Strength could not be confirmed. No automatic retry was sent.';return;}
        if(value.contractTermReviewVersion!==1||value.pdfSha256!==proof.pdfSha256)throw Error();
        if(value.ready===false&&value.score===null){status.textContent='Some terms still need verification. No strength score was calculated.';return;}
        if(value.ready!==true||!Number.isInteger(value.score)||value.score<0||value.score>100||value.basis!=='confirmed_uploaded_terms'||value.marketMode!=='terms_only'||value.asOf!==asOf.value
          ||!['strengths','risks','suggestions'].every(key=>Array.isArray(value[key])&&value[key].length<=20&&value[key].every(s=>typeof s==='string'&&s.length<=1000)))throw Error();
        result.append(make('h4','Uploaded contract strength'),make('p',`Document: ${file.name} · Evaluated as of ${value.asOf}`));
        const ring=make('div',String(value.score),'ai-score-ring');ring.setAttribute('aria-label',`Uploaded contract strength: ${value.score} out of 100`);result.append(ring);
        result.append(make('p','Based on the PDF terms you verified. No live market comparison. Your saved offer and its score are unchanged.'));
        for(const [key,title] of [['strengths','Strengths'],['risks','Risk points'],['suggestions','Questions to verify']]){
          if(!value[key].length)continue;const list=make('ul');for(const text of value[key])list.append(make('li',text));result.append(make('h5',title),list);
        }
        result.append(make('p','This estimate is not legal or broker advice, a valuation opinion, or a guarantee of acceptance.'));
        result.hidden=false;status.textContent='Uploaded contract strength ready.';
      }catch{if(current()&&generation===revision)status.textContent='Strength could not be confirmed. No automatic retry was sent.';}
      finally{if(generation===revision){clearTimeout(timer);controller=null;if(current())calculate.disabled=!confirmation.checked;}}
    });
    return()=>{disposed=true;generation++;controller?.abort();clearTimeout(timer);for(const input of inputs.values())input.value='';asOf.value='';confirmation.checked=false;result.replaceChildren();section.remove();};
  }
  return Object.freeze({fields,candidates,mount});
});
