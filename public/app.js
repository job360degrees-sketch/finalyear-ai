// All AI output is inserted with textContent / text nodes only (no innerHTML), so it cannot inject HTML.
const $ = (s) => document.querySelector(s);
const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");

let activePlan = null;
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

const mentorPanel = h("section", { id: "mentor", class: "panel mentor-panel" });
planEl.insertAdjacentElement("afterend", mentorPanel);

const contextBadge = h("span", { class: "tag" });
const chipRow = h("div", { class: "chip-row" });
const logEl = h("div", { class: "chat-log" });
const inputEl = h("textarea", {
  rows: "2",
  placeholder: "Ask a doubt, compare components, paste an error, or ask for code...",
});
const sendBtn = h("button", { type: "submit" }, "Ask Mentor");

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
    ? "Project Context: " + activePlan.title
    : "General Mode - " + (p.branch || "CSE") + " - INR " + (p.budget || "3000");

  const prompts = activePlan
    ? [
        "Give me the complete working code",
        "Explain pin connections / architecture",
        "How can I cut the cost under budget?",
        "Give 5 tough viva questions with answers",
      ]
    : [
        "Suggest unique low-budget topics for my branch",
        "How do I pick a good IEEE base paper?",
        "ESP32 vs Arduino vs Raspberry Pi - which should I use?",
        "What do external examiners look for in a demo?",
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
  class: "chip clear-btn",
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
}, "Clear chat");

mentorPanel.replaceChildren(
  h("div", { class: "mentor-head" },
    h("div", {},
      h("h2", { style: "margin:0" }, "Ask the Project Mentor AI"),
      h("p", { class: "hint", style: "margin:4px 0 0" }, "Brainstorm topics before you choose, or get wiring, full code, and debugging help after building a plan.")
    ),
    h("div", { class: "mentor-meta" }, contextBadge, clearBtn)
  ),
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
      text: 'Loaded your plan for "' + p.title + '"! Ask me anything below—pin connections, complete code, cheaper components, or viva prep.',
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
        onclick: () => {
          mentorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
          inputEl.focus();
        },
      }, "Ask Mentor about this plan")
    )
  );
}

(function initVantaBackground() {
  const target = document.getElementById("vanta-bg");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!target || !window.VANTA || !window.VANTA.NET || reduceMotion) return;

  let vantaEffect = null;

  function mountVanta() {
    if (vantaEffect) vantaEffect.destroy();
    const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

    vantaEffect = window.VANTA.NET({
      el: target,
      mouseControls: true,
      touchControls: true,
      gyroControls: false,
      minHeight: 200.0,
      minWidth: 200.0,
      scale: 1.0,
      scaleMobile: 1.0,
      color: isDark ? 0x4fc79e : 0x0c6b50,
      backgroundColor: isDark ? 0x0d1a22 : 0xeef3f2,
      points: 11.0,
      maxDistance: 21.0,
      spacing: 16.0,
      showDots: true,
    });
  }

  mountVanta();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", mountVanta);
})();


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
