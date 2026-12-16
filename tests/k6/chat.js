// 50 customers, 10 agents with room for 3 each, 60 live WebSockets. Every customer drops the socket once and
// reads the history back. Fails on: a capacity violation, a wrong handled/waiting split, a lost or doubled
// message, or a latency target. Start it with tests/k6/run.mjs, which provides FIXTURE.
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter, Trend } from 'k6/metrics';
import { WebSocket } from 'k6/websockets';

const fixture = JSON.parse(__ENV.FIXTURE);
const CUSTOMERS = 50, AGENTS = fixture.agents.length, CAPACITY = 3, SLOTS = AGENTS * CAPACITY;
const RUN_SECONDS = 60, MESSAGES = 3;
const workspace = `/api/v1/chat/workspaces/${fixture.workspaceId}`;

const sendMs = new Trend('chat_send_ms', true);
const queueToOfferMs = new Trend('chat_queue_to_offer_ms', true);
const overCapacity = new Counter('chat_over_capacity');
const lost = new Counter('chat_lost_or_doubled');
const connects = new Counter('chat_socket_connects');
const pushes = new Counter('chat_pushes');
const limited = new Counter('chat_rate_limited');
// A scenario that throws records no check: these prove the checks ran
const histories = new Counter('chat_history_checks');
const watched = new Counter('chat_watch_runs');

export const options = {
  // k6 does not resolve *.localhost on Windows; the gateway listens on 127.0.0.1
  hosts: { 'api.platform.localhost': '127.0.0.1' },
  scenarios: {
    agents: { executor: 'per-vu-iterations', exec: 'agent', vus: AGENTS, iterations: 1, maxDuration: '3m' },
    customers: { executor: 'per-vu-iterations', exec: 'customer', vus: CUSTOMERS, iterations: 1, startTime: '10s', maxDuration: '3m' },
    watcher: { executor: 'per-vu-iterations', exec: 'watch', vus: 1, iterations: 1, startTime: '35s' },
  },
  thresholds: {
    checks: ['rate==1'],
    chat_over_capacity: ['count==0'],
    chat_history_checks: [`count==${CUSTOMERS}`],
    chat_watch_runs: ['count==1'],
    chat_lost_or_doubled: ['count==0'],
    // 60 sockets, and each customer connects twice
    chat_socket_connects: [`count==${AGENTS + CUSTOMERS * 2}`],
    chat_pushes: ['count>0'],
    chat_send_ms: ['p(95)<300'],
    chat_queue_to_offer_ms: ['p(95)<1000'],
  },
};

const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

// A request that has to work. The gateway's 429 is waited out and counted
function call(method, path, headers, body) {
  for (let attempt = 0; ; attempt++) {
    const response = http.request(method, fixture.api + path, body ? JSON.stringify(body) : null,
      { headers: { 'content-type': 'application/json', ...headers }, tags: { name: path.replace(/[0-9a-f-]{36}/g, ':id') } });
    if (response.status < 300) return { data: response.body ? response.json() : null, ms: response.timings.duration, status: response.status };
    if (response.status !== 429 || attempt >= 40) throw new Error(`${method} ${path}: ${response.status} ${response.body}`);
    limited.add(1);
    sleep(0.5);
  }
}
const staff = bearer => ({ authorization: `Bearer ${bearer}`, 'x-tenant-id': fixture.tenantId });
const supervisor = staff(fixture.admin);

// Centrifugo's JSON protocol: connect with the token, answer the empty ping, count what is pushed
function socket(auth, onLive) {
  const ws = new WebSocket(auth.endpoint);
  ws.onopen = () => ws.send(JSON.stringify({ id: 1, connect: { token: auth.token, name: 'k6' } }));
  ws.onmessage = ({ data }) => {
    for (const line of String(data).split('\n').filter(Boolean)) {
      const message = JSON.parse(line);
      if (message.id === 1 && message.connect) {
        connects.add(1);
        onLive();
      } else if (message.push && message.push.pub) {
        pushes.add(1);
      } else if (Object.keys(message).length === 0) {
        ws.send('{}');
      }
    }
  };
  return ws;
}

function closeAll() {
  for (;;) {
    const { items } = call('GET', `${workspace}/conversations?lifecycle=OPEN&limit=100`, supervisor).data;
    if (!items.length) return;
    for (const conversation of items) call('POST', `${workspace}/conversations/${conversation.id}/close`, supervisor);
  }
}

export function setup() {
  closeAll();
}

export function agent() {
  // Numbered per scenario: VU ids are shared with the other scenarios
  const me = staff(fixture.agents[exec.scenario.iterationInTest]);
  const session = uuid();
  const beat = () => call('PUT', `/api/v1/chat/agents/me/sessions/${session}`, me);
  beat();
  const ws = socket(call('POST', '/api/v1/chat/agents/me/realtime/token', me).data, () => {});
  call('PUT', '/api/v1/chat/agents/me/status', me, { status: 'AVAILABLE' });
  const heartbeat = setInterval(beat, 15000);
  const accept = setInterval(() => {
    for (const offer of call('GET', '/api/v1/chat/agents/me/offers', me).data.items) {
      call('POST', `${workspace}/assignments/${offer.id}/accept`, me);
      const conversation = call('GET', `${workspace}/conversations/${offer.conversationId}`, me).data;
      queueToOfferMs.add(Date.parse(offer.offeredAt) - Date.parse(conversation.createdAt));
      call('POST', `${workspace}/conversations/${offer.conversationId}/messages`, me,
        { clientMessageId: uuid(), body: 'agent reply' });
    }
  }, 500);
  setTimeout(() => {
    clearInterval(accept);
    clearInterval(heartbeat);
    ws.close();
  }, RUN_SECONDS * 1000);
}

export function customer() {
  // Spread the arrivals: a burst the gateway's limit still allows
  sleep((exec.vu.idInTest % CUSTOMERS) * 0.1);
  const origin = { origin: fixture.origin };
  const boot = call('POST', '/api/v1/chat/widget/bootstrap', origin,
    { widgetKey: fixture.widgetKey, displayName: `k6 ${exec.vu.idInTest}` }).data;
  const me = { ...origin, 'x-chat-session': boot.sessionToken };
  const token = () => call('POST', '/api/v1/chat/widget/realtime/token', me).data;
  const sent = [];
  const message = () => {
    const body = { clientMessageId: uuid(), body: `customer ${sent.length}` };
    sent.push(body);
    return body;
  };
  let conversation, ws;
  const send = () => sendMs.add(call('POST', `/api/v1/chat/widget/conversations/${conversation}/messages`, me, message()).ms);
  ws = socket(token(), () => {
    conversation = call('POST', '/api/v1/chat/widget/conversations', me, message()).data.id;
    for (let i = 0; i < MESSAGES; i++) send();
    // Disconnect, write while away, come back and read the history
    ws.close();
    setTimeout(() => {
      send();
      ws = socket(token(), () => {
        setTimeout(() => {
          const { items } = call('GET', `/api/v1/chat/widget/conversations/${conversation}/messages?limit=100`, me).data;
          const missing = sent.filter(s => items.filter(m => m.clientMessageId === s.clientMessageId).length !== 1);
          const gaps = items.some((m, i) => m.seq !== i + 1);
          if (missing.length || gaps) lost.add(missing.length || 1);
          check(items, { 'history is complete after reconnecting': () => !missing.length && !gaps });
          histories.add(1);
          ws.close();
        }, (RUN_SECONDS - 30) * 1000);
      });
    }, 3000);
  });
}

export function watch() {
  let handled = 0;
  for (let second = 0; second < 15; second++) {
    handled = 0;
    for (const bearer of fixture.agents) {
      const me = call('GET', '/api/v1/chat/agents/me', staff(bearer)).data;
      if (me.activeCount + me.reservedCount > CAPACITY) overCapacity.add(1);
      handled += me.activeCount;
    }
    if (handled === SLOTS) break;
    sleep(1);
  }
  const inbox = fixture.inboxIds.support;
  const waiting = call('GET', `${workspace}/inboxes/${inbox}/queue?limit=100`, supervisor).data.items;
  console.log(`handled ${handled}, waiting ${waiting.length}`);
  check(null, {
    [`${SLOTS} conversations are handled`]: () => handled === SLOTS,
    [`${CUSTOMERS - SLOTS} conversations are waiting`]: () => waiting.length === CUSTOMERS - SLOTS,
  });
  watched.add(1);
}

export function teardown() {
  for (const bearer of fixture.agents) {
    call('PUT', '/api/v1/chat/agents/me/status', staff(bearer), { status: 'OFFLINE' });
  }
  closeAll();
}
