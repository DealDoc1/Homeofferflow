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
const temp = fs.mkdtempSync('/private/tmp/hof-custom-package-schema-');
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

    const migration = fs.readFileSync(path.resolve(__dirname,
      '../../supabase/migrations/20261023231729_custom_document_packages.sql'), 'utf8');
    const snapshotSql = fs.readFileSync(path.resolve(__dirname,
      '../sql/custom_document_package_schema_snapshot.sql'), 'utf8');
    const readSnapshot = async () => (await admin.query(snapshotSql)).rows[0].schema_snapshot;
    const readinessMigration = fs.readFileSync(path.resolve(__dirname,
      '../../supabase/migrations/20261205021444_custom_document_package_schema_snapshot.sql'), 'utf8');
    await admin.query(readinessMigration);
    const readRpcSnapshot = async (client = admin) => (await client.query(
      'select public.hof_custom_document_package_schema_snapshot() as schema_snapshot')).rows[0].schema_snapshot;
    check((await readRpcSnapshot()).exists === false, 'Readiness RPC reports an absent table');
    const routine = (await admin.query(`select prosecdef, provolatile, proconfig from pg_proc
      where oid='public.hof_custom_document_package_schema_snapshot()'::regprocedure`)).rows[0];
    check(routine.prosecdef === false && routine.provolatile === 's', 'Readiness RPC is stable security invoker');
    check(routine.proconfig.includes('search_path=pg_catalog'), 'Readiness RPC pins its search path');
    for (const [role, expected] of [['anon', false], ['authenticated', false], ['service_role', true]]) {
      check((await admin.query("select has_function_privilege($1,$2,'EXECUTE') as allowed",
        [role, 'public.hof_custom_document_package_schema_snapshot()'])).rows[0].allowed === expected,
      `${role} readiness RPC access is ${expected ? 'granted' : 'denied'}`);
    }

    check((await readSnapshot()).exists === false, 'Read-only audit reports an absent table without error');
    await admin.query(migration);
    const reviewedSnapshot = await readSnapshot();
    assert.deepEqual(await readRpcSnapshot(), reviewedSnapshot);
    assertions += 1;

    check(reviewedSnapshot.exists === true, 'Read-only audit sees the migrated package table');
    await admin.query('begin read only');
    try {
      assert.deepEqual(await readSnapshot(), reviewedSnapshot);
      assertions += 1;
    } finally { await admin.query('rollback'); }

    check(reviewedSnapshot.rls.enabled, 'RLS is enabled');
    check(!reviewedSnapshot.rls.forced, 'RLS is not forced on service-role operations');
    check(reviewedSnapshot.policies.length === 0, 'No browser row policy is installed');
    check(reviewedSnapshot.publicGrants.length === 0, 'Default PUBLIC access is revoked');
    const journalColumn = (await admin.query(`
      select data_type, is_nullable
      from information_schema.columns
      where table_schema='public' and table_name='hof_custom_document_packages'
        and column_name='signwell_delivery_journal'
    `)).rows[0];
    check(journalColumn?.data_type === 'jsonb' && journalColumn.is_nullable === 'YES',
      'Package delivery journal is nullable JSONB');
    const requestColumn = (await admin.query(`
      select data_type, is_nullable
      from information_schema.columns
      where table_schema='public' and table_name='hof_custom_document_packages'
        and column_name='client_request_id'
    `)).rows[0];
    check(requestColumn?.data_type === 'uuid' && requestColumn.is_nullable === 'YES',
      'Client request id is optional UUID for backward compatibility');
    const requestIndex = (await admin.query(`
      select indexdef from pg_indexes
      where schemaname='public' and tablename='hof_custom_document_packages'
        and indexname='hof_custom_document_packages_agent_request_idx'
    `)).rows[0]?.indexdef || '';
    check(requestIndex.includes('UNIQUE') && requestIndex.includes('agent_user_id, client_request_id')
      && requestIndex.includes('client_request_id IS NOT NULL'),
    'Client request keys are unique per agent when supplied');

    for (const [role, privilege, expected] of [
      ['anon', 'SELECT', false], ['anon', 'INSERT', false], ['anon', 'UPDATE', false],
      ['authenticated', 'SELECT', false], ['authenticated', 'INSERT', false],
      ['authenticated', 'UPDATE', false], ['authenticated', 'DELETE', false],
      ['service_role', 'SELECT', true], ['service_role', 'INSERT', true],
      ['service_role', 'UPDATE', true], ['service_role', 'DELETE', true],
    ]) {
      const result = await admin.query(
        'select has_table_privilege($1, $2, $3) as allowed',
        [role, 'public.hof_custom_document_packages', privilege],
      );
      check(result.rows[0].allowed === expected, `${role} ${privilege} privilege is ${expected ? 'granted' : 'denied'}`);
    }

    const owner = randomUUID();
    const otherOwner = randomUUID();
    const packageId = randomUUID();
    await admin.query('insert into auth.users(id) values ($1), ($2)', [owner, otherOwner]);
    const base = {
      id: packageId, agent_user_id: owner, transaction_type: 'buyer',
      document_codes: ['TXR-1507', 'TREC-38-8'],
      client_info: { parties: [{ name: 'Jordan Buyer', email: 'jordan@example.test' }] },
    };
    const service = await connect();
    await service.query('set role service_role');
    assert.deepEqual(await readRpcSnapshot(service), reviewedSnapshot);
    assertions += 1;

    await service.query(`insert into public.hof_custom_document_packages
      (id, agent_user_id, transaction_type, document_codes, client_info)
      values ($1, $2, $3, $4::jsonb, $5::jsonb)`,
    [base.id, base.agent_user_id, base.transaction_type,
      JSON.stringify(base.document_codes), JSON.stringify(base.client_info)]);
    await service.query(`update public.hof_custom_document_packages
      set signwell_delivery_journal = '{"status":"draft"}'::jsonb where id = $1`, [packageId]);
    const saved = await service.query(`select id, signwell_delivery_journal
      from public.hof_custom_document_packages where id = $1 and agent_user_id = $2`, [packageId, owner]);
    check(saved.rows[0]?.signwell_delivery_journal?.status === 'draft',
      'Server role can create a draft and read back its delivery journal');

    const agent = await connect();
    await agent.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
    await agent.query('set role authenticated');
    await assert.rejects(() => readRpcSnapshot(agent), error => error.code === '42501');
    assertions += 1;

    await assert.rejects(() => agent.query('select id from public.hof_custom_document_packages'),
      error => error.code === '42501');
    assertions += 1;
    await assert.rejects(() => agent.query(
      'select signwell_delivery_journal from public.hof_custom_document_packages where id = $1', [packageId]),
    error => error.code === '42501');
    assertions += 1;
    await assert.rejects(() => agent.query(`insert into public.hof_custom_document_packages
      (agent_user_id, transaction_type, document_codes, client_info)
      values ($1, 'buyer', '["TXR-1507"]'::jsonb, '{}'::jsonb)`, [owner]),
    error => error.code === '42501');
    assertions += 1;
    await assert.rejects(() => agent.query(
      'update public.hof_custom_document_packages set status = $1 where id = $2', ['sent', packageId]),
    error => error.code === '42501');
    assertions += 1;
    await agent.query('reset role');

    for (const invalid of [
      { transaction_type: 'buyer_agent' },
      { document_codes: '{}' },
      { document_codes: '[]' },
      { client_info: '[]' },
      { catalog_version: 0 },
      { version: 0 },
      { status: 'sending' },
    ]) {
      const input = { ...base, ...invalid, id: randomUUID() };
      await assert.rejects(() => admin.query(`insert into public.hof_custom_document_packages
        (id, agent_user_id, transaction_type, document_codes, client_info, catalog_version, version, status)
        values ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8)`, [
        input.id, owner, input.transaction_type, JSON.stringify(input.document_codes),
        JSON.stringify(input.client_info), input.catalog_version ?? 1, input.version ?? 1, input.status ?? 'draft',
      ]), error => ['23514', '22P02'].includes(error.code));
      assertions += 1;
    }
    await assert.rejects(() => admin.query(`update public.hof_custom_document_packages
      set signwell_delivery_journal = '[]'::jsonb where id = $1`, [packageId]),
    error => error.code === '23514');
    assertions += 1;

    const requestId = randomUUID();
    await admin.query('update public.hof_custom_document_packages set client_request_id = $1 where id = $2',
      [requestId, packageId]);
    await assert.rejects(() => admin.query(`insert into public.hof_custom_document_packages
      (agent_user_id, client_request_id, transaction_type, document_codes, client_info)
      values ($1, $2, 'buyer', '["TXR-1507"]'::jsonb, '{}'::jsonb)`, [owner, requestId]),
    error => error.code === '23505');
    assertions += 1;
    await admin.query(`insert into public.hof_custom_document_packages
      (agent_user_id, client_request_id, transaction_type, document_codes, client_info)
      values ($1, $2, 'buyer', '["TXR-1507"]'::jsonb, '{}'::jsonb)`, [otherOwner, requestId]);
    check(true, 'Different agents may use the same client request key');

    const duplicateId = 'provider-document-fixture';
    await admin.query('update public.hof_custom_document_packages set signwell_document_id = $1 where id = $2',
      [duplicateId, packageId]);
    const secondId = randomUUID();
    await assert.rejects(() => admin.query(`insert into public.hof_custom_document_packages
      (id, agent_user_id, transaction_type, document_codes, client_info, signwell_document_id)
      values ($1, $2, 'buyer', '["TXR-1507"]'::jsonb, '{}'::jsonb, $3)`, [secondId, owner, duplicateId]),
    error => error.code === '23505');
    assertions += 1;

    for (const [label, mutation] of [
      ['missing idempotency index', 'drop index public.hof_custom_document_packages_agent_request_idx'],
      ['browser write grant', 'grant update on public.hof_custom_document_packages to authenticated'],
      ['column write grant', 'grant update (status) on public.hof_custom_document_packages to authenticated'],
      ['public read grant', 'grant select on public.hof_custom_document_packages to public'],
      ['unexpected role grant', 'create role qa_unexpected; grant select on public.hof_custom_document_packages to qa_unexpected'],
      ['unexpected browser policy', 'create policy qa_extra_read on public.hof_custom_document_packages for select to authenticated using (true)'],
      ['disabled RLS', 'alter table public.hof_custom_document_packages disable row level security'],
      ['missing delivery column', 'alter table public.hof_custom_document_packages drop column signwell_delivery_journal'],
      ['missing status constraint', 'alter table public.hof_custom_document_packages drop constraint hof_custom_document_packages_status_check'],
      ['changed version default', 'alter table public.hof_custom_document_packages alter column version set default 2'],
    ]) {
      await admin.query('begin');
      try {
        await admin.query(mutation);
        check(JSON.stringify(await readSnapshot()) !== JSON.stringify(reviewedSnapshot),
          `Read-only audit detects ${label}`);
        check(JSON.stringify(await readRpcSnapshot()) !== JSON.stringify(reviewedSnapshot),
          `Readiness RPC detects ${label}`);
      } finally { await admin.query('rollback'); }
    }
    const rowCount = (await admin.query('select count(*) from public.hof_custom_document_packages')).rows[0].count;
    await admin.query(`grant select on public.hof_custom_document_packages to authenticated;
      create policy hof_custom_document_packages_select_own
        on public.hof_custom_document_packages for select to authenticated using ((select auth.uid()) = agent_user_id)`);
    await admin.query(migration);
    check((await admin.query('select count(*) from public.hof_custom_document_packages')).rows[0].count === rowCount,
      'Reapplying the reviewed migration preserves existing synthetic rows');
    assert.deepEqual(await readSnapshot(), reviewedSnapshot);
    assertions += 1;
    const contractPath = path.resolve(__dirname, 'contracts/custom_document_package.schema.json');
    if (process.argv.includes('--write-reviewed-contract')) {
      fs.writeFileSync(contractPath, JSON.stringify(reviewedSnapshot, null, 2) + '\n');
    } else {
      assert.deepEqual(reviewedSnapshot, JSON.parse(fs.readFileSync(contractPath, 'utf8')),
        'Migration produces the checked-in reviewed schema contract');
      assertions += 1;
    }

    console.log(JSON.stringify({
      ok: true, assertions, postgres: (await admin.query('show server_version')).rows[0].server_version,
      network: 'none', production_database: 'not contacted', signing_requests: 0,
    }));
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
