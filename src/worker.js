import { DurableObject } from "cloudflare:workers";
import { HttpError, bad, json, clean, rid, now, sha256, isEmail } from "./core.js";
import { CATALOG } from "./catalog.js";

// Private, single-owner results dashboard. The owner signs in with a site-specific key (OWNER_HASH secret holds its SHA-256) (read-only view).
// The survey agent pushes a snapshot with a bearer token (PUSH_HASH secret holds its SHA-256).
const CATVER = 4;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "site";
const norm = (s) => String(s || "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "").replace(/[^a-z0-9\u0600-\u06ff]+/g, "");
const num = (v, label, max = 1e7) => {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > max) bad(`${label} must be a number from 0 to ${max}.`);
  return Math.round(n * 100) / 100;
};
const int = (v, label) => Math.round(num(v, label, 1e6));
const bool = (v) => (v === true || v === 1 || v === "yes" || v === "true" ? 1 : 0);
const cleanUrl = (u) => {
  u = String(u || "").trim(); if (!u) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
  try { const x = new URL(u); if (!["http:", "https:"].includes(x.protocol) || x.username || x.password) return ""; return x.toString().slice(0, 300); } catch { return ""; }
};

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.env = env;
    if (ctx.storage.kv.get("schema") !== "d4") {
      for (const t of ["users", "sessions", "audit", "rl", "sites", "settings", "s2", "snaps", "cfg"]) { try { this.sql.exec("DROP TABLE IF EXISTS " + t); } catch { /* none */ } }
      this.sql.exec(`CREATE TABLE IF NOT EXISTS s2(id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '', src_status TEXT NOT NULL DEFAULT '', trust TEXT NOT NULL DEFAULT '', mincash TEXT NOT NULL DEFAULT '', egypt_src TEXT NOT NULL DEFAULT '', caution TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', signed_up INTEGER NOT NULL DEFAULT 0, confirmed INTEGER NOT NULL DEFAULT 0, profile INTEGER NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0, screened INTEGER NOT NULL DEFAULT 0, earned REAL NOT NULL DEFAULT 0, balance REAL NOT NULL DEFAULT 0, withdrawn REAL NOT NULL DEFAULT 0, threshold REAL, payout TEXT NOT NULL DEFAULT '', egypt TEXT NOT NULL DEFAULT 'unknown', closed INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', added INTEGER NOT NULL DEFAULT 0, updated INTEGER)`);
      this.sql.exec("CREATE TABLE IF NOT EXISTS snaps(ts INTEGER PRIMARY KEY, signed_up INTEGER, confirmed INTEGER, finished INTEGER, screened INTEGER, earned REAL, balance REAL, withdrawn REAL)");
      this.sql.exec("CREATE TABLE IF NOT EXISTS sess(h TEXT PRIMARY KEY, exp INTEGER NOT NULL)");
      this.sql.exec("CREATE TABLE IF NOT EXISTS rl(k TEXT PRIMARY KEY, win INTEGER, n INTEGER)");
      this.sql.exec("CREATE TABLE IF NOT EXISTS cfg(k TEXT PRIMARY KEY, v TEXT NOT NULL)");
      ctx.storage.kv.put("schema", "d4");
    }
    this.seed();
    if (env.OWNER_HASH && this.cfg("ownerfp") !== env.OWNER_HASH) { this.run("DELETE FROM sess"); this.setCfg("ownerfp", env.OWNER_HASH); }
  }
  q(sql, ...a) { return [...this.sql.exec(sql, ...a)]; }
  one(sql, ...a) { return this.q(sql, ...a)[0]; }
  run(sql, ...a) { this.sql.exec(sql, ...a); }
  cfg(k) { const r = this.one("SELECT v FROM cfg WHERE k=?", k); return r ? r.v : ""; }
  setCfg(k, v) { this._dash = null; this.run("INSERT INTO cfg(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", k, v); }
  limit(key, max, windowMs) {
    const w = Math.floor(now() / windowMs), r = this.one("SELECT win,n FROM rl WHERE k=?", key);
    if (!r || r.win !== w) { this.run("INSERT OR REPLACE INTO rl(k,win,n) VALUES(?,?,1)", key, w); return; }
    if (r.n >= max) bad("Too many attempts. Please wait a few minutes and try again.", 429);
    this.run("UPDATE rl SET n=n+1 WHERE k=?", key);
  }
  insertSite(id, name, f) {
    this.run("INSERT OR IGNORE INTO s2(id,name,kind,src_status,trust,mincash,egypt_src,caution,source,added,closed) VALUES(?,?,?,?,?,?,?,?,?,?,?)", id, name, f.kind || "", f.src_status || "", f.trust || "", f.mincash || "", f.egypt_src || "", f.caution || "", f.source || "", f.added ? 1 : 0,
      /shut down|closed/i.test(f.src_status || "") || /^scam$/i.test(f.kind || "") ? 1 : 0);
  }
  seed() {
    if (this.cfg("catver") === String(CATVER)) return;
    const used = new Set(this.q("SELECT id FROM s2").map((r) => r.id));
    const have = new Set(this.q("SELECT name FROM s2").map((r) => r.name.toLowerCase()));
    for (const c of CATALOG) {
      if (have.has(c[0].toLowerCase())) continue;
      let id = slug(c[0]), k = 2; while (used.has(id)) id = slug(c[0]) + "-" + k++; used.add(id);
      this.insertSite(id, c[0], { kind: c[1], src_status: c[2], trust: c[3], mincash: c[4], egypt_src: c[5], source: c[6], caution: c[7] });
    }
    this.setCfg("catver", String(CATVER));
  }
  findSite(name, url) {
    const n = norm(name), u = norm(url);
    const all = this.q("SELECT id,name,url FROM s2");
    return all.find((s) => norm(s.name) === n) || (u && all.find((s) => s.url && norm(s.url) === u));
  }
  async owner(req) {
    const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sid=([a-f0-9]{48})/); if (!m) return false;
    const s = this.one("SELECT exp FROM sess WHERE h=?", await sha256(m[1])); return !!(s && s.exp > now());
  }
  async fetch(req) {
    const url = new URL(req.url), path = url.pathname, method = req.method;
    try {
      let body = {};
      if (method !== "GET" && method !== "HEAD") {
        const origin = req.headers.get("origin"); if (origin && new URL(origin).host !== url.host) bad("Cross-site request blocked.", 403);
        const txt = await req.text(); if (txt.length > 900000) bad("Request too large.", 413);
        if (txt) { try { body = JSON.parse(txt); } catch { bad("Invalid request body."); } }
        if (!body || typeof body !== "object" || Array.isArray(body)) bad("Send a JSON object.");
      }
      const ip = req.headers.get("cf-connecting-ip") || "0";
      if (path === "/api/login" && method === "POST") {
        this.limit("login:" + ip, 8, 600e3);
        if (!this.env.OWNER_HASH || (await sha256(String(body.key || ""))) !== this.env.OWNER_HASH) bad("That key is not correct.", 403);
        const sid = rid(24); this.run("DELETE FROM sess WHERE exp<?", now()); this.run("INSERT INTO sess(h,exp) VALUES(?,?)", await sha256(sid), now() + 30 * 864e5);
        return json({ ok: true }, 200, { "set-cookie": `sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000` });
      }
      if (path === "/api/logout" && method === "POST") {
        const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sid=([a-f0-9]{48})/); if (m) this.run("DELETE FROM sess WHERE h=?", await sha256(m[1]));
        return json({ ok: true }, 200, { "set-cookie": "sid=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0" });
      }
      if (path === "/api/me" && method === "GET") return json({ owner: await this.owner(req) });
      if (path === "/api/push" && method === "POST") {
        const auth = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        this.limit("push:" + ip, 120, 600e3);
        if (!this.env.PUSH_HASH || (await sha256(auth)) !== this.env.PUSH_HASH) bad("Invalid or missing push token.", 401);
        return json(this.push(body));
      }
      if (!(await this.owner(req))) bad("Please sign in.", 401);
      if (path === "/api/dashboard" && method === "GET") return json(this.dashboard());
      if (path === "/api/settings" && method === "POST") {
        const e = clean(body.payout_email, 200); if (e && !isEmail(e)) bad("That email address does not look valid.");
        this.setCfg("payout_email", e); return json({ ok: true });
      }
      bad("Not found.", 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(String(e && e.stack || e)); return json({ error: "Something went wrong on our side. Please try again." }, 500);
    }
  }
  push(b) {
    const list = Array.isArray(b.sites) ? b.sites : null; if (!list) bad("Send {sites:[...]}.");
    if (list.length > 600) bad("Too many sites in one push (max 600).");
    if (b.payout_email !== undefined) { const e = clean(b.payout_email, 200); if (e && !isEmail(e)) bad("payout_email is not a valid email."); this.setCfg("payout_email", e); }
    // Replace-all semantics, but read the table once and write only rows that change (keeps DO row reads/writes low).
    const rows = this.q("SELECT id,name,url,signed_up,confirmed,profile,finished,screened,earned,balance,withdrawn,threshold,payout,egypt,note,closed FROM s2");
    const byName = new Map(), byUrl = new Map(), byId = new Map(); const usedIds = new Set();
    for (const r of rows) { byId.set(r.id, r); usedIds.add(r.id); const n = norm(r.name); if (!byName.has(n)) byName.set(n, r); if (r.url) { const u = norm(r.url); if (!byUrl.has(u)) byUrl.set(u, r); } }
    let matched = 0, created = 0; const t = now(); const seen = new Set(); let writes = 0;
    for (const x of list) {
      const name = clean(x && (x.site || x.name), 80); if (name.length < 2) continue;
      const u = norm(x.url);
      let s = byName.get(norm(name)) || (u && byUrl.get(u));
      if (!s) { let id = slug(name), k = 2; while (usedIds.has(id)) id = slug(name) + "-" + k++; usedIds.add(id); this.insertSite(id, name, { source: "added by agent", added: 1 }); s = { id, name, url: "", signed_up: 0, confirmed: 0, profile: 0, finished: 0, screened: 0, earned: 0, balance: 0, withdrawn: 0, threshold: null, payout: "", egypt: "unknown", note: "", closed: 0 }; byName.set(norm(name), s); byId.set(id, s); created++; } else matched++;
      seen.add(s.id);
      const egypt = ["yes", "no", "unknown"].includes(String(x.egypt)) ? String(x.egypt) : "unknown";
      const confirmed = bool(x.email_confirmed);
      const v = { signed_up: bool(x.signed_up) || confirmed ? 1 : 0, confirmed, profile: bool(x.profile_done), finished: int(x.surveys_finished, "surveys_finished"), screened: int(x.screen_outs, "screen_outs"), earned: num(x.earned_usd, "earned_usd"), balance: num(x.balance_usd, "balance_usd"), withdrawn: num(x.withdrawn_usd, "withdrawn_usd"),
        threshold: x.min_cashout_usd === null || x.min_cashout_usd === undefined || x.min_cashout_usd === "" ? null : num(x.min_cashout_usd, "min_cashout_usd"), payout: clean(x.payout, 60), egypt, note: clean(x.note, 400), url: cleanUrl(x.url) };
      const closed = bool(x.closed) ? 1 : s.closed || 0;
      const same = Object.keys(v).every((k) => (s[k] ?? null) === v[k]) && (s.closed || 0) === closed;
      if (same) continue;
      this.run("UPDATE s2 SET signed_up=?,confirmed=?,profile=?,finished=?,screened=?,earned=?,balance=?,withdrawn=?,threshold=?,payout=?,egypt=?,note=?,url=?,closed=?,updated=? WHERE id=?", v.signed_up, v.confirmed, v.profile, v.finished, v.screened, v.earned, v.balance, v.withdrawn, v.threshold, v.payout, v.egypt, v.note, v.url, closed, t, s.id); writes++;
    }
    // Sites the agent did not send are reset to defaults (replace-all), only if they are not already default.
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      if (r.signed_up || r.confirmed || r.profile || r.finished || r.screened || r.earned || r.balance || r.withdrawn || r.threshold !== null || r.payout || r.egypt !== "unknown" || r.note || r.url) {
        this.run("UPDATE s2 SET signed_up=0,confirmed=0,profile=0,finished=0,screened=0,earned=0,balance=0,withdrawn=0,threshold=NULL,payout='',egypt='unknown',note='',url='',updated=NULL WHERE id=?", r.id); writes++;
      }
    }
    const a = this.one("SELECT COALESCE(SUM(signed_up),0) su, COALESCE(SUM(confirmed),0) cf, COALESCE(SUM(finished),0) f, COALESCE(SUM(screened),0) sc, COALESCE(SUM(earned),0) e, COALESCE(SUM(balance),0) b, COALESCE(SUM(withdrawn),0) w FROM s2");
    const ts = Math.max(t, (this.one("SELECT COALESCE(MAX(ts),0) m FROM snaps").m || 0) + 1);
    this.run("INSERT INTO snaps(ts,signed_up,confirmed,finished,screened,earned,balance,withdrawn) VALUES(?,?,?,?,?,?,?,?)", ts, a.su, a.cf, a.f, a.sc, a.e, a.b, a.w);
    if ((Number(this.cfg("pushes")) || 0) % 50 === 0) this.run("DELETE FROM snaps WHERE ts < (SELECT ts FROM snaps ORDER BY ts DESC LIMIT 1 OFFSET 1500)");
    this.setCfg("last_push", String(t)); this.setCfg("pushes", String((Number(this.cfg("pushes")) || 0) + 1));
    return { ok: true, matched, created, totals: { signed_up: a.su, confirmed: a.cf, finished: a.f, screened: a.sc, earned: a.e, balance: a.b, withdrawn: a.w } };
  }
  dashboard() {
    if (this._dash) return this._dash;
    return (this._dash = {
      sites: this.q("SELECT id,name,kind,src_status,trust,mincash,egypt_src,caution,source,url,signed_up,confirmed,profile,finished,screened,earned,balance,withdrawn,threshold,payout,egypt,closed,note,added,updated FROM s2 ORDER BY closed, name COLLATE NOCASE"),
      snaps: this.q("SELECT * FROM snaps ORDER BY ts DESC LIMIT 200").reverse(),
      payout_email: this.cfg("payout_email"), last_push: Number(this.cfg("last_push")) || 0, pushes: Number(this.cfg("pushes")) || 0,
    });
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return env.HUB.get(env.HUB.idFromName("main")).fetch(request);
    return env.ASSETS.fetch(request);
  },
};
