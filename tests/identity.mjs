// Keycloak and OpenFGA checks against the local stack. Node only, no packages.
//   node tests/identity.mjs init     create the OpenFGA store and model if missing
//   node tests/identity.mjs verify   Keycloak: discovery, token, signature
//   node tests/identity.mjs authz    OpenFGA: allowed and denied checks
import { readFileSync } from 'node:fs';
import { createPublicKey, verify as verifySignature } from 'node:crypto';
import http from 'node:http';

const env = Object.fromEntries(readFileSync('.env', 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const authHost = env.AUTH_HOST || 'auth.platform.localhost';
const fga = `http://127.0.0.1:${env.OPENFGA_PORT || 8090}`;
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  (${detail})`}`); if (!ok) failed++; };

// Through Traefik, which picks the service by host name
// A service just started or recreated can refuse or reset its first connections: try for about half a minute
async function retry(attempt) {
  for (let tries = 1; ; tries++) {
    try {
      const result = await attempt();
      // 404 too: the gateway has no route for a few seconds after a container is recreated
      if (tries >= 30 || ![404, 502, 503, 504].includes(result.status)) return result;
    } catch (error) {
      if (tries >= 30) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

function keycloak(path, form) {
  return retry(() => new Promise((resolve, reject) => {
    const body = form && new URLSearchParams(form).toString();
    const req = http.request({ host: '127.0.0.1', port: env.TRAEFIK_HTTP_PORT || 80, path, method: form ? 'POST' : 'GET',
      headers: { host: authHost, ...(body && { 'content-type': 'application/x-www-form-urlencoded', 'content-length': Buffer.byteLength(body) }) } },
    res => { let text = ''; res.on('data', c => text += c); res.on('end', () => { try { resolve({ status: res.statusCode, data: JSON.parse(text) }); } catch { resolve({ status: res.statusCode, data: null }); } }); });
    req.on('error', reject);
    req.end(body);
  }));
}

function openfga(path, body, key = env.OPENFGA_PRESHARED_KEY) {
  return retry(async () => {
    // Never wait for ever: a dead port forward accepts the connection and answers nothing
    const response = await fetch(fga + path, { signal: AbortSignal.timeout(5000), method: body ? 'POST' : 'GET',
      headers: { ...(key && { authorization: `Bearer ${key}` }), 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json().catch(() => null) };
  });
}

async function ensureStore() {
  const stores = (await openfga('/stores?page_size=100')).data?.stores || [];
  const store = stores.find(s => s.name === 'platform-local') || (await openfga('/stores', { name: 'platform-local' })).data;
  const models = (await openfga(`/stores/${store.id}/authorization-models`)).data?.authorization_models || [];
  const model = models[0]?.id
    || (await openfga(`/stores/${store.id}/authorization-models`, JSON.parse(readFileSync('openfga/model.json', 'utf8')))).data?.authorization_model_id;
  return { store: store.id, model };
}

async function verifyKeycloak() {
  const discovery = await keycloak('/realms/platform-dev/.well-known/openid-configuration');
  const issuer = `http://${authHost}/realms/platform-dev`;
  check('OIDC discovery with the public issuer', discovery.status === 200 && discovery.data?.issuer === issuer, discovery.data?.issuer || discovery.status);

  const grant = { grant_type: 'password', client_id: 'platform-core', client_secret: env.PLATFORM_CORE_CLIENT_SECRET,
    username: 'dev@example.test', scope: 'openid' };
  const token = await keycloak('/realms/platform-dev/protocol/openid-connect/token', { ...grant, password: env.KEYCLOAK_TEST_USER_PASSWORD });
  check('test user gets a token', token.status === 200, token.data?.error_description || token.status);
  const wrong = await keycloak('/realms/platform-dev/protocol/openid-connect/token', { ...grant, password: 'wrong' });
  check('wrong password is refused', [400, 401].includes(wrong.status) && wrong.data?.error === 'invalid_grant' && !wrong.data?.access_token,
    `${wrong.status} ${wrong.data?.error}`);
  if (!token.data?.access_token) return;

  const [header, payload, signature] = token.data.access_token.split('.');
  const parse = part => JSON.parse(Buffer.from(part, 'base64url').toString());
  const jwks = await keycloak('/realms/platform-dev/protocol/openid-connect/certs');
  const jwk = jwks.data?.keys.find(k => k.kid === parse(header).kid);
  const valid = Boolean(jwk) && parse(header).alg === 'RS256' && verifySignature('RSA-SHA256', Buffer.from(`${header}.${payload}`),
    createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'));
  check('token signature verifies against the published keys', valid);
  const claims = parse(payload);
  check('issuer, audience and expiry are right',
    claims.iss === issuer && [claims.aud].flat().includes('platform-core') && claims.exp * 1000 > Date.now(), `aud ${claims.aud}`);
}

async function verifyOpenfga() {
  check('OpenFGA refuses a request without a key', (await openfga('/stores', null, '')).status === 401);
  const { store, model } = await ensureStore();
  check('store and model exist', Boolean(store && model));
  const tuple = { user: 'user:alice', relation: 'admin', object: 'tenant:demo' };
  const link = { user: 'tenant:demo', relation: 'tenant', object: 'inbox:support' };
  for (const key of [tuple, link]) await openfga(`/stores/${store}/write`, { writes: { tuple_keys: [key] }, authorization_model_id: model });
  const allowed = async user => (await openfga(`/stores/${store}/check`,
    { tuple_key: { user, relation: 'can_reply', object: 'inbox:support' }, authorization_model_id: model })).data?.allowed;
  check('an admin of the tenant may reply in its inbox', await allowed('user:alice') === true);
  check('someone else may not', await allowed('user:mallory') === false);
}

if (process.argv[2] === 'persisted') {
  // Read only: the tuple written by an earlier verify must still be there
  const { store, model } = await ensureStore();
  const result = await openfga(`/stores/${store}/check`,
    { tuple_key: { user: 'user:alice', relation: 'can_reply', object: 'inbox:support' }, authorization_model_id: model });
  console.log(result.data?.allowed === true);
} else if (process.argv[2] === 'init') {
  const { store, model } = await ensureStore();
  console.log(`OpenFGA store ${store}, model ${model}`);
} else {
  await (process.argv[2] === 'authz' ? verifyOpenfga() : verifyKeycloak());
  process.exitCode = failed ? 1 : 0;
}
