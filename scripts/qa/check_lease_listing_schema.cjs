// Use HOF_PG_QA_MODULES for the existing pinned embedded PostgreSQL runtime,
// or HOF_PGLITE_MODULE for an already installed PGlite. No hosted URL is read.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

async function openDatabase() {
  if (!process.env.HOF_PG_QA_MODULES) {
    const { PGlite } = require(process.env.HOF_PGLITE_MODULE || '@electric-sql/pglite');
    return {db:new PGlite(), engine:'isolated PGlite/PostgreSQL'};
  }
  const modules=process.env.HOF_PG_QA_MODULES;
  assert.ok(path.isAbsolute(modules),'Use an absolute local node_modules directory');
  const {Client}=require(path.join(modules,'pg'));
  const {spawn,execFileSync}=require('node:child_process');
  const {randomInt}=require('node:crypto');
  const temp=fs.mkdtempSync('/private/tmp/hof-lease-schema-');
  const data=path.join(temp,'data'), bin=path.join(modules,'@embedded-postgres/darwin-arm64/native/bin');
  const port=randomInt(55100,55999);
  let server,client;
  const close=async()=>{
    if(client) await client.end();
    if(server && server.exitCode===null) {
      execFileSync(path.join(bin,'pg_ctl'),['-D',data,'-m','fast','-w','stop'],{stdio:'pipe',timeout:10000});
      await new Promise(resolve=>server.exitCode!==null?resolve():server.once('exit',resolve));
    }
    assert.equal(fs.existsSync(path.join(data,'postmaster.pid')),false,'QA database is stopped');
  };
  try {
    execFileSync(path.join(bin,'initdb'),['-D',data,'-U','hof_qa','--auth-local=trust','--auth-host=reject','--no-locale','-E','UTF8','--no-sync'],{stdio:'pipe'});
    server=spawn(path.join(bin,'postgres'),['-D',data,'-k',temp,'-p',String(port),'-c','listen_addresses=','-c','unix_socket_permissions=0700','-c','shared_buffers=16MB'],{stdio:'ignore'});
    for(let attempt=0;attempt<80;attempt++) {
      const candidate=new Client({host:temp,port,user:'hof_qa',database:'postgres',connectionTimeoutMillis:1000,query_timeout:8000});
      try {await candidate.connect();client=candidate;break;}
      catch(error) {await candidate.end().catch(()=>{});if(server.exitCode!==null)throw Error('Isolated QA database stopped');await new Promise(r=>setTimeout(r,100));}
    }
    if(!client)throw Error('Isolated QA database did not start');
    assert.equal((await client.query('show listen_addresses')).rows[0].listen_addresses,'','No TCP listener');
    await client.query("set statement_timeout='8s'");
    return {db:{query:(...args)=>client.query(...args),exec:sql=>client.query(sql),close},engine:'isolated PostgreSQL 17 (private Unix socket)'};
  } catch(error) {await close();throw error;}
}

(async()=>{
 const {db,engine}=await openDatabase();let checks=0;
 const check=(value,message)=>{assert.ok(value,message);checks++;};
 const reject=async(sql)=>{await assert.rejects(db.query(sql));checks++;};
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   grant usage on schema public to anon,authenticated,service_role;
   create table public.hof_standalone_agreements(id text primary key,form_code text not null,agent_user_id uuid,agreement_data jsonb default '{}');
   alter table public.hof_standalone_agreements enable row level security;
   grant all on public.hof_standalone_agreements to service_role;`);
  const read=name=>fs.readFileSync(path.resolve(__dirname,'../../supabase/migrations',name),'utf8');
  await db.exec(read('20261017131634_add_txr1101_listing_drafts.sql'));
  await db.exec("insert into public.hof_standalone_agreements values('preserved','TXR-1507','11111111-1111-4111-8111-111111111111','{\"saved\":\"unchanged\"}')");
  await reject("insert into public.hof_standalone_agreements(id,form_code) values('before','TXR-1102')");
  const before=(await db.query("select row_to_json(t) as value from public.hof_standalone_agreements t where id='preserved'")).rows[0].value;
  const migration=read('20261129040749_add_txr1102_lease_listing_drafts.sql');
  await db.exec(migration);
  await db.exec("insert into public.hof_standalone_agreements(id,form_code) values('lease','TXR-1102')");checks++;
  await reject("insert into public.hof_standalone_agreements(id,form_code) values('wrong','UNKNOWN')");
  const result=(await db.query('select public.hof_release_schema_readiness() as value')).rows[0].value;
  check(result.contract==='homeofferflow-release-schema-v1','Existing core contract preserved');
  check(result.sale_listing_ready===true&&result.lease_listing_ready===true,'Both listing capabilities true');
  check(!result.missing.some(v=>v.startsWith('form_code:')),'All released form codes remain admitted');
  await db.exec(migration);
  const after=(await db.query("select row_to_json(t) as value from public.hof_standalone_agreements t where id='preserved'")).rows[0].value;
  check(JSON.stringify(after)===JSON.stringify(before),'Reapply preserves saved work');
  check((await db.query("select count(*)::int as value from public.hof_standalone_agreements")).rows[0].value===2,'Reapply preserves lease row');
  for(const role of ['anon','authenticated']) {
   await db.exec('set role '+role);await reject('select * from public.hof_standalone_agreements');
   await reject("insert into public.hof_standalone_agreements(id,form_code) values('forged','TXR-1102')");
   await reject('select public.hof_release_schema_readiness()');await db.exec('reset role');
  }
  const flags=(await db.query("select relrowsecurity from pg_class where oid='public.hof_standalone_agreements'::regclass")).rows[0];
  check(flags.relrowsecurity,'RLS remains enabled');
  const fn=(await db.query("select prosecdef,proconfig from pg_proc where oid='public.hof_release_schema_readiness()'::regprocedure")).rows[0];
  check(fn.prosecdef===false&&fn.proconfig.includes('search_path=""'),'Readiness stays invoker with empty search path');
  await db.exec('set role service_role');
  check((await db.query("select count(*)::int as value from public.hof_standalone_agreements")).rows[0].value===2,'Service access preserved');
  check((await db.query('select public.hof_release_schema_readiness() as value')).rows[0].value.lease_listing_ready===true,'Service readiness callable');
  await db.exec('reset role');
  const definition=(await db.query("select pg_get_constraintdef(oid) as value from pg_constraint where conrelid='public.hof_standalone_agreements'::regclass and conname='hof_standalone_agreements_form_code_check'")).rows[0].value;
  await db.exec('alter table public.hof_standalone_agreements drop constraint hof_standalone_agreements_form_code_check;alter table public.hof_standalone_agreements add constraint hof_standalone_agreements_form_code_check '+definition+' not valid');
  await reject(migration);await db.exec('rollback');
  check((await db.query('select public.hof_release_schema_readiness() as value')).rows[0].value.lease_listing_ready===false,'Unvalidated constraint fails readiness');
  await db.exec('alter table public.hof_standalone_agreements drop constraint hof_standalone_agreements_form_code_check;alter table public.hof_standalone_agreements add constraint hof_standalone_agreements_form_code_check check (form_code is not null)');
  await reject(migration);await db.exec('rollback');
  check((await db.query("select count(*)::int as value from public.hof_standalone_agreements")).rows[0].value===2,'Unexpected constraint drift is refused without losing rows');
  console.log(JSON.stringify({engine,checks,hostedChanges:false}));
 } finally {await db.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
