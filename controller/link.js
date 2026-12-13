// the invite lives in the fragment so a qr scan never sends it in an http request.
export function connect({ onStatus, onState }) {
  const token = new URLSearchParams(location.hash.slice(1)).get("token");
  if (token) history.replaceState(null, "", location.pathname);
  let socket,
    ready = false,
    timer;

  function end(status, message) {
    clearInterval(timer);
    const previous = socket;
    socket = null;
    ready = false;
    previous?.close();
    onStatus(status, message);
  }

  function open(credentials) {
    if (socket) return;
    onStatus("connecting");
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(protocol + "//" + location.host + "/phone");
    socket = ws;
    let lastReply = Date.now();
    ws.onopen = () => ws.send(JSON.stringify({ type: "pair", ...credentials }));
    ws.onmessage = (event) => {
      if (socket !== ws) return;
      lastReply = Date.now();
      const message = JSON.parse(event.data);
      if (message.type === "connected") {
        ready = true;
        onStatus("connected");
      } else if (message.type === "state" && ready) onState(message.state);
      else if (message.type === "pair" || message.type === "expired") end(message.type, message.message);
    };
    ws.onclose = () => {
      if (socket === ws) end(ready ? "disconnected" : "unavailable");
    };
    timer = setInterval(() => {
      if (Date.now() - lastReply > 12000) end(ready ? "disconnected" : "unavailable");
      else if (ready && ws.readyState === WebSocket.OPEN) ws.send('{"type":"heartbeat"}');
    }, 2000);
  }

  queueMicrotask(() => {
    if (socket) return;
    if (token) open({ token });
    else onStatus("pair");
  });
  return {
    send(frame) {
      if (ready && socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 4096) {
        socket.send(JSON.stringify({ type: "input", frame }));
      }
    },
    pair(code) {
      open({ code: String(code).trim() });
    },
    disconnect() {
      end("disconnected");
    },
  };
}
