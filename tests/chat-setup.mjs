// The chat fixture, through the public APIs only: tenant, organization, workspace, memberships, two inboxes, a
// widget site for the simulator and ten agents. Safe to run again. Local only; needs the identity profile,
// scripts/keycloak-dev-users.sh and a running platform-core. Node only, no packages.
//   node tests/chat-setup.mjs [tenant-key]     writes tests/chat-setup.local.json
//   node tests/chat-setup.mjs token agent01    prints an access token to paste into a simulator page
import dns from 'node:dns';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Node on Windows does not resolve *.localhost names; the gateway listens on 127.0.0.1
const lookup = dns.lookup;
dns.lookup = (host, options, callback) => lookup(host.endsWith('.localhost') ? '127.0.0.1' : host, options, callback);

const env = Object.fromEntries(readFileSync(fileURLToPath(new URL('../.env', import.meta.url)), 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const port = env.TRAEFIK_HTTP_PORT && env.TRAEFIK_HTTP_PORT !== '80' ? `:${env.TRAEFIK_HTTP_PORT}` : '';
export const API = `http://api.platform.localhost${port}`;
const AUTH = `http://${env.AUTH_HOST || 'auth.platform.localhost'}${port}`;
export const ORIGIN = 'http://chat-sim.platform.localhost';
export const AGENTS = Array.from({ length: 10 }, (_, i) => `agent${String(i + 1).padStart(2, '0')}`);

export async function token(name) {
  const response = await fetch(`${AUTH}/realms/platform-dev/protocol/openid-connect/token`, { method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'platform-core', scope: 'openid',
      client_secret: env.PLATFORM_CORE_CLIENT_SECRET, username: `${name}@example.test`,
      password: env.KEYCLOAK_TEST_USER_PASSWORD }) });
  const data = await response.json().catch(() => null);
  if (!data?.access_token) throw new Error(`sign-in of ${name} failed: ${response.status}. Run scripts/keycloak-dev-users.sh`);
  return data.access_token;
}

export async function call(method, path, { bearer, tenant, key, headers = {}, body } = {}) {
  const response = await fetch(API + path, { method, body: body && JSON.stringify(body), headers: {
    ...(bearer && { authorization: `Bearer ${bearer}` }), ...(tenant && { 'x-tenant-id': tenant }),
    ...(key && { 'idempotency-key': key }), ...(body && { 'content-type': 'application/json' }), ...headers } });
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* no body, or the gateway's plain text */ }
  return { status: response.status, data };
}

// The same, for a step that has to work
export async function must(method, path, options) {
  const { status, data } = await call(method, path, options);
  if (status >= 300) throw new Error(`${method} ${path}: ${status} ${data?.code ?? ''} ${data?.detail ?? data?.title ?? ''}`);
  return data;
}

export async function setup(tenantKey) {
  const admin = await token('admin');
  const userId = async bearer => (await must('GET', '/api/v1/me', { bearer })).userId;
  const adminId = await userId(admin);
  const tenantId = (await must('POST', '/api/v1/tenants', { bearer: admin, key: `chat-setup-${tenantKey}`,
    body: { tenantKey, name: tenantKey, ownerUserId: adminId } })).id;
  await must('PUT', `/api/v1/tenants/${tenantId}/subscription`, { bearer: admin, body: { plan: 'ENTERPRISE', status: 'ACTIVE' } });

  const as = { bearer: admin, tenant: tenantId };
  const organizationId = (await must('POST', '/api/v1/organizations',
    { ...as, key: `chat-setup-${tenantKey}-org`, body: { name: 'Chat demo' } })).id;
  const workspaceId = (await must('POST', `/api/v1/organizations/${organizationId}/workspaces`,
    { ...as, key: `chat-setup-${tenantKey}-ws`, body: { name: 'Support' } })).id;

  const join = async (id, role) => {
    for (const [path, value] of [[`/api/v1/organizations/${organizationId}/memberships`, role],
      [`/api/v1/workspaces/${workspaceId}/memberships`, role]]) {
      await must('POST', path, { ...as, body: { userId: id, role: value } });
    }
  };
  // Workspace ADMIN: the supervisor
  await join(adminId, 'ADMIN');
  const agentUserIds = {};
  for (const name of AGENTS) {
    const id = agentUserIds[name] = await userId(await token(name));
    await must('POST', '/api/v1/memberships', { ...as, body: { userId: id, role: 'MEMBER' } });
    await join(id, 'MEMBER');
  }

  const chat = `/api/v1/chat/workspaces/${workspaceId}`;
  const inboxIds = {};
  for (const [code, name] of [['support', 'Support'], ['billing', 'Billing']]) {
    inboxIds[code] = (await must('POST', `${chat}/inboxes`, { ...as, body: { code, name } })).id;
  }
  const sites = (await must('GET', `${chat}/widget-sites`, as)).items;
  const wanted = { allowedOrigins: [ORIGIN], allowAnonymous: true };
  const existing = sites.find(s => s.name === 'simulator');
  const site = existing
    ? await must('PATCH', `${chat}/widget-sites/${existing.id}`, { ...as, body: { ...wanted, enabled: true } })
    : await must('POST', `${chat}/widget-sites`, { ...as, body: { ...wanted, inboxId: inboxIds.support, name: 'simulator' } });
  // Saved look and feel (PRODUCTOPS-40). A platform-core without the endpoint answers 404: not fatal
  const saved = await call('PUT', `${chat}/widget-sites/${site.id}/config`, { ...as, body: { attributes: { 'data-brand': 'Acme Support' } } });
  if (saved.status >= 300 && saved.status !== 404) throw new Error(`saving the widget settings: ${saved.status}`);
  for (const id of Object.values(agentUserIds)) {
    await must('PUT', `${chat}/agents/${id}`, { ...as, body: { maxConcurrent: 3 } });
    for (const inboxId of Object.values(inboxIds)) {
      await must('PUT', `${chat}/inboxes/${inboxId}/agents/${id}`, { ...as, body: { enabled: true } });
    }
  }
  return { tenantId, organizationId, workspaceId, inboxIds, widgetKey: site.publicKey, agentUserIds };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [first, second] = process.argv.slice(2);
  if (first === 'token') {
    console.log(await token(second ?? 'agent01'));
  } else {
    const fixture = await setup(first ?? 'chat-demo');
    const file = fileURLToPath(new URL('chat-setup.local.json', import.meta.url));
    writeFileSync(file, `${JSON.stringify(fixture, null, 2)}\n`);
    console.log(`tenant     ${fixture.tenantId}\nworkspace  ${fixture.workspaceId}\nwidget key ${fixture.widgetKey}\nwritten to ${file}`);
  }
}
