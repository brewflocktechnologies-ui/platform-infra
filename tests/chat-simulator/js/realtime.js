// Centrifugo's JSON protocol over a WebSocket, no client library: connect with a token (the subscriptions come
// from it), receive pushes, answer the empty ping. Delivery is best effort, so onConnected must refetch over REST.
// getToken answers {token, expiresAt, endpoint}. tests/chat-load imports this file too: Node has the same WebSocket.
export function realtime({ getToken, onConnected, onEvent, onState = () => {}, onPing = () => {} }) {
  let socket, next, stopped = false, failures = 0;

  function retry(why) {
    if (stopped) return;
    onState('disconnected', why);
    next = setTimeout(open, Math.min(1000 * 2 ** failures++, 15000));
  }

  async function open() {
    clearTimeout(next);
    if (stopped) return;
    onState('connecting');
    let auth;
    try {
      auth = await getToken();
    } catch (error) {
      // A refusal stays a refusal: the server disconnects with a reconnecting code and decides here
      if (error.status !== 401 && error.status !== 403) return retry(error.message);
      stopped = true;
      return onState('revoked', error.message);
    }
    if (stopped) return;
    const ws = socket = new WebSocket(auth.endpoint);
    let ping = 25, silence, renew;
    const alive = seconds => { clearTimeout(silence); silence = setTimeout(() => ws.close(), seconds * 1000); };
    alive(10);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, connect: { token: auth.token, name: 'chat-sim' } }));
    ws.onmessage = ({ data }) => {
      alive(ping + 10);
      for (const line of String(data).split('\n').filter(Boolean)) {
        const message = JSON.parse(line);
        if (message.id === 1) {
          if (message.error) return ws.close();
          ping = message.connect.ping || ping;
          failures = 0;
          // Start again with a new token before this one runs out
          renew = setTimeout(() => ws.close(), Math.max(Date.parse(auth.expiresAt) - Date.now() - 30000, 10000));
          onState('live');
          onConnected?.();
        } else if (message.push?.pub) {
          onEvent(message.push.pub.data, message.push.channel);
        } else if (Object.keys(message).length === 0) {
          ws.send('{}');
          onPing();
        }
      }
    };
    ws.onclose = ({ code }) => {
      clearTimeout(silence);
      clearTimeout(renew);
      if (ws !== socket) return;
      // Centrifugo's "do not come back": the session or the access was revoked
      if ((code >= 3500 && code < 4000) || (code >= 4500 && code < 5000)) {
        stopped = true;
        return onState('revoked', `closed by the server (${code})`);
      }
      retry(`closed (${code})`);
    };
  }

  open();
  return {
    stop() {
      stopped = true;
      clearTimeout(next);
      socket?.close();
      onState('off');
    }
  };
}
