// Vruksha ConPlan portal: every rule about who may see or change what is checked here, on the server.
import { createHash, randomBytes } from "node:crypto";
const sha = s => createHash("sha256").update(s).digest("hex"), tok = () => randomBytes(32).toString("base64url");
const KC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", code4 = () => { let o = ""; while (o.length < 4) { const b = randomBytes(1)[0]; if (b < 248) o += KC[b % 31]; } return o; };
const ist = (off = 0) => new Date(Date.now() + 198e5 + off * 864e5).toISOString(), day = o => ist(o).slice(0, 10), clk = () => ist().slice(11, 16);
const dig = v => String(v ?? "").replace(/\D/g, "").slice(-10), nid = s => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""), fid = p => nid(p.code + p.key);
const OWN = ["7799299297", "8985800582"], ES = ["New", "Called", "Visit fixed", "Quoted", "Won", "Lost"], PAY = ["UPI", "Cash", "Bank", "Cheque"];
const EMPTY = { id: 20, enq: [], pr: [], vis: [], ex: [], task: [], staff: [], att: [], seen: {}, rep: [], log: [], od: [], oreq: null, used: 0 };
class Bad extends Error { constructor(m, s = 400, x = {}) { super(m); this.s = s; this.x = x; } }
const no = (m, s, x) => { throw new Bad(m, s, x); };
const str = (v, n, req) => { const s = String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n); if (req && !s) no("Please fill all the boxes."); return s; };
const date = (v, req) => { const s = String(v ?? ""); if (/^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s))) return s; if (req || s) no("Please check the date."); return ""; };
const num = (v, min = 1) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > 1e9) no("Please check the amount or number."); return n; };
const ph10 = v => { const p = dig(v); if (!/^\d{10}$/.test(p)) no("Please enter a 10 digit mobile number."); return p; };
const one = (v, a) => a.includes(v) ? v : no("Please choose from the list.");

export function makePortal({ store, files, setupHash, setupEnd, otp }) {
  // save with a check that nobody else changed the same record in between
  async function change(key, empty, fn) {
    for (let i = 0; i < 12; i++) {
      const cur = await store.get(key), d = cur ? cur.data : structuredClone(empty), before = JSON.stringify(d);
      const out = await fn(d); if (JSON.stringify(d) === before) return out;
      if (key === "db" && cur) { const b = "bak/" + day(); if (!await store.get(b)) { await store.set(b, JSON.parse(before), { isNew: true }); await store.del("bak/" + day(-31)); } }
      if (await store.set(key, d, cur ? { etag: cur.etag } : { isNew: true })) return out;
      await new Promise(r => setTimeout(r, 20 + Math.random() * 60 * (i + 1)));
    }
    no("Too busy. Please try again.", 503);
  }
  const mine = (d, p) => d.enq.filter(e => e.ph === p && e.st !== "Lost");
  const load = async () => ({ ...structuredClone(EMPTY), ...(await store.get("db"))?.data });
  const db = fn => change("db", EMPTY, fn);
  // counts tries; over the limit means wait
  const count = (who, name, max, ms, add = 1) => change("rl/" + sha(who).slice(0, 32), {}, d => {
    const now = Date.now(); for (const k in d) if (d[k][1] < now) delete d[k];
    const c = d[name] ?? [0, now + ms]; if (c[0] >= max) return false; if (add) { c[0]++; d[name] = c; } return true;
  });
  const limit = async (who, name, max, ms, add) => { if (!await count(who, name, max, ms, add)) no("Too many tries. Please wait some time, or call 77992 99297.", 429); };
  // one time code on WhatsApp. Limits keep the cost small and stop misuse.
  async function sendOtp(p, ip) {
    await limit("otp" + p, "day", 5, 864e5); await limit(ip, "otp", 10, 864e5); await limit("all", "otp", 100, 864e5);
    const r = await otp.send(p); if (r !== "ok") console.error("otp not sent:", r); return r === "ok";
  }
  async function checkOtp(p, code) {
    const k = String(code ?? "").replace(/\D/g, ""); if (k.length !== 6) no("Please enter the 6 digit OTP."); await limit("otp" + p, "wrong", 10, 864e5, 0);
    const v = await otp.verify(p, k); if (v === null) no("Could not check the OTP. Please try again.", 502); if (!v) { await count("otp" + p, "wrong", 10, 864e5); no("Wrong OTP, or its time is over."); }
  }
  const ck = (n, v, age) => `${n}=${v}; Path=/api/portal; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
  async function session(s, dev) {
    const t = tok(), life = s.r === "cust" ? 432e5 : 2592e6; await store.set("s/" + sha(t), { ...s, exp: Date.now() + life }, {});
    return [ck("vs", t, life / 1e3), ...(dev ? [ck("vd", dev, 34e6)] : [])];
  }
  async function who(c, d) {
    if (!c.vs) return null; const k = "s/" + sha(c.vs), s = (await store.get(k))?.data; if (!s) return null;
    const dv = c.vd ? sha(c.vd) : "", st = s.r === "emp" && d.staff.find(x => x.id === s.id);
    const ok = s.exp > Date.now() && (s.r === "cust" ? (s.ph ? mine(d, s.ph).length || d.pr.some(p => p.ph === s.ph) : d.pr.some(p => s.ids.includes(p.id))) : s.r === "owner" ? d.od.some(x => x.h === dv) : st && st.on && st.h && st.h === dv);
    if (!ok) { await store.del(k); return null; }
    if (s.ph) { const L = d.pr.filter(p => p.ph === s.ph); return { ...s, k, dv, ids: L.map(p => p.id), last: s.ph.slice(-2), code: L[0]?.code ?? "", lead: L.length ? 0 : 1 }; }
    return { ...s, k, n: s.r === "emp" ? st.name : s.n, dv, last: s.r === "cust" ? d.pr.find(p => s.ids.includes(p.id)).ph.slice(-2) : "" };
  }
  // each login gets only its own part of the data
  function view(d, m) {
    const B = { enq: [], pr: [], vis: [], ex: [], task: [], staff: [], att: [], seen: {}, rep: [], log: [] }, f = p => p.files.map(({ id, n, d, ok }) => ({ id, n, d, ok }));
    if (m.r === "owner") return { ...B, enq: d.enq, pr: d.pr.map(p => ({ ...p, files: f(p) })), vis: d.vis, ex: d.ex, task: d.task, att: d.att, seen: d.seen, rep: d.rep, log: d.log,
      staff: d.staff.map(s => ({ id: s.id, name: s.name, role: s.role, em: s.em, on: s.on, dev: s.req ? 2 : s.h ? 1 : 0, mk: s.req?.mk, at: s.req?.at })),
      od: d.od.map(x => ({ id: x.id, n: x.n, d: x.d, me: x.h === m.dv })), oreq: d.oreq && { mk: d.oreq.mk, at: d.oreq.at } };
    if (m.r === "emp") return { ...B, enq: d.enq, vis: d.vis.filter(v => v.d === day()), task: d.task.filter(t => t.who === m.n), att: d.att.filter(a => a.who === m.n), rep: d.rep.filter(r => r.who === m.n),
      pr: d.pr.filter(p => p.who === m.n).map(p => ({ id: p.id, code: p.code, name: p.name, ph: p.ph, svc: p.svc, place: p.place, auth: p.auth, stage: p.stage, docs: p.docs, due: p.due, no: p.no, exp: p.exp, who: p.who, files: f(p), pay: [], msg: [], fee: 0 })) };
    if (m.lead) return { ...B, enq: mine(d, m.ph).map(e => ({ id: e.id, svc: e.svc, st: e.st, at: e.at ?? "" })) };
    return { ...B, pr: d.pr.filter(p => m.ids.includes(p.id)).map(p => m.full ? { id: p.id, code: p.code, key: p.key, name: p.name, svc: p.svc, stage: p.stage, docs: p.docs, fee: p.fee, pay: p.pay, no: p.no, exp: p.exp, msg: p.msg, files: f(p).filter(x => x.ok) }
      : { id: p.id, code: p.code, svc: p.svc, stage: p.stage, docs: p.docs, files: [], pay: [], msg: [], fee: 0 }) };
  }
  const pub = m => ({ r: m.r, n: m.r === "cust" ? (m.full ? m.n : m.lead ? m.n ?? "" : m.code) : m.n, by: m.by, full: m.full, ...(otp && m.r === "cust" && !m.full && !m.lead ? { otp: 1, last: m.last } : {}), ...(m.lead ? { lead: 1, ph: m.ph } : {}) });
  const log = (d, w, x) => { d.log.unshift({ w, d: x, t: day() + " " + clk() }); d.log.length = Math.min(d.log.length, 60); };
  const addEnq = (d, e) => { if (!d.enq.some(x => x.ph === e.ph && !["Won", "Lost"].includes(x.st))) d.enq.unshift({ id: ++d.id, st: "New", fu: day(), at: day(), note: "", ...e }); };

  const open = { // before login
    async setup(o, c, ip) {
      await limit(ip, "setup", 10, 36e5); if (sha(String(o.key ?? "")) !== setupHash || Date.now() > setupEnd) no("This setup link is not correct or has ended.", 403);
      const t = c.vd || tok(), h = sha(t);
      await db(d => { if (d.od.some(x => x.h === h)) return; if (d.used >= 3) no("This setup link is already used.", 403); d.used++; d.od.push({ id: ++d.id, h, n: str(o.name, 40) || "Phone", d: day() }); log(d, "Ajay", "Owner phone set up"); });
      return { ck: await session({ r: "owner", n: "Ajay" }, t) };
    },
    async login(o, c, ip) {
      await limit(ip, "login", 40, 36e5); const p = ph10(o.v), t = c.vd || tok(), h = sha(t); let out;
      // a new phone gets an OTP; if it cannot be sent, the owner allows the phone as before
      if (otp && !o.noOtp) { const d = await load(), s = o.role === "owner" ? OWN.includes(p) && { h: d.od.find(x => x.h === h)?.h } : d.staff.find(x => x.em === p && x.on); if (!s) no("This number is not allowed to log in.", 403); if (s.h !== h && await sendOtp(p, ip)) return { ck: [ck("vd", t, 34e6)], body: { otp: 1 } }; }
      await db(d => {
        out = null; const ask = x => x?.h === h ? x : { h, mk: code4(), at: clk(), n: str(o.name, 40) };
        if (o.role === "owner") { if (!OWN.includes(p)) no("This number is not allowed to log in.", 403); if (d.od.some(x => x.h === h)) { log(d, "Ajay", "Owner"); out = { s: { r: "owner", n: "Ajay" } }; } else { d.oreq = ask(d.oreq); out = { mk: d.oreq.mk }; } return; }
        const s = d.staff.find(x => x.em === p && x.on); if (!s) no("This number is not allowed to log in.", 403);
        if (s.h === h) { log(d, s.name, "Employee"); out = { s: { r: "emp", id: s.id } }; } else { s.req = ask(s.req); out = { mk: s.req.mk }; }
      });
      return out.s ? { ck: await session(out.s, t) } : { ck: [ck("vd", t, 34e6)], body: { wait: out.mk } };
    },
    async otp(o, c, ip) {
      await limit(ip, "login", 40, 36e5); if (!otp || !c.vd) no("Please log in again."); const p = ph10(o.v), h = sha(c.vd), d = await load();
      const ok = x => o.role === "owner" ? OWN.includes(p) : x.staff.some(s => s.em === p && s.on); if (!ok(d)) no("This number is not allowed to log in.", 403); await checkOtp(p, o.code); let s;
      await db(x => {
        if (!ok(x)) no("This number is not allowed to log in.", 403);
        if (o.role === "owner") { if (!x.od.some(y => y.h === h)) x.od.push({ id: ++x.id, h, n: str(o.name, 40) || "Phone", d: day() }); x.oreq = null; log(x, "Ajay", "Owner, new phone with OTP"); s = { r: "owner", n: "Ajay" }; }
        else { const e = x.staff.find(y => y.em === p && y.on); e.h = h; delete e.req; log(x, e.name, "Employee, new phone with OTP"); s = { r: "emp", id: e.id }; }
      }); return { ck: await session(s, c.vd) };
    },
    async cust(o, c, ip) {
      await limit(ip, "look", 40, 36e5); await limit(ip, "wrong", 10, 9e5, 0); const v = str(o.v, 40), d = await load(); let L, by = "ph";
      if (/[a-z]/i.test(v)) {
        by = "id"; const k = nid(v), near = d.pr.find(p => k.startsWith(nid(p.code))); if (near) await limit("file" + near.id, "wrong", 15, 864e5, 0);
        L = d.pr.filter(p => fid(p) === k);
        if (!L.length) { await count(ip, "wrong", 10, 9e5); if (near && k.length > nid(near.code).length) await count("file" + near.id, "wrong", 15, 864e5); no(near && k === nid(near.code) ? "Please enter the full file ID, with the last 4 letters." : "This file ID is not found. Try your mobile number."); }
      } else { if (dig(v).length < 10) no("Please enter a 10 digit mobile number or your file ID."); const p = dig(v); L = d.pr.filter(x => x.ph === p); if (!L.length) return mine(d, p).length ? { ck: await session({ r: "cust", by: "ph", ph: p, ids: [] }) } : { body: { fresh: 1 } }; }
      const p = L[0]; await db(x => { x.seen[p.ph] = { n: p.name, pl: p.place, d: day() }; });
      return { ck: await session({ r: "cust", code: p.code, by, ids: L.map(x => x.id) }) };
    },
    async join(o, c, ip) {
      const p = ph10(o.ph), n = str(o.n, 60, 1), pl = str(o.pl, 90, 1), svc = str(o.svc, 60, 1); if (!o.ok) no("Please tick the box so that we can save and call you.");
      await limit(ip, "join", 8, 864e5); await limit("all", "join", 150, 864e5);
      await db(d => { if (!d.seen[p] && !d.pr.some(x => x.ph === p)) d.seen[p] = { n, pl, d: day() }; addEnq(d, { name: n, ph: p, svc, place: pl, src: "Customer login" }); }); return { ck: await session({ r: "cust", by: "ph", ph: p, n, ids: [] }) };
    },
    async web(o, c, ip) {
      const p = ph10(o.ph), n = str(o.n, 60, 1); await limit(ip, "join", 8, 864e5); await limit("all", "join", 150, 864e5);
      await db(d => addEnq(d, { name: n, ph: p, svc: str(o.svc, 60), place: str(o.pl, 90), note: str(o.note, 500), src: "Website" })); return { body: { ok: 1 } };
    }
  };
  const P = (d, m, i) => { const p = d.pr.find(x => x.id == i); if (!p || (m.r === "emp" && p.who !== m.n) || (m.r === "cust" && !(m.full && m.ids.includes(p.id)))) no("Not found.", 404); return p; };
  const at = (a, i) => a.find(x => x.id == i) || no("Not found.", 404), names = d => [...d.staff.filter(s => s.on).map(s => s.name), "Owner"];
  const staff = { // owner and employees
    E: (d, m, o) => { const e = at(d.enq, o.id); e.st = one(o.st, ES); e.fu = date(o.fu); e.note = str(o.note, 1000); delete e.mn; },
    NE: (d, m, o) => { d.enq.unshift({ id: ++d.id, st: "New", at: day(), name: str(o.name, 60, 1), ph: ph10(o.ph), svc: str(o.svc, 60, 1), place: str(o.place, 90, 1), src: str(o.src, 30), fu: date(o.fu), note: str(o.note, 1000) }); },
    stage: (d, m, o) => { const p = P(d, m, o.id); if (o.up) { if (p.stage === 2 && p.docs.includes(0)) no("Documents are still missing. Tick them first."); if (p.stage < 7) p.stage++; } else if (p.stage) p.stage--; },
    doc: (d, m, o) => { const p = P(d, m, o.id); const k = Number(o.k); if (!Number.isInteger(k) || k < 0 || k > 6) no("Not found."); p.docs[k] = o.v ? 1 : 0; },
    done: (d, m, o) => { const t = at(d.task, o.id); if (t.who !== m.n) no("Not found.", 404); if (!t.ok) t.ok = 1; },
    ain: (d, m) => { if (!d.att.some(a => a.who === m.n && a.d === day())) d.att.unshift({ who: m.n, d: day(), a: clk(), z: "" }); d.att.length = Math.min(d.att.length, 3000); },
    aout: (d, m) => { const a = d.att.find(x => x.who === m.n && x.d === day()); if (a && !a.z) a.z = clk(); },
    NR: (d, m, o) => { const p = P(d, m, o.p); d.rep.unshift({ id: ++d.id, who: m.n, p: p.id, d: day(), t: str(o.t, 1500, 1), n: num(o.n, 0) }); }
  };
  const owner = { // owner only
    NX: (d, m, o) => { d.ex.unshift({ id: ++d.id, w: str(o.w, 100, 1), amt: num(o.amt), d: date(o.d, 1) }); },
    NV: (d, m, o) => { if (!/^\d\d:\d\d$/.test(o.t)) no("Please check the time."); d.vis.push({ id: ++d.id, name: str(o.name, 60, 1), place: str(o.place, 90, 1), d: date(o.d, 1), t: o.t, why: str(o.why, 100) }); },
    NT: (d, m, o) => { d.task.unshift({ id: ++d.id, ok: 0, t: str(o.t, 200, 1), who: one(o.who, names(d)), d: date(o.d, 1) }); },
    NS: (d, m, o) => { const name = str(o.name, 40, 1), em = ph10(o.em); if (OWN.includes(em)) no("This is the owner number."); if (name.toLowerCase() === "owner" || d.staff.some(s => s.em === em || s.name.toLowerCase() === name.toLowerCase())) no("This name or number is already added."); d.staff.push({ id: ++d.id, on: 1, name, em, role: str(o.role, 60, 1) }); },
    NP: (d, m, o) => { const e = o.enq && d.enq.find(x => x.id == o.enq); if (e) e.st = "Won"; const y = day().slice(2, 4), n = 1 + Math.max(d["n" + y] ?? 0, 0); d["n" + y] = n;
      d.pr.unshift({ id: ++d.id, code: `VC-${y}-${String(n).padStart(3, "0")}`, key: code4(), name: str(o.name, 60, 1), ph: ph10(o.ph), svc: str(o.svc, 60, 1), place: str(o.place, 90, 1), auth: str(o.auth, 60), fee: num(o.fee, 0), due: date(o.due), stage: 0, docs: [0, 0, 0, 0, 0, 0, 0], pay: [], no: "", exp: "", who: "Owner", files: [], msg: [] }); },
    NM: (d, m, o) => { const p = P(d, m, o.p), a = num(o.amt), b = p.fee - p.pay.reduce((x, y) => x + y.amt, 0); if (a > b) no("This is more than the balance of ₹" + b.toLocaleString("en-IN") + "."); p.rn = (p.rn ?? 0) + 1; p.pay.push({ id: ++d.id, r: p.rn, amt: a, d: date(o.d, 1), m: one(o.m, PAY) }); },
    EW: (d, m, o) => { const p = P(d, m, o.id); p.who = o.who === p.who ? p.who : one(o.who, names(d)); p.due = date(o.due); p.no = str(o.no, 60); p.exp = date(o.exp); const f = num(o.fee, 0); if (f < p.pay.reduce((x, y) => x + y.amt, 0)) no("The fee cannot be less than the money already received."); p.fee = f; p.name = str(o.name, 60, 1); p.ph = ph10(o.ph); },
    NO: (d, m, o) => { P(d, m, o.id).msg.push({ by: "o", t: str(o.t, 1500, 1), d: day() }); },
    tok: (d, m, o) => { at(d.task, o.id).ok = o.ok ? 2 : 0; }, fok: (d, m, o) => { at(P(d, m, o.id).files, o.f).ok = o.ok ? 1 : 0; },
    sw: (d, m, o) => { const s = at(d.staff, o.id); s.on = s.on ? 0 : 1; delete s.h; delete s.req; },
    al: (d, m, o) => { if (o.id === "owner") { if (d.oreq?.mk !== o.mk) no("The phone mark changed. Please check again."); d.od.push({ id: ++d.id, h: d.oreq.h, n: d.oreq.n || "Phone", d: day() }); d.oreq = null; return; } const s = at(d.staff, o.id); if (!s.req || s.req.mk !== o.mk) no("The phone mark changed. Please check again."); s.h = s.req.h; delete s.req; },
    nl: (d, m, o) => { if (o.id === "owner") d.oreq = null; else delete at(d.staff, o.id).req; },
    od: (d, m, o) => { const x = at(d.od, o.id); if (x.h === m.dv) no("You are using this phone now."); d.od = d.od.filter(y => y !== x); },
    del: async (d, m, o) => { const drop = a => { const i = a.indexOf(at(a, o.id)); return a.splice(i, 1)[0]; };
      if (["enq", "vis", "ex", "task", "rep"].includes(o.k)) drop(d[o.k]); else if (o.k === "pay") { const p = P(d, m, o.p); drop(p.pay); } else if (o.k === "pr") return drop(d.pr).files; else if (o.k === "file") return [drop(P(d, m, o.p).files)];
      else if (o.k === "cus") { const p = dig(o.id); if (d.pr.some(x => x.ph === p)) no("This customer has a project. Delete the project first."); delete d.seen[p]; d.enq = d.enq.filter(e => e.ph !== p); } else no("Not found."); }
  };
  const KIND = b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 ? "application/pdf" : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? "image/png" : null;
  const res = (b, s = 200, cks = []) => { const h = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); cks.forEach(c => h.append("Set-Cookie", c)); return new Response(JSON.stringify(b), { status: s, headers: h }); };

  return async function handle(req, ip) {
    try {
      const url = new URL(req.url), c = Object.fromEntries((req.headers.get("cookie") ?? "").split(/; */).map(x => x.split("=")).filter(x => x.length === 2));
      if (req.method === "GET" && url.searchParams.has("status")) return res({ otp: !!otp });
      if (req.method === "GET") { // open a drawing
        const d = await load(), m = await who(c, d); if (!m) no("Please log in again.", 401);
        const p = P(d, m, url.searchParams.get("p")), f = at(p.files, url.searchParams.get("f")); if (m.r === "cust" && !f.ok) no("Not found.", 404);
        const b = await files.get(f.k); if (!b) no("Not found.", 404);
        return new Response(b, { headers: { "Content-Type": f.t, "Content-Disposition": `inline; filename="${p.code}-${f.id}.${{ "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" }[f.t]}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
      }
      if (req.method !== "POST") no("Not allowed.", 405);
      const sf = req.headers.get("sec-fetch-site"), og = req.headers.get("origin"); if (sf ? sf !== "same-origin" : !og || new URL(og).host !== url.host) no("Not allowed.", 403);
      if (url.searchParams.has("up")) { // add a drawing
        const d = await load(), m = await who(c, d); if (!m) no("Please log in again.", 401); if (m.r === "cust") no("Not allowed.", 403); P(d, m, url.searchParams.get("up"));
        if (Number(req.headers.get("content-length")) > 42e5) no("This file is too big. Please keep it under 4 MB."); const b = new Uint8Array(await req.arrayBuffer()); if (b.length > 42e5) no("This file is too big. Please keep it under 4 MB.");
        const t = KIND(b); if (!t) no("Only PDF, JPG or PNG files."); const k = "f/" + tok(), n = str(url.searchParams.get("n"), 80, 1); await files.set(k, b);
        await db(x => { P(x, m, url.searchParams.get("up")).files.push({ id: ++x.id, n, d: day(), ok: 0, k, t }); });
        const e = await load(); return res({ me: pub(m), D: view(e, m), T: day() });
      }
      if (!/^application\/json/.test(req.headers.get("content-type") ?? "")) no("Not allowed.", 415);
      const txt = await req.text(); if (txt.length > 2e4) no("Too long.", 413); let o; try { o = JSON.parse(txt); } catch { no("Not allowed."); } if (!o || typeof o !== "object") no("Not allowed."); const op = String(o.op);
      if (Object.hasOwn(open, op)) {
        const r = await open[op](o, c, ip); if (r.body) return res(r.body, 200, r.ck);
        const nc = { ...c }; r.ck.forEach(x => { const [k, v] = x.split(";")[0].split("="); nc[k] = v; }); const d = await load(), m = await who(nc, d); if (!m) no("Please log in again.", 401); return res({ me: pub(m), D: view(d, m), T: day() }, 200, r.ck);
      }
      let d = await load(), m = await who(c, d); if (op === "out") { if (m) await store.del(m.k); return res({ ok: 1 }, 200, [ck("vs", "", 0)]); }
      if (!m) no("Please log in again.", 401);
      if (op === "me") return res({ me: pub(m), D: view(d, m), T: day() });
      if (m.r === "cust") {
        if (op === "unlock" && !m.full) {
          const w = "file" + m.ids[0]; await limit(w, "wrong", 15, 864e5, 0); await limit(ip, "wrong", 10, 9e5, 0); const mine = d.pr.filter(p => m.ids.includes(p.id));
          const hit = m.by === "ph" ? mine.find(p => fid(p) === nid(o.k)) : mine.find(p => p.ph === dig(o.k));
          if (!hit) { await count(w, "wrong", 15, 864e5); await count(ip, "wrong", 10, 9e5); no("nomatch"); }
          const s = { r: "cust", n: hit.name, code: hit.code, by: m.by, full: 1, ids: d.pr.filter(p => p.ph === hit.ph).map(p => p.id), exp: m.exp }; await store.set(m.k, s, {}); m = { ...m, ...s };
        } else if (op === "wsend" && otp && !m.full && !m.lead) { if (!await sendOtp(d.pr.find(p => m.ids.includes(p.id)).ph, ip)) no("nosend", 502); }
        else if (op === "wver" && otp && !m.full && !m.lead) {
          const hit = d.pr.find(p => m.ids.includes(p.id)); await checkOtp(hit.ph, o.k);
          const s = { r: "cust", n: hit.name, code: hit.code, by: m.by, full: 1, ids: d.pr.filter(p => p.ph === hit.ph).map(p => p.id), exp: m.exp }; await store.set(m.k, s, {}); m = { ...m, ...s };
        } else if (op === "msg") { await limit("msg" + m.ids[0], "msg", 20, 864e5); await db(x => { P(x, m, o.id).msg.push({ by: "c", t: str(o.t, 1500, 1), d: day() }); }); }
        else if (op === "ask" && m.lead) { await limit(ip, "ask", 15, 864e5); await limit("ask" + m.ph, "ask", 6, 864e5); const t = str(o.t, 1000, 1); await db(x => { const e = mine(x, m.ph)[0] || no("Not found.", 404); (e.msg ??= []).push({ t, d: day() }); e.mn = 1; }); }
        else if (op === "more" && m.lead) { await limit(ip, "ask", 15, 864e5); await limit("ask" + m.ph, "more", 3, 864e5); const svc = str(o.svc, 60, 1); await db(x => { const L = mine(x, m.ph), e = L[0] || no("Not found.", 404); if (L.some(y => y.svc === svc && y.st === "New")) no("You already asked for this. We will call you."); x.enq.unshift({ id: ++x.id, st: "New", fu: day(), at: day(), note: "", name: e.name, ph: m.ph, svc, place: e.place, src: "Customer login" }); }); }
        else no("Not allowed.", 403);
      } else {
        const f = Object.hasOwn(staff, op) ? staff[op] : m.r === "owner" && Object.hasOwn(owner, op) ? owner[op] : no("Not allowed.", 403);
        const gone = await db(x => f(x, m, o)); if (Array.isArray(gone)) for (const g of gone) await files.del(g.k);
      }
      d = await load(); return res({ me: pub(m), D: view(d, m), T: day() });
    } catch (e) { if (e instanceof Bad) return res({ err: e.message }, e.s); console.error("portal error", e?.message); return res({ err: "Something went wrong. Please try again." }, 500); }
  };
}
