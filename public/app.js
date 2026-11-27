import { setup as i18n } from "/i18n.js";
import { D as AD, R as AR } from "/ar.js";
i18n(AD, AR);
import { $, h, api, siteFooter, byMahmoudView, toast, guard, initTheme, field, emptyIcon } from "/kit.js";
const toggleTheme = initTheme();
const S = { sites: [], snaps: [], email: "", last: 0, pushes: 0, q: "", state: "all", kind: "all", egypt: "all", flags: "all", closed: false, active: false, sort: "earned", shown: 50 };
const app = $("#app");
const usd = (n) => "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf = (n) => (Number(n) || 0).toLocaleString("en-US");
const stateOf = (s) => (s.confirmed ? "verified" : s.signed_up ? "signed_up" : "not_started");
const STATE = { not_started: "Not started", signed_up: "Signed up", verified: "Verified" };
const EGY = { yes: "Egypt: yes", no: "Egypt: no", unknown: "Egypt: unknown" };
const flagOf = (s) => /shut down|closed/i.test(s.src_status) ? "Dead site" : /^scam$/i.test(s.kind) ? "Flagged scam" : /lead generator|recruiter/i.test(s.kind) || /does not pay you directly/i.test(s.mincash) ? "Not a survey site" : "";
const svg = (w, hh, inner, label) => h("div", { html: `<svg viewBox="0 0 ${w} ${hh}" width="100%" role="img" aria-label="${label}" class="ch">${inner}</svg>` });
const ago = (t) => { const ar = document.documentElement.lang === "ar"; if (ar && t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "الآن" : m < 60 ? "قبل " + m + " دقيقة" : m < 1440 ? "قبل " + Math.round(m / 60) + " ساعة" : "قبل " + Math.round(m / 1440) + " يوم"; } if (!t) return "never"; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };

function shell(content) {
  app.replaceChildren(h("header", { class: "topbar" }, h("div", { class: "in" }, h("a", { class: "brand", href: "/" }, h("span", { class: "lg", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 16l4-4 3 3 5-6"/><circle cx="18" cy="9" r="0.5"/></svg>' }), h("span", {}, "Payout Ledger")), h("div", { class: "grow" }),
    S.owner ? h("button", { class: "btn sm", onclick: () => guard(async () => { await api("/api/logout", {}); S.owner = false; route(); }) }, "Log out") : null, h("button", { class: "btn sm", "aria-label": "Toggle dark mode", onclick: toggleTheme }, "◐"))), h("main", {}, content), siteFooter());
}
function login() {
  const k = h("input", { type: "password", autocomplete: "current-password", placeholder: "Owner key", "aria-label": "Owner key" }), err = h("div", { class: "err", role: "alert" });
  shell(h("div", { class: "landing" }, h("div", { class: "hero" }, h("h1", {}, "Private results dashboard"), h("p", { class: "muted", style: "max-width:520px;margin:0 auto 18px" }, "Survey sign-ups, results and earnings recorded by the survey agent. Owner only.")),
    h("div", { class: "row", style: "justify-content:center" }, h("form", { class: "card stack auth", onsubmit: (e) => { e.preventDefault(); err.textContent = ""; api("/api/login", { key: k.value }).then(() => { S.owner = true; route(); }).catch((x) => { err.textContent = x.message; }); } },
      h("h2", {}, "Sign in"), field("Owner key", k), err, h("button", { class: "btn pri" }, "Open dashboard")))));
}
async function load() { const d = await api("/api/dashboard"); S.sites = d.sites; S.snaps = d.snaps; S.email = d.payout_email; S.last = d.last_push; S.pushes = d.pushes; }
function totals() {
  const t = { su: 0, cf: 0, prof: 0, fin: 0, sc: 0, earned: 0, bal: 0, wd: 0, ready: 0, sites: S.sites.length, flagged: 0 };
  for (const s of S.sites) { t.su += s.signed_up; t.cf += s.confirmed; t.prof += s.profile; t.fin += s.finished; t.sc += s.screened; t.earned += s.earned; t.bal += s.balance; t.wd += s.withdrawn; if (!s.closed && s.threshold > 0 && s.balance >= s.threshold) t.ready++; if (flagOf(s)) t.flagged++; }
  return t;
}
const tile = (l, v, d, dot, pct) => h("div", { class: "tile", style: `--dot:${dot}` }, h("div", { class: "lbl" }, l), h("div", { class: "val" }, v), h("div", { class: "small muted" }, d), pct == null ? null : h("div", { class: "meter" }, h("i", { style: `width:${Math.max(0, Math.min(100, pct))}%` })));
function donut(fin, sc) {
  const tot = fin + sc, C = 2 * Math.PI * 52, a = tot ? (fin / tot) * C : 0, b = tot ? (sc / tot) * C : 0, rate = tot ? Math.round((fin / tot) * 100) + "%" : "-";
  return h("div", { class: "donutw" }, h("div", { html: `<svg viewBox="0 0 140 140" class="donut" role="img" aria-label="${rate}"><circle cx="70" cy="70" r="52" fill="none" stroke-width="14" class="tr"/><g transform="rotate(-90 70 70)" fill="none" stroke-width="14" stroke-linecap="round"><circle cx="70" cy="70" r="52" class="a" stroke-dasharray="${Math.max(0, a - 4)} ${C}"/><circle cx="70" cy="70" r="52" class="b" stroke-dasharray="${Math.max(0, b - 4)} ${C}" stroke-dashoffset="${-a}"/></g><text x="70" y="76" text-anchor="middle" font-size="26" font-weight="600">${rate}</text></svg>` }),
    h("div", { class: "dlg" }, h("div", { class: "muted small" }, "Completion rate"), h("div", {}, h("i", { class: "i1" }), h("span", {}, "Finished"), " ", h("b", {}, nf(fin))), h("div", {}, h("i", { class: "i2" }), h("span", {}, "Screened out"), " ", h("b", {}, nf(sc)))));
}
function kpis(t) {
  const att = t.fin + t.sc;
  return h("div", { class: "stack", style: "gap:16px" },
    h("section", { class: "card hero2" }, h("div", {}, h("div", { class: "lbl" }, "Total earned"), h("div", { class: "big" }, usd(t.earned)), h("div", { class: "small muted" }, "Confirmed by the agent"),
      h("div", { class: "sub" }, h("div", { class: "pill" }, h("span", {}, "Balance on sites"), h("b", {}, usd(t.bal))), h("div", { class: "pill" }, h("span", {}, "Withdrawn"), h("b", {}, usd(t.wd))), h("div", { class: "pill" }, h("span", {}, "Ready to cash out"), h("b", {}, nf(t.ready))))), donut(t.fin, t.sc)),
    h("div", { class: "tiles" }, tile("Signed up", nf(t.su) + " / " + nf(t.sites), "Sites with an account", "var(--accent)", t.sites ? (t.su / t.sites) * 100 : 0), tile("Email confirmed", nf(t.cf), "Verified accounts", "var(--mint)", t.su ? (t.cf / t.su) * 100 : 0), tile("Surveys attempted", nf(att), "Finished + screened out", "var(--accent)"), tile("Finished", nf(t.fin), "Completed surveys", "var(--mint)", att ? (t.fin / att) * 100 : 0), tile("Screened out", nf(t.sc), "Disqualified", "var(--peach)", att ? (t.sc / att) * 100 : 0)));
}
function lineChart(title, series, unit) {
  const pts = S.snaps; const W = 560, H = 190, L = 44, R = 10, T = 12, B = 26;
  if (!pts.length) return h("div", { class: "card chart" }, h("h3", {}, title), h("div", { class: "empty-note muted small" }, "No data pushed yet."));
  const xs = pts.map((p) => p.ts), x0 = xs[0], x1 = Math.max(xs[xs.length - 1], x0 + 3600e3);
  const max = Math.max(...series.flatMap((s) => pts.map((p) => p[s.k])), unit === "$" ? 0.01 : 1);
  const X = (t) => L + ((t - x0) / (x1 - x0)) * (W - L - R), Y = (v) => T + (1 - v / max) * (H - T - B);
  const fmt = (v) => unit === "$" ? "$" + (v < 1 ? v.toFixed(max < 0.1 ? 3 : 2) : v.toFixed(v < 10 ? 2 : 0)) : String(Math.round(v));
  let g = "";
  for (let i = 0; i <= 3; i++) { const v = (max * i) / 3, y = Y(v); g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="grd"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" class="axt">${fmt(v)}</text>`; }
  const d0 = new Date(x0).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), d1 = new Date(x1).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  g += `<text x="${L}" y="${H - 6}" class="axt">${d0}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="axt">${d1}</text>`;
  for (const [si, s] of series.entries()) { const path = pts.map((p, i) => (i ? "L" : "M") + X(p.ts).toFixed(1) + " " + Y(p[s.k]).toFixed(1)).join(" "); if (si === 0 && pts.length > 1) g += `<defs><linearGradient id="ag${s.k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.28"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs><path d="${path} L${X(pts[pts.length - 1].ts).toFixed(1)} ${Y(0)} L${X(pts[0].ts).toFixed(1)} ${Y(0)}Z" fill="url(#ag${s.k})" class="ar"/>`; g += `<path d="${path}" class="ln ${s.c}"/>` + (pts.length > 14 ? [pts[pts.length - 1]] : pts).map((p) => `<circle cx="${X(p.ts).toFixed(1)}" cy="${Y(p[s.k]).toFixed(1)}" r="4" class="dt ${s.c}"/>`).join(""); }
  return h("div", { class: "card chart" }, h("div", { class: "row spread" }, h("h3", {}, title), h("div", { class: "legend small" }, series.map((s) => h("span", {}, h("i", { class: "sw " + s.c }), s.l)))), svg(W, H, g, title));
}
function barChart(title, rows, fmt, empty) {
  const max = Math.max(...rows.map((r) => r.v), 0);
  return h("div", { class: "card chart" }, h("h3", {}, title), rows.length && max > 0 ? h("div", { class: "bars" }, rows.map((r) => h("div", { class: "bar" }, h("span", { class: "bl small", title: r.l }, r.l), h("span", { class: "bt" }, h("i", { style: `width:${Math.max(2, (r.v / max) * 100)}%`, class: r.c || "" })), h("b", { class: "bv small" }, fmt(r.v))))) : h("div", { class: "empty-note muted small" }, empty));
}
function charts(t) {
  const open = S.sites.filter((s) => !s.closed), ns = open.filter((s) => stateOf(s) === "not_started").length, su = open.filter((s) => stateOf(s) === "signed_up").length, vf = open.filter((s) => stateOf(s) === "verified").length;
  const funnel = [{ l: "Open sites", v: open.length }, { l: "Signed up", v: su + vf, c: "mid" }, { l: "Email confirmed", v: vf }, { l: "Profile done", v: open.filter((s) => s.profile).length }, { l: "Finished a survey", v: open.filter((s) => s.finished > 0).length }, { l: "Earned money", v: open.filter((s) => s.earned > 0).length }];
  const eg = ["yes", "no", "unknown"].map((k) => ({ l: EGY[k], v: open.filter((s) => s.egypt === k).length }));
  const top = [...S.sites].filter((s) => s.earned > 0).sort((a, b) => b.earned - a.earned).slice(0, 8).map((s) => ({ l: s.name, v: s.earned }));
  const act = [...S.sites].filter((s) => s.finished + s.screened > 0).sort((a, b) => b.finished + b.screened - (a.finished + a.screened)).slice(0, 8).map((s) => ({ l: s.name, v: s.finished + s.screened }));
  return h("div", { class: "charts" }, lineChart("Earnings over time", [{ k: "earned", l: "Earned", c: "c1" }, { k: "balance", l: "Balance", c: "c2" }], "$"), lineChart("Surveys over time", [{ k: "finished", l: "Finished", c: "c1" }, { k: "screened", l: "Screened out", c: "c3" }], "n"),
    barChart("Progress funnel", funnel, nf, ""), barChart("Egypt support", eg, nf, ""), barChart("Earnings by site", top, usd, "No earnings recorded yet."), barChart("Surveys attempted by site", act, nf, "No survey attempts recorded yet."));
}
function filtered() {
  const q = S.q.toLowerCase().trim();
  const rows = S.sites.filter((s) => (S.closed || !s.closed) && (!S.active || s.signed_up) && (S.state === "all" || stateOf(s) === S.state) && (S.kind === "all" || (s.kind || "Other") === S.kind) && (S.egypt === "all" || s.egypt === S.egypt) && (S.flags === "all" || (S.flags === "flagged" ? !!flagOf(s) : !flagOf(s))) && (!q || (s.name + " " + s.kind + " " + s.note).toLowerCase().includes(q)));
  const by = { earned: (a, b) => b.earned - a.earned || b.balance - a.balance || b.finished + b.screened - (a.finished + a.screened) || a.name.localeCompare(b.name), name: (a, b) => a.name.localeCompare(b.name), balance: (a, b) => b.balance - a.balance || a.name.localeCompare(b.name), surveys: (a, b) => b.finished + b.screened - (a.finished + a.screened) || a.name.localeCompare(b.name) };
  return rows.sort(by[S.sort]);
}
const fig = (k, v) => h("div", { class: "fig" }, h("span", { class: "k small muted" }, k), h("b", {}, v));
function row(s) {
  const ready = !s.closed && s.threshold > 0 && s.balance >= s.threshold, st = stateOf(s), fl = flagOf(s);
  return h("li", { class: "site s-" + st + (s.closed ? " closed" : "") },
    h("div", { class: "who" }, s.url ? h("a", { class: "nm", href: s.url, target: "_blank", rel: "noopener noreferrer nofollow" }, s.name) : h("span", { class: "nm" }, s.name),
      h("div", { class: "meta small muted" }, [s.kind || "Other", s.mincash && s.mincash !== "-" ? "Min: " + s.mincash : "", s.trust].filter(Boolean).join(" · ")), s.note ? h("div", { class: "small note2" }, s.note) : null, s.caution ? h("div", { class: "small muted" }, s.caution) : null,
      h("div", { class: "tags" }, h("span", { class: "tg st-" + st }, STATE[st]), s.profile ? h("span", { class: "tg" }, "Profile done") : null, s.closed ? h("span", { class: "tg bad" }, "Closed") : null, s.caution ? h("span", { class: "tg bad", title: s.caution }, "Not recommended") : null, fl && fl !== "Dead site" ? h("span", { class: "tg bad" }, fl) : null, ready ? h("span", { class: "tg ok" }, "Ready to cash out") : null, /^egypt: listed/i.test(s.egypt_src) ? h("span", { class: "tg" }, "Listed for Egypt") : null)),
    h("div", { class: "ctl" }, fig("Finished", nf(s.finished)), fig("Screened out", nf(s.screened)), fig("Earned", usd(s.earned)), fig("Balance", usd(s.balance)), fig("Withdrawn", usd(s.withdrawn)), fig("Threshold", s.threshold == null ? "-" : usd(s.threshold)), fig("Payout", s.payout || "-"), fig("Egypt", EGY[s.egypt].replace("Egypt: ", "").replace(/^./, (c) => c.toUpperCase()))));
}
const sel = (opts, val, on, label) => h("select", { "aria-label": label, onchange: (ev) => on(ev.target.value) }, Object.entries(opts).map(([k, v]) => h("option", { value: k, selected: k === val }, v)));
async function dash() {
  await load();
  const head = h("li", { class: "thead", "aria-hidden": "true" }, h("span", {}, "Site"), h("div", { class: "ctl" }, ["Finished", "Screened out", "Earned", "Balance", "Withdrawn", "Threshold", "Payout", "Egypt"].map((k) => h("span", {}, k)))), holder = h("div", { class: "stack" }), list = h("ol", { class: "sites", "aria-label": "Sites" }), more = h("div", { class: "row", style: "justify-content:center" }), count = h("p", { class: "small muted" });
  const kinds = ["all", ...new Set(S.sites.map((s) => s.kind || "Other"))].sort((a, b) => (a === "all" ? -1 : b === "all" ? 1 : a.localeCompare(b)));
  const draw = () => {
    const rows = filtered();
    list.replaceChildren(...(rows.length ? [head, ...rows.slice(0, S.shown).map(row)] : [h("li", { class: "card empty" }, emptyIcon("search-x"), h("p", {}, "No sites match these filters."))]));
    more.replaceChildren(...(rows.length > S.shown ? [h("button", { class: "btn", onclick: () => { S.shown += 80; draw(); } }, `Show more (${rows.length - S.shown} left)`)] : []));
    count.textContent = `${rows.length} shown of ${S.sites.length} sites.`;
  };
  const f = (opts, key, label) => sel(opts, S[key], (v) => { S[key] = v; S.shown = 50; draw(); }, label);
  const t = totals();
  const email = h("input", { id: "pe", type: "email", value: S.email, placeholder: "payout@example.com", "aria-label": "Payout email", maxlength: 200, autocomplete: "email" });
  const copy = async () => { if (!email.value.trim()) return toast("Save a payout email first.", true); try { await navigator.clipboard.writeText(email.value.trim()); toast("Payout email copied"); } catch { email.select(); toast("Press copy on your keyboard to copy it."); } };
  const q = h("input", { type: "search", placeholder: "Search sites or notes", "aria-label": "Search", value: S.q, oninput: (e) => { S.q = e.target.value; S.shown = 50; draw(); } });
  shell(h("div", { class: "stack" },
    h("div", { class: "head" }, h("h1", {}, "Survey results"), h("p", { class: "muted small" }, S.pushes ? `Last update from the survey agent: ${ago(S.last)} (${nf(S.pushes)} updates). Numbers come only from what the agent recorded.` : "The survey agent has not pushed any results yet. Everything shows zero until it does.")),
    kpis(t), charts(t),
    h("form", { class: "card payout", onsubmit: (e) => { e.preventDefault(); guard(async () => { await api("/api/settings", { payout_email: email.value }); S.email = email.value.trim(); toast("Saved"); }); } },
      h("div", { class: "grow" }, h("label", { class: "small muted", for: "pe" }, "Payout email, the one given to sites to get paid"), email),
      h("div", { class: "row" }, h("button", { class: "btn pri" }, "Save"), h("button", { type: "button", class: "btn", onclick: copy }, "Copy")),
      h("p", { class: "small muted", style: "flex-basis:100%;margin:0" }, "This is a note for copying. It does not change settings on any other site.")),
    h("h2", { class: "sec" }, "All sites"),
    h("div", { class: "row filters" }, h("div", { class: "grow", style: "min-width:200px" }, q), f({ all: "All statuses", ...STATE }, "state", "Status"), f(Object.fromEntries(kinds.map((k) => [k, k === "all" ? "All types" : k])), "kind", "Type"), f({ all: "Egypt: any", yes: "Egypt: yes", no: "Egypt: no", unknown: "Egypt: unknown" }, "egypt", "Egypt"), f({ all: "Flags: any", flagged: "Flagged only", clean: "Hide flagged" }, "flags", "Flags"), f({ earned: "Sort: earned", surveys: "Sort: surveys", balance: "Sort: balance", name: "Sort: name" }, "sort", "Sort"),
      h("label", { class: "chk small" }, h("input", { type: "checkbox", checked: S.active, onchange: (e) => { S.active = e.target.checked; S.shown = 50; draw(); } }), "Signed up only"),
      h("label", { class: "chk small" }, h("input", { type: "checkbox", checked: S.closed, onchange: (e) => { S.closed = e.target.checked; S.shown = 50; draw(); } }), "Show closed")),
    count, list, more));
  draw();
}
async function route() {
  if (location.pathname === "/by-mahmoud") return shell(byMahmoudView());
  if (!S.owner) return login();
  try { await dash(); } catch (e) { if (e.status === 401) { S.owner = false; return login(); } shell(h("div", { class: "card empty" }, h("h2", {}, "Couldn't load this page"), h("p", {}, e.message))); }
}
(async () => { try { S.owner = (await api("/api/me")).owner; } catch { S.owner = false; } route(); })();
