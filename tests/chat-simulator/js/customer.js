import { $, button, coalesce, el, guard, list, logEvent, outgoing, report, request, sendOnEnter, showState,
  transcript } from './api.js';
import { realtime } from './realtime.js';

const STATE = { UNASSIGNED: 'not assigned', QUEUED: 'waiting for an agent', OFFERED: 'waiting for an agent',
  HUMAN_ACTIVE: 'an agent is with you' };
const STORED = 'chat-sim.session';
let session, live, open, view, cursor = 0;
const send = outgoing(), start = outgoing();

const call = (method, path, body) => request(method, `/widget${path}`,
  { body, headers: { 'x-chat-session': session.sessionToken } });

function forget() {
  live?.stop();
  session = open = view = live = undefined;
  sessionStorage.removeItem(STORED);
  $('session').textContent = 'no session';
  $('chat').hidden = true;
}

const refresh = coalesce(async () => {
  if (!session) return;
  try {
    const { items } = await call('GET', '/conversations');
    open ??= (items.find(c => c.lifecycle === 'OPEN') ?? items[0])?.id;
    list($('conversations'), items, conversation => {
      const row = el('li');
      const title = `${conversation.subject || 'No subject'} (${conversation.lifecycle === 'CLOSED' ? 'closed'
        : STATE[conversation.handlingState]})`;
      const choose = button(title, () => select(conversation.id));
      choose.setAttribute('aria-current', conversation.id === open);
      row.append(choose);
      return row;
    }, 'No conversations yet');
    const current = items.find(c => c.id === open);
    $('conversation').hidden = !current;
    if (!current) return;
    const closed = current.lifecycle === 'CLOSED';
    $('state').textContent = closed ? `Closed (${current.closeReason})` : STATE[current.handlingState];
    for (const control of $('reply').elements) control.disabled = closed;
    $('close').disabled = closed;
    if (view) await view.sync();
    else await show(current.id);
    await read();
  } catch (error) {
    if (error.code === 'CHAT_SESSION_INVALID') forget();
    throw error;
  }
});

async function show(id) {
  view = transcript(query => call('GET', `/conversations/${id}/messages?${query}`));
  cursor = 0;
  await view.open();
}

async function read() {
  const seq = view.lastSeq();
  if (seq <= cursor || document.hidden) return;
  await call('PUT', `/conversations/${open}/read-cursor`, { lastReadSeq: seq });
  cursor = seq;
}

async function select(id) {
  open = id;
  view = undefined;
  await refresh();
}

function connect() {
  live?.stop();
  live = realtime({ getToken: () => call('POST', '/realtime/token'), onConnected: refresh,
    onEvent: event => { logEvent(event); refresh(); }, onState: showState });
}

async function begin(next) {
  session = next;
  if ($('keep').checked) sessionStorage.setItem(STORED, JSON.stringify(session));
  $('session').textContent = `${session.authenticated ? 'signed in' : 'visitor'} ${session.contactId}`;
  $('chat').hidden = false;
  open = view = undefined;
  await refresh();
  if (session) connect();
}

$('start').addEventListener('submit', guard(async () => {
  const headers = {};
  const keycloak = $('token').value.trim();
  if (keycloak) headers.authorization = `Bearer ${keycloak}`;
  // With a still valid session of the same site the contact stays and the old token is revoked
  if (session) headers['x-chat-session'] = session.sessionToken;
  const next = await request('POST', '/widget/bootstrap', { headers,
    body: { widgetKey: $('key').value.trim(), displayName: $('name').value.trim() || undefined } });
  sessionStorage.setItem('chat-sim.key', $('key').value.trim());
  $('token').value = '';
  live?.stop();
  await begin(next);
}));

$('end').addEventListener('click', guard(async () => {
  if (session) await call('POST', '/session/revoke');
  forget();
}));

$('new').addEventListener('submit', guard(async () => {
  const body = $('first').value;
  const conversation = await call('POST', '/conversations',
    { clientMessageId: start.of('new', body), body, subject: $('subject').value.trim() || undefined });
  start.done();
  $('new').reset();
  await select(conversation.id);
}));

$('reply').addEventListener('submit', guard(async () => {
  const body = $('body').value, id = open;
  if (!body.trim()) return;
  await call('POST', `/conversations/${id}/messages`, { clientMessageId: send.of(id, body), body });
  send.done();
  $('body').value = '';
  await refresh();
}));

$('close').addEventListener('click', guard(async () => {
  await call('POST', `/conversations/${open}/close`);
  await refresh();
}));
$('older').addEventListener('click', guard(() => view.older()));
$('refresh').addEventListener('click', guard(refresh));
$('reconnect').addEventListener('click', guard(() => session && connect()));
$('disconnect').addEventListener('click', guard(() => live?.stop()));
sendOnEnter($('body'));
sendOnEnter($('first'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
// Without live pushes REST still tells the truth. Not after "Disconnect live": that is for testing catch-up
setInterval(() => { if (session && !['live', 'off'].includes($('live').dataset.state)) refresh(); }, 5000);

$('key').value = sessionStorage.getItem('chat-sim.key') ?? '';
const stored = JSON.parse(sessionStorage.getItem(STORED) ?? 'null');
if (stored) {
  $('keep').checked = true;
  begin(stored).catch(report);
}
