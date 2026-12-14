// Load check through the gateway: 50 visitors, 10 agents with room for 3 each, 60 live sockets. Asserts that
// exactly 30 are handled and 20 wait, nothing is assigned twice and no message is lost or doubled; reports
// latency against the targets. Uses its own tenant (chat-load) and closes what it opened. Local only.
//   node tests/chat-load/chat-load.mjs
import { randomUUID } from 'node:crypto';
import { AGENTS, ORIGIN, call, setup, token } from '../chat-setup.mjs';
import { realtime } from '../chat-simulator/js/realtime.js';

const VISITORS = 50, CAPACITY = 3, REPLIES = 3;
const SLOTS = AGENTS.length * CAPACITY;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let failed = 0, limited = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  (${detail})`}`);
  if (!ok) failed++;
};

// A request that has to work. The gateway's 429 is waited out and counted
async function api(method, path, options) {
  for (let attempt = 0; ; attempt++) {
    const started = performance.now();
    const { status, data } = await call(method, `/api/v1/chat${path}`, options);
    // The time of the answered attempt only: waiting out a 429 is the limit at work, not the API
    if (status < 300) return { status, data, ms: performance.now() - started };
    if (status !== 429 || attempt >= 20) throw new Error(`${method} ${path}: ${status} ${data?.code ?? data?.title ?? ''}`);
    limited++;
    await pause(500);
  }
}
async function until(probe, seconds) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await pause(500)) {
    if (await probe()) return true;
  }
  return false;
}
// Ten at a time: a burst the gateway's limit still allows
async function each(items, action) {
  const results = [];
  for (let i = 0; i < items.length; i += 10) results.push(...await Promise.all(items.slice(i, i + 10).map(action)));
  return results;
}
const percentile = (values, p) => Math.round([...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1] ?? NaN);
function latency(name, values, target) {
  const p95 = percentile(values, 0.95);
  console.log(`${p95 < target ? 'MET ' : 'MISS'}  ${name}: n=${values.length} p50=${percentile(values, 0.5)} ms p95=${p95} ms (target p95 < ${target} ms)`);
}

const fixture = await setup('chat-load');
const workspace = `/workspaces/${fixture.workspaceId}`;
const admin = await token('admin');
const supervisor = { bearer: admin, tenant: fixture.tenantId };
const sockets = [], timers = [];
const agents = [];
let maxOccupied = 0, overCapacity = 0, accepting = true;

async function closeAll() {
  for (;;) {
    const { items } = (await api('GET', `${workspace}/conversations?lifecycle=OPEN&limit=100`, supervisor)).data;
    if (!items.length) return;
    await each(items, c => api('POST', `${workspace}/conversations/${c.id}/close`, supervisor));
  }
}

function listen(getToken, client) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('a live socket did not connect in 20 s')), 20000);
    sockets.push(realtime({ getToken, onEvent: event => client.events.push(event),
      onConnected: () => { clearTimeout(timeout); client.live = true; resolve(); } }));
  });
}

try {
  await closeAll();
  for (const name of AGENTS) {
    const agent = { id: fixture.agentUserIds[name], auth: { bearer: await token(name), tenant: fixture.tenantId },
      session: randomUUID(), events: [] };
    agents.push(agent);
    const beat = () => api('PUT', `/agents/me/sessions/${agent.session}`, agent.auth);
    await beat();
    timers.push(setInterval(() => beat().catch(error => console.log(`heartbeat: ${error.message}`)), 15000));
    await listen(async () => (await api('POST', '/agents/me/realtime/token', agent.auth)).data, agent);
    await api('PUT', '/agents/me/status', { ...agent.auth, body: { status: 'AVAILABLE' } });
  }

  // Agents accept whatever they are offered, while the visitors arrive
  const accept = Promise.all(agents.map(async agent => {
    while (accepting) {
      for (const offer of (await api('GET', '/agents/me/offers', agent.auth)).data.items) {
        await api('POST', `${workspace}/assignments/${offer.id}/accept`, agent.auth);
        agent.offers = [...(agent.offers ?? []), offer];
      }
      await pause(250);
    }
  }));

  const visitors = await each(Array.from({ length: VISITORS }, (_, i) => i), async i => {
    const origin = { origin: ORIGIN };
    const { data } = await api('POST', '/widget/bootstrap', { headers: origin,
      body: { widgetKey: fixture.widgetKey, displayName: `load ${i + 1}` } });
    const visitor = { auth: { headers: { ...origin, 'x-chat-session': data.sessionToken } }, events: [], sent: [] };
    await listen(async () => (await api('POST', '/widget/realtime/token', visitor.auth)).data, visitor);
    return visitor;
  });
  check(`${agents.length + visitors.length} live sockets`, sockets.length === 60);

  await each(visitors, async (visitor, i) => {
    const body = { clientMessageId: randomUUID(), body: `hello ${randomUUID()}` };
    visitor.conversation = (await api('POST', '/widget/conversations', { ...visitor.auth, body })).data;
    visitor.sent.push(body);
  });

  let waiting = [], assigned = [];
  const sample = async () => {
    const states = await Promise.all(agents.map(agent => api('GET', '/agents/me', agent.auth)));
    let occupied = 0;
    for (const { data } of states) {
      occupied += data.activeCount + data.reservedCount;
      if (data.activeCount + data.reservedCount > CAPACITY) overCapacity++;
    }
    maxOccupied = Math.max(maxOccupied, occupied);
    assigned = (await Promise.all(agents.map(async agent => (await api('GET', '/agents/me/conversations?limit=100', agent.auth))
      .data.items.map(c => ({ agent, id: c.id }))))).flat();
    waiting = (await api('GET', `${workspace}/inboxes/${fixture.inboxIds.support}/queue?limit=100`, supervisor)).data.items;
    return assigned.length === SLOTS && waiting.length === VISITORS - SLOTS;
  };
  check(`${SLOTS} handled and ${VISITORS - SLOTS} waiting`, await until(sample, 90), `${assigned.length} handled, ${waiting.length} waiting`);
  // Let the dispatcher try to overfill
  await pause(3000);
  await sample();
  check('no capacity violation', overCapacity === 0 && maxOccupied <= SLOTS, `${overCapacity} agents over, ${maxOccupied} occupied at most`);
  const handled = new Set(assigned.map(a => a.id)), queued = new Set(waiting.map(w => w.conversationId));
  check('nothing is assigned or queued twice', handled.size === assigned.length && queued.size === waiting.length
    && ![...queued].some(id => handled.has(id)));

  accepting = false;
  await accept;

  // Queue to offer, in the server's own clock, for those that found a free agent
  const created = new Map(visitors.map(v => [v.conversation.id, Date.parse(v.conversation.createdAt)]));
  const queueToOffer = agents.flatMap(a => a.offers ?? []).map(o => Date.parse(o.offeredAt) - created.get(o.conversationId));

  const sends = [];
  await each(visitors, async visitor => {
    const path = `/widget/conversations/${visitor.conversation.id}/messages`;
    for (let i = 0; i < REPLIES; i++) {
      const body = { clientMessageId: randomUUID(), body: `message ${i} ${randomUUID()}` };
      sends.push((await api('POST', path, { ...visitor.auth, body })).ms);
      visitor.sent.push(body);
    }
    // The same command again stores nothing new
    const again = await api('POST', path, { ...visitor.auth, body: visitor.sent.at(-1) });
    if (again.status !== 200) check('a repeated send answers 200', false, again.status);
  });
  await each(assigned, async ({ agent, id }) => {
    const body = { clientMessageId: randomUUID(), body: `reply ${randomUUID()}` };
    sends.push((await api('POST', `${workspace}/conversations/${id}/messages`, { ...agent.auth, body })).ms);
    visitors.find(v => v.conversation.id === id).sent.push(body);
  });

  let lost = 0, doubled = 0;
  await each(visitors, async visitor => {
    const { items } = (await api('GET', `/widget/conversations/${visitor.conversation.id}/messages?limit=100`, visitor.auth)).data;
    for (const sent of visitor.sent) {
      const found = items.filter(m => m.clientMessageId === sent.clientMessageId && m.body === sent.body).length;
      if (found === 0) lost++;
      if (found > 1) doubled++;
    }
    if (items.length !== visitor.sent.length || items.some((m, i) => m.seq !== i + 1)) doubled++;
  });
  check('no lost message', lost === 0, `${lost} lost`);
  check('no duplicate or gap', doubled === 0, `${doubled}`);

  const pushed = () => visitors.filter(v => handled.has(v.conversation.id) && v.events.some(e => e.type === 'message.created')).length;
  await until(() => pushed() === SLOTS, 15);
  check('every handled visitor got a live message push', pushed() === SLOTS, `${pushed()} of ${SLOTS}`);
  check('no visitor got another conversation\'s push', visitors.every(v => v.events.every(e => e.conversationId === v.conversation.id)));
  check('every agent got a live push', agents.every(a => a.events.length > 0));

  latency('send', sends, 300);
  latency('queue to offer', queueToOffer, 1000);
  if (limited) console.log(`      the gateway answered 429 ${limited} times; those requests were repeated`);
} finally {
  accepting = false;
  timers.forEach(clearInterval);
  sockets.forEach(socket => socket.stop());
  for (const agent of agents) {
    await api('PUT', '/agents/me/status', { ...agent.auth, body: { status: 'OFFLINE' } }).catch(() => {});
    await api('DELETE', `/agents/me/sessions/${agent.session}`, agent.auth).catch(() => {});
  }
  await closeAll().catch(error => console.log(`cleanup: ${error.message}`));
}
console.log(failed ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exitCode = failed ? 1 : 0;
