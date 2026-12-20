// Overlay extras: chat commands, stream screens, alerts, webcam frame and goal bar.
(function () {
  const SETUP = {
    // Match this to where your camera sits on the stream canvas.
    frame: window.FX_CONFIG.webcamFrame || { left: "70vw", top: "65vh", width: "28vw", height: "32vh" },
    goal: { left: "1.2vw", top: "31vh", width: "18vw" },
    commands: { "!gg": "gg", "!hype": "hype", "!confetti": "confetti", "!coins": "coins", "!fireworks": "fireworks" },
    cooldown: 20,     // seconds between any two commands
    userCooldown: 60  // seconds before the same viewer can trigger again
  };
  const load = (k, d) => localStorage.getItem("gfx.overlay." + k) ?? d;
  const save = (k, v) => localStorage.setItem("gfx.overlay." + k, v);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const style = document.createElement("style");
  style.textContent = `
    #frame{position:fixed;box-sizing:border-box;pointer-events:none;border:.35vw solid #7b3ff2;border-radius:.8vw;
      box-shadow:0 0 1.2vw #7b3ff2,inset 0 0 1vw #7b3ff299}
    #frame::before,#frame::after{content:"";position:absolute;width:3vw;height:3vw;border:.5vw solid #ff8a1f}
    #frame::before{left:-.5vw;top:-.5vw;border-right:0;border-bottom:0}
    #frame::after{right:-.5vw;bottom:-.5vw;border-left:0;border-top:0}
    #goal{position:fixed;padding:.4vw .6vw;background:#140a24d9;border-radius:.4vw;color:#fff;font:700 .8vw "Segoe UI",sans-serif}
    #goal div{height:.5vw;margin-top:.3vw;background:#fff2;border-radius:1vw;overflow:hidden}
    #goal i{display:block;height:100%;background:linear-gradient(90deg,#7b3ff2,#ff8a1f);transition:width 1s}
    #screen{position:fixed;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;
      background:radial-gradient(circle at 50% 40%,#3b1470,#140a24 70%)}
    #screen h1{margin:0;font-size:7vw;font-weight:400;letter-spacing:.06em;text-shadow:0 0 2vw #7b3ff2,.4vw .4vw 0 #ff8a1f}
    #screen p{margin:1vw;font:700 1.8vw "Segoe UI",sans-serif;letter-spacing:.4em;color:#ffb35c}
    #screen .clock{font-size:5vw;font-family:Impact,sans-serif}
    #screen .ember{position:absolute;bottom:-2vh;width:.5vw;height:.5vw;border-radius:50%;background:#ff8a1f;animation:rise linear infinite}
    @keyframes rise{to{transform:translateY(-105vh);opacity:0}}
    #frame.off,#goal.off,#screen.off{display:none}`;
  document.head.appendChild(style);

  /* ---------- webcam frame (off until you switch it on) ---------- */
  const frame = el("div");
  frame.id = "frame";
  Object.assign(frame.style, SETUP.frame);
  frame.classList.toggle("off", load("frame", "0") === "0");

  /* ---------- follower goal ---------- */
  const goal = el("div"), label = el("span"), track = el("div"), bar = el("i");
  goal.id = "goal";
  track.append(bar); goal.append(label, track);
  Object.assign(goal.style, SETUP.goal);
  let showGoal = load("goal", "1") === "1", count = load("count", ""), target = Number(load("target", "50"));
  function drawGoal() {
    goal.classList.toggle("off", !showGoal || count === "");
    label.textContent = `FOLLOWER GOAL  ${count} / ${target}`;
    bar.style.width = Math.min(100, (count / target) * 100) + "%";
  }
  drawGoal();

  /* ---------- screens: starting soon, be right back, ending ---------- */
  const screen = el("div", "off"), title = el("h1"), sub = el("p", "", (window.FX_CONFIG.displayName || window.FX_CONFIG.channel || "").toUpperCase()), clock = el("div", "clock");
  screen.id = "screen";
  screen.append(title, clock, sub);
  for (let i = 0; i < 30; i++) {
    const ember = el("span", "ember");
    ember.style.cssText = `left:${Math.random() * 100}%;animation-duration:${5 + Math.random() * 8}s;animation-delay:-${Math.random() * 10}s`;
    screen.append(ember);
  }
  const TITLES = { starting: "STARTING SOON", brb: "BE RIGHT BACK", ending: "THANKS FOR WATCHING" };
  let ticking;
  function showScreen(which, minutes) {
    clearInterval(ticking);
    clock.textContent = "";
    screen.classList.toggle("off", !TITLES[which]);
    title.textContent = TITLES[which] || "";
    if (which !== "starting" || !(minutes > 0)) return;
    const end = Date.now() + minutes * 60000;
    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      clock.textContent = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "ANY MOMENT NOW";
    };
    tick();
    ticking = setInterval(tick, 500);
  }
  document.body.append(frame, goal, screen);

  /* ---------- alerts, one at a time ---------- */
  const queue = [];
  let showing = false;
  function nextAlert() {
    const a = queue.shift();
    showing = !!a;
    if (!a) return;
    window.play({ name: a.effect });
    window.play({ name: "achievement", text: a.text });
    setTimeout(nextAlert, 4500);
  }

  /* ---------- chat commands ---------- */
  let commandsOn = load("commands", "1") === "1", last = 0;
  const users = new Map();
  window.ON_CHAT = (user, text) => {
    const word = text.trim().toLowerCase().split(" ")[0], now = Date.now();
    if (!commandsOn || !Object.hasOwn(SETUP.commands, word) || !screen.classList.contains("off")) return;
    if (now - last < SETUP.cooldown * 1000 || now - (users.get(user) || 0) < SETUP.userCooldown * 1000) return;
    last = now; users.set(user, now);
    window.play({ name: SETUP.commands[word] });
  };

  window.EXTRAS = {
    screen: (e) => showScreen(e.which, e.minutes),
    alert: (e) => { if (queue.length < 20) queue.push(e); if (!showing) nextAlert(); },
    frame: (e) => { frame.classList.toggle("off", !e.on); save("frame", e.on ? "1" : "0"); },
    goal: (e) => { showGoal = !!e.on; save("goal", e.on ? "1" : "0"); drawGoal(); },
    commands: (e) => { commandsOn = !!e.on; save("commands", e.on ? "1" : "0"); },
    followers: (e) => { count = e.count; target = e.target; save("count", count); save("target", target); drawGoal(); }
  };
})();
