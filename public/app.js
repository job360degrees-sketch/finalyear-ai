// All AI output is inserted with textContent / text nodes only (no innerHTML), so it cannot inject HTML.
const $ = (s) => document.querySelector(s);
const form = $("#form"), go = $("#go"), statusEl = $("#status"), ideasEl = $("#ideas"), planEl = $("#plan");
let profile = {};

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
  statusEl.className = state; // "", "loading", or "err"
}

function showSkeletons(container, count = 3) {
  container.replaceChildren(
    ...Array.from({ length: count }, (_, idx) =>
      h("div", { class: "card skeleton", style: `--i:${idx}` },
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

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  profile = Object.fromEntries(new FormData(form));
  planEl.replaceChildren();
  go.disabled = true;
  setStatus("Scanning components & matching ideas to your budget…", "loading");
  showSkeletons(ideasEl, 4);

  try {
    const d = await call({ action: "ideas", ...profile });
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
    h("div", { class: "card", style: `--i:${idx}` },
      h("h3", {}, i.title),
      h("div", { class: "meta" },
        h("span", { class: "tag" }, i.difficulty),
        h("span", { class: "tag" }, "≈ ₹" + i.est_cost_inr),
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
  btn.textContent = "Building plan…";
  planEl.replaceChildren();
  setStatus("Drafting schematic, BOM, timeline & viva questions (20–30s)…", "loading");

  try {
    const p = await call({ action: "plan", ...profile, idea: { title: idea.title, summary: idea.summary } });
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
    h("tbody", {}, (p.components || []).map((c) =>
      h("tr", {}, h("td", {}, c.name), h("td", {}, c.qty), h("td", {}, c.approx_price_inr), h("td", {}, c.note))
    ))
  );
  const total = (p.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);

  const codeText = p.starter_code?.code || "";
  const copyBtn = h("button", {
    type: "button",
    class: "copy-btn",
    onclick: async () => {
      await navigator.clipboard?.writeText(codeText);
      copyBtn.textContent = "Copied!";
      setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
    }
  }, "Copy");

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
    h("div", { class: "code-wrap" }, copyBtn, h("pre", {}, h("code", {}, codeText))),
    h("div", { class: "actions" }, h("button", { type: "button", onclick: () => window.print() }, "Save as PDF / Print"))
  );
}
