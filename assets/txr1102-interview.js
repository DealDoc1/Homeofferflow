(function(root) {
  'use strict';
  const textLimits = {"client_address":300,"client_city_state_zip":180,"client_phone":80,"client_email":180,"client_email_2":180,"property_address":400,"lot":150,"block":150,"subdivision":600,"city":180,"county":120,"non_real_estate_items":2000,"exclusions":2000,"fee_other":2000,"renewal_other":2000,"sale_fee_other":2000,"reimbursable_expenses":2000,"payment_county":120,"mls_delay_purpose":1500,"scheduling_companies":800,"make_ready_service_fee":1500,"financial_exceptions":2000,"liens":2000,"common_area_fees":2000,"health_safety_conditions":3000,"special_provisions":4000,"other_documents":2000};
  const noticeLimits = {"address":300,"city_state_zip":180,"phone":80,"email":180,"email_2":180};
  const preferenceTextLimits = {"rent_due_other":300,"animal_restrictions":1500,"utilities_exceptions":1500,"yard_contractor":400,"pool_contractor":400,"pool_other":1000,"repair_phone":100,"unrepaired_items":2000,"lease_special_provisions":3000,"lease_other":2000};
  const preferenceChoices = {"rent_due":["first","other"],"initial_late_basis":["flat","percentage"],"animals":["not_permitted","permitted"],"yard":["landlord","tenant","tenant_contractor","named_contractor"],"pool":["landlord","tenant","tenant_contractor","named_contractor","other"],"tenant_replacement_basis":["flat","percentage"],"landlord_replacement_basis":["flat","percentage"]};
  const preferenceIntegers = ["late_after_days","guests_days","vehicle_count","keybox_last_days","inventory_days"];
  const preferenceAmounts = ["initial_late_amount","daily_late_amount","animal_deposit","animal_monthly_rent","animal_one_time_fee","animal_violation_initial","animal_violation_daily","security_deposit","trip_charge","keybox_withdrawal_fee","liability_insurance","tenant_replacement_amount","landlord_replacement_amount"];
  const documentChoices = [["A","Information About Brokerage Services"],["B","Rental flood disclosure"],["C","Lead-based paint disclosure for a lease"],["D","Owners’ association information request"],["E","Special flood hazard information"],["F","Condominium listing addendum"],["G","Tenant keybox authorization"],["H","On-site sewer information"],["I","IRS Form W-9 or W-8"],["J","Owner’s authorization for unescorted access"],["K","Assistance-animal information for landlords"],["L","Other related documents"]];
  const preferenceLabels = {"rent_due_other":"Rent due date","late_after_days":"Late-charge timing","initial_late_amount":"Initial late charge","daily_late_amount":"Daily late charge","animal_restrictions":"Animal restrictions","animal_deposit":"Animal deposit","animal_monthly_rent":"Additional monthly rent","animal_one_time_fee":"One-time animal payment","animal_violation_initial":"Initial animal-violation charge","animal_violation_daily":"Daily animal-violation charge","security_deposit":"Security deposit","utilities_exceptions":"Utility payment exceptions","guests_days":"Guest days","vehicle_count":"Number of vehicles","trip_charge":"Trip charge","keybox_last_days":"Keybox authorization period","keybox_withdrawal_fee":"Early keybox withdrawal fee","inventory_days":"Condition-form delivery period","yard_contractor":"Named yard contractor","pool_contractor":"Named pool or spa contractor","pool_other":"Other pool or spa arrangement","repair_phone":"Emergency repair phone","unrepaired_items":"Items excluded from repairs","liability_insurance":"Liability insurance amount","tenant_replacement_amount":"Tenant-procured replacement fee","landlord_replacement_amount":"Landlord-procured replacement fee","lease_special_provisions":"special provisions","lease_other":"Other lease preferences"};
  const choices = {
    hoa:[['yes','Yes'],['no','No']],
    fee_scope:[['with_other_broker','Total compensation includes another broker’s share'],['broker_only','Listing broker compensation only']],
    fee_basis:[['month_percentage','Percentage of one month’s rent'],['total_percentage','Percentage of total rent for the lease term'],['other','Other agreed compensation']],
    renewal_basis:[['month_percentage','Percentage of one month’s rent'],['total_percentage','Percentage of total rent for the renewal'],['other','Other agreed compensation']],
    sale_fee_basis:[['percentage','Percentage of the sales price'],['other','Other agreed compensation']],
    cobroker_basis:[['month_percentage','Percentage of one month’s rent'],['total_percentage','Percentage of total rent for the lease term'],['flat','Dollar amount']],
    mls_filing:[['standard','Within the required MLS deadline'],['delayed','After an agreed delay'],['none','Do not file in the MLS']],
    internet_display:[['full','Show the listing and address'],['hide_address','Hide the property address'],['hide_listing','Do not display the listing online']],
    keybox:[['yes','Yes'],['no','No']],
    intermediary:[['authorized','Authorize intermediary representation'],['not_authorized','Do not authorize intermediary representation']],
    make_ready:[['not_authorized','No make-ready authority'],['landlord_pays','Landlord pays providers directly'],['broker_reimbursed','Broker pays and landlord reimburses']],
    signer_plan:[['clients_and_associate','Landlord(s) and me as the broker’s associate'],['clients_and_broker','Landlord(s) and the broker']]
  };
  const scalarKeys=['term_start','term_end','listing_price','lease_min_months','lease_max_months','fee_amount','cobroker_amount','renewal_amount','sale_fee_amount','protection_days','mls_delay_days','make_ready_limit'];
  const preferenceKeys=[...Object.keys(preferenceTextLimits),...Object.keys(preferenceChoices),...preferenceIntegers,...preferenceAmounts];
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function collect(values) {
    const get=key=>String(values.get(key)??'').trim(), a={};
    [...Object.keys(textLimits),...Object.keys(choices),...scalarKeys].forEach(key=>{a[key]=get(key);});
    ['listing_price','fee_amount','cobroker_amount','renewal_amount','sale_fee_amount','make_ready_limit'].forEach(key=>{a[key]=a[key].replace(/,/g,'');});
    for(const prefix of ['fee','renewal','sale_fee']) {
      if(a[prefix+'_basis']==='other')a[prefix+'_amount']='';else a[prefix+'_other']='';
    }
    if(a.fee_scope!=='with_other_broker'){a.cobroker_basis='';a.cobroker_amount='';}
    if(a.mls_filing!=='delayed'){a.mls_delay_days='';a.mls_delay_purpose='';}
    if(a.mls_filing==='none')a.internet_display='not_applicable';
    if(a.make_ready==='not_authorized'){a.make_ready_limit='';a.make_ready_service_fee='';}
    a.broker_notice_contacts=Object.fromEntries(Object.keys(noticeLimits).map(key=>[key,get('broker_notice_'+key)]));
    a.built_before_1978=get('built_before_1978')||'unanswered';
    const selected=new Set(values.getAll('addenda'));selected.add('B');
    if(a.built_before_1978==='no')selected.delete('C');else selected.add('C');
    if(a.other_documents)selected.add('L');else selected.delete('L');
    a.addenda=[...selected].sort();
    a.include_rental_preferences=get('include_rental_preferences')==='yes';
    if(a.include_rental_preferences) {
      preferenceKeys.forEach(key=>{a[key]=get(key)||(preferenceChoices[key]?'unspecified':'');});
      preferenceAmounts.forEach(key=>{a[key]=a[key].replace(/,/g,'');});
      for(const [key,choice,detail] of [['rent_due','other','rent_due_other'],['yard','named_contractor','yard_contractor'],['pool','named_contractor','pool_contractor'],['pool','other','pool_other']])if(a[key]!==choice)a[detail]='';
      if(a.animals!=='permitted')for(const key of ['animal_restrictions','animal_deposit','animal_monthly_rent','animal_one_time_fee'])a[key]='';
    }
    return {clientNames:[get('landlord_one'),get('landlord_two')].filter(Boolean),agreementData:a};
  }
  function prefill(workspace,saved,context) {
    const a=saved?{...saved.agreement_data,landlord_one:saved.client_names?.[0]||'',landlord_two:saved.client_names?.[1]||''}
      :{property_address:workspace?.property_address||'',landlord_one:workspace?.seller_names?.[0]||'',landlord_two:workspace?.seller_names?.[1]||''};
    const contacts=saved?.agreement_data?.broker_notice_contacts??context?.noticeContacts;
    if(contacts)Object.keys(noticeLimits).forEach(key=>{a['broker_notice_'+key]=String(contacts[key]||'');});
    a.built_before_1978=a.built_before_1978||'unanswered';
    a.include_rental_preferences=saved?.agreement_data?.include_rental_preferences?'yes':'no';
    return a;
  }
  function validateTerms(payload) {
    const a=payload.agreementData;
    if(!payload.clientNames.length)return 'Enter the landlord’s full legal name.';
    if(!a.term_start||!a.term_end||a.term_end<a.term_start)return 'Check the listing start and end dates.';
    if(!/^\d+(?:\.\d{1,2})?$/.test(a.listing_price)||Number(a.listing_price)<=0)return 'Enter monthly rent greater than zero, with no more than two decimal places.';
    if(!/^\d{1,4}$/.test(a.lease_min_months)||!/^\d{1,4}$/.test(a.lease_max_months)||Number(a.lease_min_months)<1||Number(a.lease_max_months)<Number(a.lease_min_months))return 'Enter a valid minimum and maximum lease term in months.';
    for(const prefix of ['fee','renewal','sale_fee']) {
      if(a[prefix+'_basis']==='other') {if(!a[prefix+'_other'])return 'Describe the agreed '+(prefix==='sale_fee'?'sale':prefix==='fee'?'listing':'renewal')+' compensation.';}
      else if(!/^\d+(?:\.\d{1,4})?$/.test(a[prefix+'_amount'])||Number(a[prefix+'_amount'])>9999.9999)return 'Enter the agreed compensation percentage, including zero if applicable.';
    }
    if(a.fee_scope==='with_other_broker') {
      if(!a.cobroker_basis||!/^\d+(?:\.\d{1,4})?$/.test(a.cobroker_amount))return 'Check the other broker’s compensation.';
      if(a.cobroker_basis===a.fee_basis&&Number(a.cobroker_amount)>Number(a.fee_amount))return 'The other broker’s share cannot exceed the total compensation on the same basis.';
    }
    if(a.mls_filing==='delayed'&&(!/^\d{1,4}$/.test(a.mls_delay_days)||Number(a.mls_delay_days)<1||!a.mls_delay_purpose))return 'Enter the MLS delay and its purpose.';
    if(a.make_ready!=='not_authorized'&&(!a.make_ready_limit||!a.make_ready_service_fee))return 'Enter the make-ready limit and agreed service fee, including zero if applicable.';
    return '';
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={collect,prefill,validateTerms,textLimits,noticeLimits,choices,preferenceTextLimits,preferenceChoices,preferenceIntegers,preferenceAmounts,documentChoices};
  const document=root.document;if(!document)return;
  const capture=()=>({id:root.hofAuth?.session?.user?.id,epoch:root.__hofAccountProfileEpoch||0});
  const current=actor=>Boolean(actor.id)&&actor.id===root.hofAuth?.session?.user?.id&&actor.epoch===(root.__hofAccountProfileEpoch||0);
  const active=()=>Boolean(root.hofAuth?.session?.user)&&['agent','broker','brokerage_admin','broker_admin','owner','team_lead'].includes(String(root.hofAuth?.role||root.hofAuth?.authoritativeProfile?.role||'').toLowerCase());
  const field=(name,label,options={})=>`<label class="${options.wide?'hof-agreement-wide':''}">${escape(label)}<input name="${name}" type="${options.type||'text'}" ${options.required?'required':''} maxlength="${textLimits[name]||preferenceTextLimits[name]||options.max||180}" ${options.money?'inputmode="decimal"':''} ${name.includes('address')?'autocomplete="street-address"':''}></label>`;
  const area=(name,label)=>`<label class="hof-agreement-wide">${escape(label)}<textarea name="${name}" maxlength="${textLimits[name]||preferenceTextLimits[name]}" rows="3"></textarea></label>`;
  const select=(name,label,options=choices[name],required=true)=>`<label class="hof-agreement-wide">${escape(label)}<select name="${name}" ${required?'required':''}><option value="${required?'':'unspecified'}">${required?'Choose one':'Not yet specified'}</option>${options.map(([value,title])=>`<option value="${value}">${escape(title)}</option>`).join('')}</select></label>`;
  const condition=(name,markup)=>`<div class="hof-agreement-wide" data-condition="${name}"><div class="hof-agreement-grid">${markup}</div></div>`;
  const details=(label,markup)=>`<details class="hof-agreement-wide"><summary>${label}</summary><div class="hof-agreement-grid">${markup}</div></details>`;
  const compensation=(prefix,label)=>select(prefix+'_basis',label)+condition(prefix+'_amount',field(prefix+'_amount','Agreed percentage',{required:true,money:true}))+condition(prefix+'_other',area(prefix+'_other','Describe the agreed compensation'));
  let opening=false;
  async function openInterview(options={}) {
    if(opening||document.getElementById('txr1102Interview'))return;
    if(!active())throw new Error('Sign in to your agent account to prepare a lease listing.');
    const actor=capture();opening=true;
    let saved=null,approved,context={noticeContacts:{}};
    try {
      if(options.agreementId) {
        const response=await root.fetch('/api/admin-dashboard?scope=txr1102_draft&agreement_id='+encodeURIComponent(options.agreementId),{headers:{Authorization:'Bearer '+root.hofAuth.session.access_token},cache:'no-store'});
        const result=await response.json();if(!current(actor))return;
        if(!response.ok)throw new Error(result.error||'We couldn’t open that lease listing.');saved=result.agreement;
      }
      approved=await root.hofLoadApprovedBrokerageSource?.('TXR-1102');if(!current(actor))return;
      if(!approved?.id)throw new Error('The approved lease listing source is unavailable.');
      try {
        const response=await root.fetch('/api/admin-dashboard?scope=txr1101_context',{headers:{Authorization:'Bearer '+root.hofAuth.session.access_token},cache:'no-store'});
        if(response.status===401)throw Object.assign(new Error('Sign in again to prepare the lease listing.'),{requiresSignIn:true});
        if(response.ok)context=await response.json();
      } catch(error) {if(error.requiresSignIn)throw error;}
      if(!current(actor))return;
    } finally {opening=false;}
    const initial=prefill(options.workspace,saved,context),modal=document.createElement('div');
    modal.id='txr1102Interview';modal.className='hof-agreement-modal';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','txr1102Title');
    const preferenceTitle=value=>({first:'First day of each month',other:'Other arrangement',flat:'Dollar amount',percentage:'Percentage',not_permitted:'Not permitted',permitted:'Permitted',landlord:'Landlord',tenant:'Tenant',tenant_contractor:'Tenant arranges a contractor',named_contractor:'Named contractor'})[value]||value;
    const prefSelect=(key,label)=>select(key,label,preferenceChoices[key].map(value=>[value,preferenceTitle(value)]),false);
    const prefField=(key,label)=>field(key,label||preferenceLabels[key],{money:preferenceAmounts.includes(key),max:preferenceIntegers.includes(key)?4:180});
    const preferences=details('Rent, deposit and utilities',prefSelect('rent_due','When is rent due?')+condition('pref_rent_due',area('rent_due_other','Other rent due date'))+prefField('security_deposit','Security deposit ($)')+area('utilities_exceptions','Utility payment exceptions'))+
      details('Late charges',prefField('late_after_days','Late charge begins after how many days?')+prefSelect('initial_late_basis','Initial late-charge basis')+condition('pref_late',prefField('initial_late_amount','Initial late charge (amount)'))+prefField('daily_late_amount','Daily late charge ($)'))+
      details('Animals',prefSelect('animals','Are animals permitted?')+condition('pref_animals',area('animal_restrictions','Animal restrictions')+prefField('animal_deposit','Animal deposit ($)')+prefField('animal_monthly_rent','Additional monthly animal rent ($)')+prefField('animal_one_time_fee','One-time animal payment ($)'))+prefField('animal_violation_initial','Initial animal-violation charge ($)')+prefField('animal_violation_daily','Daily animal-violation charge ($)'))+
      details('Yard and pool care',prefSelect('yard','Who maintains the yard?')+condition('pref_yard',area('yard_contractor','Named yard contractor'))+prefSelect('pool','Who maintains the pool or spa?')+condition('pref_pool_contractor',area('pool_contractor','Named pool or spa contractor'))+condition('pref_pool_other',area('pool_other','Other pool or spa arrangement')))+
      details('Occupancy, keybox and condition report',prefField('guests_days','Maximum guest days')+prefField('vehicle_count','Number of vehicles')+prefField('keybox_last_days','Keybox authorization during the last how many days?')+prefField('keybox_withdrawal_fee','Early keybox withdrawal fee ($)')+prefField('inventory_days','Days to deliver the inventory and condition form'))+
      details('Repairs and insurance',prefField('trip_charge','Trip charge ($)')+area('repair_phone','Emergency repair phone')+area('unrepaired_items','Items excluded from repairs')+prefField('liability_insurance','Liability insurance amount ($)'))+
      details('Replacement tenants',prefSelect('tenant_replacement_basis','Tenant-procured replacement fee basis')+condition('pref_tenant_replacement',prefField('tenant_replacement_amount','Tenant-procured replacement fee (amount)'))+prefSelect('landlord_replacement_basis','Landlord-procured replacement fee basis')+condition('pref_landlord_replacement',prefField('landlord_replacement_amount','Landlord-procured replacement fee (amount)')))+
      details('Additional rental preferences',area('lease_special_provisions','Special provisions supplied by the parties or their attorney')+area('lease_other','Other lease preferences'));
    modal.innerHTML=`<form class="hof-agreement-dialog" id="txr1102InterviewForm" novalidate>
      <div class="hof-listing-heading"><p id="txr1102Progress"></p><button type="button" data-close aria-label="Close lease interview">×</button></div><h3 id="txr1102Title">Prepare a lease listing agreement</h3>
      <section data-step="0"><h4>Who is the landlord, and which property?</h4><div class="hof-agreement-grid">
        ${field('landlord_one','Landlord 1 full legal name',{required:true})}${field('landlord_two','Landlord 2 full legal name (optional)')}${field('client_email','Landlord 1 email (optional)',{type:'email'})}${field('client_email_2','Landlord 2 email (optional)',{type:'email'})}${field('property_address','Rental property address',{required:true,wide:true})}
        ${details('Contact and legal description',field('client_address','Landlord mailing address')+field('client_city_state_zip','Landlord city, state and ZIP')+field('client_phone','Landlord phone')+['lot','block','subdivision','city','county'].map(k=>field(k,k[0].toUpperCase()+k.slice(1))).join(''))}
        ${details('Brokerage notice contacts',`<p class="hof-agreement-wide">${escape(context.brokerage?.name||'Check the brokerage name and license in your profile.')} — review the notice contacts for this agreement.</p>`+Object.keys(noticeLimits).map(key=>field('broker_notice_'+key,({address:'Mailing address',city_state_zip:'City, state and ZIP',phone:'Phone',email:'Notice email',email_2:'Additional notice email (optional)'})[key],{max:noticeLimits[key],type:key.includes('email')?'email':'text'})).join(''))}
      </div></section>
      <section data-step="1"><h4>What are the agreed terms and compensation?</h4><div class="hof-agreement-grid">
        ${field('listing_price','Monthly rent ($)',{required:true,money:true})}${field('lease_min_months','Minimum lease term (months)',{required:true,max:4})}${field('lease_max_months','Maximum lease term (months)',{required:true,max:4})}${field('term_start','Listing starts',{required:true,type:'date'})}${field('term_end','Listing ends',{required:true,type:'date'})}
        <p class="hof-agreement-wide hof-listing-note">Compensation is negotiable. Enter the amounts agreed with the landlord, including zero when applicable.</p>
        ${select('fee_scope','What does the listing compensation cover?')}${compensation('fee','How is the listing fee calculated?')}
        ${condition('cobroker',select('cobroker_basis','How is the other broker’s share calculated?')+field('cobroker_amount','Other broker’s share',{required:true,money:true}))}
        ${compensation('renewal','Compensation if a lease is renewed or extended')}${compensation('sale_fee','Compensation if the property is sold')}
        ${details('Expenses and protection period',area('reimbursable_expenses','Agreed reimbursable expenses (optional)')+field('protection_days','Protection period (days)',{max:4})+field('payment_county','County where compensation is paid'))}
      </div></section>
      <section data-step="2"><h4>How should the property be marketed?</h4><div class="hof-agreement-grid">
        ${select('mls_filing','When should the listing be filed in the MLS?')}${condition('delay',field('mls_delay_days','Delay (days)',{required:true,max:4})+area('mls_delay_purpose','Purpose of the delay'))}${condition('internet',select('internet_display','What may be displayed online?'))}${select('keybox','May a keybox be used?')}${field('scheduling_companies','Showing service or scheduling company (optional)',{wide:true})}${select('intermediary','If the broker also represents a tenant, what does the landlord authorize?')}
      </div></section>
      <section data-step="3"><h4>What should the property agreement reflect?</h4><div class="hof-agreement-grid">
        ${select('hoa','Is mandatory owners’ association membership required?')}${select('make_ready','What make-ready work may the broker arrange?')}${condition('make_ready',field('make_ready_limit','Maximum authorized make-ready spending ($)',{required:true,money:true})+area('make_ready_service_fee','Agreed make-ready service fee, including zero'))}
        ${area('non_real_estate_items','Included appliances or other non-real-estate items (optional)')}${area('exclusions','Items excluded from the lease (optional)')}
        ${details('Landlord representations and additional terms',['financial_exceptions','liens','common_area_fees','health_safety_conditions','special_provisions'].map(key=>area(key,({financial_exceptions:'Financial-obligation exceptions',liens:'Liens or encumbrances',common_area_fees:'Optional common-area fees',health_safety_conditions:'Health or safety conditions supplied by the landlord',special_provisions:'Special provisions supplied by the parties or their attorney'})[key]+' (optional)')).join(''))}
      </div></section>
      <section data-step="4"><h4>Which related documents and rental preferences apply?</h4><div class="hof-agreement-grid">
        ${select('built_before_1978','Was the home built before 1978?',[['unanswered','Not yet confirmed'],['yes','Yes'],['no','No']],true)}
        <p class="hof-agreement-wide hof-listing-note">Rental flood disclosure is always requested. Lease lead disclosure stays requested until the home is confirmed to be newer. Landlords complete unconfirmed disclosure answers during signing. Tenant signatures, receipt acknowledgements, and delivery of reports or pamphlets remain separate.</p>
        ${details('Related-document checklist',`<fieldset class="hof-listing-checks"><legend>Documents that apply</legend>${documentChoices.filter(([code])=>!['B','C','L'].includes(code)).map(([code,label])=>`<label><input type="checkbox" name="addenda" value="${code}"> ${escape(label)}</label>`).join('')}</fieldset>`)}
        ${area('other_documents','Other related documents (optional)')}
        <p class="hof-agreement-wide hof-listing-note">Your own saved IABS is included when selected and available. Missing documents stay pending for separate preparation.</p>
        ${select('include_rental_preferences','Include the landlord’s proposed rental preferences?',[['no','No, leave rental preferences blank'],['yes','Yes, enter the landlord’s preferences']],true)}
        ${condition('preferences',`<p class="hof-agreement-wide hof-listing-note">These are landlord preferences, not an executed tenant lease. Leave unagreed terms unspecified. Confirm applicable requirements with your broker.</p>`+preferences)}
      </div></section>
      <section data-step="5"><h4>Review before preparing</h4><div id="txr1102Review"></div><div class="hof-agreement-grid">${select('signer_plan','Who will sign for the brokerage?')}</div><p class="hof-listing-note">Nothing is sent from this interview. Review the completed PDF and pending documents before requesting signatures.</p></section>
      <div id="txr1102Status" class="hof-iabs-status" role="status" aria-live="polite"></div><div class="hof-agreement-footer"><button type="button" class="btn-secondary" data-back>Back</button><button type="button" class="btn-primary" data-next>Continue</button><button type="submit" class="btn-primary" data-save>Prepare agreement</button></div></form>`;
    document.body.appendChild(modal);
    const form=modal.querySelector('form'),status=form.querySelector('#txr1102Status'),back=form.querySelector('[data-back]'),next=form.querySelector('[data-next]'),save=form.querySelector('[data-save]');
    for(const [key,value] of Object.entries(initial)) {
      if(Array.isArray(value))form.querySelectorAll(`[name="${key}"]`).forEach(input=>{input.checked=value.includes(input.value);});
      else if(form.elements.namedItem(key))form.elements.namedItem(key).value=value;
    }
    if (!saved) root.hofApplyCustomPackageClientNames?.(form, 'TXR-1102', ['landlord_one', 'landlord_two']);
    let step=0,busy=false,uncertain=false;const get=key=>form.elements.namedItem(key)?.value||'';
    const validActor=()=>{if(current(actor)&&active())return true;modal.remove();return false;};
    function sync() {
      const conditions={cobroker:get('fee_scope')==='with_other_broker',delay:get('mls_filing')==='delayed',internet:get('mls_filing')&&get('mls_filing')!=='none',make_ready:get('make_ready')&&get('make_ready')!=='not_authorized',preferences:get('include_rental_preferences')==='yes'};
      const prefs=get('include_rental_preferences')==='yes';
      Object.assign(conditions,{pref_rent_due:prefs&&get('rent_due')==='other',pref_animals:prefs&&get('animals')==='permitted',pref_yard:prefs&&get('yard')==='named_contractor',pref_pool_contractor:prefs&&get('pool')==='named_contractor',pref_pool_other:prefs&&get('pool')==='other',pref_late:prefs&&get('initial_late_basis')!=='unspecified',pref_tenant_replacement:prefs&&get('tenant_replacement_basis')!=='unspecified',pref_landlord_replacement:prefs&&get('landlord_replacement_basis')!=='unspecified'});
      for(const key of ['fee','renewal','sale_fee']){conditions[key+'_amount']=get(key+'_basis')&&get(key+'_basis')!=='other';conditions[key+'_other']=get(key+'_basis')==='other';}
      form.querySelectorAll('[data-condition]').forEach(panel=>{panel.hidden=!conditions[panel.dataset.condition];panel.querySelectorAll('input,select,textarea').forEach(control=>{control.disabled=panel.hidden||busy||uncertain;});});
      form.elements.namedItem('mls_delay_purpose').required=conditions.delay;
      form.elements.namedItem('make_ready_service_fee').required=Boolean(conditions.make_ready);
      for(const key of ['fee','renewal','sale_fee'])form.elements.namedItem(key+'_other').required=Boolean(conditions[key+'_other']);
    }
    function review() {
      const payload=collect(new root.FormData(form)),a=payload.agreementData,label=key=>choices[key]?.find(([value])=>value===a[key])?.[1]||'Not selected';
      const fee=prefix=>a[prefix+'_basis']==='other'?a[prefix+'_other']:a[prefix+'_amount']+'% · '+label(prefix+'_basis');
      const rows=[['Property',a.property_address],['Landlords',payload.clientNames.join(' · ')],['Monthly rent',a.listing_price?'$'+Number(a.listing_price).toLocaleString('en-US'):''],['Listing dates',a.term_start+' to '+a.term_end],['Lease term',a.lease_min_months+'–'+a.lease_max_months+' months'],['Listing compensation',fee('fee')],['Compensation scope',label('fee_scope')],...(a.fee_scope==='with_other_broker'?[['Other broker’s share',(a.cobroker_basis==='flat'?'$'+a.cobroker_amount:a.cobroker_amount+'%')+' · '+label('cobroker_basis')]]:[]),['Renewal compensation',fee('renewal')],['Sale compensation',fee('sale_fee')],['MLS filing',label('mls_filing')],['Online display',a.mls_filing==='none'?'Not applicable':label('internet_display')],['Make-ready authority',label('make_ready')],['Related documents requested',a.addenda.map(code=>documentChoices.find(([value])=>value===code)?.[1]).join(' · ')],['Proposed rental preferences',a.include_rental_preferences?'Included as entered; not an executed lease':'Left blank']];
      form.querySelector('#txr1102Review').innerHTML='<dl>'+rows.map(([label,value])=>`<div><dt>${escape(label)}</dt><dd>${escape(value||'Not provided')}</dd></div>`).join('')+'</dl>';
    }
    function showStep() {
      sync();form.querySelectorAll('[data-step]').forEach(panel=>{panel.hidden=Number(panel.dataset.step)!==step;});
      form.querySelector('#txr1102Progress').textContent=`Lease listing · ${step+1} of 6`;back.hidden=step===0;next.hidden=step===5;save.hidden=step!==5;
      if(step===5)review();const heading=form.querySelector(`[data-step="${step}"] h4`);heading.setAttribute('tabindex','-1');heading.focus();
    }
    function invalid(index) {
      for(const control of form.querySelector(`[data-step="${index}"]`).querySelectorAll('input,select,textarea'))if(!control.disabled&&!control.checkValidity()) {
        step=index;showStep();let parent=control.parentElement;while(parent&&parent!==form){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}control.reportValidity();return true;
      }
      return false;
    }
    const leave=()=>{if(!busy)modal.remove();};modal.querySelector('[data-close]').addEventListener('click',leave);
    modal.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();leave();}
      if(event.key==='Tab'){
        const controls=[...form.querySelectorAll('button,input,select,textarea,summary')].filter(control=>!control.disabled&&control.getClientRects().length);
        if(event.shiftKey&&document.activeElement===controls[0]){event.preventDefault();controls.at(-1)?.focus();}
        else if(!event.shiftKey&&document.activeElement===controls.at(-1)){event.preventDefault();controls[0]?.focus();}
      }
    });
    form.addEventListener('change',sync);
    next.addEventListener('click',()=>{if(!validActor()||busy||uncertain||invalid(step))return;step++;status.textContent='';showStep();});
    back.addEventListener('click',()=>{if(!validActor()||busy||uncertain)return;step=Math.max(0,step-1);status.textContent='';showStep();});
    async function openSaved(event) {
      if(!validActor()||event.currentTarget.disabled)return;const button=event.currentTarget;button.disabled=true;
      try {
        if(typeof root.hofOpenPreparedAgreement!=='function')throw new Error('Prepared documents are unavailable.');
        const opened=await root.hofOpenPreparedAgreement(saved?.id,()=>current(actor)&&button.isConnected);
        if(opened===false)throw new Error('Refresh Prepared documents and try again.');if(current(actor)&&modal.isConnected)modal.remove();
      } catch(error){if(validActor()&&modal.isConnected){status.textContent='Open Prepared documents to review your saved agreement.';button.disabled=false;status.appendChild(button);}}
    }
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(!validActor()||busy||uncertain)return;if(step!==5){next.click();return;}
      for(let index=0;index<6;index++)if(invalid(index))return;
      const payload=collect(new root.FormData(form)),error=validateTerms(payload);if(error){status.className='hof-iabs-status error';status.textContent=error;return;}
      const body={action:saved?'update_txr_1102_draft':'create_txr_1102_draft',formCode:'TXR-1102',formSourceId:approved.id,...payload};
      if(saved){body.agreementId=saved.id;body.updatedAt=saved.updated_at;}
      busy=true;back.disabled=true;save.disabled=true;save.setAttribute('aria-busy','true');form.querySelectorAll('input,select,textarea').forEach(control=>{control.disabled=true;});
      status.className='hof-iabs-status';status.textContent='Preparing your lease listing…';let response;
      try {
        response=await root.fetch('/api/admin-dashboard',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+root.hofAuth.session.access_token},body:JSON.stringify(body)});
        if(response.status>=500||response.status===409)uncertain=true;const result=await response.json();
        if(!validActor()||!modal.isConnected)return;
        if(!response.ok){uncertain=uncertain||result.refreshRequired===true||/changed in another window/i.test(result.error||'');throw new Error(result.error||'Check the lease details and try again.');}
        if(!result.agreement?.id||!result.agreement.updated_at){uncertain=true;throw new Error('The save could not be confirmed.');}
        saved=result.agreement;status.className='hof-iabs-status ready';status.textContent='Your lease listing is saved. ';save.textContent='Save changes';
        const button=document.createElement('button');button.type='button';button.className='btn-secondary';button.textContent='Review saved agreement';button.addEventListener('click',openSaved);status.appendChild(button);
      } catch(error) {
        if(!validActor()||!modal.isConnected)return;if(!response||response.ok)uncertain=true;
        status.className='hof-iabs-status error';status.textContent=uncertain?'The save could not be confirmed. Check Prepared documents before trying again. ':error.message;
        if(uncertain){const button=document.createElement('button');button.type='button';button.className='btn-secondary';button.textContent='Check saved documents';button.addEventListener('click',openSaved);status.appendChild(button);}
      } finally {
        busy=false;form.querySelectorAll('input,select,textarea').forEach(control=>{control.disabled=uncertain;});back.disabled=uncertain;save.disabled=uncertain;save.setAttribute('aria-busy','false');sync();
      }
    });
    showStep();
  }
  root.hofOpenTxr1102Draft=openInterview;
})(typeof window!=='undefined'?window:{});
