// Isolated PostgreSQL verification for the custom-document-package migration.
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
const temp = fs.mkdtempSync('/private/tmp/hof-signing-source-reservation-');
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
    await admin.query('set search_path=pg_catalog');
    const snapshotSql = fs.readFileSync(path.resolve(__dirname, '../sql/signing_source_reservation_schema_snapshot.sql'), 'utf8');
    const reviewed = (await admin.query(snapshotSql)).rows[0].schema_snapshot;
    assert.deepEqual((await admin.query('select public.hof_signing_source_reservation_schema_snapshot() s')).rows[0].s, reviewed);
    assertions += 1;
    const contractPath = path.resolve(__dirname, 'contracts/signing_source_reservations.schema.json');
    if (process.argv.includes('--write-reviewed-contract')) fs.writeFileSync(contractPath, JSON.stringify(reviewed,null,2)+'\n');
    else { assert.deepEqual(reviewed, JSON.parse(fs.readFileSync(contractPath,'utf8'))); assertions += 1; }
    const owner = randomUUID(), stranger = randomUUID();
    await admin.query('insert into auth.users values ($1),($2)', [owner, stranger]);
    const version = '2026-12-04T00:00:00.000Z';
    const nextVersion = '2026-12-04T01:00:00.000Z';
    async function source(changes = {}) {
      const id = randomUUID();
      await admin.query(`insert into public.hof_standalone_agreements
        (id,agent_user_id,status,agreement_data,signwell_document_id,updated_at) values ($1,$2,$3,$4,$5,$6)`,
        [id,changes.owner || owner,changes.status || 'draft',changes.data || {},changes.document || null,version]);
      return { id, updated_at: version };
    }
    async function packageId(agent = owner, status = 'draft') {
      const id = randomUUID();
      await admin.query(`insert into public.hof_custom_document_packages
        (id,agent_user_id,transaction_type,document_codes,client_info,status)
        values ($1,$2,'seller','["TXR-1101"]','{}',$3)`, [id,agent,status]);
      return id;
    }
    async function claim(client, target, rows, agent = owner) {
      return (await client.query('select public.hof_reserve_signing_sources($1,$2,$3) as claimed',
        [agent,target,JSON.stringify(rows)])).rows[0].claimed;
    }
    async function fails(operation, codes, label) {
      try { await operation(); assert.fail(label + ': unexpectedly succeeded'); }
      catch (error) { check(codes.includes(error.code), label + ': ' + error.code); }
    }
    async function reservationCount(id) {
      return Number((await admin.query('select count(*) as n from public.hof_signing_source_reservations where agreement_id=$1', [id])).rows[0].n);
    }
    for (const role of ['anon', 'authenticated']) {
      for (const privilege of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) {
        check(!(await admin.query("select has_table_privilege($1,'public.hof_signing_source_reservations',$2) as ok", [role,privilege])).rows[0].ok,
          role + ' has no reservation ' + privilege);
      }
      check(!(await admin.query("select has_function_privilege($1,'public.hof_reserve_signing_sources(uuid,uuid,jsonb)','EXECUTE') as ok", [role])).rows[0].ok,
        role + ' cannot reserve forms');
      await admin.query('set role ' + role);
      await fails(() => admin.query("select public.hof_reserve_signing_sources(null,null,'[]')"), ['42501'], role + ' actual RPC denial');
      await admin.query('reset role');
    }
    check((await admin.query("select relrowsecurity from pg_class where oid='public.hof_signing_source_reservations'::regclass")).rows[0].relrowsecurity,
      'Reservations have RLS');
    const rpc = (await admin.query("select prosecdef,proconfig from pg_proc where oid='public.hof_reserve_signing_sources(uuid,uuid,jsonb)'::regprocedure")).rows[0];
    check(rpc.prosecdef === false && rpc.proconfig.includes('search_path=pg_catalog'), 'RPC is invoker with pinned path');
    const guard = (await admin.query("select prosecdef,proconfig from pg_proc where oid='hof_signing_private.guard_reserved_source_update()'::regprocedure")).rows[0];
    check(guard.prosecdef === true && guard.proconfig.includes('search_path=pg_catalog'), 'Narrow guard is private definer with pinned path');
    for (const role of ['anon','authenticated']) {
      check(!(await admin.query("select has_schema_privilege($1,'hof_signing_private','USAGE') as ok", [role])).rows[0].ok,
        'Private guard schema denied to ' + role);
    }
    for (const privilege of ['SELECT','INSERT']) {
      check((await admin.query("select has_table_privilege('service_role','public.hof_signing_source_reservations',$1) as ok", [privilege])).rows[0].ok,
        'Service has ' + privilege);
    }
    for (const privilege of ['UPDATE','DELETE','TRUNCATE']) {
      check(!(await admin.query("select has_table_privilege('service_role','public.hof_signing_source_reservations',$1) as ok", [privilege])).rows[0].ok,
        'Service cannot release by ' + privilege);
    }
    for (const role of ['anon','authenticated']) {
      await admin.query('set role ' + role);
      await fails(() => admin.query('select public.hof_signing_source_reservation_schema_snapshot()'), ['42501'], role + ' actual schema RPC denial');
      await admin.query('reset role');
    }
    const readSnapshot = async () => (await admin.query(snapshotSql)).rows[0].schema_snapshot;
    for (const ddl of [
      'alter table public.hof_standalone_agreements disable trigger hof_guard_reserved_source_update',
      'grant select on public.hof_signing_source_reservations to authenticated',
      'alter function hof_signing_private.guard_reserved_source_update() security invoker',
      'grant execute on function public.hof_signing_source_reservation_schema_snapshot() to public',
      'drop index public.hof_signing_source_reservations_package_idx',
    ]) {
      await admin.query('begin'); await admin.query(ddl);
      assert.notDeepEqual(await readSnapshot(), reviewed, 'Schema drift must change the reviewed contract'); assertions += 1;
      await admin.query('rollback');
    }
    const service = await connect(); await service.query('set role service_role');
    const a = await source(), b = await source(); const p = await packageId();
    check(await claim(service,p,[b,a]), 'Package can atomically reserve reversed source order');
    check(await claim(service,p,[a,b]), 'Same package can recover the same reservation in any order');
    check(await reservationCount(a.id) === 1 && await reservationCount(b.id) === 1, 'Retries create no duplicates');
    await fails(() => claim(service,null,[a]), ['23505'], 'Standalone cannot take package source');
    const otherPackage = await packageId();
    await fails(() => claim(service,otherPackage,[a]), ['23505'], 'Other package cannot take source');
    await fails(() => claim(service,p,[a]), ['23505'], 'A reserved package cannot drop source forms');
    await fails(() => service.query("update public.hof_standalone_agreements set agreement_data='{\"changed\":true}' where id=$1", [a.id]),
      ['23505'], 'Package source terms cannot change');
    await fails(() => service.query('update public.hof_standalone_agreements set agent_user_id=$2 where id=$1', [a.id,stranger]),
      ['23505'], 'Reserved source ownership cannot change');
    await fails(() => service.query('update public.hof_standalone_agreements set status=status where id=$1', [a.id]),
      ['23505'], 'Even no-op writes cannot let later triggers mutate a packaged source');
    const c = await source();
    check(await claim(service,null,[c]), 'Standalone request can reserve its source');
    await fails(() => claim(service,otherPackage,[c]), ['23505'], 'Package cannot take standalone source');
    await service.query("update public.hof_standalone_agreements set status='failed',updated_at=$2 where id=$1", [c.id,nextVersion]);
    check(await claim(service,null,[{id:c.id,updated_at:nextVersion}]), 'Existing standalone retry uses its current version');
    const browser = await connect();
    // A real untrusted session, not a superuser merely using SET ROLE.
    await browser.query('set session authorization authenticated');
    await browser.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
    const ownUnclaimed = await source();
    await browser.query("update public.hof_standalone_agreements set status='failed' where id=$1",[ownUnclaimed.id]);
    check(true,'Existing authenticated owner update remains possible for an unclaimed form');
    await fails(() => browser.query("update public.hof_standalone_agreements set status='failed' where id=$1",[a.id]), ['23505'],
      'Authenticated owner cannot edit a packaged source through a direct write');
    await browser.query("select set_config('request.jwt.claim.sub',$1,false)",[stranger]);
    await fails(() => browser.query("update public.hof_standalone_agreements set status='draft' where id=$1",[ownUnclaimed.id]), ['42501'],
      'Private definer guard verifies actual authenticated ownership');
    const fresh = await source(), taken = await source();
    check(await claim(service,null,[taken]), 'Competing standalone source is reserved');
    const rollbackPackage = await packageId();
    await fails(() => claim(service,rollbackPackage,[fresh,taken]), ['23505'], 'Conflicting batch rolls back every source');
    check(await reservationCount(fresh.id) === 0, 'No partial reservation remains after batch conflict');
    const missing = {id:randomUUID(),updated_at:version};
    await fails(() => claim(service,otherPackage,[missing]), ['42501'], 'Missing source refused');
    const foreign = await source({owner:stranger});
    await fails(() => claim(service,otherPackage,[foreign]), ['42501'], 'Foreign source refused');
    const foreignPackage = await packageId(stranger);
    await fails(() => claim(service,foreignPackage,[fresh]), ['42501'], 'Foreign package refused');
    const sentPackage = await packageId(owner,'sent');
    await fails(() => claim(service,sentPackage,[fresh]), ['42501'], 'Sent package cannot reserve new sources');
    for (const rows of [null,{},[],[a,a],Array(9).fill(a),[{id:fresh.id}], [{id:fresh.id,updated_at:version,extra:true}],['bad']]) {
      await fails(() => claim(service,otherPackage,rows), ['22023'], 'Invalid bounded source selection');
    }
    for (const changes of [{document:'existing-provider'}, {data:{_hof_signature_delivery:{version:1}}}, {status:'signed'}]) {
      const used = await source(changes); const target = await packageId();
      await fails(() => claim(service,target,[used]), ['23505'], 'Existing delivery cannot be repackaged');
    }
    await fails(() => claim(service,otherPackage,[{id:fresh.id,updated_at:nextVersion}]), ['40001'], 'Stale review version refused');
    check(await reservationCount(fresh.id) === 0, 'Stale review leaves no reservation');

    // Race real independent PostgreSQL sessions. Exactly one destination wins.
    const left = await connect(), right = await connect();
    await left.query('set role service_role'); await right.query('set role service_role');
    for (const mode of ['package/package','package/standalone']) {
      const forms = [await source()]; if (mode === 'package/package') forms.push(await source());
      const targetLeft = await packageId(), targetRight = mode === 'package/package' ? await packageId() : null;
      const results = await Promise.allSettled([claim(left,targetLeft,forms), claim(right,targetRight,[...forms].reverse())]);
      check(results.filter(r => r.status === 'fulfilled' && r.value === true).length === 1, mode + ' has exactly one winner');
      check(results.filter(r => r.status === 'rejected' && r.reason.code === '23505').length === 1, mode + ' loser fails safely');
      for (const form of forms) check(await reservationCount(form.id) === 1, mode + ' one durable destination per source');
    }
    async function waiting(pid) {
      for (let i=0;i<40;i++) {
        const state = (await admin.query('select wait_event_type from pg_stat_activity where pid=$1',[pid])).rows[0];
        if (state?.wait_event_type === 'Lock') return;
        await pause(50);
      }
      throw Error('Expected source-row lock wait was not observed');
    }
    const editor = await connect(); await editor.query('set role service_role');
    const changed = await source(), changedPackage = await packageId();
    await editor.query('begin');
    await editor.query('update public.hof_standalone_agreements set updated_at=$2 where id=$1',[changed.id,nextVersion]);
    const waitingClaim = claim(left,changedPackage,[changed]).then(value=>({value}),error=>({error}));
    await waiting(left.processID); check(true,'Source edit holds a real row lock against package reservation');
    await editor.query('commit');
    check((await waitingClaim).error?.code === '40001','Version is rechecked after waiting for a concurrent edit');
    check(await reservationCount(changed.id) === 0,'Concurrent edit produces no stale source claim');
    const frozen = await source(), frozenPackage = await packageId();
    await left.query('begin'); check(await claim(left,frozenPackage,[frozen]),'Uncommitted reservation succeeds');
    const waitingUpdate = right.query("update public.hof_standalone_agreements set status='failed' where id=$1",[frozen.id])
      .then(value=>({value}),error=>({error}));
    await waiting(right.processID); check(true,'Concurrent standalone write waits on reserved source row');
    await left.query('commit');
    check((await waitingUpdate).error?.code === '23505','Trigger sees newly committed reservation before allowing update');

    await service.query('delete from public.hof_custom_document_packages where id=$1',[p]);
    check(await reservationCount(a.id) === 1,'Deleting a package cannot free an uncertain signing source');
    await fails(() => claim(service,null,[a]), ['23505'], 'Deleted package source remains protected');
    await service.query('delete from public.hof_standalone_agreements where id=$1',[a.id]);
    check(await reservationCount(a.id) === 0,'Explicit source deletion cleans its orphan reservation');
    await admin.query('delete from auth.users where id=$1',[owner]);
    check(Number((await admin.query('select count(*) n from public.hof_signing_source_reservations where agent_user_id=$1',[owner])).rows[0].n)===0,
      'Account deletion cascades without a reservation dead end');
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
