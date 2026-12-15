// What both pages share. Everything from the server reaches the page through textContent, never as markup.
export const API = `http://api.platform.localhost${location.port && `:${location.port}`}`;

export async function request(method, path, { headers = {}, body, keepalive } = {}) {
  let response;
  try {
    response = await fetch(`${API}/api/v1/chat${path}`, { method, keepalive,
      headers: { ...headers, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch {
    // The gateway's 429 and 413 carry no CORS headers, so the browser shows them as this too
    throw Object.assign(new Error('No answer: server down, origin not allowed, request too large or rate limited'), { status: 0 });
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (response.ok) return data;
  const text = [response.status, data?.code, data?.detail || data?.title].filter(Boolean).join(' ');
  throw Object.assign(new Error(text), { status: response.status, code: data?.code });
}

export const $ = id => document.getElementById(id);

export function el(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

export function report(error) {
  $('error').textContent = error ? `${new Date().toLocaleTimeString()}  ${error.message}` : '';
}

// For event handlers: the error is shown instead of being lost
export const guard = action => async event => {
  event?.preventDefault();
  report();
  try { await action(event); } catch (error) { report(error); }
};

export function button(text, action) {
  const node = el('button', text, { type: 'button' });
  node.addEventListener('click', guard(action));
  return node;
}

export function list(target, items, row, empty) {
  target.replaceChildren(...(items.length ? items.map(row) : [el('li', empty, { class: 'empty' })]));
}

// One run at a time; a call during a run causes one more run after it
export function coalesce(action) {
  let running, again = false;
  return () => {
    again = true;
    running ??= (async () => {
      try {
        while (again) { again = false; await action(); }
      } catch (error) {
        report(error);
      } finally {
        running = undefined;
      }
    })();
    return running;
  };
}

export function showState(state, why) {
  $('live').textContent = why ? `${state}: ${why}` : state;
  $('live').dataset.state = state;
}

export function logEvent(event) {
  $('events').prepend(el('li', `${new Date().toLocaleTimeString()}  ${event.type}${event.seq ? `  seq ${event.seq}` : ''}`));
  while ($('events').children.length > 30) $('events').lastChild.remove();
}

// Enter sends, Shift+Enter starts a new line
export function sendOnEnter(textarea) {
  textarea.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    textarea.form.requestSubmit();
  });
}

// A retry of the same text must carry the same clientMessageId, so the server stores it once
export function outgoing() {
  let pending;
  return {
    of(target, body) {
      if (pending?.target !== target || pending.body !== body) pending = { target, body, id: crypto.randomUUID() };
      return pending.id;
    },
    done() { pending = undefined; }
  };
}

// The messages of one conversation, in seq order. load(query) answers a MessagePage. Make a new one per
// conversation: a late answer for the previous one is then not drawn.
export function transcript(load) {
  const box = $('messages'), older = $('older'), messages = new Map();
  let hasOlder = false;
  const seqs = () => [...messages.keys()];
  const self = {
    lastSeq: () => Math.max(0, ...seqs()),
    async open() {
      const page = await load('');
      hasOlder = page.hasMore;
      add(page);
    },
    async older() {
      const page = await load(`beforeSeq=${Math.min(...seqs())}`);
      hasOlder = page.hasMore;
      add(page);
    },
    // Everything after the last one seen: live pushes, reconnects and gaps are all repaired by this
    async sync() {
      let page;
      do {
        page = await load(`afterSeq=${self.lastSeq()}`);
        add(page);
      } while (page.hasMore);
    }
  };
  function add(page) {
    for (const message of page.items) messages.set(message.seq, message);
    if (box.owner !== self) return;
    older.hidden = !hasOlder;
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    list(box, seqs().sort((a, b) => a - b).map(seq => messages.get(seq)), message => {
      const item = el('li', null, { class: message.senderType.toLowerCase() });
      item.append(el('small', `${message.seq} · ${message.senderType} · ${new Date(message.createdAt).toLocaleTimeString()}`),
        el('p', message.body));
      return item;
    }, 'No messages');
    if (atEnd) box.scrollTop = box.scrollHeight;
  }
  box.owner = self;
  box.replaceChildren();
  older.hidden = true;
  return self;
}
