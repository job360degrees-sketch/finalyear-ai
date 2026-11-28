// All AI output is inserted with textContent / text nodes only (no innerHTML), so it cannot inject HTML.
const $ = (s) => document.querySelector(s);
const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");

let activePlan = null;
let drawerOpen = false;
let chatHistory = [
  {
    role: "model",
    text: "Hi! I am your FinalYear Project Mentor. Ask me anything—topic brainstorming, hardware/software comparisons, IEEE paper ideas, or doubts while building.",
  },
];

function getLiveProfile() {
  return Object.fromEntries(new FormData(form));
}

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
  container.replaceChildren(
    ...Array.from({ length: count }, (_, idx) =>
      h("div", { class: "card skeleton", style: "--i:" + idx },
        h("div", { class: "skel-bar skel-title" }),
        h("div", { class: "skel-bar skel-short" }),
        h("div", { class: "skel-bar" }),
        h("div", { class: "skel-bar", style: "width:85%" })
      )
    )
  );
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
  const fence = String.fromCharCode(96, 96, 96);
  const parts = String(text || "").split(fence);
  parts.forEach((part, idx) => {
    if (idx % 2 === 1) {
      const lines = part.split("\n");
      const code = lines.length > 1 ? lines.slice(1).join("\n") : part;
      wrap.append(makeCodeBlock(code));
    } else if (part.trim()) {
      part.trim().split(/\n{2,}/).forEach((para) => {
        wrap.append(h("p", {}, para.trim()));
      });
    }
  });
  return wrap;
}

function createSparkleSvg() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "sparkle-icon");
  const defs = document.createElementNS(ns, "defs");
  const grad = document.createElementNS(ns, "linearGradient");
  grad.setAttribute("id", "mentorSparkGrad");
  grad.setAttribute("x1", "0%");
  grad.setAttribute("y1", "0%");
  grad.setAttribute("x2", "100%");
  grad.setAttribute("y2", "100%");
  [
    ["0%", "#4285f4"],
    ["35%", "#9b72cb"],
    ["70%", "#d96570"],
    ["100%", "#f4b400"],
  ].forEach(([offset, color]) => {
    const stop = document.createElementNS(ns, "stop");
    stop.setAttribute("offset", offset);
    stop.setAttribute("stop-color", color);
    grad.appendChild(stop);
  });
  defs.appendChild(grad);
  svg.appendChild(defs);
  const path = document.createElementNS(ns, "path");
  path.setAttribute("fill", "url(#mentorSparkGrad)");
  path.setAttribute("d", "M12 1C12.4 7.2 16.8 11.6 23 12C16.8 12.4 12.4 16.8 12 23C11.6 16.8 7.2 12.4 1 12C7.2 11.6 11.6 7.2 12 1Z");
  svg.appendChild(path);
  return svg;
}

const fabLabel = h("span", {}, "Ask Mentor");
const fabBtn = h("button", {
  type: "button",
  class: "mentor-fab",
  onclick: () => toggleDrawer(),
}, createSparkleSvg(), fabLabel);

const mentorDrawer = h("aside", { id: "mentor-drawer", class: "mentor-drawer hidden" });
document.body.append(fabBtn, mentorDrawer);

function toggleDrawer(forceState) {
  drawerOpen = typeof forceState === "boolean" ? forceState : !drawerOpen;
  mentorDrawer.classList.toggle("hidden", !drawerOpen);
  fabLabel.textContent = drawerOpen ? "Close Mentor" : "Ask Mentor";
  if (drawerOpen) {
    logEl.scrollTop = logEl.scrollHeight;
    inputEl.focus();
  }
}

const contextBadge = h("span", { class: "tag" });
const chipRow = h("div", { class: "chip-row" });
const logEl = h("div", { class: "chat-log" });
const inputEl = h("textarea", {
  rows: "2",
  placeholder: "Ask a doubt, compare parts, paste an error, or ask for code...",
});
const sendBtn = h("button", { type: "submit" }, "Ask");

function renderChatMessages() {
  logEl.replaceChildren(
    ...chatHistory.map((m) =>
      h("div", { class: "chat-msg " + (m.role === "user" ? "user" : "bot") },
        h("div", { class: "chat-role" }, m.role === "user" ? "You" : "Project Mentor AI"),
        renderRichText(m.text)
      )
    )
  );
  logEl.scrollTop = logEl.scrollHeight;
}

function syncMentorMode() {
  const p = getLiveProfile();
  contextBadge.textContent = activePlan
    ? "Plan: " + activePlan.title
    : "General • " + (p.branch || "CSE") + " • Rs. " + (p.budget || "3000");

  const prompts = activePlan
    ? [
        "Give complete working code",
        "Explain pin connections",
        "Cut cost under budget",
        "5 tough viva questions",
      ]
    : [
        "Suggest unique low-budget topics",
        "How to pick an IEEE base paper?",
        "ESP32 vs Arduino vs Raspberry Pi?",
        "What do examiners ask in demo?",
      ];

  chipRow.replaceChildren(
    ...prompts.map((q) =>
      h("button", { type: "button", class: "chip", onclick: () => sendQuestion(q) }, q)
    )
  );
}

async function sendQuestion(qText) {
  const cleanQ = String(qText || "").trim();
  if (!cleanQ || sendBtn.disabled) return;

  chatHistory.push({ role: "user", text: cleanQ });
  inputEl.value = "";
  renderChatMessages();

  const typingBubble = h("div", { class: "chat-msg bot typing" },
    h("div", { class: "chat-role" }, "Project Mentor AI"),
    h("p", {}, "Thinking...")
  );
  logEl.append(typingBubble);
  logEl.scrollTop = logEl.scrollHeight;

  sendBtn.disabled = true;
  inputEl.disabled = true;

  try {
    const res = await call({
      action: "chat",
      ...getLiveProfile(),
      plan: activePlan,
      messages: chatHistory,
    });
    chatHistory.push({ role: "model", text: res.reply || "No response came back." });
  } catch (err) {
    chatHistory.push({ role: "model", text: "Error: " + err.message });
  }

  sendBtn.disabled = false;
  inputEl.disabled = false;
  renderChatMessages();
  inputEl.focus();
}

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendQuestion(inputEl.value);
  }
});

form.addEventListener("change", syncMentorMode);
form.addEventListener("input", syncMentorMode);

const clearBtn = h("button", {
  type: "button",
  class: "icon-btn",
  onclick: () => {
    chatHistory = [
      {
        role: "model",
        text: activePlan
          ? 'Chat cleared. Ask anything about "' + activePlan.title + '"!'
          : "Chat cleared. What project doubt can I help you with?",
      },
    ];
    renderChatMessages();
  },
}, "Clear");

const closeBtn = h("button", {
  type: "button",
  class: "icon-btn",
  onclick: () => toggleDrawer(false),
}, "X");

mentorDrawer.replaceChildren(
  h("div", { class: "mentor-head" },
    h("div", {},
      h("h3", { style: "margin:0" }, "Project Mentor AI"),
      h("p", { class: "hint", style: "margin:2px 0 0;font-size:0.82rem" }, "Topic ideas, pin wiring, full code & viva prep")
    ),
    h("div", { style: "display:flex;gap:6px" }, clearBtn, closeBtn)
  ),
  h("div", { class: "mentor-meta" }, contextBadge),
  chipRow,
  logEl,
  h("form", {
    class: "chat-form",
    onsubmit: (e) => {
      e.preventDefault();
      sendQuestion(inputEl.value);
    },
  }, inputEl, sendBtn)
);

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
      h("div", { class: "meta" },
        h("span", { class: "tag" }, i.difficulty),
        h("span", { class: "tag" }, "Rs. " + i.est_cost_inr),
        h("span", { class: "tag" }, i.est_weeks + " weeks")
      ),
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
    chatHistory.push({
      role: "model",
      text: 'Loaded your plan for "' + p.title + '"! Ask me anything—pin connections, complete code, cheaper parts, or viva prep.',
    });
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
    h("thead", {}, h("tr", {}, ["Item", "Qty", "INR", "Note"].map((t) => h("th", {}, t)))),
    h("tbody", {}, (p.components || []).map((c) =>
      h("tr", {}, h("td", {}, c.name), h("td", {}, c.qty), h("td", {}, c.approx_price_inr), h("td", {}, c.note))
    ))
  );
  const total = (p.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);

  planEl.replaceChildren(
    h("h2", {}, p.title),
    h("p", {}, p.feasibility),
    h("h2", {}, "How it works"), h("p", {}, p.working_principle),
    h("h2", {}, "Block diagram"), h("ul", { class: "flow" }, (p.block_diagram || []).map((x) => h("li", {}, x))),
    h("h2", {}, "Parts and tools"), h("div", { style: "overflow-x:auto" }, comps),
    h("p", { class: "hint" }, "Estimated total: Rs. " + total + ". Prices are approximate."),
    h("h2", {}, "Timeline"),
    (p.timeline || []).map((t) => h("div", {}, h("h3", {}, t.week), list(t.tasks))),
    h("h2", {}, "Report outline"),
    (p.report_outline || []).map((c) => h("div", {}, h("h3", {}, c.chapter), list(c.points))),
    h("h2", {}, "Viva questions"),
    (p.viva || []).map((v) => h("details", {}, h("summary", {}, v.q), h("p", {}, v.a))),
    h("h2", {}, "Starter code" + (p.starter_code?.language ? " (" + p.starter_code.language + ")" : "")),
    makeCodeBlock(p.starter_code?.code || ""),
    h("div", { class: "actions" },
      h("button", { type: "button", onclick: () => window.print() }, "Save as PDF / Print"),
      h("button", {
        type: "button",
        style: "background:var(--copper)",
        onclick: () => toggleDrawer(true),
      }, "Ask Mentor about this plan")
    )
  );
}

// Self-Contained 3D Silver-Slate Particle Network (No external CDN needed)
(function init3DNetwork() {
  const old = document.getElementById("vanta-bg");
  if (old) old.remove();

  document.documentElement.style.background = "#090b10";
  document.body.style.background = "transparent";

  const canvas = document.createElement("canvas");
  canvas.id = "network-3d";
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    zIndex: "0",
    pointerEvents: "none",
  });
  document.body.prepend(canvas);

  document.querySelectorAll(".top, main, footer").forEach((el) => {
    el.style.position = "relative";
    el.style.zIndex = "1";
  });

  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  const COUNT = 75;
  const SPREAD = 480;
  const FOV = 520;
  const LINK_DIST = 165;

  const nodes = Array.from({ length: COUNT }, () => ({
    x: (Math.random() - 0.5) * SPREAD * 2.2,
    y: (Math.random() - 0.5) * SPREAD * 1.5,
    z: (Math.random() - 0.5) * SPREAD * 1.6,
    vx: (Math.random() - 0.5) * 0.35,
    vy: (Math.random() - 0.5) * 0.35,
    vz: (Math.random() - 0.5) * 0.35,
  }));

  let targetRotX = 0, targetRotY = 0;
  let rotX = 0, rotY = 0;

  window.addEventListener("mousemove", (e) => {
    const nx = (e.clientX / w - 0.5) * 2;
    const ny = (e.clientY / h - 0.5) * 2;
    targetRotY = nx * 0.65;
    targetRotX = -ny * 0.45;
  });

  function frame() {
    ctx.clearRect(0, 0, w, h);

    rotX += (targetRotX - rotX) * 0.06;
    rotY += (targetRotY - rotY) * 0.06 + 0.0012;

    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);

    const projected = nodes.map((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.z += p.vz;

      if (Math.abs(p.x) > SPREAD * 1.2) p.vx *= -1;
      if (Math.abs(p.y) > SPREAD * 0.85) p.vy *= -1;
      if (Math.abs(p.z) > SPREAD * 0.9) p.vz *= -1;

      // 3D Y-axis rotation
      const x1 = p.x * cosY - p.z * sinY;
      const z1 = p.z * cosY + p.x * sinY;
      // 3D X-axis rotation
      const y2 = p.y * cosX - z1 * sinX;
      const z2 = z1 * cosX + p.y * sinX;

      const scale = FOV / (FOV + z2 + SPREAD);
      return {
        sx: w / 2 + x1 * scale,
        sy: h / 2 + y2 * scale,
        z: z2,
        scale,
      };
    });

    // Draw 3D silver-slate connecting lines
    for (let i = 0; i < projected.length; i++) {
      for (let j = i + 1; j < projected.length; j++) {
        const a = projected[i], b = projected[j];
        const dx = a.sx - b.sx;
        const dy = a.sy - b.sy;
        const dist = Math.hypot(dx, dy);
        if (dist < LINK_DIST) {
          const alpha = (1 - dist / LINK_DIST) * 0.42 * Math.min(a.scale, b.scale);
          ctx.strokeStyle = "rgba(180, 198, 220, " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      }
    }

    // Draw 3D silver-white glowing nodes
    for (const pt of projected) {
      const r = Math.max(1.4, 2.8 * pt.scale);
      const alpha = Math.min(0.9, 0.35 + pt.scale * 0.45);
      ctx.fillStyle = "rgba(226, 232, 240, " + alpha.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(frame);
  }

  frame();
})();

  let targetX = 0, targetY = 0;
  let currentX = 0, currentY = 0;

  window.addEventListener("pointermove", (e) => {
    targetX = (e.clientX / window.innerWidth - 0.5) * 2;
    targetY = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  function animate3DParallax() {
    currentX += (targetX - currentX) * 0.08;
    currentY += (targetY - currentY) * 0.08;

    if (vantaTarget) {
      vantaTarget.style.setProperty("--rx", (-currentY * 4.5).toFixed(2) + "deg");
      vantaTarget.style.setProperty("--ry", (currentX * 4.5).toFixed(2) + "deg");
    }
    if (auroraTarget) {
      auroraTarget.style.setProperty("--px", (-currentX * 24).toFixed(1) + "px");
      auroraTarget.style.setProperty("--py", (-currentY * 24).toFixed(1) + "px");
    }
    requestAnimationFrame(animate3DParallax);
  }

  requestAnimationFrame(animate3DParallax);
})();

















// // All AI output is inserted with textContent / text nodes only (no innerHTML), so it cannot inject HTML.
// const $ = (s) => document.querySelector(s);
// const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");

// let activePlan = null;
// let chatHistory = [
//   {
//     role: "model",
//     text: "Hi! I am your FinalYear Project Mentor. Ask me anything—topic brainstorming, hardware/software comparisons, IEEE paper ideas, or doubts while building.",
//   },
// ];

// function getLiveProfile() {
//   return Object.fromEntries(new FormData(form));
// }

// function h(tag, attrs, ...kids) {
//   const e = document.createElement(tag);
//   for (const [k, v] of Object.entries(attrs || {})) {
//     if (k === "class") e.className = v;
//     else if (k === "style") e.style.cssText = v;
//     else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
//     else e.setAttribute(k, v);
//   }
//   for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
//   return e;
// }
// const list = (arr) => h("ul", {}, (arr || []).map((x) => h("li", {}, x)));

// function setStatus(msg, state = "") {
//   statusEl.textContent = msg;
//   statusEl.className = state;
// }

// function showSkeletons(container, count = 4) {
//   container.replaceChildren(
//     ...Array.from({ length: count }, (_, idx) =>
//       h("div", { class: "card skeleton", style: "--i:" + idx },
//         h("div", { class: "skel-bar skel-title" }),
//         h("div", { class: "skel-bar skel-short" }),
//         h("div", { class: "skel-bar" }),
//         h("div", { class: "skel-bar", style: "width:85%" })
//       )
//     )
//   );
// }

// async function call(payload) {
//   const r = await fetch("/api/generate", {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify(payload),
//   });
//   const d = await r.json().catch(() => ({}));
//   if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
//   return d;
// }

// function makeCodeBlock(codeText) {
//   const cleanCode = String(codeText || "").trim();
//   const copyBtn = h("button", {
//     type: "button",
//     class: "copy-btn",
//     onclick: async () => {
//       await navigator.clipboard?.writeText(cleanCode);
//       copyBtn.textContent = "Copied!";
//       setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
//     },
//   }, "Copy");
//   return h("div", { class: "code-wrap" }, copyBtn, h("pre", {}, h("code", {}, cleanCode)));
// }

// function renderRichText(text) {
//   const wrap = h("div", { class: "msg-body" });
//   const fence = String.fromCharCode(96, 96, 96);
//   const parts = String(text || "").split(fence);
//   parts.forEach((part, idx) => {
//     if (idx % 2 === 1) {
//       const lines = part.split("\n");
//       const code = lines.length > 1 ? lines.slice(1).join("\n") : part;
//       wrap.append(makeCodeBlock(code));
//     } else if (part.trim()) {
//       part.trim().split(/\n{2,}/).forEach((para) => {
//         wrap.append(h("p", {}, para.trim()));
//       });
//     }
//   });
//   return wrap;
// }

// const mentorPanel = h("section", { id: "mentor", class: "panel mentor-panel" });
// planEl.insertAdjacentElement("afterend", mentorPanel);

// const contextBadge = h("span", { class: "tag" });
// const chipRow = h("div", { class: "chip-row" });
// const logEl = h("div", { class: "chat-log" });
// const inputEl = h("textarea", {
//   rows: "2",
//   placeholder: "Ask a doubt, compare components, paste an error, or ask for code...",
// });
// const sendBtn = h("button", { type: "submit" }, "Ask Mentor");

// function renderChatMessages() {
//   logEl.replaceChildren(
//     ...chatHistory.map((m) =>
//       h("div", { class: "chat-msg " + (m.role === "user" ? "user" : "bot") },
//         h("div", { class: "chat-role" }, m.role === "user" ? "You" : "Project Mentor AI"),
//         renderRichText(m.text)
//       )
//     )
//   );
//   logEl.scrollTop = logEl.scrollHeight;
// }

// function syncMentorMode() {
//   const p = getLiveProfile();
//   contextBadge.textContent = activePlan
//     ? "Project Context: " + activePlan.title
//     : "General Mode - " + (p.branch || "CSE") + " - INR " + (p.budget || "3000");

//   const prompts = activePlan
//     ? [
//         "Give me the complete working code",
//         "Explain pin connections / architecture",
//         "How can I cut the cost under budget?",
//         "Give 5 tough viva questions with answers",
//       ]
//     : [
//         "Suggest unique low-budget topics for my branch",
//         "How do I pick a good IEEE base paper?",
//         "ESP32 vs Arduino vs Raspberry Pi - which should I use?",
//         "What do external examiners look for in a demo?",
//       ];

//   chipRow.replaceChildren(
//     ...prompts.map((q) =>
//       h("button", { type: "button", class: "chip", onclick: () => sendQuestion(q) }, q)
//     )
//   );
// }

// async function sendQuestion(qText) {
//   const cleanQ = String(qText || "").trim();
//   if (!cleanQ || sendBtn.disabled) return;

//   chatHistory.push({ role: "user", text: cleanQ });
//   inputEl.value = "";
//   renderChatMessages();

//   const typingBubble = h("div", { class: "chat-msg bot typing" },
//     h("div", { class: "chat-role" }, "Project Mentor AI"),
//     h("p", {}, "Thinking...")
//   );
//   logEl.append(typingBubble);
//   logEl.scrollTop = logEl.scrollHeight;

//   sendBtn.disabled = true;
//   inputEl.disabled = true;

//   try {
//     const res = await call({
//       action: "chat",
//       ...getLiveProfile(),
//       plan: activePlan,
//       messages: chatHistory,
//     });
//     chatHistory.push({ role: "model", text: res.reply || "No response came back." });
//   } catch (err) {
//     chatHistory.push({ role: "model", text: "Error: " + err.message });
//   }

//   sendBtn.disabled = false;
//   inputEl.disabled = false;
//   renderChatMessages();
//   inputEl.focus();
// }

// inputEl.addEventListener("keydown", (e) => {
//   if (e.key === "Enter" && !e.shiftKey) {
//     e.preventDefault();
//     sendQuestion(inputEl.value);
//   }
// });

// form.addEventListener("change", syncMentorMode);
// form.addEventListener("input", syncMentorMode);

// const clearBtn = h("button", {
//   type: "button",
//   class: "chip clear-btn",
//   onclick: () => {
//     chatHistory = [
//       {
//         role: "model",
//         text: activePlan
//           ? 'Chat cleared. Ask anything about "' + activePlan.title + '"!'
//           : "Chat cleared. What project doubt can I help you with?",
//       },
//     ];
//     renderChatMessages();
//   },
// }, "Clear chat");

// mentorPanel.replaceChildren(
//   h("div", { class: "mentor-head" },
//     h("div", {},
//       h("h2", { style: "margin:0" }, "Ask the Project Mentor AI"),
//       h("p", { class: "hint", style: "margin:4px 0 0" }, "Brainstorm topics before you choose, or get wiring, full code, and debugging help after building a plan.")
//     ),
//     h("div", { class: "mentor-meta" }, contextBadge, clearBtn)
//   ),
//   chipRow,
//   logEl,
//   h("form", {
//     class: "chat-form",
//     onsubmit: (e) => {
//       e.preventDefault();
//       sendQuestion(inputEl.value);
//     },
//   }, inputEl, sendBtn)
// );

// syncMentorMode();
// renderChatMessages();

// form.addEventListener("submit", async (e) => {
//   e.preventDefault();
//   planEl.replaceChildren();
//   activePlan = null;
//   syncMentorMode();
//   go.disabled = true;
//   setStatus("Scanning components & matching ideas to your budget...", "loading");
//   showSkeletons(ideasEl, 4);

//   try {
//     const d = await call({ action: "ideas", ...getLiveProfile() });
//     renderIdeas(d.ideas || []);
//     setStatus(d.ideas?.length ? "Pick one below to generate the full engineering plan." : "No ideas came back. Try again.");
//   } catch (err) {
//     ideasEl.replaceChildren();
//     setStatus(err.message, "err");
//   }
//   go.disabled = false;
// });

// function renderIdeas(ideas) {
//   ideasEl.replaceChildren(...ideas.map((i, idx) =>
//     h("div", { class: "card", style: "--i:" + idx },
//       h("h3", {}, i.title),
//       h("div", { class: "meta" },
//         h("span", { class: "tag" }, i.difficulty),
//         h("span", { class: "tag" }, "Rs. " + i.est_cost_inr),
//         h("span", { class: "tag" }, i.est_weeks + " weeks")
//       ),
//       h("p", {}, i.summary),
//       h("p", { class: "hint" }, "Why examiners like it: " + i.why_it_impresses),
//       h("p", { class: "hint" }, "Make it original: " + i.originality_tip),
//       h("button", { type: "button", onclick: (ev) => makePlan(i, ev.target) }, "Build full plan")
//     )
//   ));
// }

// async function makePlan(idea, btn) {
//   const origLabel = btn.textContent;
//   btn.disabled = true;
//   btn.textContent = "Building plan...";
//   planEl.replaceChildren();
//   setStatus("Drafting schematic, BOM, timeline & viva questions (20-30s)...", "loading");

//   try {
//     const p = await call({ action: "plan", ...getLiveProfile(), idea: { title: idea.title, summary: idea.summary } });
//     activePlan = p;
//     syncMentorMode();
//     chatHistory.push({
//       role: "model",
//       text: 'Loaded your plan for "' + p.title + '"! Ask me anything below—pin connections, complete code, cheaper components, or viva prep.',
//     });
//     renderChatMessages();
//     renderPlan(p);
//     setStatus("");
//     planEl.scrollIntoView({ behavior: "smooth", block: "start" });
//   } catch (err) {
//     setStatus(err.message, "err");
//   }
//   btn.disabled = false;
//   btn.textContent = origLabel;
// }

// function renderPlan(p) {
//   const comps = h("table", {},
//     h("thead", {}, h("tr", {}, ["Item", "Qty", "INR", "Note"].map((t) => h("th", {}, t)))),
//     h("tbody", {}, (p.components || []).map((c) =>
//       h("tr", {}, h("td", {}, c.name), h("td", {}, c.qty), h("td", {}, c.approx_price_inr), h("td", {}, c.note))
//     ))
//   );
//   const total = (p.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);

//   planEl.replaceChildren(
//     h("h2", {}, p.title),
//     h("p", {}, p.feasibility),
//     h("h2", {}, "How it works"), h("p", {}, p.working_principle),
//     h("h2", {}, "Block diagram"), h("ul", { class: "flow" }, (p.block_diagram || []).map((x) => h("li", {}, x))),
//     h("h2", {}, "Parts and tools"), h("div", { style: "overflow-x:auto" }, comps),
//     h("p", { class: "hint" }, "Estimated total: Rs. " + total + ". Prices are approximate."),
//     h("h2", {}, "Timeline"),
//     (p.timeline || []).map((t) => h("div", {}, h("h3", {}, t.week), list(t.tasks))),
//     h("h2", {}, "Report outline"),
//     (p.report_outline || []).map((c) => h("div", {}, h("h3", {}, c.chapter), list(c.points))),
//     h("h2", {}, "Viva questions"),
//     (p.viva || []).map((v) => h("details", {}, h("summary", {}, v.q), h("p", {}, v.a))),
//     h("h2", {}, "Starter code" + (p.starter_code?.language ? " (" + p.starter_code.language + ")" : "")),
//     makeCodeBlock(p.starter_code?.code || ""),
//     h("div", { class: "actions" },
//       h("button", { type: "button", onclick: () => window.print() }, "Save as PDF / Print"),
//       h("button", {
//         type: "button",
//         style: "background:var(--copper)",
//         onclick: () => {
//           mentorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
//           inputEl.focus();
//         },
//       }, "Ask Mentor about this plan")
//     )
//   );
// }

// (function initVantaBackground() {
//   const target = document.getElementById("vanta-bg");
//   const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
//   if (!target || !window.VANTA || !window.VANTA.NET || reduceMotion) return;

//   let vantaEffect = null;

//   function mountVanta() {
//     if (vantaEffect) vantaEffect.destroy();
//     const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

//     vantaEffect = window.VANTA.NET({
//       el: target,
//       mouseControls: true,
//       touchControls: true,
//       gyroControls: false,
//       minHeight: 200.0,
//       minWidth: 200.0,
//       scale: 1.0,
//       scaleMobile: 1.0,
//       color: isDark ? 0x4fc79e : 0x0c6b50,
//       backgroundColor: isDark ? 0x0d1a22 : 0xeef3f2,
//       points: 11.0,
//       maxDistance: 21.0,
//       spacing: 16.0,
//       showDots: true,
//     });
//   }

//   mountVanta();
//   window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", mountVanta);
// })();


// // All AI output is inserted with textContent / text nodes only (no innerHTML), so it cannot inject HTML.
// const $ = (s) => document.querySelector(s);
// const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");

// let activePlan = null;
// let chatHistory = [
//   {
//     role: "model",
//     text: "Hi! I’m your FinalYear Project Mentor. Ask me anything—topic brainstorming, hardware/software comparisons, IEEE paper ideas, or doubts while building.",
//   },
// ];

// function getLiveProfile() {
//   return Object.fromEntries(new FormData(form));
// }

// function h(tag, attrs, ...kids) {
//   const e = document.createElement(tag);
//   for (const [k, v] of Object.entries(attrs || {})) {
//     if (k === "class") e.className = v;
//     else if (k === "style") e.style.cssText = v;
//     else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
//     else e.setAttribute(k, v);
//   }
//   for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
//   return e;
// }
// const list = (arr) => h("ul", {}, (arr || []).map((x) => h("li", {}, x)));

// function setStatus(msg, state = "") {
//   statusEl.textContent = msg;
//   statusEl.className = state;
// }

// function showSkeletons(container, count = 4) {
//   container.replaceChildren(
//     ...Array.from({ length: count }, (_, idx) =>
//       h("div", { class: "card skeleton", style: "--i:" + idx },
//         h("div", { class: "skel-bar skel-title" }),
//         h("div", { class: "skel-bar skel-short" }),
//         h("div", { class: "skel-bar" }),
//         h("div", { class: "skel-bar", style: "width:85%" })
//       )
//     )
//   );
// }

// async function call(payload) {
//   const r = await fetch("/api/generate", {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify(payload),
//   });
//   const d = await r.json().catch(() => ({}));
//   if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
//   return d;
// }

// function makeCodeBlock(codeText) {
//   const cleanCode = String(codeText || "").trim();
//   const copyBtn = h("button", {
//     type: "button",
//     class: "copy-btn",
//     onclick: async () => {
//       await navigator.clipboard?.writeText(cleanCode);
//       copyBtn.textContent = "Copied!";
//       setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
//     },
//   }, "Copy");
//   return h("div", { class: "code-wrap" }, copyBtn, h("pre", {}, h("code", {}, cleanCode)));
// }

// // Safely renders text + fenced code blocks (```...```) using DOM nodes only
// function renderRichText(text) {
//   const wrap = h("div", { class: "msg-body" });
//   const parts = String(text || "").split(/```/);
//   parts.forEach((part, idx) => {
//     if (idx % 2 === 1) {
//       const lines = part.split("\n");
//       const code = lines.length > 1 ? lines.slice(1).join("\n") : part;
//       wrap.append(makeCodeBlock(code));
//     } else if (part.trim()) {
//       part.trim().split(/\n{2,}/).forEach((para) => {
//         wrap.append(h("p", {}, para.trim()));
//       });
//     }
//   });
//   return wrap;
// }

// // Persistent Mentor Chat (works before AND after picking a project)
// const mentorPanel = h("section", { id: "mentor", class: "panel mentor-panel" });
// planEl.insertAdjacentElement("afterend", mentorPanel);

// const contextBadge = h("span", { class: "tag" });
// const chipRow = h("div", { class: "chip-row" });
// const logEl = h("div", { class: "chat-log" });
// const inputEl = h("textarea", {
//   rows: "2",
//   placeholder: "Ask a doubt, compare components, paste an error, or ask for code…",
// });
// const sendBtn = h("button", { type: "submit" }, "Ask Mentor");

// function renderChatMessages() {
//   logEl.replaceChildren(
//     ...chatHistory.map((m) =>
//       h("div", { class: "chat-msg " + (m.role === "user" ? "user" : "bot") },
//         h("div", { class: "chat-role" }, m.role === "user" ? "You" : "Project Mentor AI"),
//         renderRichText(m.text)
//       )
//     )
//   );
//   logEl.scrollTop = logEl.scrollHeight;
// }

// function syncMentorMode() {
//   const p = getLiveProfile();
//   contextBadge.textContent = activePlan
//     ? "Project Context: " + activePlan.title
//     : "General Mode • " + (p.branch || "CSE") + " • ₹" + (p.budget || "3000");

//   const prompts = activePlan
//     ? [
//         "Give me the complete working code",
//         "Explain pin connections / architecture",
//         "How can I cut the cost under budget?",
//         "Give 5 tough viva questions with answers",
//       ]
//     : [
//         "Suggest unique low-budget topics for my branch",
//         "How do I pick a good IEEE base paper?",
//         "ESP32 vs Arduino vs Raspberry Pi — which should I use?",
//         "What do external examiners look for in a demo?",
//       ];

//   chipRow.replaceChildren(
//     ...prompts.map((q) =>
//       h("button", {
//         type: "button",
//         class: "chip",
//         onclick: () => sendQuestion(q),
//       }, q)
//     )
//   );
// }

// async function sendQuestion(qText) {
//   const cleanQ = String(qText || "").trim();
//   if (!cleanQ || sendBtn.disabled) return;

//   chatHistory.push({ role: "user", text: cleanQ });
//   inputEl.value = "";
//   renderChatMessages();

//   const typingBubble = h("div", { class: "chat-msg bot typing" },
//     h("div", { class: "chat-role" }, "Project Mentor AI"),
//     h("p", {}, "Thinking…")
//   );
//   logEl.append(typingBubble);
//   logEl.scrollTop = logEl.scrollHeight;

//   sendBtn.disabled = true;
//   inputEl.disabled = true;

//   try {
//     const res = await call({
//       action: "chat",
//       ...getLiveProfile(),
//       plan: activePlan,
//       messages: chatHistory,
//     });
//     chatHistory.push({ role: "model", text: res.reply || "No response came back." });
//   } catch (err) {
//     chatHistory.push({ role: "model", text: "Error: " + err.message });
//   }

//   sendBtn.disabled = false;
//   inputEl.disabled = false;
//   renderChatMessages();
//   inputEl.focus();
// }

// inputEl.addEventListener("keydown", (e) => {
//   if (e.key === "Enter" && !e.shiftKey) {
//     e.preventDefault();
//     sendQuestion(inputEl.value);
//   }
// });

// form.addEventListener("change", syncMentorMode);
// form.addEventListener("input", syncMentorMode);

// const clearBtn = h("button", {
//   type: "button",
//   class: "chip clear-btn",
//   onclick: () => {
//     chatHistory = [
//       {
//         role: "model",
//         text: activePlan
//           ? "Chat cleared. Ask anything about \"" + activePlan.title + "\"!"
//           : "Chat cleared. What project doubt can I help you with?",
//       },
//     ];
//     renderChatMessages();
//   },
// }, "Clear chat");

// mentorPanel.replaceChildren(
//   h("div", { class: "mentor-head" },
//     h("div", {},
//       h("h2", { style: "margin:0" }, "Ask the Project Mentor AI"),
//       h("p", { class: "hint", style: "margin:4px 0 0" }, "Brainstorm topics before you choose, or get wiring, full code, and debugging help after building a plan.")
//     ),
//     h("div", { class: "mentor-meta" }, contextBadge, clearBtn)
//   ),
//   chipRow,
//   logEl,
//   h("form", {
//     class: "chat-form",
//     onsubmit: (e) => {
//       e.preventDefault();
//       sendQuestion(inputEl.value);
//     },
//   }, inputEl, sendBtn)
// );

// syncMentorMode();
// renderChatMessages();

// form.addEventListener("submit", async (e) => {
//   e.preventDefault();
//   planEl.replaceChildren();
//   activePlan = null;
//   syncMentorMode();
//   go.disabled = true;
//   setStatus("Scanning components & matching ideas to your budget…", "loading");
//   showSkeletons(ideasEl, 4);

//   try {
//     const d = await call({ action: "ideas", ...getLiveProfile() });
//     renderIdeas(d.ideas || []);
//     setStatus(d.ideas?.length ? "Pick one below to generate the full engineering plan." : "No ideas came back. Try again.");
//   } catch (err) {
//     ideasEl.replaceChildren();
//     setStatus(err.message, "err");
//   }
//   go.disabled = false;
// });

// function renderIdeas(ideas) {
//   ideasEl.replaceChildren(...ideas.map((i, idx) =>
//     h("div", { class: "card", style: "--i:" + idx },
//       h("h3", {}, i.title),
//       h("div", { class: "meta" },
//         h("span", { class: "tag" }, i.difficulty),
//         h("span", { class: "tag" }, "≈ ₹" + i.est_cost_inr),
//         h("span", { class: "tag" }, i.est_weeks + " weeks")
//       ),
//       h("p", {}, i.summary),
//       h("p", { class: "hint" }, "Why examiners like it: " + i.why_it_impresses),
//       h("p", { class: "hint" }, "Make it original: " + i.originality_tip),
//       h("button", { type: "button", onclick: (ev) => makePlan(i, ev.target) }, "Build full plan")
//     )
//   ));
// }

// async function makePlan(idea, btn) {
//   const origLabel = btn.textContent;
//   btn.disabled = true;
//   btn.textContent = "Building plan…";
//   planEl.replaceChildren();
//   setStatus("Drafting schematic, BOM, timeline & viva questions (20–30s)…", "loading");

//   try {
//     const p = await call({ action: "plan", ...getLiveProfile(), idea: { title: idea.title, summary: idea.summary } });
//     activePlan = p;
//     syncMentorMode();
//     chatHistory.push({
//       role: "model",
//       text: "Loaded your plan for \"" + p.title + "\"! Ask me anything below—pin connections, complete code, cheaper components, or viva prep.",
//     });
//     renderChatMessages();
//     renderPlan(p);
//     setStatus("");
//     planEl.scrollIntoView({ behavior: "smooth", block: "start" });
//   } catch (err) {
//     setStatus(err.message, "err");
//   }
//   btn.disabled = false;
//   btn.textContent = origLabel;
// }

// function renderPlan(p) {
//   const comps = h("table", {},
//     h("thead", {}, h("tr", {}, ["Item", "Qty", "≈ ₹", "Note"].map((t) => h("th", {}, t)))),
//     h("tbody", {}, (p.components || []).map((c) =>
//       h("tr", {}, h("td", {}, c.name), h("td", {}, c.qty), h("td", {}, c.approx_price_inr), h("td", {}, c.note))
//     ))
//   );
//   const total = (p.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);

//   planEl.replaceChildren(
//     h("h2", {}, p.title),
//     h("p", {}, p.feasibility),
//     h("h2", {}, "How it works"), h("p", {}, p.working_principle),
//     h("h2", {}, "Block diagram"), h("ul", { class: "flow" }, (p.block_diagram || []).map((x) => h("li", {}, x))),
//     h("h2", {}, "Parts and tools"), h("div", { style: "overflow-x:auto" }, comps),
//     h("p", { class: "hint" }, "Estimated total: ₹" + total + ". Prices are approximate."),
//     h("h2", {}, "Timeline"),
//     (p.timeline || []).map((t) => h("div", {}, h("h3", {}, t.week), list(t.tasks))),
//     h("h2", {}, "Report outline"),
//     (p.report_outline || []).map((c) => h("div", {}, h("h3", {}, c.chapter), list(c.points))),
//     h("h2", {}, "Viva questions"),
//     (p.viva || []).map((v) => h("details", {}, h("summary", {}, v.q), h("p", {}, v.a))),
//     h("h2", {}, "Starter code" + (p.starter_code?.language ? " (" + p.starter_code.language + ")" : "")),
//     makeCodeBlock(p.starter_code?.code || ""),
//     h("div", { class: "actions" },
//       h("button", { type: "button", onclick: () => window.print() }, "Save as PDF / Print"),
//       h("button", {
//         type: "button",
//         style: "background:var(--copper)",
//         onclick: () => {
//           mentorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
//           inputEl.focus();
//         },
//       }, "Ask Mentor about this plan ↓")
//     )
//   );
// }



// // // All AI output is inserted with textContent / text nodes only (no innerHTML), so it cannot inject HTML.
// // const $ = (s) => document.querySelector(s);
// // const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");
// // let profile = {};

// // function h(tag, attrs, ...kids) {
// //   const e = document.createElement(tag);
// //   for (const [k, v] of Object.entries(attrs || {})) {
// //     if (k === "class") e.className = v;
// //     else if (k === "style") e.style.cssText = v;
// //     else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
// //     else e.setAttribute(k, v);
// //   }
// //   for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
// //   return e;
// // }
// // const list = (arr) => h("ul", {}, (arr || []).map((x) => h("li", {}, x)));

// // function setStatus(msg, state = "") {
// //   statusEl.textContent = msg;
// //   statusEl.className = state; // "", "loading", or "err"
// // }

// // function showSkeletons(container, count = 3) {
// //   container.replaceChildren(
// //     ...Array.from({ length: count }, (_, idx) =>
// //       h("div", { class: "card skeleton", style: `--i:${idx}` },
// //         h("div", { class: "skel-bar skel-title" }),
// //         h("div", { class: "skel-bar skel-short" }),
// //         h("div", { class: "skel-bar" }),
// //         h("div", { class: "skel-bar", style: "width:85%" })
// //       )
// //     )
// //   );
// // }

// // async function call(payload) {
// //   const r = await fetch("/api/generate", {
// //     method: "POST",
// //     headers: { "Content-Type": "application/json" },
// //     body: JSON.stringify(payload),
// //   });
// //   const d = await r.json().catch(() => ({}));
// //   if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
// //   return d;
// // }

// // form.addEventListener("submit", async (e) => {
// //   e.preventDefault();
// //   profile = Object.fromEntries(new FormData(form));
// //   planEl.replaceChildren();
// //   go.disabled = true;
// //   setStatus("Scanning components & matching ideas to your budget…", "loading");
// //   showSkeletons(ideasEl, 4);

// //   try {
// //     const d = await call({ action: "ideas", ...profile });
// //     renderIdeas(d.ideas || []);
// //     setStatus(d.ideas?.length ? "Pick one below to generate the full engineering plan." : "No ideas came back. Try again.");
// //   } catch (err) {
// //     ideasEl.replaceChildren();
// //     setStatus(err.message, "err");
// //   }
// //   go.disabled = false;
// // });

// // function renderIdeas(ideas) {
// //   ideasEl.replaceChildren(...ideas.map((i, idx) =>
// //     h("div", { class: "card", style: `--i:${idx}` },
// //       h("h3", {}, i.title),
// //       h("div", { class: "meta" },
// //         h("span", { class: "tag" }, i.difficulty),
// //         h("span", { class: "tag" }, "≈ ₹" + i.est_cost_inr),
// //         h("span", { class: "tag" }, i.est_weeks + " weeks")
// //       ),
// //       h("p", {}, i.summary),
// //       h("p", { class: "hint" }, "Why examiners like it: " + i.why_it_impresses),
// //       h("p", { class: "hint" }, "Make it original: " + i.originality_tip),
// //       h("button", { type: "button", onclick: (ev) => makePlan(i, ev.target) }, "Build full plan")
// //     )
// //   ));
// // }

// // async function makePlan(idea, btn) {
// //   const origLabel = btn.textContent;
// //   btn.disabled = true;
// //   btn.textContent = "Building plan…";
// //   planEl.replaceChildren();
// //   setStatus("Drafting schematic, BOM, timeline & viva questions (20–30s)…", "loading");

// //   try {
// //     const p = await call({ action: "plan", ...profile, idea: { title: idea.title, summary: idea.summary } });
// //     renderPlan(p);
// //     setStatus("");
// //     planEl.scrollIntoView({ behavior: "smooth", block: "start" });
// //   } catch (err) {
// //     setStatus(err.message, "err");
// //   }
// //   btn.disabled = false;
// //   btn.textContent = origLabel;
// // }

// // function renderPlan(p) {
// //   const comps = h("table", {},
// //     h("thead", {}, h("tr", {}, ["Item", "Qty", "≈ ₹", "Note"].map((t) => h("th", {}, t)))),
// //     h("tbody", {}, (p.components || []).map((c) =>
// //       h("tr", {}, h("td", {}, c.name), h("td", {}, c.qty), h("td", {}, c.approx_price_inr), h("td", {}, c.note))
// //     ))
// //   );
// //   const total = (p.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);

// //   const codeText = p.starter_code?.code || "";
// //   const copyBtn = h("button", {
// //     type: "button",
// //     class: "copy-btn",
// //     onclick: async () => {
// //       await navigator.clipboard?.writeText(codeText);
// //       copyBtn.textContent = "Copied!";
// //       setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
// //     }
// //   }, "Copy");

// //   planEl.replaceChildren(
// //     h("h2", {}, p.title),
// //     h("p", {}, p.feasibility),
// //     h("h2", {}, "How it works"), h("p", {}, p.working_principle),
// //     h("h2", {}, "Block diagram"), h("ul", { class: "flow" }, (p.block_diagram || []).map((x) => h("li", {}, x))),
// //     h("h2", {}, "Parts and tools"), h("div", { style: "overflow-x:auto" }, comps),
// //     h("p", { class: "hint" }, "Estimated total: ₹" + total + ". Prices are approximate."),
// //     h("h2", {}, "Timeline"),
// //     (p.timeline || []).map((t) => h("div", {}, h("h3", {}, t.week), list(t.tasks))),
// //     h("h2", {}, "Report outline"),
// //     (p.report_outline || []).map((c) => h("div", {}, h("h3", {}, c.chapter), list(c.points))),
// //     h("h2", {}, "Viva questions"),
// //     (p.viva || []).map((v) => h("details", {}, h("summary", {}, v.q), h("p", {}, v.a))),
// //     h("h2", {}, "Starter code" + (p.starter_code?.language ? " (" + p.starter_code.language + ")" : "")),
// //     h("div", { class: "code-wrap" }, copyBtn, h("pre", {}, h("code", {}, codeText))),
// //     h("div", { class: "actions" }, h("button", { type: "button", onclick: () => window.print() }, "Save as PDF / Print"))
// //   );
// // }
