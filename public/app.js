import { setup as i18n } from "/i18n.js";
import { D as AD, R as AR } from "/ar.js";
i18n(AD, AR);
import { $, h, api, siteFooter, byMahmoudView, toast, guard, modal, initTheme, field, authForm, plansView, adminView, emptyIcon, sessionsCard } from "/kit.js";
const toggleTheme = initTheme();
const S = { flags: "all", user: null, sites: [], email: "", limit: 0, q: "", state: "all", kind: "all", paypal: "all", egypt: "all", closed: false, sort: "name", shown: 60 };
const app = $("#app");
const STATE = { not_started: "Not started", signed_up: "Signed up", verified: "Verified" };
const TRI = { unknown: "Unknown", yes: "Yes", no: "No" };
const EGY = { unknown: "Unknown", listed: "Listed for Egypt", works: "Works in Egypt", blocked: "Blocked in Egypt" };
const usd = (n) => "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const flagOf = (s) => /shut down|closed/i.test(s.src_status) ? "Dead site" : /^scam$/i.test(s.kind) ? "Flagged scam" : /lead generator|recruiter/i.test(s.kind) ? "Not a survey site" : /does not pay you directly/i.test(s.mincash) ? "Not a survey site" : "";
const num = (n) => (Number(n) || 0).toLocaleString("en-US");

function shell(content, active) {
  const nav = h("nav", { class: "nav", "aria-label": "Main" }, [["#/", "Ledger", "home"], ["#/plans", "Plans", "plans"], ["#/account", "Account", "account"]].concat(S.user && S.user.role === "admin" ? [["#/admin", "Admin", "admin"]] : []).map(([href, t, k]) => h("a", { href, class: active === k ? "on" : "" }, t)));
  app.replaceChildren(h("header", { class: "topbar" }, h("div", { class: "in" }, h("a", { class: "brand", href: "#/" }, h("span", { class: "lg", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h9"/></svg>' }), h("span", {}, "Payout Ledger")), nav, h("button", { class: "btn sm", "aria-label": "Toggle dark mode", onclick: toggleTheme }, "◐"))), h("main", {}, content), siteFooter());
}
function publicShell(content) {
  app.replaceChildren(h("header", { class: "topbar" }, h("div", { class: "in" }, h("a", { class: "brand", href: "#/" }, h("span", { class: "lg", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h9"/></svg>' }), "Payout Ledger"), h("div", { class: "grow" }), h("button", { class: "btn sm", "aria-label": "Toggle dark mode", onclick: toggleTheme }, "◐"))), h("main", {}, content), siteFooter());
}
const bookArt = `<svg class="book" viewBox="0 0 220 150" width="230" aria-hidden="true"><path class="pg" d="M12 22q49-12 98 6v110q-49-18-98-6z"/><path class="pg" d="M208 22q-49-12-98 6v110q49-18 98-6z"/><g class="ln"><path d="M28 50q32-6 66 4M28 68q32-6 66 4M28 86q32-6 66 4M28 104q32-6 66 4"/><path d="M126 54q34-10 66-4M126 72q34-10 66-4M126 90q34-10 66-4"/></g><circle class="stamp" cx="160" cy="108" r="17"/><path class="stk" d="M152 108l6 6 10-12"/></svg>`;
function landing() {
  publicShell(h("div", { class: "landing" }, h("div", { class: "hero" }, h("div", { html: bookArt }), h("h1", {}, "Every paid survey site, one honest ledger"),
    h("p", { class: "muted", style: "max-width:560px;margin:0 auto 18px" }, "Track where you signed up, what each site owes you, what you already withdrew and when you can cash out. Only the numbers you type in count.")),
    h("div", { class: "row", style: "justify-content:center" }, authForm((u) => { S.user = u; route(); }, { title: "Open your ledger", sub: "Log in or create a free account." })),
    h("div", { class: "notes" }, [["Your numbers only", "Totals add up what you enter. Nothing is guessed or pulled from other sites."], ["Closed sites stay visible", "Shut-down and scam-flagged sites are marked closed and kept out of your way."], ["No passwords here", "Never type a site password into this page. The ledger stores no logins."]].map(([a, b]) => h("div", { class: "note" }, h("h3", {}, a), h("p", { class: "muted small" }, b))))));
}
async function load() { const d = await api("/api/data"); S.sites = d.sites; S.email = d.payout_email; S.limit = d.limit; }
function totals() {
  let bal = 0, wd = 0, started = 0, ready = 0, open = 0, paypal = 0;
  for (const s of S.sites) { bal += s.balance; wd += s.withdrawn; if (!s.closed) { open++; if (s.paypal === "yes") paypal++; } if (s.state !== "not_started") started++; if (!s.closed && s.threshold > 0 && s.balance >= s.threshold) ready++; }
  return { bal, wd, earned: bal + wd, started, ready, open, paypal };
}
function filtered() {
  const q = S.q.toLowerCase().trim();
  const rows = S.sites.filter((s) => (S.closed || !s.closed) && (S.state === "all" || s.state === S.state) && (S.kind === "all" || (s.kind || "Other") === S.kind) && (S.paypal === "all" || s.paypal === S.paypal) && (S.egypt === "all" || (S.egypt === "yes" ? s.egypt === "listed" || s.egypt === "works" : S.egypt === "no" ? s.egypt === "blocked" : s.egypt === "unknown")) && (S.flags === "all" || (S.flags === "flagged" ? !!flagOf(s) : !flagOf(s))) && (!q || (s.name + " " + s.kind + " " + s.note).toLowerCase().includes(q)));
  const by = { name: (a, b) => a.name.localeCompare(b.name), balance: (a, b) => b.balance - a.balance || a.name.localeCompare(b.name), trust: (a, b) => (parseFloat((b.trust.match(/[\d.]+/) || [0])[0]) - parseFloat((a.trust.match(/[\d.]+/) || [0])[0])) || a.name.localeCompare(b.name), updated: (a, b) => 0 };
  return rows.sort(by[S.sort] || by.name);
}
const sel = (opts, val, on, label) => { const e = h("select", { "aria-label": label, onchange: (ev) => on(ev.target.value) }, Object.entries(opts).map(([k, v]) => h("option", { value: k, selected: k === val }, v))); return e; };
function patch(s, data, after) { return guard(async () => { await api("/api/sites/" + s.id, data); Object.assign(s, data); if (after) after(); }); }
function row(s, redraw) {
  const ready = !s.closed && s.threshold > 0 && s.balance >= s.threshold;
  const st = sel(STATE, s.state, (v) => patch(s, { state: v }, redraw), "Status for " + s.name);
  return h("li", { class: "site s-" + s.state + (s.closed ? " closed" : "") },
    h("div", { class: "who" }, h("button", { class: "nm", onclick: () => editModal(s, redraw) }, s.name), h("div", { class: "meta small muted" }, [s.kind || "Other", s.mincash && s.mincash !== "-" ? "Min: " + s.mincash : "", s.trust].filter(Boolean).join(" · ")),
      h("div", { class: "tags" }, s.closed ? h("span", { class: "tg bad" }, "Closed") : null, flagOf(s) ? h("span", { class: "tg bad" }, flagOf(s)) : null, ready ? h("span", { class: "tg ok" }, "Ready to cash out") : null, /renamed/i.test(s.src_status) ? h("span", { class: "tg" }, "Renamed") : null, s.url ? h("a", { class: "tg lnk", href: s.url, target: "_blank", rel: "noopener noreferrer nofollow" }, "Open site ↗") : null)),
    h("div", { class: "ctl" }, st,
      h("div", { class: "fig" }, h("span", { class: "k small muted" }, "Balance"), h("b", {}, usd(s.balance))),
      h("div", { class: "fig" }, h("span", { class: "k small muted" }, "Withdrawn"), h("b", {}, usd(s.withdrawn))),
      h("div", { class: "fig" }, h("span", { class: "k small muted" }, "Threshold"), h("b", {}, s.threshold == null ? "-" : usd(s.threshold))),
      h("div", { class: "fig" }, h("span", { class: "k small muted" }, "PayPal"), h("b", {}, TRI[s.paypal])),
      h("div", { class: "fig" }, h("span", { class: "k small muted" }, "Egypt"), h("b", {}, EGY[s.egypt])),
      h("button", { class: "btn sm", onclick: () => editModal(s, redraw) }, "Edit")));
}
function editModal(s, redraw) {
  const num2 = (v) => h("input", { type: "number", inputmode: "decimal", min: "0", step: "0.01", value: v == null ? "" : v });
  const bal = num2(s.balance), wd = num2(s.withdrawn), th = num2(s.threshold);
  const state = sel(STATE, s.state, () => {}, "Status"), pp = sel(TRI, s.paypal, () => {}, "PayPal"), eg = sel(EGY, s.egypt, () => {}, "Egypt");
  const note = h("textarea", { rows: 3, maxlength: 500 }, s.note), url = h("input", { type: "url", value: s.url, placeholder: "https://", maxlength: 500 });
  const nm = s.custom ? h("input", { value: s.name, maxlength: 80 }) : null;
  const m = modal(s.name, h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); guard(async () => {
    const d = { state: state.value, balance: bal.value === "" ? 0 : Number(bal.value), withdrawn: wd.value === "" ? 0 : Number(wd.value), threshold: th.value === "" ? null : Number(th.value), paypal: pp.value, egypt: eg.value, note: note.value, url: url.value };
    if (nm) d.name = nm.value;
    await api("/api/sites/" + s.id, d); Object.assign(s, d, { url: url.value.trim() && !/^[a-z][a-z0-9+.-]*:/i.test(url.value.trim()) ? "https://" + url.value.trim() : url.value.trim() }); m.close(); toast("Saved"); redraw(true);
  }); } },
    nm ? field("Name", nm) : null, field("Status", state),
    h("div", { class: "grid2" }, field("Balance now (USD)", bal), field("Withdrawn so far (USD)", wd)), field("Payout threshold (USD)", th, "The balance you need before the site pays out."),
    h("div", { class: "grid2" }, field("PayPal payout", pp), field("Egypt", eg)), field("Site link", url), field("Notes (no passwords)", note),
    h("div", { class: "row" }, h("button", { class: "btn pri" }, "Save"),
      h("button", { type: "button", class: "btn", onclick: () => patch(s, { closed: !s.closed }, () => { m.close(); redraw(true); }) }, s.closed ? "Reopen" : "Mark closed"),
      s.custom ? h("button", { type: "button", class: "btn danger", onclick: () => confirm("Delete this site from your ledger?") && guard(async () => { await api("/api/sites/" + s.id, null, "DELETE"); S.sites = S.sites.filter((x) => x !== s); m.close(); redraw(true); }) }, "Delete") : null)));
}
function addModal(redraw) {
  const n = h("input", { maxlength: 80, required: true }), k = h("input", { maxlength: 40, placeholder: "Survey panel" }), u = h("input", { type: "url", placeholder: "https://" }), mc = h("input", { maxlength: 80, placeholder: "$10" });
  const m = modal("Add a site", h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); guard(async () => { await api("/api/sites", { name: n.value, kind: k.value, url: u.value, mincash: mc.value }); m.close(); await load(); redraw(true); toast("Added"); }); } },
    field("Name", n), field("Type", k), field("Site link", u), field("Minimum cash-out", mc), h("button", { class: "btn pri" }, "Add")));
}
function parseCsv(t) {
  const rows = []; let r = [], c = "", q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { r.push(c); c = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; r.push(c); c = ""; if (r.some((x) => x.trim())) rows.push(r); r = []; } else c += ch; }
  r.push(c); if (r.some((x) => x.trim())) rows.push(r); return rows;
}
function toolsModal(redraw) {
  const file = h("input", { type: "file", accept: ".csv,text/csv", "aria-label": "CSV file" });
  const dl = (name, text) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name }); document.body.append(a); a.click(); a.remove(); };
  const safe = (v) => { v = String(v ?? ""); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const m = modal("Import / Export", h("div", { class: "stack" }, h("h3", {}, "Import a CSV"), h("p", { class: "muted small" }, "Columns: name, type, status, trustpilot, min_cashout, egypt, source. Only a name is needed. Sites already in your ledger are skipped, and your own numbers are never changed."), file,
    h("button", { class: "btn pri", onclick: () => guard(async () => {
      const f = file.files[0]; if (!f) return toast("Choose a file first.", true);
      const rows = parseCsv(await f.text()); if (rows.length < 2) return toast("No rows found in that file.", true);
      const head = rows[0].map((x) => x.trim().toLowerCase()); const ix = (k) => head.indexOf(k); if (ix("name") < 0) return toast("The first row needs a name column.", true);
      const list = rows.slice(1).map((r) => Object.fromEntries(["name", "type", "status", "trustpilot", "min_cashout", "egypt", "source"].map((k) => [k, ix(k) < 0 ? "" : (r[ix(k)] || "").trim()])));
      const res = await api("/api/import", { rows: list }); m.close(); toast(`Added ${res.added}, skipped ${res.skipped}`); await load(); redraw(true);
    }) }, "Import"),
    h("h3", {}, "Export"), h("button", { class: "btn", onclick: () => { const cols = ["name", "type", "status", "balance", "withdrawn", "threshold", "paypal", "egypt", "closed", "note"];
      dl("payout-ledger.csv", cols.join(",") + "\n" + S.sites.map((s) => [s.name, s.kind, s.state, s.balance, s.withdrawn, s.threshold ?? "", s.paypal, s.egypt, s.closed ? "closed" : "", s.note].map(safe).join(",")).join("\n") + "\n"); } }, "Download CSV")));
}
async function ledger() {
  await load();
  const sum = h("div", { class: "sum" }), list = h("ol", { class: "sites", "aria-label": "Sites" }), more = h("div", { class: "row", style: "justify-content:center" }), count = h("p", { class: "small muted" });
  const kinds = ["all", ...new Set(S.sites.map((s) => s.kind || "Other"))].sort((a, b) => (a === "all" ? -1 : b === "all" ? 1 : a.localeCompare(b)));
  const draw = (full) => {
    const t = totals();
    sum.replaceChildren(...[["Total earned", usd(t.earned), "Balance plus withdrawn"], ["Withdrawn", usd(t.wd), "Paid out to you"], ["On sites now", usd(t.bal), "Not withdrawn yet"], ["Ready to cash out", num(t.ready), "Balance reached threshold"], ["Flagged", num(S.sites.filter(flagOf).length), "Dead or not a survey site"], ["Started", num(t.started) + " / " + num(S.sites.length), "Signed up or verified"]].map(([l, v, d]) => h("div", { class: "cell" }, h("div", { class: "lbl small" }, l), h("div", { class: "val" }, v), h("div", { class: "small muted" }, d))));
    const rows = filtered(); if (full !== "keep") S.shown = Math.max(S.shown, 60);
    list.replaceChildren(...(rows.length ? rows.slice(0, S.shown).map((s) => row(s, draw)) : [h("li", { class: "card empty" }, emptyIcon("search-x"), h("p", {}, "No sites match these filters."))]));
    more.replaceChildren(...(rows.length > S.shown ? [h("button", { class: "btn", onclick: () => { S.shown += 80; draw("keep"); } }, `Show more (${rows.length - S.shown} left)`)] : []));
    count.textContent = `${rows.length} shown of ${S.sites.length} sites. ${t.open} open, ${t.paypal} confirmed to pay by PayPal.`;
  };
  const q = h("input", { type: "search", placeholder: "Search sites or notes", "aria-label": "Search", value: S.q, oninput: (e) => { S.q = e.target.value; S.shown = 60; draw(); } });
  const f = (opts, key, label) => sel(opts, S[key], (v) => { S[key] = v; S.shown = 60; draw(); }, label);
  const kindOpts = Object.fromEntries(kinds.map((k) => [k, k === "all" ? "All types" : k]));
  const email = h("input", { type: "email", value: S.email, placeholder: "payout@example.com", "aria-label": "Payout email", maxlength: 200, autocomplete: "email" });
  const copy = async () => { if (!email.value.trim()) return toast("Save a payout email first.", true); try { await navigator.clipboard.writeText(email.value.trim()); toast("Payout email copied"); } catch { email.select(); toast("Press copy on your keyboard to copy it."); } };
  shell(h("div", { class: "stack" },
    h("div", { class: "head" }, h("h1", {}, "Payout ledger"), h("p", { class: "muted small" }, "Only numbers you enter are counted. Never store site passwords here.")),
    sum,
    h("form", { class: "card payout", onsubmit: (e) => { e.preventDefault(); guard(async () => { await api("/api/settings", { payout_email: email.value }); S.email = email.value.trim(); toast("Saved"); }); } },
      h("div", { class: "grow" }, h("label", { class: "small muted", for: "pe" }, "Payout email, the one you give sites to get paid"), (email.id = "pe", email)),
      h("div", { class: "row" }, h("button", { class: "btn pri" }, "Save"), h("button", { type: "button", class: "btn", onclick: copy }, "Copy")),
      h("p", { class: "small muted", style: "flex-basis:100%;margin:0" }, "This is a note for copying. It does not change settings on any other site.")),
    h("div", { class: "row filters" }, h("div", { class: "grow", style: "min-width:200px" }, q), f({ all: "All statuses", ...STATE }, "state", "Status"), f(kindOpts, "kind", "Type"), f({ all: "PayPal: any", yes: "PayPal: yes", no: "PayPal: no", unknown: "PayPal: unknown" }, "paypal", "PayPal"), f({ all: "Egypt: any", yes: "Egypt: yes", no: "Egypt: no", unknown: "Egypt: unknown" }, "egypt", "Egypt"), f({ all: "Flags: any", flagged: "Flagged only", clean: "Hide flagged" }, "flags", "Flags"), f({ name: "Sort: name", balance: "Sort: balance", trust: "Sort: Trustpilot" }, "sort", "Sort"),
      h("label", { class: "chk small" }, h("input", { type: "checkbox", checked: S.closed, onchange: (e) => { S.closed = e.target.checked; S.shown = 60; draw(); } }), "Show closed"),
      h("button", { class: "btn pri", onclick: () => addModal(draw) }, "+ Add site"), h("button", { class: "btn", onclick: () => toolsModal(draw) }, "Import / Export")),
    count, list, more), "home");
  draw();
}
async function plans() { const d = await api("/api/plans"); shell(h("div", { class: "stack" }, h("h1", {}, "Plans"), plansView(d.plans, S.user.plan), h("p", { class: "muted small" }, "Paid plans are not available yet. Everything on Free works today.")), "plans"); }
function account() {
  const name = h("input", { value: S.user.name, maxlength: 60 }), cur = h("input", { type: "password", autocomplete: "current-password" }), np = h("input", { type: "password", autocomplete: "new-password" });
  shell(h("div", { class: "stack", style: "max-width:520px" }, h("h1", {}, "Account"), h("div", { class: "muted" }, S.user.email + " · plan " + S.user.plan),
    h("form", { class: "card stack", onsubmit: (e) => { e.preventDefault(); guard(async () => { const r = await api("/api/auth/profile", { name: name.value }); S.user = r.user; toast("Saved"); }); } }, h("h2", {}, "Profile"), field("Name", name), h("button", { class: "btn pri" }, "Save")),
    h("form", { class: "card stack", onsubmit: (e) => { e.preventDefault(); guard(async () => { await api("/api/auth/password", { current: cur.value, password: np.value }); cur.value = np.value = ""; toast("Password changed"); }); } }, h("h2", {}, "Password"), field("Current password", cur), field("New password", np, "At least 8 characters"), h("button", { class: "btn pri" }, "Change password")),
    sessionsCard(), h("button", { class: "btn", onclick: () => guard(async () => { await api("/api/auth/logout", {}); S.user = null; S.sites = []; route(); }) }, "Log out")), "account");
}
async function route() {
  if (location.pathname === "/by-mahmoud") { if (location.hash.length > 1) history.replaceState(null, "", "/" + location.hash); else return publicShell(byMahmoudView()); }
  const p = location.hash.replace(/^#/, "") || "/";
  if (!S.user) return landing();
  try {
    if (p === "/") return await ledger();
    if (p === "/plans") return await plans();
    if (p === "/account") return account();
    if (p === "/admin") return shell(adminView("Payout Ledger", (a) => h("div", { class: "grid" }, [["Ledger rows", a.rows], ["Ledgers opened", a.ledgers], ["Sites started", a.started], ["Sites added by users", a.custom]].map(([l, n]) => h("div", { class: "card" }, h("div", { class: "stat" }, n), h("div", { class: "muted small" }, l))))), "admin");
    location.hash = "#/";
  } catch (e) {
    if (e.status === 401) { S.user = null; return landing(); }
    shell(h("div", { class: "card empty" }, h("h2", {}, "Couldn't load this page"), h("p", {}, e.message), h("a", { class: "btn", href: "#/" }, "Go home")), "home");
  }
}
addEventListener("hashchange", route);
(async () => { try { S.user = (await api("/api/auth/me")).user; } catch { /* offline */ } route(); })();
