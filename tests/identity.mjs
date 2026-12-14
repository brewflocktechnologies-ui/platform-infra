// Keycloak checks against the local stack: discovery, token, signature. Node only, no packages.
//   node tests/identity.mjs verify
import { readFileSync } from 'node:fs';
import { createPublicKey, verify as verifySignature } from 'node:crypto';
import http from 'node:http';

const env = Object.fromEntries(readFileSync('.env', 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const authHost = env.AUTH_HOST || 'auth.platform.localhost';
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

await verifyKeycloak();
process.exitCode = failed ? 1 : 0;
