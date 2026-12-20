// Connects a page to OBS's built-in WebSocket server (OBS 28+).
// The panel sends effects through it, the overlay receives them.
window.connectOBS = function ({ onEffect, onStatus }) {
  const cfg = window.FX_CONFIG;
  let ws, ready = false;

  async function hash(text) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  }

  function open() {
    ws = new WebSocket(cfg.url);
    ws.onmessage = async (e) => {
      const { op, d } = JSON.parse(e.data);
      if (op === 0) { // Hello
        const identify = { rpcVersion: 1, eventSubscriptions: 1 };
        if (d.authentication) {
          const secret = await hash(cfg.password + d.authentication.salt);
          identify.authentication = await hash(secret + d.authentication.challenge);
        }
        ws.send(JSON.stringify({ op: 1, d: identify }));
      } else if (op === 2) { // Identified
        ready = true;
        onStatus && onStatus(true, "Connected to OBS");
      } else if (op === 5 && d.eventType === "CustomEvent" && d.eventData.gamerFx) {
        onEffect && onEffect(d.eventData.gamerFx);
      }
    };
    ws.onclose = (e) => {
      ready = false;
      onStatus && onStatus(false, e.code === 4009
        ? "Wrong password: check config.js"
        : "Not connected: is the OBS WebSocket server on?");
      setTimeout(open, 3000);
    };
  }
  open();

  return {
    send(effect) {
      if (!ready) return false;
      ws.send(JSON.stringify({ op: 6, d: {
        requestType: "BroadcastCustomEvent",
        requestId: String(Date.now()),
        requestData: { eventData: { gamerFx: effect } }
      } }));
      return true;
    }
  };
};
