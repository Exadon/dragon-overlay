// Runs in the panel: listens for follows, subs and raids, and keeps the follower goal updated.
// The panel dock must stay loaded for alerts to work.
(function () {
  const note = document.getElementById("alertnote");
  const goalInput = document.getElementById("target");
  goalInput.value = localStorage.getItem("gfx.target") || "50";
  let ws, watchdog, quiet = 30, user = null, seen = [];

  async function goal() {
    if (!user) return;
    try {
      const data = await window.TW.api("GET", "channels/followers", { broadcaster_id: user.id, first: 1 });
      window.sendFx({ name: "followers", count: data.total, target: Number(goalInput.value) || 50 });
    } catch (e) { /* missing permission: the alert status line already says so */ }
  }
  goalInput.onchange = () => { localStorage.setItem("gfx.target", goalInput.value); goal(); };

  const tier = (t) => (t === "3000" ? "Tier 3" : t === "2000" ? "Tier 2" : "Tier 1");
  function announce(type, e) {
    const who = e.user_name || "Someone";
    const alert = {
      "channel.follow": () => ({ effect: "hype", text: `${who} followed!` }),
      "channel.subscribe": () => !e.is_gift && { effect: "levelup", text: `${who} subscribed (${tier(e.tier)})` },
      "channel.subscription.message": () => ({ effect: "levelup", text: `${who} resubbed: ${e.cumulative_months} months` }),
      "channel.subscription.gift": () => ({ effect: "coins", text: `${e.is_anonymous ? "Someone" : who} gifted ${e.total} subs!` }),
      "channel.raid": () => ({ effect: "fireworks", text: `${e.from_broadcaster_user_name} raided with ${e.viewers}!` })
    }[type]?.();
    if (alert) window.sendFx({ name: "alert", ...alert });
    if (type === "channel.follow") goal();
  }

  async function subscribe(session) {
    const id = user.id;
    const wanted = [
      ["channel.follow", "2", { broadcaster_user_id: id, moderator_user_id: id }],
      ["channel.subscribe", "1", { broadcaster_user_id: id }],
      ["channel.subscription.message", "1", { broadcaster_user_id: id }],
      ["channel.subscription.gift", "1", { broadcaster_user_id: id }],
      ["channel.raid", "1", { to_broadcaster_user_id: id }]
    ];
    const failed = [];
    for (const [type, version, condition] of wanted) {
      try {
        await window.TW.api("POST", "eventsub/subscriptions", {}, { type, version, condition, transport: { method: "websocket", session_id: session } });
      } catch (e) { failed.push(type.replace("channel.", "")); }
    }
    note.textContent = failed.length
      ? `Alerts not available for: ${failed.join(", ")}. Sign out and sign in again (subs need Affiliate).`
      : "Alerts are on.";
  }

  function connect(url = "wss://eventsub.wss.twitch.tv/ws", moving = null) {
    const socket = new WebSocket(url);
    const alive = () => { clearTimeout(watchdog); watchdog = setTimeout(() => socket.close(), (quiet + 10) * 1000); };
    socket.onmessage = (m) => {
      const { metadata, payload } = JSON.parse(m.data);
      alive();
      if (metadata.message_type === "session_welcome") {
        quiet = payload.session.keepalive_timeout_seconds || 30;
        ws = socket;
        if (moving) { moving.onclose = null; moving.close(); } else subscribe(payload.session.id);
      } else if (metadata.message_type === "session_reconnect") {
        connect(payload.session.reconnect_url, socket);
      } else if (metadata.message_type === "notification" && !seen.includes(metadata.message_id)) {
        seen = [...seen.slice(-50), metadata.message_id];
        announce(metadata.subscription_type, payload.event);
      }
    };
    socket.onclose = () => { if (user && socket === ws) setTimeout(() => connect(), 5000); };
    if (!moving) ws = socket;
  }

  function stop() {
    user = null;
    clearTimeout(watchdog);
    if (ws) { ws.onclose = null; ws.close(); ws = null; }
    note.textContent = "Sign in on the Chat tab to turn on alerts.";
  }

  // chat.js calls this whenever you sign in or out.
  window.onTwitchUser = (me) => {
    if (me && user && me.id === user.id) return;
    stop();
    if (!me) return;
    user = me;
    note.textContent = "Connecting alerts...";
    connect();
    goal();
  };
  setInterval(goal, 60000);
  setTimeout(goal, 5000); // OBS connects a moment after the panel loads

  document.querySelectorAll("[data-test]").forEach((b) => {
    b.onclick = () => announce(b.dataset.test, { user_name: "TestViewer", tier: "1000", cumulative_months: 3, total: 5, viewers: 12, from_broadcaster_user_name: "TestStreamer" });
  });
  window.onTwitchUser(window.TW.me());
})();
