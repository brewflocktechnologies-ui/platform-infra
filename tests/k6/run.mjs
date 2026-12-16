// Prepares the k6 chat load test and runs it: its own tenant (chat-k6) through the public APIs, access tokens
// for the supervisor and ten agents, then tests/k6/chat.js. Local only; needs what tests/chat-setup.mjs needs, and k6.
//   node tests/k6/run.mjs [extra k6 arguments]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { AGENTS, API, ORIGIN, setup, token } from '../chat-setup.mjs';

const fixture = await setup('chat-k6');
const agents = [];
for (const name of AGENTS) agents.push(await token(name));
// Passed through the environment, never written to a file: it holds access tokens (15 minutes)
const run = spawnSync('k6', ['run', ...process.argv.slice(2), fileURLToPath(new URL('chat.js', import.meta.url))], {
  stdio: 'inherit',
  env: { ...process.env, FIXTURE: JSON.stringify({ ...fixture, api: API, origin: ORIGIN, admin: await token('admin'), agents }) }
});
if (run.error) console.error(`k6 did not start: ${run.error.message}`);
process.exitCode = run.status ?? 1;
