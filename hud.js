// Always-on nameplate and on-screen chat, drawn inside the overlay.
(function () {
  // Name and channel come from config.js. Positions are CSS values on the stream canvas.
  const cfg = window.FX_CONFIG;
  const channel = String(cfg.channel || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const HUD = {
    channel,
    name: cfg.displayName || channel || "Your Name",
    nameplate: { left: "1.2vw", top: "24vh" },
    chat: { left: "1.2vw", top: "33vh", width: "22vw", height: "32vh" },
    messages: 8,
    fadeAfterSeconds: 45,
    hideLinks: true, // keeps spam adverts off your stream
    hideUsers: ["nightbot", "streamelements", "streamlabs"]
  };

  const style = document.createElement("style");
  style.textContent = `
    #nameplate,#chatbox{position:fixed;pointer-events:none}
    #nameplate{display:flex;align-items:center;gap:.6vw;padding:.4vw 1.4vw .4vw .5vw;
      background:linear-gradient(90deg,#1a0b2eee,#3b1470cc 70%,#3b147000);border-left:.35vw solid #ff8a1f;
      clip-path:polygon(0 0,100% 0,92% 100%,0 100%)}
    #nameplate svg{width:2.8vw;height:2.8vw;filter:drop-shadow(0 0 .4vw #ff8a1f)}
    #nameplate b{display:block;font-size:1.7vw;font-weight:400;letter-spacing:.08em;color:#fff;line-height:1.05}
    #nameplate small{display:block;font:700 .7vw "Segoe UI",sans-serif;letter-spacing:.3em;color:#ffb35c}
    #chatbox{display:flex;flex-direction:column;justify-content:flex-end;gap:.3vw;overflow:hidden}
    .msg{font:600 1vw/1.35 "Segoe UI",sans-serif;color:#fff;background:#140a24d9;border-left:.2vw solid #7b3ff2;
      border-radius:0 .5vw .5vw 0;padding:.3vw .6vw;overflow-wrap:anywhere;flex:none;animation:slide .25s ease-out;transition:opacity 1s}
    .msg img{height:1.5vw;vertical-align:middle}
    .msg.old{opacity:0}
    @keyframes slide{from{transform:translateX(-30%);opacity:0}}
    .off{display:none!important}`;
  document.head.appendChild(style);

  // Original dragon-head mark.
  const plate = document.createElement("div");
  plate.id = "nameplate";
  plate.innerHTML = `<svg viewBox="0 0 64 64"><path fill="#ff8a1f" d="M6 8l18 10 8-12 3 14 13-6-5 13 17 9-6 7-12-2-4 6 8 3-10 8-14-4-8 6 1-13-7-8 8-3z"/><path fill="#1a0b2e" d="M31 28l11 3-7 5z"/></svg><div><b></b><small>LIVE ON TWITCH</small></div>`;
  plate.querySelector("b").textContent = HUD.name.toUpperCase();
  Object.assign(plate.style, HUD.nameplate);
  const box = document.createElement("div");
  box.id = "chatbox";
  Object.assign(box.style, HUD.chat);
  document.body.append(plate, box);

  const parts = { hud: plate, showchat: box };
  function set(name, on) {
    parts[name].classList.toggle("off", !on);
    localStorage.setItem("gfx.overlay." + name, on ? "1" : "0");
  }
  for (const name in parts) set(name, localStorage.getItem("gfx.overlay." + name) !== "0");
  window.HUD_TOGGLE = set;

  // Emote positions from Twitch count characters, so split by code point.
  function fill(el, text, emotes) {
    const chars = Array.from(text), spots = [];
    for (const group of (emotes || "").split("/").filter(Boolean)) {
      const [id, ranges] = group.split(":");
      for (const r of ranges.split(",")) spots.push([...r.split("-").map(Number), id]);
    }
    let at = 0;
    for (const [from, to, id] of spots.sort((a, b) => a[0] - b[0])) {
      el.append(chars.slice(at, from).join(""));
      const img = document.createElement("img");
      img.src = `https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(id)}/default/dark/2.0`;
      img.alt = chars.slice(from, to + 1).join("");
      el.append(img);
      at = to + 1;
    }
    el.append(chars.slice(at).join(""));
  }

  const LINK = /(https?:\/\/|www\.|[a-z0-9-]+\s?\.\s?(com|net|org|gg|tv|io|ru|xyz|ly|me)\b)/i;

  function add(user, tags, text) {
    window.ON_CHAT?.(user, text);
    if (HUD.hideUsers.includes(user) || text.startsWith("!") || (HUD.hideLinks && LINK.test(text))) return;
    const row = document.createElement("div"), name = document.createElement("b"), body = document.createElement("span");
    row.className = "msg";
    row.dataset.user = user; row.dataset.msg = tags.id || "";
    name.textContent = (tags["display-name"] || user) + " ";
    name.style.color = /^#[0-9a-f]{6}$/i.test(tags.color) ? tags.color : "#b79cff";
    const action = text.startsWith("\u0001ACTION ");
    fill(body, action ? text.slice(8, -1) : text, tags.emotes);
    row.append(name, body);
    box.appendChild(row);
    while (box.children.length > HUD.messages) box.firstChild.remove();
    setTimeout(() => row.classList.add("old"), HUD.fadeAfterSeconds * 1000);
    setTimeout(() => row.remove(), HUD.fadeAfterSeconds * 1000 + 1000);
  }

  // Deleted messages and banned or timed-out users disappear from the stream too.
  const drop = (match) => [...box.children].forEach((row) => match(row) && row.remove());

  function receive(ws, line) {
    if (line.startsWith("PING")) return ws.send("PONG :tmi.twitch.tv");
    const m = line.match(/^(?:@(\S+) )?(?::(\S+) )?(\S+)(?: ([^:]*))?(?::(.*))?$/);
    if (!m) return;
    const tags = Object.fromEntries((m[1] || "").split(";").map((t) => t.split("=")));
    const command = m[3], text = m[5] || "";
    if (command === "PRIVMSG") add((m[2] || "").split("!")[0], tags, text);
    else if (command === "CLEARMSG") drop((r) => r.dataset.msg === tags["target-msg-id"]);
    else if (command === "CLEARCHAT") drop((r) => !text || r.dataset.user === text);
  }

  function connect() {
    if (!HUD.channel) return;
    const ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443");
    ws.onopen = () => {
      ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
      ws.send("NICK justinfan" + Math.floor(10000 + Math.random() * 80000));
      ws.send("JOIN #" + HUD.channel);
    };
    ws.onmessage = (e) => e.data.split("\r\n").filter(Boolean).forEach((line) => receive(ws, line));
    ws.onclose = () => setTimeout(connect, 3000);
  }
  connect();
})();
