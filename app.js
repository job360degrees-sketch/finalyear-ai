// All AI output is inserted with textContent / text nodes only (no innerHTML), so it cannot inject HTML.
const $ = (s) => document.querySelector(s);
const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");
let profile = {};

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const list = (arr) => h("ul", {}, (arr || []).map((x) => h("li", {}, x)));

function setStatus(msg, isErr) { statusEl.textContent = msg; statusEl.className = isErr ? "err" : ""; }

async function call(payload) {
  const r = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
  return d;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  profile = Object.fromEntries(new FormData(form));
  ideasEl.replaceChildren(); planEl.replaceChildren();
  go.disabled = true; setStatus("Finding ideas that fit your budget and time…");
  try {
    const d = await call({ action: "ideas", ...profile });
    renderIdeas(d.ideas || []);
    setStatus(d.ideas?.length ? "Pick one to get the full plan." : "No ideas came back. Try again.");
  } catch (err) { setStatus(err.message, true); }
  go.disabled = false;
});

function renderIdeas(ideas) {
  ideasEl.replaceChildren(...ideas.map((i) =>
    h("div", { class: "card" },
      h("h3", {}, i.title),
      h("div", { class: "meta" },
        h("span", { class: "tag" }, i.difficulty), h("span", { class: "tag" }, "≈ ₹" + i.est_cost_inr), h("span", { class: "tag" }, i.est_weeks + " weeks")),
      h("p", {}, i.summary),
      h("p", { class: "hint" }, "Why examiners like it: " + i.why_it_impresses),
      h("p", { class: "hint" }, "Make it original: " + i.originality_tip),
      h("button", { type: "button", onclick: (ev) => makePlan(i, ev.target) }, "Build full plan")
    )));
}

async function makePlan(idea, btn) {
  btn.disabled = true; planEl.replaceChildren();
  setStatus("Writing your plan. This can take 20–30 seconds…");
  try {
    const p = await call({ action: "plan", ...profile, idea: { title: idea.title, summary: idea.summary } });
    renderPlan(p);
    setStatus("");
    planEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) { setStatus(err.message, true); }
  btn.disabled = false;
}

function renderPlan(p) {
  const comps = h("table", {},
    h("thead", {}, h("tr", {}, ["Item", "Qty", "≈ ₹", "Note"].map((t) => h("th", {}, t)))),
    h("tbody", {}, (p.components || []).map((c) =>
      h("tr", {}, h("td", {}, c.name), h("td", {}, c.qty), h("td", {}, c.approx_price_inr), h("td", {}, c.note)))));
  const total = (p.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);

  planEl.replaceChildren(
    h("h2", {}, p.title),
    h("p", {}, p.feasibility),
    h("h2", {}, "How it works"), h("p", {}, p.working_principle),
    h("h2", {}, "Block diagram"), h("ul", { class: "flow" }, (p.block_diagram || []).map((x) => h("li", {}, x))),
    h("h2", {}, "Parts and tools"), h("div", { style: "overflow-x:auto" }, comps),
    h("p", { class: "hint" }, "Estimated total: ₹" + total + ". Prices are approximate."),
    h("h2", {}, "Timeline"),
    (p.timeline || []).map((t) => h("div", {}, h("h3", {}, t.week), list(t.tasks))),
    h("h2", {}, "Report outline"),
    (p.report_outline || []).map((c) => h("div", {}, h("h3", {}, c.chapter), list(c.points))),
    h("h2", {}, "Viva questions"),
    (p.viva || []).map((v) => h("details", {}, h("summary", {}, v.q), h("p", {}, v.a))),
    h("h2", {}, "Starter code" + (p.starter_code?.language ? " (" + p.starter_code.language + ")" : "")),
    h("pre", {}, h("code", {}, p.starter_code?.code || "")),
    h("div", { class: "actions" }, h("button", { type: "button", onclick: () => window.print() }, "Save as PDF / Print"))
  );
}
