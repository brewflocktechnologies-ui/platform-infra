import { $, button, coalesce, el, guard, list, logEvent, outgoing, report, request, sendOnEnter, showState,
  transcript } from './api.js';
import { realtime } from './realtime.js';

const tab = crypto.randomUUID();
const send = outgoing();
// The token lives only here: paste it again after a reload
let token, tenant, workspace, me, inboxes = [], live, beat, open, view, cursor = 0, supervisor = true;

const call = (method, path, body, options) => request(method, path,
  { body, headers: { authorization: `Bearer ${token}`, 'x-tenant-id': tenant }, ...options });
const ws = path => `/workspaces/${workspace}${path}`;
const inboxName = id => inboxes.find(i => i.id === id)?.name ?? id;
const countdown = deadline => Math.max(0, Math.ceil((Date.parse(deadline) - Date.now()) / 1000));

function row(text, ...actions) {
  const item = el('li');
  item.append(el('span', text), ...actions);
  return item;
}

function conversationRow(conversation) {
  const choose = button(`${conversation.subject || 'No subject'} · ${conversation.customer?.displayName || 'visitor'}`
    + ` · ${inboxName(conversation.inboxId)} · ${conversation.handlingState}`, () => select(conversation.id));
  choose.setAttribute('aria-current', conversation.id === open);
  const item = el('li');
  item.append(choose);
  return item;
}

const act = path => async () => {
  await call('POST', ws(path));
  await refresh();
};

async function heartbeat() {
  if (me) await call('PUT', `/agents/me/sessions/${tab}`);
}

const refresh = coalesce(async () => {
  if (!token) return;
  try {
    me = await call('GET', '/agents/me');
  } catch (error) {
    if (error.code !== 'CHAT_NOT_FOUND') throw error;
    me = null;
  }
  $('presence').hidden = !me;
  $('session').textContent = me ? `agent ${me.userId}` : 'signed in, not enrolled as agent (supervisor view only)';
  if (me) {
    $('status').value = me.status;
    $('counters').textContent = `active ${me.activeCount}, reserved ${me.reservedCount}, maximum ${me.maxConcurrent}; `
      + (me.connected ? 'connected' : 'not connected');
    const offers = (await call('GET', '/agents/me/offers')).items;
    list($('offers'), offers, offer => {
      const item = row(`${offer.subject || 'No subject'} · ${offer.customerDisplayName || 'visitor'} · ${inboxName(offer.inboxId)}`,
        el('strong', `${countdown(offer.offerExpiresAt)} s`, { 'data-deadline': offer.offerExpiresAt }),
        button('Accept', async () => { await act(`/assignments/${offer.id}/accept`)(); await select(offer.conversationId); }),
        button('Decline', act(`/assignments/${offer.id}/decline`)));
      return item;
    }, 'No offers');
    list($('mine'), (await call('GET', '/agents/me/conversations')).items, conversationRow, 'None');
  } else {
    list($('offers'), [], null, 'Not an agent');
    list($('mine'), [], null, 'Not an agent');
  }

  if (supervisor) {
    try {
      list($('all'), (await call('GET', ws('/conversations?lifecycle=OPEN&limit=50'))).items, conversationRow, 'None');
    } catch (error) {
      if (error.status !== 403) throw error;
      supervisor = false;
    }
  }
  $('supervisor').hidden = !supervisor;

  // Every queue the person may see, so that nothing waits out of sight behind a selection
  const mayRead = inboxes.filter(inbox => supervisor || me?.inboxIds.includes(inbox.id));
  const queue = (await Promise.all(mayRead.map(async inbox => (await call('GET', ws(`/inboxes/${inbox.id}/queue?limit=100`))).items)))
    .flat().sort((a, b) => Date.parse(a.queuedAt) - Date.parse(b.queuedAt));
  $('waiting').textContent = queue.length;
  list($('queue'), queue, entry => row(`${entry.subject || 'No subject'} · ${entry.customerDisplayName || 'visitor'}`
    + ` · ${inboxName(entry.inboxId)} · since ${new Date(entry.queuedAt).toLocaleTimeString()}`,
    ...(me ? [button('Claim', async () => { await act(`/queue-entries/${entry.id}/claim`)(); await select(entry.conversationId); })] : [])),
    mayRead.length ? 'Nothing waiting' : 'You are in no inbox');

  if (!open) return;
  const conversation = await call('GET', ws(`/conversations/${open}`));
  const mine = Boolean(me) && conversation.assignedAgentUserId === me.userId;
  const closed = conversation.lifecycle === 'CLOSED';
  $('state').textContent = `${conversation.subject || 'No subject'}: `
    + (closed ? `closed (${conversation.closeReason})` : `${conversation.handlingState}${mine ? ', yours' : ''}`);
  for (const control of $('reply').elements) control.disabled = closed || !mine;
  $('close').disabled = $('transfer').disabled = closed || !(mine || supervisor);
  // Only somewhere else is a transfer
  for (const option of $('to').options) option.hidden = option.disabled = option.value === conversation.inboxId;
  if ($('to').selectedOptions[0]?.disabled) $('to').value = [...$('to').options].find(o => !o.disabled)?.value ?? '';
  try {
    await view.sync();
    if (mine && view.lastSeq() > cursor && !document.hidden) {
      await call('PUT', ws(`/conversations/${open}/read-cursor`), { lastReadSeq: view.lastSeq() });
      cursor = view.lastSeq();
    }
  } catch (error) {
    if (error.status !== 404) throw error;
    $('state').textContent += ' (transcript not visible to you unless you are or were assigned)';
  }
});

async function select(id) {
  open = id;
  cursor = 0;
  view = transcript(query => call('GET', ws(`/conversations/${id}/messages?${query}`)));
  $('conversation').hidden = false;
  await refresh();
}

function connectRealtime() {
  live?.stop();
  live = undefined;
  if (!me) return showState('polling', 'only enrolled agents have a live channel');
  live = realtime({ getToken: () => call('POST', '/agents/me/realtime/token'), onConnected: refresh,
    onEvent: event => { logEvent(event); refresh(); }, onState: showState,
    // Keeps the lease while the browser slows the timers of a hidden tab
    onPing: () => heartbeat().catch(report) });
}

$('start').addEventListener('submit', guard(async () => {
  // A newly pasted token replaces the old one; an empty box keeps it (to change tenant or workspace)
  token = $('token').value.trim() || token;
  if (!token) throw new Error('Paste an access token');
  $('token').value = '';
  tenant = $('tenant').value.trim();
  workspace = $('workspace').value.trim();
  sessionStorage.setItem('chat-sim.tenant', tenant);
  sessionStorage.setItem('chat-sim.workspace', workspace);
  live?.stop();
  supervisor = true;
  open = view = me = undefined;
  $('conversation').hidden = true;
  inboxes = (await call('GET', ws('/inboxes'))).items;
  $('to').replaceChildren(...inboxes.map(i => el('option', `${i.name}${i.status === 'ACTIVE' ? '' : ' (inactive)'}`, { value: i.id })));
  $('desk').hidden = false;
  await refresh();
  await heartbeat();
  clearInterval(beat);
  beat = setInterval(() => heartbeat().catch(report), 15000);
  await refresh();
  connectRealtime();
}));

$('status').addEventListener('change', guard(async () => {
  await call('PUT', '/agents/me/status', { status: $('status').value });
  await refresh();
}));
$('reply').addEventListener('submit', guard(async () => {
  const body = $('body').value, id = open;
  if (!body.trim()) return;
  await call('POST', ws(`/conversations/${id}/messages`), { clientMessageId: send.of(id, body), body });
  send.done();
  $('body').value = '';
  await refresh();
}));
$('close').addEventListener('click', guard(() => act(`/conversations/${open}/close`)()));
$('transfer').addEventListener('click', guard(async () => {
  await call('POST', ws(`/conversations/${open}/transfer`), { toInboxId: $('to').value });
  await refresh();
}));
$('older').addEventListener('click', guard(() => view.older()));
$('refresh').addEventListener('click', guard(refresh));
$('reconnect').addEventListener('click', guard(() => token && connectRealtime()));
$('disconnect').addEventListener('click', guard(() => live?.stop()));
sendOnEnter($('body'));

setInterval(() => {
  let expired = false;
  for (const node of document.querySelectorAll('[data-deadline]')) {
    const left = countdown(node.dataset.deadline);
    node.textContent = `${left} s`;
    if (left === 0) { delete node.dataset.deadline; expired = true; }
  }
  if (expired) refresh();
}, 1000);
// Not after "Disconnect live": that is for testing catch-up
setInterval(() => { if (token && !['live', 'off'].includes($('live').dataset.state)) refresh(); }, 5000);
window.addEventListener('pagehide', () => {
  if (me) call('DELETE', `/agents/me/sessions/${tab}`, undefined, { keepalive: true }).catch(() => {});
});

$('tenant').value = sessionStorage.getItem('chat-sim.tenant') ?? '';
$('workspace').value = sessionStorage.getItem('chat-sim.workspace') ?? '';
