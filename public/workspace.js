// Project workspace: saved projects, daily checklist, logbook, guide update, part swap, share link.
(function () {
  const KEY = "fy.projects";
  const validPlan = (p) =>
    p && typeof p === "object" &&
    typeof p.title === "string" && p.title.trim().length > 0 &&
    (p.timeline == null || (Array.isArray(p.timeline) && p.timeline.every((w) => w && typeof w === "object" &&
      typeof w.week === "string" &&
      (w.tasks == null || (Array.isArray(w.tasks) && w.tasks.every((t) => typeof t === "string")))))) &&
    (p.components == null || (Array.isArray(p.components) && p.components.every((c) => c && typeof c === "object" &&
      typeof c.name === "string")));
  const load = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY));
      if (!Array.isArray(parsed)) return [];
      const valid = parsed.filter((p) => p && typeof p.id === "string" && validPlan(p.plan) &&
        (!("weeks" in p) || Array.isArray(p.weeks)));
      if (valid.length !== parsed.length) save(valid);
      return valid;
    } catch { return []; }
  };
  const save = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} };
  const today = () => new Date().toLocaleDateString("en-IN");
  const api = async (body) => {
    const r = await fetch("/api/assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Something went wrong."); return d;
  };
  const total = (p) => (p.plan.components || []).reduce((s, c) => s + (Number(c.approx_price_inr) || 0) * (Number(c.qty) || 1), 0);
  const mk = (plan, prof) => ({ id: "p" + Date.now(), plan, level: prof.level || "Beginner", budget: Number(prof.budget) || 0, spent: 0,
    weeks: (plan.timeline || []).map((w) => ({ week: w.week, tasks: (w.tasks || []).map((t) => ({ t, done: false, date: "", hrs: "" })) })) });
  const wrap = document.createElement("section"); wrap.id = "workspace"; wrap.setAttribute("aria-label", "My projects");
  document.querySelector("#ideas").before(wrap);
  const log = document.createElement("div"); log.id = "logbook"; document.body.append(log);
  const flash = (el, m) => { el.textContent = m; };

  function renderList() {
    const l = load();
    wrap.replaceChildren();
    if (!l.length) return;
    wrap.append(h("h2", {}, "My projects"), ...l.map((p) => h("div", { class: "card" }, h("h3", {}, p.plan.title),
      h("div", { class: "actions" },
        h("button", { type: "button", onclick: () => openProject(p.id) }, "Open workspace"),
        h("button", { type: "button", class: "ghost", onclick: () => { save(load().filter((x) => x.id !== p.id)); renderList(); } }, "Delete")))));
  }

  function openProject(id) {
    const l = load(), p = l.find((x) => x.id === id); if (!p) return;
    const persist = () => save(load().map((x) => (x.id === id ? p : x)));
    const out = h("p", { class: "hint", role: "status" });
    const msg = h("textarea", { rows: "7", "aria-label": "Guide update" });
    const doneAll = () => p.weeks.flatMap((w) => w.tasks.filter((t) => t.done).map((t) => ({ w: w.week, ...t })));
    const weekBlocks = p.weeks.map((w, wi) => {
      const box = h("div", {});
      const draw = () => {
        box.replaceChildren(h("h3", {}, w.week),
          ...w.tasks.map((t) => {
            const cb = h("input", { type: "checkbox", "aria-label": t.t }); cb.checked = t.done;
            cb.addEventListener("change", () => { t.done = cb.checked; t.date = t.done ? today() : ""; persist(); });
            const hr = h("input", { type: "number", min: "0", max: "24", class: "hrs", placeholder: "hrs", "aria-label": "Hours" }); hr.value = t.hrs;
            hr.addEventListener("input", () => { t.hrs = hr.value; persist(); });
            return h("label", { class: "task" }, cb, h("span", {}, t.t), hr);
          }),
          h("button", { type: "button", class: "ghost", onclick: async (e) => {
            e.target.disabled = true; flash(out, "Splitting into daily tasks…");
            try {
              const d = await api({ action: "daily_breakdown", title: p.plan.title, level: p.level, week: w.week, tasks: w.tasks.map((t) => t.t) });
              w.tasks = (d.tasks || []).map((x, i) => ({ t: "Day " + (i + 1) + ": " + x.task, done: false, date: "", hrs: x.hours || "" }));
              persist(); draw(); flash(out, "");
            } catch (er) { flash(out, er.message); e.target.disabled = false; }
          } }, "Break into daily tasks"));
      };
      draw(); return box;
    });
    const spent = h("input", { type: "number", min: "0", value: String(p.spent), "aria-label": "Money spent" });
    spent.addEventListener("input", () => { p.spent = Number(spent.value) || 0; persist(); });
    const parts = (p.plan.components || []).map((c) => {
      const alt = h("div", { class: "hint" });
      return h("div", { class: "part" }, h("strong", {}, c.name + " ×" + c.qty + " (≈ ₹" + c.approx_price_inr + ")"), " ",
        h("button", { type: "button", class: "ghost", onclick: async () => {
          flash(alt, "Finding alternatives…");
          try {
            const d = await api({ action: "swap_part", title: p.plan.title, part: c.name, budget: Math.max(p.budget - p.spent, 0) });
            const q = encodeURIComponent;
            alt.replaceChildren(...(d.alternatives || []).map((a) => h("p", {}, a.name + " (≈ ₹" + a.approx_price_inr + "): " + a.why + " ",
              h("a", { href: "https://robu.in/?s=" + q(a.name), target: "_blank", rel: "noopener noreferrer" }, "Robu"), " · ",
              h("a", { href: "https://www.amazon.in/s?k=" + q(a.name), target: "_blank", rel: "noopener noreferrer" }, "Amazon"))));
          } catch (er) { flash(alt, er.message); }
        } }, "Find alternative"), alt);
    });
    const csv = () => "Item,Qty,Approx price (INR)\n" + (p.plan.components || []).map((c) => [c.name, c.qty, c.approx_price_inr].map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\n");

    wrap.replaceChildren(
      h("h2", {}, p.plan.title), h("button", { type: "button", class: "ghost", onclick: renderList }, "← Back to my projects"),
      h("h2", {}, "Daily checklist"), ...weekBlocks,
      h("h2", {}, "Budget"), h("label", {}, "Spent so far (₹): ", spent), h("p", { class: "hint" }, "Estimated parts cost ≈ ₹" + total(p) + " · Your budget ₹" + p.budget),
      h("h2", {}, "Parts"), ...parts,
      h("div", { class: "actions" },
        h("button", { type: "button", onclick: () => { const t = (p.plan.components || []).map((c) => "• " + c.name + " ×" + c.qty + " ≈ ₹" + c.approx_price_inr).join("\n"); navigator.clipboard?.writeText(t); flash(out, "Parts list copied."); } }, "Copy parts list"),
        h("button", { type: "button", onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([csv()], { type: "text/csv" })), download: "parts.csv" }); a.click(); } }, "Download CSV")),
      h("h2", {}, "Weekly update for your guide"),
      h("button", { type: "button", onclick: async (e) => {
        e.target.disabled = true; flash(out, "Writing update…");
        const wk = [...p.weeks].reverse().find((w) => w.tasks.some((t) => t.done)) || p.weeks[0];
        try {
          const d = await api({ action: "guide_update", title: p.plan.title, week: wk.week, done: wk.tasks.filter((t) => t.done).map((t) => t.t), pending: wk.tasks.filter((t) => !t.done).map((t) => t.t), spent: p.spent });
          msg.value = d.message || ""; flash(out, "");
        } catch (er) { flash(out, er.message); } e.target.disabled = false;
      } }, "Generate update"), msg,
      h("div", { class: "actions" },
        h("button", { type: "button", onclick: () => { navigator.clipboard?.writeText(msg.value); flash(out, "Copied."); } }, "Copy"),
        h("button", { type: "button", onclick: () => window.open("https://wa.me/?text=" + encodeURIComponent(msg.value), "_blank", "noopener") }, "Send on WhatsApp")),
      h("h2", {}, "Logbook and sharing"),
      h("div", { class: "actions" },
        h("button", { type: "button", onclick: () => {
          const rows = doneAll();
          log.replaceChildren(h("h1", {}, "Project Logbook: " + p.plan.title),
            h("table", {}, h("thead", {}, h("tr", {}, ["S.No", "Date", "Work done", "Hours", "Guide remarks / signature"].map((x) => h("th", {}, x)))),
              h("tbody", {}, rows.map((r, i) => h("tr", {}, h("td", {}, i + 1), h("td", {}, r.date), h("td", {}, r.t), h("td", {}, r.hrs), h("td", {}, ""))))));
          document.body.classList.add("print-log"); window.print(); document.body.classList.remove("print-log");
        } }, "Download logbook (PDF)"),
        h("button", { type: "button", class: "ghost", onclick: () => {
          const small = { title: p.plan.title, timeline: p.plan.timeline, components: p.plan.components };
          const link = location.origin + "/#plan=" + btoa(unescape(encodeURIComponent(JSON.stringify(small))));
          navigator.clipboard?.writeText(link); flash(out, "Read-only plan link copied. Teammates can open it and save a copy.");
        } }, "Copy share link")),
      out);
    wrap.scrollIntoView({ behavior: "smooth" });
  }

  // Save button on every generated plan
  const orig = renderPlan;
  renderPlan = function (p) {
    orig(p);
    const prof = Object.fromEntries(new FormData(form));
    planEl.append(h("div", { class: "actions" }, h("button", { type: "button", onclick: (e) => {
      const l = load(); const np = mk(p, prof); l.push(np); save(l); renderList(); openProject(np.id); e.target.disabled = true;
    } }, "Save to My Projects")));
  };

  // Open a shared read-only plan
  const m = location.hash.match(/^#plan=(.+)$/);
  if (m) { try { const sp = JSON.parse(decodeURIComponent(escape(atob(m[1])))); if (validPlan(sp)) { const l = load(); const np = mk(sp, {}); l.push(np); save(l); history.replaceState(null, "", location.pathname); } } catch {} }
  renderList();
})();
