// Twitch chat and mod tools for the panel.
// Reading chat needs only a channel name. Sending and moderating need a Twitch login.
(function () {
  const SCOPES = "user:write:chat moderator:manage:banned_users moderator:manage:chat_messages moderator:manage:chat_settings moderator:manage:announcements moderator:read:followers channel:read:subscriptions";
  const $ = (id) => document.getElementById(id);
  const store = {
    get: (k) => localStorage.getItem("gfx." + k) || "",
    set: (k, v) => v ? localStorage.setItem("gfx." + k, v) : localStorage.removeItem("gfx." + k)
  };
  let channel = store.get("channel") || window.FX_CONFIG.channel || "", channelId = "", me = null, ws, selected = null, signingIn = 0;

  const note = (text, bad) => { $("note").textContent = text; $("note").className = bad ? "bad" : ""; };

  /* ---------- login (device code flow, no password or secret stored) ---------- */
  async function post(url, data) {
    const r = await fetch(url, { method: "POST", body: new URLSearchParams(data) });
    return { ok: r.ok, body: await r.json() };
  }
  function saveTokens(t) { store.set("token", t.access_token); store.set("refresh", t.refresh_token); }

  let refreshing;
  function refresh() {
    // Refresh tokens work only once, so never run two refreshes at the same time.
    refreshing = refreshing || (async () => {
      if (!store.get("refresh")) return false;
      const r = await post("https://id.twitch.tv/oauth2/token", {
        client_id: store.get("client"), grant_type: "refresh_token", refresh_token: store.get("refresh") });
      if (r.ok) saveTokens(r.body);
      return r.ok;
    })().finally(() => { refreshing = null; });
    return refreshing;
  }

  async function validate() {
    if (!store.get("token")) return;
    const check = () => fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: "OAuth " + store.get("token") } });
    let r = await check();
    if (r.status === 401 && await refresh()) r = await check();
    if (r.ok) {
      const v = await r.json();
      me = { id: v.user_id, login: v.login };
      if (!channel) setChannel(me.login); else await lookupChannel();
    } else if (r.status === 401) signOut();
    showLogin();
  }

  async function signIn() {
    const client = $("client").value.trim();
    if (!client) return note("Paste your Client ID first (see README).", true);
    store.set("client", client);
    const attempt = ++signingIn;
    const start = await post("https://id.twitch.tv/oauth2/device", { client_id: client, scopes: SCOPES });
    if (!start.ok) return note("Twitch refused: " + (start.body.message || "check the Client ID"), true);
    const d = start.body;
    $("code").textContent = `In your browser, open ${d.verification_uri} and approve code ${d.user_code}. Keep this off stream.`;
    const end = Date.now() + d.expires_in * 1000;
    while (attempt === signingIn && Date.now() < end) {
      await new Promise((done) => setTimeout(done, (d.interval || 5) * 1000));
      const r = await post("https://id.twitch.tv/oauth2/token", {
        client_id: client, scopes: SCOPES, device_code: d.device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code" });
      if (r.ok) { saveTokens(r.body); $("code").textContent = ""; return validate(); }
      if (r.body.message !== "authorization_pending") break;
    }
    $("code").textContent = "Sign-in did not finish. Try again.";
  }

  function signOut() {
    signingIn++; me = null; channelId = "";
    store.set("token", ""); store.set("refresh", "");
    showLogin();
  }
  function showLogin() {
    $("login").hidden = !!me;
    $("mod").hidden = !me;
    $("who").textContent = me ? "Signed in as " + me.login : "";
    window.onTwitchUser?.(me);
  }

  /* ---------- Twitch API ---------- */
  async function api(method, path, query, body, retried) {
    const r = await fetch(`https://api.twitch.tv/helix/${path}?${new URLSearchParams(query)}`, {
      method,
      headers: { Authorization: "Bearer " + store.get("token"), "Client-Id": store.get("client"), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    if (r.status === 401 && !retried && await refresh()) return api(method, path, query, body, true);
    const data = r.status === 204 ? {} : await r.json();
    if (!r.ok) throw new Error(data.message || "Twitch error " + r.status);
    return data;
  }
  const userId = async (login) => {
    const u = (await api("GET", "users", { login })).data[0];
    if (!u) throw new Error("No user called " + login);
    return u.id;
  };
  async function lookupChannel() {
    channelId = "";
    try { channelId = await userId(channel); await loadSettings(); }
    catch (e) { note(e.message, true); }
  }
  const ids = () => ({ broadcaster_id: channelId, moderator_id: me.id });

  async function run(done, action) {
    if (!me || !channelId) return note("Sign in and join a channel first.", true);
    try { await action(); note(done); } catch (e) { note(e.message, true); }
  }

  async function loadSettings() {
    const s = (await api("GET", "chat/settings", ids())).data[0];
    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("on", !!s[b.dataset.mode]));
  }

  /* ---------- reading chat (anonymous) ---------- */
  function parse(line) {
    const m = line.match(/^(?:@(\S+) )?(?::(\S+) )?(\S+)(?: ([^:]*))?(?::(.*))?$/);
    if (!m) return null;
    const tags = Object.fromEntries((m[1] || "").split(";").map((t) => t.split("=")));
    return { tags, user: (m[2] || "").split("!")[0], command: m[3], text: m[5] || "" };
  }

  function addLine(msg) {
    const log = $("log"), atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const row = document.createElement("div"), name = document.createElement("b"), text = document.createElement("span");
    const user = { login: msg.user, id: msg.tags["user-id"], msg: msg.tags.id, name: msg.tags["display-name"] || msg.user };
    row.className = "line";
    row.dataset.user = user.login; row.dataset.msg = user.msg || "";
    name.textContent = user.name;
    name.style.color = /^#[0-9a-f]{6}$/i.test(msg.tags.color) ? msg.tags.color : "#b79cff";
    text.textContent = ": " + msg.text.replace(/^\u0001ACTION |\u0001$/g, "");
    row.append(name, text);
    row.onclick = () => select(user, row);
    log.appendChild(row);
    while (log.children.length > 200) log.firstChild.remove();
    if (atBottom) log.scrollTop = log.scrollHeight;
  }

  function select(user, row) {
    selected = user;
    document.querySelectorAll(".line.sel").forEach((l) => l.classList.remove("sel"));
    if (row) row.classList.add("sel");
    $("actions").hidden = !user;
    if (user) $("target").textContent = user.name;
  }

  function receive(line) {
    if (line.startsWith("PING")) return ws.send("PONG :tmi.twitch.tv");
    const msg = parse(line);
    if (!msg) return;
    if (msg.command === "PRIVMSG") addLine(msg);
    else if (msg.command === "JOIN") note("Reading #" + channel);
    else if (msg.command === "CLEARMSG") strike((r) => r.dataset.msg === msg.tags["target-msg-id"]);
    else if (msg.command === "CLEARCHAT") strike((r) => !msg.text || r.dataset.user === msg.text);
  }
  const strike = (match) => document.querySelectorAll(".line").forEach((r) => match(r) && r.classList.add("gone"));

  function connect() {
    if (ws) { ws.onclose = null; ws.close(); }
    if (!channel) return;
    ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443");
    ws.onopen = () => {
      ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
      ws.send("NICK justinfan" + Math.floor(10000 + Math.random() * 80000));
      ws.send("JOIN #" + channel);
    };
    ws.onmessage = (e) => e.data.split("\r\n").filter(Boolean).forEach(receive);
    ws.onclose = () => { note("Chat disconnected, retrying...", true); setTimeout(connect, 3000); };
  }

  function setChannel(name) {
    channel = name.trim().toLowerCase().replace(/^#/, "").replace(/[^a-z0-9_]/g, "");
    store.set("channel", channel);
    $("channel").value = channel;
    $("log").textContent = ""; select(null);
    connect();
    if (me && channel) lookupChannel();
  }

  /* ---------- buttons ---------- */
  // Destructive buttons need a second click within 3 seconds.
  function armed(button) {
    if (button.dataset.armed) { clearTimeout(button.timer); disarm(button); return true; }
    button.dataset.armed = button.textContent;
    button.textContent = "Click again";
    button.timer = setTimeout(() => disarm(button), 3000);
    return false;
  }
  function disarm(button) { button.textContent = button.dataset.armed; delete button.dataset.armed; }

  $("join").onclick = () => setChannel($("channel").value);
  $("signin").onclick = () => signIn().catch((e) => note(e.message, true));
  $("signout").onclick = signOut;

  $("actions").onclick = (e) => {
    const b = e.target.closest("button"), user = selected;
    if (!b || !user) return;
    const act = b.dataset.act;
    if (act === "close") return select(null);
    if (act === "ban" && !armed(b)) return;
    if (act === "delete") return run("Message deleted", () => api("DELETE", "moderation/chat", { ...ids(), message_id: user.msg }));
    if (act === "unban") return run("Unbanned " + user.name, () => api("DELETE", "moderation/bans", { ...ids(), user_id: user.id }));
    const data = { user_id: user.id };
    if (b.dataset.seconds) data.duration = Number(b.dataset.seconds);
    run((data.duration ? "Timed out " : "Banned ") + user.name, () => api("POST", "moderation/bans", ids(), { data }));
  };

  $("unbanname").onclick = () => {
    const login = $("name").value.trim().toLowerCase().replace(/^@/, "");
    if (login) run("Unbanned " + login, async () => api("DELETE", "moderation/bans", { ...ids(), user_id: await userId(login) }));
  };

  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.onclick = () => run("Chat settings updated", async () => {
      await api("PATCH", "chat/settings", ids(), { [b.dataset.mode]: !b.classList.contains("on") });
      await loadSettings();
    });
  });

  $("wipe").onclick = (e) => {
    if (armed(e.target)) run("Chat cleared", () => api("DELETE", "moderation/chat", ids()));
  };

  async function say(announce) {
    const input = $("say"), message = input.value.trim();
    if (!message) return;
    await run(announce ? "Announcement sent" : "Sent", async () => {
      if (announce) await api("POST", "chat/announcements", ids(), { message });
      else {
        const sent = (await api("POST", "chat/messages", {}, { broadcaster_id: channelId, sender_id: me.id, message })).data[0];
        if (!sent.is_sent) throw new Error((sent.drop_reason && sent.drop_reason.message) || "Message not sent");
      }
      input.value = "";
    });
  }
  $("send").onclick = () => say(false);
  $("announce").onclick = () => say(true);
  $("say").onkeydown = (e) => { if (e.key === "Enter") say(false); };

  window.TW = { api, me: () => me };
  $("client").value = store.get("client") || window.FX_CONFIG.clientId || "";
  $("channel").value = channel;
  showLogin();
  connect();
  validate().catch((e) => note(e.message, true));
})();
