const $ = (s) => document.querySelector(s);
const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");

let activePlan = null;
let chatHistory = [
  { role: "model", text: "Hi! I am your FinalYear Project Mentor. Ask me anything—topic brainstorming, hardware/software comparisons, IEEE paper ideas, or doubts while building." },
];

const getLiveProfile = () => Object.fromEntries(new FormData(form));

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const list = (arr) => h("ul", {}, (arr || []).map((x) => h("li", {}, x)));

function setStatus(msg, state = "") {
  statusEl.textContent = msg;
  statusEl.className = state;
}

function showSkeletons(container, count = 4) {
  container.replaceChildren(...Array.from({ length: count }, (_, idx) =>
    h("div", { class: "card skeleton", style: "--i:" + idx },
      h("div", { class: "skel-bar skel-title" }),
      h("div", { class: "skel-bar skel-short" }),
      h("div", { class: "skel-bar" }),
      h("div", { class: "skel-bar", style: "width:85%" })
    )
  ));
}

async function call(payload) {
  const r = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
  return d;
}

function makeCodeBlock(codeText) {
  const cleanCode = String(codeText || "").trim();
  const copyBtn = h("button", {
    type: "button",
    class: "copy-btn",
    onclick: async () => {
      await navigator.clipboard?.writeText(cleanCode);
      copyBtn.textContent = "Copied!";
      setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
    },
  }, "Copy");
  return h("div", { class: "code-wrap" }, copyBtn, h("pre", {}, h("code", {}, cleanCode)));
}

function renderRichText(text) {
  const wrap = h("div", { class: "msg-body" });
  const parts = String(text || "").split(String.fromCharCode(96, 96, 96));
  parts.forEach((part, idx) => {
    if (idx % 2 === 1) {
      const lines = part.split("\n");
      wrap.append(makeCodeBlock(lines.length > 1 ? lines.slice(1).join("\n") : part));
    } else if (part.trim()) {
      part.trim().split(/\n{2,}/).forEach((para) => wrap.append(h("p", {}, para.trim())));
    }
  });
  return wrap;
}

function makeSparkleIcon() {
  const ns = "http://w3.org";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  const defs = document.createElementNS(ns, "defs");
  const grad = document.createElementNS(ns, "linearGradient");
  grad.setAttribute("id", "mentorSparkGrad");
  [["0%", "#ea4335"], ["35%", "#fbbc05"], ["70%", "#34a853"], ["100%", "#4285f4"]].forEach(([o, c]) => {
    const s = document.createElementNS(ns, "stop");
    s.setAttribute("offset", o);
    s.setAttribute("stop-color", c);
    grad.appendChild(s);
  });
  defs.appendChild(grad);
  svg.appendChild(defs);
  const path = document.createElementNS(ns, "path");
  path.setAttribute("fill", "url(#mentorSparkGrad)");
  path.setAttribute("d", "M12 2C12.4 7.2 16.8 11.6 22 12C16.8 12.4 12.4 16.8 12 22C11.6 16.8 7.2 12.4 2 12C7.2 11.6 11.6 7.2 12 2Z");
  svg.appendChild(path);
  return svg;
}
const fabBtn = h("button", { type: "button", id: "mentor-fab", onclick: () => toggleDrawer(true) }, makeSparkleIcon(), h("span", {}, "Ask Mentor"));
const drawer = h("aside", { id: "mentor-drawer" });
const contextBadge = h("span", { class: "tag" });
const chipRow = h("div", { class: "chip-row" });
const logEl = h("div", { class: "chat-log" });
const inputEl = h("textarea", { rows: "2", placeholder: "Ask a doubt, compare parts, paste an error, or ask for code..." });
const sendBtn = h("button", { type: "submit" }, "Send");

function toggleDrawer(open) {
  const isOpen = typeof open === "boolean" ? open : drawer.classList.contains("hidden");
  drawer.classList.toggle("hidden", !isOpen);
  fabBtn.classList.toggle("hidden", isOpen);
  if (isOpen) {
    renderChatMessages();
    setTimeout(() => inputEl.focus(), 80);
  }
}

function renderChatMessages() {
  logEl.replaceChildren(...chatHistory.map((m) =>
    h("div", { class: "chat-msg " + (m.role === "user" ? "user" : "bot") },
      h("div", { class: "chat-role" }, m.role === "user" ? "You" : "Project Mentor AI"),
      renderRichText(m.text)
    )
  ));
  logEl.scrollTop = logEl.scrollHeight;
}

function syncMentorMode() {
  const p = getLiveProfile();
  contextBadge.textContent = activePlan ? "Project: " + activePlan.title : (p.branch || "CSE") + " • ₹" + (p.budget || "3000");
  const prompts = activePlan
    ? ["Complete working code", "Pin connections / architecture", "Cut cost under budget", "5 tough viva Q&As"]
    : ["Unique low-budget topics", "Pick an IEEE base paper", "ESP32 vs Arduino vs RPi", "What examiners check"];
  chipRow.replaceChildren(...prompts.map((q) => h("button", { type: "button", class: "chip", onclick: () => sendQuestion(q) }, q)));
}

async function sendQuestion(qText) {
  const cleanQ = String(qText || "").trim();
  if (!cleanQ || sendBtn.disabled) return;
  chatHistory.push({ role: "user", text: cleanQ });
  inputEl.value = "";
  renderChatMessages();
  logEl.append(h("div", { class: "chat-msg bot typing" }, h("div", { class: "chat-role" }, "Project Mentor AI"), h("p", {}, "Thinking...")));
  logEl.scrollTop = logEl.scrollHeight;
  sendBtn.disabled = inputEl.disabled = true;
  try {
    const res = await call({ action: "chat", ...getLiveProfile(), plan: activePlan, messages: chatHistory });
    chatHistory.push({ role: "model", text: res.reply || "No response came back." });
  } catch (err) {
    chatHistory.push({ role: "model", text: "Error: " + err.message });
  }
  sendBtn.disabled = inputEl.disabled = false;
  renderChatMessages();
  inputEl.focus();
}

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendQuestion(inputEl.value); }
});
form.addEventListener("change", syncMentorMode);
form.addEventListener("input", syncMentorMode);

const clearBtn = h("button", { type: "button", class: "chip clear-btn", onclick: () => {
  chatHistory = [{ role: "model", text: activePlan ? 'Chat cleared. Ask anything about "' + activePlan.title + '"!' : "Chat cleared. What project doubt can I help you with?" }];
  renderChatMessages();
} }, "Clear");
const closeBtn = h("button", { type: "button", class: "chip clear-btn", onclick: () => toggleDrawer(false) }, "✕");

drawer.replaceChildren(
  h("div", { class: "mentor-head" },
    h("div", { class: "mentor-meta" }, makeSparkleIcon(), h("strong", {}, "Project Mentor AI"), contextBadge),
    h("div", { class: "mentor-meta" }, clearBtn, closeBtn)
  ),
  chipRow,
  logEl,
  h("form", { class: "chat-form", onsubmit: (e) => { e.preventDefault(); sendQuestion(inputEl.value); } }, inputEl, sendBtn)
);

document.body.append(fabBtn, drawer);
toggleDrawer(false);
syncMentorMode();
renderChatMessages();

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  planEl.replaceChildren();
  activePlan = null;
  syncMentorMode();
  go.disabled = true;
  setStatus("Scanning components & matching ideas to your budget...", "loading");
  showSkeletons(ideasEl, 4);
  try {
    const d = await call({ action: "ideas", ...getLiveProfile() });
    renderIdeas(d.ideas || []);
    setStatus(d.ideas?.length ? "Pick one below to generate the full engineering plan." : "No ideas came back. Try again.");
  } catch (err) {
    ideasEl.replaceChildren();
    setStatus(err.message, "err");
  }
  go.disabled = false;
});

function renderIdeas(ideas) {
  ideasEl.replaceChildren(...ideas.map((i, idx) =>
    h("div", { class: "card", style: "--i:" + idx },
      h("h3", {}, i.title),
      h("div", { class: "meta" }, h("span", { class: "tag" }, i.difficulty), h("span", { class: "tag" }, "≈ ₹" + i.est_cost_inr), h("span", { class: "tag" }, i.est_weeks + " weeks")),
      h("p", {}, i.summary),
      h("p", { class: "hint" }, "Why examiners like it: " + i.why_it_impresses),
      h("p", { class: "hint" }, "Make it original: " + i.originality_tip),
      h("button", { type: "button", onclick: (ev) => makePlan(i, ev.target) }, "Build full plan")
    )
  ));
}

async function makePlan(idea, btn) {
  const origLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Building plan...";
  planEl.replaceChildren();
  setStatus("Drafting schematic, BOM, timeline & viva questions (20-30s)...", "loading");
  try {
    const p = await call({ action: "plan", ...getLiveProfile(), idea: { title: idea.title, summary: idea.summary } });
    activePlan = p;
    syncMentorMode();
    chatHistory.push({ role: "model", text: 'Loaded your plan for "' + p.title + '"! Ask me anything—pin connections, complete code, cheaper components, or viva prep.' });
    renderChatMessages();
    renderPlan(p);
    setStatus("");
    planEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    setStatus(err.message, "err");
  }
  btn.disabled = false;
  btn.textContent = origLabel;
}

function renderPlan(p) {
  const comps = h("table", {},
    h("thead", {}, h("tr", {}, ["Item", "Qty", "≈ ₹", "Note"].map((t) => h("th", {}, t)))),
    h("tbody", {}, (p.components || []).map((c) => h("tr", {}, h("td", {}, c.name), h("td", {}, c.qty), h("td", {}, c.approx_price_inr), h("td", {}, c.note))))
  );
  const total = (p.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);
  planEl.replaceChildren(
    h("h2", {}, p.title), h("p", {}, p.feasibility),
    h("h2", {}, "How it works"), h("p", {}, p.working_principle),
    h("h2", {}, "Block diagram"), h("ul", { class: "flow" }, (p.block_diagram || []).map((x) => h("li", {}, x))),
    h("h2", {}, "Parts and tools"), h("div", { style: "overflow-x:auto" }, comps),
    h("p", { class: "hint" }, "Estimated total: ₹" + total + ". Prices are approximate."),
    h("h2", {}, "Timeline"), (p.timeline || []).map((t) => h("div", {}, h("h3", {}, t.week), list(t.tasks))),
    h("h2", {}, "Report outline"), (p.report_outline || []).map((c) => h("div", {}, h("h3", {}, c.chapter), list(c.points))),
    h("h2", {}, "Viva questions"), (p.viva || []).map((v) => h("details", {}, h("summary", {}, v.q), h("p", {}, v.a))),
    h("h2", {}, "Starter code" + (p.starter_code?.language ? " (" + p.starter_code.language + ")" : "")),
    makeCodeBlock(p.starter_code?.code || ""),
    h("div", { class: "actions" },
      h("button", { type: "button", onclick: () => window.print() }, "Save as PDF / Print"),
      h("button", { type: "button", class: "copper-btn", onclick: () => toggleDrawer(true) }, "Ask Mentor about this plan")
    )
  );
}

(function init3DNetwork() {
  document.documentElement.style.background = "#090b10";
  document.body.style.background = "transparent";
  const canvas = document.createElement("canvas");
  canvas.id = "network-3d";
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", zIndex: "0", pointerEvents: "none" });
  document.body.prepend(canvas);
  document.querySelectorAll(".top, main, footer").forEach((el) => { el.style.position = "relative"; el.style.zIndex = "1"; });
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
  function resize() { w = window.innerWidth; h = window.innerHeight; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  resize();
  window.addEventListener("resize", resize);
  const COUNT = 80, SPREAD = 480, FOV = 520, LINK_DIST = 175;
  const nodes = Array.from({ length: COUNT }, () => ({
    x: (Math.random() - 0.5) * SPREAD * 2.2, y: (Math.random() - 0.5) * SPREAD * 1.5, z: (Math.random() - 0.5) * SPREAD * 1.6,
    vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35, vz: (Math.random() - 0.5) * 0.35,
  }));
  let targetRotX = 0, targetRotY = 0, rotX = 0, rotY = 0;
  window.addEventListener("mousemove", (e) => { targetRotY = ((e.clientX / w - 0.5) * 2) * 0.7; targetRotX = -((e.clientY / h - 0.5) * 2) * 0.5; });
  function frame() {
    ctx.clearRect(0, 0, w, h);
    rotX += (targetRotX - rotX) * 0.06;
    rotY += (targetRotY - rotY) * 0.06 + 0.0012;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY), cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const projected = nodes.map((p) => {
      p.x += p.vx; p.y += p.vy; p.z += p.vz;
      if (Math.abs(p.x) > SPREAD * 1.2) p.vx *= -1;
      if (Math.abs(p.y) > SPREAD * 0.85) p.vy *= -1;
      if (Math.abs(p.z) > SPREAD * 0.9) p.vz *= -1;
      const x1 = p.x * cosY - p.z * sinY, z1 = p.z * cosY + p.x * sinY;
      const y2 = p.y * cosX - z1 * sinX, z2 = z1 * cosX + p.y * sinX;
      const scale = FOV / (FOV + z2 + SPREAD);
      return { sx: w / 2 + x1 * scale, sy: h / 2 + y2 * scale, scale };
    });
    for (let i = 0; i < projected.length; i++) {
      for (let j = i + 1; j < projected.length; j++) {
        const a = projected[i], b = projected[j], dist = Math.hypot(a.sx - b.sx, a.sy - b.sy);
        if (dist < LINK_DIST) {
          ctx.strokeStyle = "rgba(190, 208, 228, " + ((1 - dist / LINK_DIST) * 0.52 * Math.min(a.scale, b.scale)).toFixed(3) + ")";
          ctx.lineWidth = 1.15; ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
        }
      }
    }
    for (const pt of projected) {
      ctx.fillStyle = "rgba(235, 242, 250, " + Math.min(0.95, 0.45 + pt.scale * 0.5).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(pt.sx, pt.sy, Math.max(1.6, 3.1 * pt.scale), 0, Math.PI * 2); ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  frame();
})();

// ---- Share bar (X, Slack, Facebook, LinkedIn, Discord, WhatsApp) ----
(function shareBar() {
  const SITE = location.origin;
  const TEXT = "Free AI guide for CSE/ECE final-year projects: ideas, parts list, timeline, report outline and viva questions.";
  const NS = "http://www.w3.org/2000/svg";
  const s = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const icon = (...parts) => { const v = s("svg", { viewBox: "0 0 24 24", width: "26", height: "26", "aria-hidden": "true" }); parts.forEach((p) => v.append(p)); return v; };

  const icons = {
    x: () => icon(s("path", { fill: "currentColor", d: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" })),
    slack: () => icon(
      s("rect", { x: "10", y: "2", width: "3.2", height: "8.5", rx: "1.6", fill: "#36C5F0" }),
      s("rect", { x: "13.5", y: "10", width: "8.5", height: "3.2", rx: "1.6", fill: "#2EB67D" }),
      s("rect", { x: "10.8", y: "13.5", width: "3.2", height: "8.5", rx: "1.6", fill: "#ECB22E" }),
      s("rect", { x: "2", y: "10.8", width: "8.5", height: "3.2", rx: "1.6", fill: "#E01E5A" })),
    facebook: () => icon(
      s("circle", { cx: "12", cy: "12", r: "10", fill: "#1877F2" }),
      s("path", { fill: "#fff", d: "M13.5 21v-7.5h2.5l.4-3h-2.9V8.7c0-.9.3-1.5 1.5-1.5h1.5V4.5c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.3H8v3h2.6V21z" })),
    linkedin: () => icon(
      s("rect", { x: "2", y: "2", width: "20", height: "20", rx: "3", fill: "#0A66C2" }),
      s("circle", { cx: "7.2", cy: "7.6", r: "1.6", fill: "#fff" }),
      s("rect", { x: "5.8", y: "10", width: "2.8", height: "8", fill: "#fff" }),
      s("path", { fill: "#fff", d: "M10.4 10h2.7v1.1c.4-.7 1.3-1.3 2.6-1.3 2.6 0 3.1 1.7 3.1 3.9V18h-2.8v-3.8c0-.9 0-2-1.3-2s-1.5 1-1.5 2V18h-2.8z" })),
    discord: () => icon(
      s("rect", { x: "2", y: "4.5", width: "20", height: "14", rx: "6", fill: "#5865F2" }),
      s("circle", { cx: "8.7", cy: "11.7", r: "2", fill: "#fff" }),
      s("circle", { cx: "15.3", cy: "11.7", r: "2", fill: "#fff" })),
    whatsapp: () => icon(
      s("circle", { cx: "12", cy: "12", r: "10", fill: "#25D366" }),
      s("circle", { cx: "12", cy: "11.8", r: "6", fill: "none", stroke: "#fff", "stroke-width": "1.8" }),
      s("path", { fill: "#fff", d: "M5.5 19.5l1.2-3.6 2.4 2.4z" }),
      s("path", { fill: "#fff", d: "M9.6 8.8c.3 2.4 2.1 4.2 4.6 4.7l.9-1-1.6-.8-.6.6c-.8-.4-1.6-1.1-2-2l.6-.6-.8-1.6z" })),
  };

  const q = encodeURIComponent;
  const links = [
    ["X", "x", "https://twitter.com/intent/tweet?text=" + q(TEXT) + "&url=" + q(SITE)],
    ["Slack", "slack", null, "Link copied. Paste it in Slack."],
    ["Facebook", "facebook", "https://www.facebook.com/sharer/sharer.php?u=" + q(SITE)],
    ["LinkedIn", "linkedin", "https://www.linkedin.com/sharing/share-offsite/?url=" + q(SITE)],
    ["Discord", "discord", null, "Link copied. Paste it in Discord."],
    ["WhatsApp", "whatsapp", "https://wa.me/?text=" + q(TEXT + " " + SITE)],
  ];

  const note = document.createElement("span");
  note.className = "share-note"; note.setAttribute("role", "status");
  const bar = document.createElement("div"); bar.className = "share-icons";

  async function copy(msg) {
    try { await navigator.clipboard.writeText(SITE); note.textContent = msg; }
    catch { note.textContent = "Copy this link: " + SITE; }
  }

  for (const [name, key, url, msg] of links) {
    let el;
    if (url) { el = document.createElement("a"); el.href = url; el.target = "_blank"; el.rel = "noopener noreferrer"; }
    else { el = document.createElement("button"); el.type = "button"; el.addEventListener("click", () => copy(msg)); }
    el.className = "share-btn"; el.title = "Share on " + name; el.setAttribute("aria-label", "Share on " + name);
    el.append(icons[key]());
    bar.append(el);
  }

  const wrap = document.createElement("section");
  wrap.className = "share"; wrap.setAttribute("aria-label", "Share this website");
  const label = document.createElement("p"); label.className = "share-label"; label.textContent = "Share this with your classmates";
  wrap.append(label, bar, note);
  document.querySelector("footer").before(wrap);
})();
