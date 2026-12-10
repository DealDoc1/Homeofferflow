// Isolated PostgreSQL verification for atomic mixed-document signing reservations.
// Never accepts a connection URL or connects to a hosted database.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { randomInt, randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

const modules = process.env.HOF_PG_QA_MODULES;
if (!modules || !path.isAbsolute(modules)) {
  throw Error('Set HOF_PG_QA_MODULES to an absolute local node_modules directory.');
}
const { Client } = require(path.join(modules, 'pg'));
const binaries = path.join(modules, '@embedded-postgres/darwin-arm64/native/bin');
const temp = fs.mkdtempSync('/private/tmp/hof-disclosure-reservation-');
const data = path.join(temp, 'data');
const port = randomInt(55100, 55999);
const clients = [];
let server;
let serverLog = '';
let assertions = 0;

const check = (condition, message) => {
  assert.ok(condition, message);
  assertions += 1;
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function connect() {
  const client = new Client({
    host: temp, port, user: 'hof_qa', database: 'postgres',
    connectionTimeoutMillis: 1200, query_timeout: 8000,
  });
  await client.connect();
  clients.push(client);
  await client.query("set statement_timeout='8s'");
  return client;
}

async function main() {
  try {
    execFileSync(path.join(binaries, 'initdb'), [
      '-D', data, '-U', 'hof_qa', '--auth-local=trust', '--auth-host=reject',
      '--no-locale', '-E', 'UTF8', '--no-sync',
    ], { stdio: 'pipe' });
    server = spawn(path.join(binaries, 'postgres'), [
      '-D', data, '-k', temp, '-p', String(port), '-c', 'listen_addresses=',
      '-c', 'unix_socket_permissions=0700', '-c', 'shared_buffers=16MB',
      '-c', 'max_connections=12',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    server.stdout.on('data', chunk => { serverLog += chunk; });
    server.stderr.on('data', chunk => { serverLog += chunk; });
    const admin = await (async () => {
      for (let attempt = 0; attempt < 80; attempt += 1) {
        try { return await connect(); } catch (error) {
          if (server.exitCode !== null) throw Error(`Local PostgreSQL stopped: ${serverLog.slice(-1200)}`);
          await pause(100);
        }
      }
      throw Error(`Local PostgreSQL did not become ready: ${serverLog.slice(-1200)}`);
    })();
    check((await admin.query('show listen_addresses')).rows[0].listen_addresses === '',
      'Database has no TCP listener');

    await admin.query(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema public to anon, authenticated, service_role;
      alter default privileges in schema public
        grant all on tables to anon, authenticated, service_role;
      alter default privileges grant select on tables to public;
      grant usage on schema auth to authenticated, service_role;
      grant execute on function auth.uid() to authenticated, service_role;
    `);

    await admin.query(`
      create table public.hof_standalone_agreements (
        id uuid primary key,
        agent_user_id uuid not null references auth.users(id) on delete cascade,
        status text not null default 'draft',
        agreement_data jsonb not null default '{}',
        signwell_document_id text,
        updated_at timestamptz not null
      );
      grant all on public.hof_standalone_agreements to service_role;
    `);
    await admin.query(fs.readFileSync(path.resolve(__dirname,
      '../../supabase/migrations/20261023231729_custom_document_packages.sql'), 'utf8'));
    const files = fs.readdirSync(path.resolve(__dirname, '../../supabase/migrations'))
      .filter(name => name.endsWith('_signing_source_reservations.sql'));
    check(files.length === 1, 'Exactly one reviewed source-reservation migration');
    await admin.query(fs.readFileSync(path.resolve(__dirname, '../../supabase/migrations', files[0]), 'utf8'));
    await admin.query(
      "create table public.hof_seller_disclosure_drafts ("+
      "id uuid primary key, agent_user_id uuid not null references auth.users(id) on delete cascade, brokerage_id uuid not null,"+
      "property_address text not null,seller_names jsonb not null,buyer_names jsonb not null,"+
      "disclosure_source_id uuid not null,water_source_id uuid,disclosure_source_revision text not null,water_source_revision text,"+
      "status text not null default 'draft',response_data jsonb not null default '{}',water_rights_data jsonb not null default '{}',"+
      "signwell_document_id text,seller_review_attested boolean not null default false,"+
      "seller_review_attested_at timestamptz,seller_review_attested_by uuid,signature_packet_id uuid,"+
      "updated_at timestamptz not null default now());"+
      "create table public.hof_seller_disclosure_review_links ("+
      "id uuid primary key,draft_id uuid not null references public.hof_seller_disclosure_drafts(id) on delete cascade,"+
      "agent_user_id uuid not null,brokerage_id uuid not null,seller_email text not null,seller_name text,seller_index int,"+
      "token_hash text unique,verification_code_hash text,revoked_at timestamptz,seller_attested_at timestamptz,seller_attested_name text,"+
      "last_viewed_at timestamptz);"+
      "alter table public.hof_seller_disclosure_drafts enable row level security;"+
      "create policy own on public.hof_seller_disclosure_drafts for all to authenticated "+
      "using(agent_user_id=auth.uid()) with check(agent_user_id=auth.uid());"+
      "alter table public.hof_seller_disclosure_review_links enable row level security;"+
      "grant select,insert,update,delete on public.hof_seller_disclosure_drafts to authenticated;"+
      "grant all on public.hof_seller_disclosure_drafts,public.hof_seller_disclosure_review_links to service_role;"
    );
    await admin.query("create table public.hof_offers(id uuid primary key,user_id uuid,offer_data jsonb not null default '{}',signwell_document_id text);"+
      "grant all on public.hof_offers to service_role;");
    for (const file of ['20261015164510_seller_disclosure_review_revision_binding.sql',
      '20261020140935_bind_reviewed_disclosure_to_purchase.sql',
      '20261206053319_disclosure_signing_reservations.sql']) {
      await admin.query(fs.readFileSync(path.resolve(__dirname, '../../supabase/migrations',file),'utf8'));
    }
    await admin.query('set search_path=pg_catalog');
    const snapshotSql=fs.readFileSync(path.resolve(__dirname,'../sql/disclosure_signing_reservation_schema_snapshot.sql'),'utf8');
    const reviewed=(await admin.query(snapshotSql)).rows[0].schema_snapshot;
    assert.deepEqual((await admin.query('select public.hof_disclosure_signing_reservation_schema_snapshot() s')).rows[0].s,reviewed);
    assertions++;
    const contractPath=path.resolve(__dirname,'contracts/disclosure_signing_reservations.schema.json');
    if(process.argv.includes('--write-reviewed-contract')) fs.writeFileSync(contractPath,JSON.stringify(reviewed,null,2)+'\n');
    else {assert.deepEqual(reviewed,JSON.parse(fs.readFileSync(contractPath,'utf8')));assertions++;}
    for(const ddl of [
      'alter table public.hof_seller_disclosure_review_links disable trigger hof_reserved_disclosure_review_guard',
      'alter table public.hof_seller_disclosure_drafts disable trigger hof_reserved_disclosure_update_guard',
      'grant select on public.hof_disclosure_signing_reservations to authenticated',
      'alter function hof_signing_private.guard_reserved_disclosure_review() security invoker',
      'grant execute on function public.hof_reserve_document_signing_sources(uuid,uuid,jsonb,jsonb) to public',
      'drop index public.hof_disclosure_signing_reservations_package_idx',
    ]) {
      await admin.query('begin');await admin.query(ddl);
      assert.notDeepEqual((await admin.query(snapshotSql)).rows[0].schema_snapshot,reviewed);assertions++;
      await admin.query('rollback');
    }
    const owner=randomUUID(), stranger=randomUUID(), brokerage=randomUUID();
    await admin.query('insert into auth.users values ($1),($2)',[owner,stranger]);
    const render='fictional-reviewed-render-v1';
    const version='2026-12-05T00:00:00.000Z';
    const service=await connect(); await service.query('set role service_role');
    const left=await connect(); await left.query('set role service_role');
    const right=await connect(); await right.query('set role service_role');
    async function fails(operation,codes,label) {
      let error;
      try {await operation();} catch(e) {error=e;}
      check(error && codes.includes(error.code),label+': '+(error?.code || 'unexpected success'));
    }
    async function draft(changes={}) {
      const id=randomUUID(), agent=changes.owner || owner;
      await admin.query('insert into public.hof_seller_disclosure_drafts '+
        '(id,agent_user_id,brokerage_id,property_address,seller_names,buyer_names,disclosure_source_id,disclosure_source_revision) '+
        "values($1,$2,$3,'100 Fictional QA Lane',$4,$5,$6,'qa-source')",
        [id,agent,brokerage,JSON.stringify(changes.sellers || ['QA Seller One']),JSON.stringify(changes.buyers || []),randomUUID()]);
      let row=(await admin.query('select * from public.hof_seller_disclosure_drafts where id=$1',[id])).rows[0];
      const links=[];
      for(let index=0;index<row.seller_names.length;index++) {
        const link=randomUUID(); links.push(link);
        await admin.query('insert into public.hof_seller_disclosure_review_links '+
          '(id,draft_id,agent_user_id,brokerage_id,seller_email,seller_name,seller_index,token_hash,'+
          'verification_code_hash,review_content_revision,review_render_revision,seller_attested_at,seller_attested_name) '+
          "values($1,$2,$3,$4,'qa@example.test',$5,$6,$7,'fictional-code',$8,$9,now(),$5)",
          [link,id,agent,brokerage,row.seller_names[index],index+1,randomUUID(),row.review_content_revision,render]);
      }
      await admin.query('update public.hof_seller_disclosure_drafts set seller_review_attested=true,'+
        'seller_review_attested_at=now(),seller_review_attested_by=$2,seller_review_render_revision=$3 where id=$1',[id,agent,render]);
      row=(await admin.query("select *,to_char(updated_at at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') exact_version "+
        'from public.hof_seller_disclosure_drafts where id=$1',[id])).rows[0];
      return {id,updated_at:row.exact_version,review_content_revision:row.review_content_revision,review_render_revision:render,links};
    }
    async function bindPurchase(client, disclosure, agent=owner) {
      const id=randomUUID();
      await client.query('insert into public.hof_offers(id,user_id) values($1,$2)',[id,agent]);
      const data={
        address:'100 Fictional QA Lane',seller1Name:'QA Seller One',buyer1:'QA Buyer',buyerEmail:'buyer@example.test',
        purchaseSellerDisclosureId:disclosure.id,
        _hof_signature_delivery:{
          document_id:'fictional-purchase-request',phase:'prepared',
          recipients:[{id:'1',name:'QA Buyer',email:'buyer@example.test'},{id:'3',name:'QA Seller One',email:'qa@example.test'}],
          seller_disclosure:{id:disclosure.id,offer_id:id,user_id:agent,fingerprint:'a'.repeat(64),
            revision:disclosure.review_content_revision,render_revision:disclosure.review_render_revision},
        },
      };
      await client.query("update public.hof_offers set signwell_document_id='fictional-purchase-request',offer_data=$2 where id=$1",
        [id,JSON.stringify(data)]);
      return id;
    }
    const ref=d=>Object.fromEntries(Object.entries(d).filter(([key])=>key!=='links'));
    async function agreement(changes={}) {
      const id=randomUUID();
      await admin.query('insert into public.hof_standalone_agreements(id,agent_user_id,updated_at) values($1,$2,$3)',
        [id,changes.owner || owner,version]);
      return {id,updated_at:version};
    }
    async function packet(changes={}) {
      const id=randomUUID();
      await admin.query('insert into public.hof_custom_document_packages '+
        '(id,agent_user_id,transaction_type,document_codes,client_info,status) values($1,$2,$3,$4,$5,$6)',
        [id,changes.owner || owner,changes.type || 'seller','["TXR-1101","TREC-55-1"]',
          JSON.stringify({parties:(changes.sellers || ['QA Seller One']).map(name=>({name,email:'qa@example.test'})),
            propertyAddress:changes.address || '100 Fictional QA Lane'}),changes.status || 'draft']);
      return id;
    }
    const claim=(client,p,agreements=[],disclosures=[],agent=owner)=>client.query(
      'select public.hof_reserve_document_signing_sources($1,$2,$3,$4) ok',
      [agent,p,JSON.stringify(agreements),JSON.stringify(disclosures.map(ref))]);
    const count=async(table,column,id)=>Number((await admin.query('select count(*) n from public.'+table+' where '+column+'=$1',[id])).rows[0].n);
    async function waiting(client) {
      for(let i=0;i<70;i++) {
        const state=(await admin.query('select wait_event_type from pg_stat_activity where pid=$1',[client.processID])).rows[0];
        if(state?.wait_event_type==='Lock') {check(true,'Competing transaction waits for actual row lock');return;}
        await pause(25);
      }
      throw Error('Expected independent row-lock contention');
    }
    for(const role of ['anon','authenticated']) {
      for(const privilege of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) {
        check(!(await admin.query("select has_table_privilege($1,'public.hof_disclosure_signing_reservations',$2) ok",
          [role,privilege])).rows[0].ok,role+' cannot '+privilege+' claims');
      }
      await admin.query('set role '+role);
      await fails(()=>claim(admin,null),['42501'],role+' cannot call reservation RPC');
      await admin.query('reset role');
    }
    for(const privilege of ['UPDATE','DELETE','TRUNCATE']) {
      check(!(await admin.query("select has_table_privilege('service_role','public.hof_disclosure_signing_reservations',$1) ok",
        [privilege])).rows[0].ok,'Service cannot release claims through '+privilege);
    }
    check((await admin.query("select relrowsecurity from pg_class where oid='public.hof_disclosure_signing_reservations'::regclass")).rows[0].relrowsecurity,'RLS enabled');
    for(const name of ['guard_reserved_disclosure_update','guard_reserved_disclosure_review']) {
      const fn=(await admin.query('select prosecdef,proconfig from pg_proc where oid=$1::regprocedure',
        ['hof_signing_private.'+name+'()'])).rows[0];
      check(fn.prosecdef && fn.proconfig.includes('search_path=pg_catalog'),'Private rejecting trigger has pinned path');
    }
    const fn=(await admin.query("select prosecdef,proconfig from pg_proc where oid='public.hof_reserve_document_signing_sources(uuid,uuid,jsonb,jsonb)'::regprocedure")).rows[0];
    check(!fn.prosecdef && fn.proconfig.includes('search_path=pg_catalog'),'Reservation RPC uses caller privileges');
    for(const [agreements,disclosures] of [[null,[]],[[],null],[[],[]],[[],[{}]],[[],[{id:'invalid'}]]]) {
      await fails(()=>service.query('select public.hof_reserve_document_signing_sources($1,null,$2,$3)',
        [owner,JSON.stringify(agreements),JSON.stringify(disclosures)]),['22023'],'Invalid source shape rejected');
    }
    const a=await agreement(),d=await draft(),p=await packet();
    check((await claim(service,p,[a],[d])).rows[0].ok,'Mixed package reserves both types');
    check((await claim(service,p,[a],[d])).rows[0].ok,'Same package retries without duplicates');
    await fails(()=>claim(service,null,[],[d]),['23505'],'Standalone cannot reuse package disclosure');
    await fails(()=>claim(service,p,[a],[]),['23505'],'Cannot omit reserved disclosure');
    await fails(()=>claim(service,p,[],[d]),['23505'],'Cannot omit reserved agreement');
    const added=await draft();
    await fails(()=>claim(service,p,[a],[d,added]),['23505'],'Cannot extend already reserved disclosure set');
    await fails(()=>service.query("update public.hof_seller_disclosure_drafts set status=status where id=$1",[d.id]),['23505'],'Package freezes even no-op source writes');
    await fails(()=>bindPurchase(service,d),['23505'],'Actual purchase binder cannot take a packaged source');
    await fails(()=>service.query('update public.hof_seller_disclosure_review_links set revoked_at=now() where id=$1',[d.links[0]]),['23505'],'Cannot revoke proof already used by package');
    await fails(()=>service.query('delete from public.hof_seller_disclosure_review_links where id=$1',[d.links[0]]),['23505'],'Cannot delete proof already used by package');
    await service.query('update public.hof_seller_disclosure_review_links set last_viewed_at=now() where id=$1',[d.links[0]]);
    check(true,'Review telemetry remains usable');
    const sharedId=await draft(),awaitablePacketForInvalid=await packet();
    await admin.query('insert into public.hof_standalone_agreements(id,agent_user_id,updated_at) values($1,$2,$3)',
      [sharedId.id,owner,version]);
    check((await claim(service,await packet(),[{id:sharedId.id,updated_at:version}],[sharedId])).rows[0].ok,
      'Same UUID in separate source tables retains both reservations');
    await fails(()=>claim(service,awaitablePacketForInvalid,[],[added,added]),['22023'],'Duplicate disclosure references rejected');
    const two=await draft({sellers:['QA Seller One','QA Seller Two']});
    check((await claim(service,await packet({sellers:['QA Seller One','QA Seller Two']}),[],[two])).rows[0].ok,'Both sellers reviewed current content');
    for(const mutation of [
      {review_content_revision:randomUUID()},
      {review_render_revision:'older-render'},
      {updated_at:'2020-01-01T00:00:00Z'},
    ]) {
      const fresh=await draft(),freshAgreement=await agreement(),awaitablePacket=await packet();
      await fails(()=>claim(service,awaitablePacket,[freshAgreement],[{...fresh,...mutation}]),['40001'],'Stale disclosure fails');
      check(await count('hof_signing_source_reservations','agreement_id',freshAgreement.id)===0,'Later disclosure failure rolls back earlier agreement claim');
    }
    const revoked=await draft();
    await service.query('update public.hof_seller_disclosure_review_links set revoked_at=now() where id=$1',[revoked.links[0]]);
    await fails(async()=>claim(service,await packet(),[],[revoked]),['55000'],'Cached approval cannot replace live seller proof');
    const noProof=await draft();
    await service.query('delete from public.hof_seller_disclosure_review_links where id=$1',[noProof.links[0]]);
    await fails(async()=>claim(service,await packet(),[],[noProof]),['55000'],'Missing durable proof rejected');
    const foreign=await draft({owner:stranger});
    await fails(async()=>claim(service,await packet(),[],[foreign]),['42501'],'Other agent disclosure refused');
    await fails(async()=>claim(service,await packet({owner:stranger}),[],[await draft()]),['42501'],'Other agent package refused');
    const plain=await draft();
    for(const changes of [{type:'buyer'},{sellers:['Different QA Seller']},{address:'200 Fictional QA Lane'}]) {
      await fails(async()=>claim(service,await packet(changes),[],[plain]),['22023'],'Package must match disclosure transaction and parties');
    }
    const buyer=await draft({buyers:['QA Buyer']});
    await fails(async()=>claim(service,await packet(),[],[buyer]),['22023'],'Named buyer receipt signers cannot disappear');
    for(const column of ['signature_offer_id','signature_packet_id']) {
      const bound=await draft();
      await service.query('begin');
      if(column==='signature_offer_id') await bindPurchase(service,bound);
      else await service.query('update public.hof_seller_disclosure_drafts set '+column+'=$2 where id=$1',[bound.id,randomUUID()]);
      const current=(await service.query("select to_char(updated_at at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') v "+
        'from public.hof_seller_disclosure_drafts where id=$1',[bound.id])).rows[0].v;
      await fails(async()=>claim(service,await packet(),[],[{...bound,updated_at:current}]),['23505'],'Existing purchase binding prevents another signing request');
      await service.query('rollback');
    }
    const standalone=await draft();
    check((await claim(service,null,[],[standalone])).rows[0].ok,'Standalone can reserve reviewed disclosure');
    await service.query("update public.hof_seller_disclosure_drafts set status='sent',signwell_document_id='fictional-request',"+
      "response_data=response_data || '{\"_hof_signature_delivery\":{\"phase\":\"sent\"}}' where id=$1",[standalone.id]);
    const current=(await admin.query("select to_char(updated_at at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') v "+
      'from public.hof_seller_disclosure_drafts where id=$1',[standalone.id])).rows[0].v;
    check((await claim(service,null,[],[{...standalone,updated_at:current}])).rows[0].ok,'Standalone lifecycle and recovery allowed');
    await fails(()=>service.query('update public.hof_seller_disclosure_drafts set signature_packet_id=$2 where id=$1',
      [standalone.id,randomUUID()]),['23505'],'Standalone claim excludes later packet binding');
    await fails(()=>service.query("update public.hof_seller_disclosure_drafts set property_address='changed' where id=$1",
      [standalone.id]),['55000','23505'],'Standalone signing source content frozen');
    const actor=await connect();
    await actor.query('set session authorization authenticated');
    await actor.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
    await fails(()=>actor.query("update public.hof_seller_disclosure_drafts set status='draft' where id=$1",[d.id]),
      ['23505'],'Owner cannot bypass package reservation through direct update');
    await actor.query("select set_config('request.jwt.claim.sub',$1,false)",[stranger]);
    check((await actor.query("update public.hof_seller_disclosure_drafts set status='draft' where id=$1",[d.id])).rowCount===0,
      'RLS excludes other owners');

    const raced=await draft(),racedAgreement=await agreement(),p1=await packet(),p2=await packet();
    await left.query('begin'); await claim(left,p1,[racedAgreement],[raced]);
    const competing=claim(right,p2,[racedAgreement],[raced]).then(value=>({value}),error=>({error}));
    await waiting(right); await left.query('commit');
    check((await competing).error?.code==='23505','Only one competing package reserves mixed source set');
    check(await count('hof_disclosure_signing_reservations','disclosure_id',raced.id)===1,'Concurrent claims create one disclosure reservation');

    const proofRace=await draft(),proofPacket=await packet();
    await left.query('begin'); await claim(left,proofPacket,[],[proofRace]);
    const revoking=right.query('update public.hof_seller_disclosure_review_links set revoked_at=now() where id=$1',[proofRace.links[0]])
      .then(value=>({value}),error=>({error}));
    await waiting(right); await left.query('commit');
    check((await revoking).error?.code==='23505','Review revocation waits then sees committed signing claim');

    const revokeFirst=await draft(),revokePacket=await packet(),rollbackAgreement=await agreement();
    await left.query('begin');
    await left.query('update public.hof_seller_disclosure_review_links set revoked_at=now() where id=$1',[revokeFirst.links[0]]);
    const staleSend=claim(right,revokePacket,[rollbackAgreement],[revokeFirst]).then(value=>({value}),error=>({error}));
    await waiting(right); await left.query('commit');
    check((await staleSend).error?.code==='55000','Send waiting behind revocation rechecks current proof');
    check(await count('hof_signing_source_reservations','agreement_id',rollbackAgreement.id)===0,'Concurrent proof failure rolls back mixed claim');

    const purchaseRace=await draft(),purchasePacket=await packet();
    await left.query('begin');await claim(left,purchasePacket,[],[purchaseRace]);
    const purchaseWait=bindPurchase(right,purchaseRace).then(value=>({value}),error=>({error}));
    await waiting(right);await left.query('commit');
    check((await purchaseWait).error?.code==='23505','Purchase binder waits then respects package reservation');
    const purchaseFirst=await draft({owner:stranger}),purchaseFirstPacket=await packet({owner:stranger});
    await left.query('begin');await bindPurchase(left,purchaseFirst,stranger);
    const packageWait=claim(right,purchaseFirstPacket,[],[purchaseFirst],stranger).then(value=>({value}),error=>({error}));
    await waiting(right);await left.query('commit');
    check((await packageWait).error?.code==='40001','Package waiting behind committed purchase binding refuses stale source');
    check(await count('hof_disclosure_signing_reservations','disclosure_id',purchaseFirst.id)===0,'Purchase winner leaves no package reservation');

    const editing=await draft(),editPacket=await packet();
    await left.query('begin'); await claim(left,editPacket,[],[editing]);
    const edit=right.query("update public.hof_seller_disclosure_drafts set status=status where id=$1",[editing.id])
      .then(value=>({value}),error=>({error}));
    await waiting(right); await left.query('commit');
    check((await edit).error?.code==='23505','Concurrent source write sees newly committed claim');
    await service.query('delete from public.hof_custom_document_packages where id=$1',[p]);
    check(await count('hof_disclosure_signing_reservations','disclosure_id',d.id)===1,'Deleting package retains uncertain source claim');
    await fails(()=>claim(service,null,[],[d]),['23505'],'Deleted package cannot free source for repeat send');
    await service.query('delete from public.hof_seller_disclosure_drafts where id=$1',[d.id]);
    check(await count('hof_disclosure_signing_reservations','disclosure_id',d.id)===0,'Explicit source deletion cascades');
    await admin.query('delete from auth.users where id=$1',[owner]);
    check(Number((await admin.query('select count(*) n from public.hof_disclosure_signing_reservations where agent_user_id=$1',[owner])).rows[0].n)===0,'Account deletion cleans claims');
    console.log(JSON.stringify({ok:true,assertions,postgres:(await admin.query('show server_version')).rows[0].server_version,
      network:'none',production_database:'not contacted',signing_requests:0}));
  } finally {
    await Promise.allSettled(clients.map(client => client.end()));
    if (server && server.exitCode === null) {
      server.kill('SIGTERM');
      await new Promise(resolve => server.once('exit', resolve));
    }
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
