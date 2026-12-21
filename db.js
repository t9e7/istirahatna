// الاتصال بقاعدة البيانات وجلسة الاستراحة. الحماية الفعلية في قواعد Firestore (firestore.rules) وليست هنا.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import { getFirestore, doc, collection, query, orderBy, limit, onSnapshot, runTransaction, writeBatch, setDoc, updateDoc, deleteDoc, increment } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

// هذي القيم عنوان المشروع وليست سرية
const app = initializeApp({
  apiKey: "AIzaSyA0X0t8ZOwltNxOORD4c1zo1drupYbmVRc",
  authDomain: "istirahatna-742f0.firebaseapp.com",
  projectId: "istirahatna-742f0",
  appId: "1:480607144256:web:850d9d72f46d434ff612a5"
});
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
const fs = getFirestore(app);

const KEY = "istiraha-group";
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
export let gid = "", uid = "", mid = "", role = "", groupName = "";
export const isAdmin = () => role === "admin";
export const saved = () => ls.get(KEY) || "";

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => ABC[b & 31]).join("");
export const nid = () => rnd(16);
export const cleanCode = s => String(s || "").replace(/^.*#j=/, "").toUpperCase().replace(/[^A-Z2-9]/g, "");
const ref = p => doc(fs, "groups", gid, ...p.split("/"));
const once = r => runTransaction(fs, t => t.get(r), { maxAttempts: 2 });

export const dayKey = d => { const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
export const monthKey = d => dayKey(d).slice(0, 7);

// ---------- الجلسة ----------
export async function boot() {
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
  uid = auth.currentUser.uid;
}
export async function open(id, onLost) {
  gid = id;
  const d = await once(ref("devices/" + uid));
  if (!d.exists()) { forget(); return false; }
  role = d.data().role; mid = d.data().mid;
  const g = await once(doc(fs, "groups", gid));
  groupName = g.data().name; ls.set(KEY, gid);
  onSnapshot(ref("devices/" + uid), s => { if (!s.exists() && !s.metadata.fromCache) { forget(); onLost(); } }, () => { forget(); onLost(); });
  return true;
}
export function forget() { ls.del(KEY); gid = role = mid = groupName = ""; }
export async function join(raw) {
  const code = cleanCode(raw);
  if (code.length !== 10 && code.length !== 16) throw new Error("الكود ناقص أو فيه حرف غلط");
  const c = await once(doc(fs, "codes", code));
  if (!c.exists()) throw new Error("الكود غلط أو تغيّر. اطلب كود جديد من المشرف");
  const { gid: g, role: r } = c.data(), dev = doc(fs, "groups", g, "devices", uid), old = await once(dev);
  if (!old.exists() || (r === "admin" && old.data().role !== "admin")) await setDoc(dev, { code, role: r, mid: old.exists() ? old.data().mid : "", at: Date.now() });
  return g;
}
export async function lookup(code) { const c = await once(doc(fs, "codes", code)); return c.exists() ? c.data().gid : ""; }
export const keep = id => ls.set(KEY, id);
export async function create(name) {
  const g = rnd(20), member = rnd(10), admin = rnd(16), at = Date.now(), b = writeBatch(fs), G = (...p) => doc(fs, "groups", g, ...p);
  b.set(doc(fs, "groups", g), { name, owner: uid, at });
  b.set(G("devices", uid), { code: admin, role: "admin", mid: "", at });
  b.set(G("private", "codes"), { member, admin });
  b.set(doc(fs, "codes", member), { gid: g, role: "member" });
  b.set(doc(fs, "codes", admin), { gid: g, role: "admin" });
  await b.commit();
  return { gid: g, member, admin };
}
export async function leaveDevice() { await deleteDoc(ref("devices/" + uid)); forget(); }
export async function setMe(id) { mid = id; await updateDoc(ref("devices/" + uid), { mid: id }); }

// ---------- أدوات المشرف ----------
export const codes = async () => (await once(ref("private/codes"))).data();
export async function newCode(kick) {
  const old = await codes(), member = rnd(10), b = writeBatch(fs);
  if (kick) b.delete(ref("devices/" + kick));
  b.delete(doc(fs, "codes", old.member));
  b.set(doc(fs, "codes", member), { gid, role: "member" });
  b.set(ref("private/codes"), { member, admin: old.admin });
  await b.commit(); return member;
}

// ---------- قراءة وكتابة ----------
export function listen(col, cb, bad, { by, max } = {}) {
  const c = collection(fs, "groups", gid, col), q = by ? query(c, orderBy(by, "desc"), limit(max)) : max ? query(c, limit(max)) : c;
  return onSnapshot(q, s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), bad);
}
export const listenDoc = (p, cb, bad) => onSnapshot(ref(p), s => cb(s.exists() ? s.data() : null), bad);
export const read = async p => { const s = await once(ref(p)); return s.exists() ? s.data() : null; };
export const put = (p, d) => setDoc(ref(p), d);
export const change = (p, d) => updateDoc(ref(p), d);
export const del = p => deleteDoc(ref(p));

// الملخصات: مستند للكل ومستند لكل شهر، بدل قراءة السجل كامل كل مرة
function stat(b, at, d) { for (const p of ["all", monthKey(at)]) b.set(ref("stats/" + p), d, { merge: true }); }
const each = (ids, n) => Object.fromEntries(ids.map(i => [i, increment(n)]));
const kittyStat = (k, s) => k.kind === "in" ? { in: increment(s * k.amount), p: { [k.who]: increment(s * k.amount) } } : { out: increment(s * k.amount) };
const gameStat = (g, s) => ({ w: each(g.win === "a" ? g.ta : g.tb, s), g: each([...g.ta, ...g.tb], s) });
export function arrive(m) {
  const at = Date.now(), day = dayKey(at), b = writeBatch(fs);
  b.set(ref("members/" + m.id), { name: m.name, here: true, since: at, lastDay: day });
  if (m.lastDay !== day) { b.set(ref("visits/" + m.id + "_" + day), { member: m.id, day, at }); stat(b, at, { v: { [m.id]: increment(1) } }); }
  return b.commit();
}
export const depart = m => put("members/" + m.id, { name: m.name, here: false, since: 0, lastDay: m.lastDay || "" });
export function addKitty(k) { const b = writeBatch(fs), d = { kind: k.kind, who: k.who || "", note: k.note || "", amount: k.amount, at: Date.now(), uid }; b.set(ref("kitty/" + nid()), d); stat(b, d.at, kittyStat(d, 1)); return b.commit(); }
export function delKitty(k) { const b = writeBatch(fs); b.delete(ref("kitty/" + k.id)); stat(b, k.at, kittyStat(k, -1)); return b.commit(); }
export function addGame(g) { const b = writeBatch(fs), d = { ...g, at: Date.now(), uid }; b.set(ref("games/" + nid()), d); if (d.ta.length || d.tb.length) stat(b, d.at, gameStat(d, 1)); b.set(ref("baloot/current"), { a: 0, b: 0, undo: [], ta: g.ta, tb: g.tb }); return b.commit(); }
export function delGame(g) { const b = writeBatch(fs); b.delete(ref("games/" + g.id)); if (g.ta.length || g.tb.length) stat(b, g.at, gameStat(g, -1)); return b.commit(); }
