// Guarded PATCH-equivalent predicates, actual PostgreSQL row locks and triggers.
module.exports=async function({admin,a,b,owner,brokerage,createDraft,row,blocked,check}){
 const stamp=async id=>(await admin.query('select updated_at::text as stamp from public.hof_seller_disclosure_drafts where id=$1',[id])).rows[0].stamp;
 const save=(c,id,version,notes)=>c.query(`update public.hof_seller_disclosure_drafts set response_data=jsonb_build_object('notes',$5::text)
   where id=$1 and agent_user_id=$2 and brokerage_id=$3 and status='draft' and signwell_document_id is null
     and updated_at=$4::timestamptz and (response_data -> '_hof_signature_delivery') is null returning id`,[id,owner,brokerage,version,notes]);
 const d=await createDraft(),version=await stamp(d.id);
 await a.query('begin');check((await save(a,d.id,version,'First saved QA answers')).rowCount===1,'First editor applies one guarded save');
 let done=false;const second=save(b,d.id,version,'Stale QA answers').then(r=>{done=true;return r;});await blocked(b);check(!done,'Second editor waits for the row lock');
 await a.query('commit');check((await second).rowCount===0,'Stale editor rechecks timestamp after waiting and changes zero rows');
 check((await row(d.id)).response_data.notes==='First saved QA answers','First edit remains authoritative');
 check((await save(b,d.id,await stamp(d.id),'Explicitly reopened QA answers')).rowCount===1,'Explicit fresh version can save');
 const j=await createDraft(),journalStamp=await stamp(j.id);
 await a.query('begin');await a.query(`update public.hof_seller_disclosure_drafts set response_data='{"_hof_signature_delivery":{"phase":"creating"}}' where id=$1`,[j.id]);
 const duringClaim=save(b,j.id,journalStamp,'Must not replace signing').then(r=>r);await blocked(b);await a.query('commit');
 check((await duringClaim).rowCount===0,'Signing reservation wins without allowing a stale save');
 check((await row(j.id)).response_data._hof_signature_delivery.phase==='creating','Signing journal remains intact');
 const values=(await admin.query(`select label,(data -> '_hof_signature_delivery') is null as writable from
   (values ('absent','{}'::jsonb),('reserved','{"_hof_signature_delivery":{}}'::jsonb),('null','{"_hof_signature_delivery":null}'::jsonb)) as v(label,data)`)).rows;
 check(values.find(r=>r.label==='absent').writable&&values.filter(r=>r.label!=='absent').every(r=>!r.writable),'JSON predicate rejects reserved and explicit-null journals');
};
