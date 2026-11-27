import { BaseHub, makeWorker, bad, clean, rid, now, isEmail } from "./core.js";
import { CATALOG } from "./catalog.js";

const LIMITS = { free: { sites: 800 }, pro: { sites: 5000 } };
const CATVER = 2;
const STATES = ["not_started", "signed_up", "verified"];
const TRI = ["unknown", "yes", "no"];
const EGY = ["unknown", "listed", "works", "blocked"];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "site";
const money = (v, label) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1e7) bad(`${label} must be a number between 0 and 10,000,000.`);
  return Math.round(n * 100) / 100;
};
const cleanUrl = (u) => {
  u = String(u || "").trim(); if (!u) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
  let x; try { x = new URL(u); } catch { bad("That site link does not look valid."); }
  if (!["http:", "https:"].includes(x.protocol) || x.username || x.password) bad("Use a plain http or https link without a username or password.");
  return x.toString().slice(0, 500);
};

export class Hub extends BaseHub {
  adminHash() { return "3954f4c578cae100a111e4a8e3f3a02ed85d1f71944dacd76fb23b0eea2779e0"; }
  schemaSQL() {
    return `CREATE TABLE IF NOT EXISTS sites(owner TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '', src_status TEXT NOT NULL DEFAULT '', trust TEXT NOT NULL DEFAULT '', mincash TEXT NOT NULL DEFAULT '', egypt_src TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'not_started', balance REAL NOT NULL DEFAULT 0, withdrawn REAL NOT NULL DEFAULT 0, threshold REAL, paypal TEXT NOT NULL DEFAULT 'unknown', egypt TEXT NOT NULL DEFAULT 'unknown', closed INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', custom INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, PRIMARY KEY(owner,id));
CREATE TABLE IF NOT EXISTS settings(owner TEXT PRIMARY KEY, payout_email TEXT NOT NULL DEFAULT '', seeded INTEGER NOT NULL DEFAULT 0)`;
  }
  lim(u) { return LIMITS[u.plan] || LIMITS.free; }
  count(uid) { return this.one("SELECT COUNT(*) n FROM sites WHERE owner=?", uid).n; }
  adminStats() { return { rows: this.one("SELECT COUNT(*) n FROM sites").n, ledgers: this.one("SELECT COUNT(*) n FROM settings WHERE seeded>0").n, started: this.one("SELECT COUNT(*) n FROM sites WHERE state<>'not_started'").n, custom: this.one("SELECT COUNT(*) n FROM sites WHERE custom=1").n }; }
  purgeUsers(ids) { const n = ids.map(() => "?").join(","); this.run(`DELETE FROM sites WHERE owner IN (${n})`, ...ids); this.run(`DELETE FROM settings WHERE owner IN (${n})`, ...ids); }
  usage(u) { return [["Sites tracked", this.count(u.id), this.lim(u).sites]]; }
  exportData(u) { return { settings: this.one("SELECT payout_email FROM settings WHERE owner=?", u.id) || {}, sites: this.q("SELECT * FROM sites WHERE owner=? LIMIT 6000", u.id) }; }
  insertRow(uid, r, custom) {
    const id = r.id;
    this.run("INSERT OR IGNORE INTO sites(owner,id,name,kind,src_status,trust,mincash,egypt_src,source,url,egypt,closed,custom,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      uid, id, r.name, r.kind, r.src_status, r.trust, r.mincash, r.egypt_src, r.source, r.url || "", /^egypt: listed/i.test(r.egypt_src) ? "listed" : "unknown",
      /shut down|closed/i.test(r.src_status) || /^scam$/i.test(r.kind) ? 1 : 0, custom ? 1 : 0, now());
  }
  seed(u) {
    const s = this.one("SELECT seeded FROM settings WHERE owner=?", u.id);
    if (s && s.seeded >= CATVER) return;
    const used = new Set(); let added = 0;
    for (const c of CATALOG) {
      if (this.count(u.id) + added >= this.lim(u).sites) break;
      let id = slug(c[0]), k = 2; while (used.has(id)) id = slug(c[0]) + "-" + k++; used.add(id);
      this.insertRow(u.id, { id, name: c[0], kind: c[1], src_status: c[2], trust: c[3], mincash: c[4], egypt_src: c[5], source: c[6] }, false); added++;
    }
    this.run("INSERT INTO settings(owner,seeded) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET seeded=excluded.seeded", u.id, CATVER);
  }
  uniqueId(uid, name) { let id = slug(name), k = 2; while (this.one("SELECT 1 x FROM sites WHERE owner=? AND id=?", uid, id)) id = slug(name) + "-" + k++; return id; }
  async app(c) {
    const { path, method, body } = c; let m;
    if (path === "/api/plans" && method === "GET") return { plans: [
      { id: "free", name: "Free", price: "$0", features: ["800 sites in your ledger", "Totals and payout-ready alerts", "CSV import and export"] },
      { id: "pro", name: "Pro", price: "$3/mo", features: ["5,000 sites", "Priority support"] }] };
    const u = this.need(c);
    if (path === "/api/data" && method === "GET") {
      this.seed(u);
      const st = this.one("SELECT payout_email FROM settings WHERE owner=?", u.id);
      return { sites: this.q("SELECT id,name,kind,src_status,trust,mincash,egypt_src,source,url,state,balance,withdrawn,threshold,paypal,egypt,closed,note,custom FROM sites WHERE owner=? ORDER BY closed, name COLLATE NOCASE", u.id), payout_email: st ? st.payout_email : "", limit: this.lim(u).sites };
    }
    if (path === "/api/settings" && method === "POST") {
      const e = clean(body.payout_email, 200);
      if (e && !isEmail(e)) bad("That email address does not look valid.");
      this.run("INSERT INTO settings(owner,payout_email,seeded) VALUES(?,?,0) ON CONFLICT(owner) DO UPDATE SET payout_email=excluded.payout_email", u.id, e);
      return { ok: true };
    }
    if (path === "/api/sites" && method === "POST") {
      const name = clean(body.name, 80); if (name.length < 2) bad("Give the site a name.");
      if (this.count(u.id) >= this.lim(u).sites) bad(`Your ${u.plan} plan holds ${this.lim(u).sites} sites. Pro is coming soon.`, 402);
      this.limit("add:" + u.id, 60, 600e3);
      const id = this.uniqueId(u.id, name);
      this.insertRow(u.id, { id, name, kind: clean(body.kind, 40), src_status: "", trust: "", mincash: clean(body.mincash, 80), egypt_src: "", source: "added by you", url: cleanUrl(body.url) }, true);
      return { id };
    }
    if (path === "/api/import" && method === "POST") {
      const list = Array.isArray(body.rows) ? body.rows.slice(0, 1000) : []; if (!list.length) bad("Nothing to import.");
      this.limit("imp:" + u.id, 10, 600e3);
      const have = new Set(this.q("SELECT lower(name) n FROM sites WHERE owner=?", u.id).map((r) => r.n));
      let room = this.lim(u).sites - this.count(u.id), added = 0, skipped = 0;
      for (const r of list) {
        const name = clean(r && r.name, 80);
        if (name.length < 2 || have.has(name.toLowerCase()) || room <= 0) { skipped++; continue; }
        have.add(name.toLowerCase());
        this.insertRow(u.id, { id: this.uniqueId(u.id, name), name, kind: clean(r.type || r.kind, 40), src_status: clean(r.status, 40), trust: clean(r.trustpilot, 40), mincash: clean(r.min_cashout, 80), egypt_src: clean(r.egypt, 40), source: clean(r.source, 60) || "import", url: "" }, false);
        room--; added++;
      }
      this.audit(u.id, "import_sites", `${added} added`);
      return { added, skipped };
    }
    if ((m = path.match(/^\/api\/sites\/([a-z0-9\u0600-\u06ff-]{1,70})$/))) {
      const s = this.one("SELECT * FROM sites WHERE owner=? AND id=?", u.id, m[1]); if (!s) bad("Site not found.", 404);
      if (method === "DELETE") {
        if (!s.custom) bad("Sites from the research list can be marked closed instead of deleted.", 400);
        this.run("DELETE FROM sites WHERE owner=? AND id=?", u.id, s.id); return { ok: true };
      }
      if (method === "POST") {
        const f = {};
        if (body.state !== undefined) { if (!STATES.includes(body.state)) bad("Unknown status."); f.state = body.state; }
        if (body.balance !== undefined) f.balance = money(body.balance, "Balance") ?? 0;
        if (body.withdrawn !== undefined) f.withdrawn = money(body.withdrawn, "Withdrawn") ?? 0;
        if (body.threshold !== undefined) f.threshold = money(body.threshold, "Payout threshold");
        if (body.paypal !== undefined) { if (!TRI.includes(body.paypal)) bad("Unknown PayPal value."); f.paypal = body.paypal; }
        if (body.egypt !== undefined) { if (!EGY.includes(body.egypt)) bad("Unknown Egypt value."); f.egypt = body.egypt; }
        if (body.closed !== undefined) f.closed = body.closed ? 1 : 0;
        if (body.note !== undefined) f.note = clean(body.note, 500);
        if (body.url !== undefined) f.url = cleanUrl(body.url);
        if (s.custom && body.name !== undefined) { const n = clean(body.name, 80); if (n.length < 2) bad("Give the site a name."); f.name = n; }
        const keys = Object.keys(f); if (!keys.length) return { ok: true };
        this.run(`UPDATE sites SET ${keys.map((k) => k + "=?").join(",")},updated=? WHERE owner=? AND id=?`, ...keys.map((k) => f[k]), now(), u.id, s.id);
        return { ok: true };
      }
    }
    return null;
  }
}
export default makeWorker("HUB");
