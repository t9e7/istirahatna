// الإشعارات: تفعيل واختيارات، وإبلاغ سيرفر الإشعارات بالوصول والطلوع وخبر الأكل
import { getApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import * as db from "./db.js?v=10";
const API = "https://push.istirahatna.workers.dev";
const $ = id => document.getElementById(id), H = 3600e3, ASK = 6 * H, GONE = 8 * H;
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const can = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const app = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const KINDS = [["a", "أحد وصل الاستراحة"], ["m", "نزل خبر غداء أو عشاء"], ["r", "باقي 10 دقايق ويتقفل، وأنا ما جاوبت"], ["s", "تذكيري لو نسيت أسجل طلوعي"], ["l", "أحد طلع من الاستراحة"]];
let prefs = ls.get("ist-prefs") ?? "amrs", on = false, busy = false, msg = "", ready = false;

const token = () => getAuth(getApp()).currentUser.getIdToken();
async function post(path, body) {
  const r = await fetch(API + path, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: await token(), gid: db.gid, ...body }) });
  if (!r.ok) throw new Error("server " + r.status);
}
const ev = (t, o) => post("/ev", { t, ...o }).catch(() => {});
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const flat = s => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; };

// ---------- التفعيل ----------
async function subscribe() {
  const reg = await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
  return await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(await fetch(API + "/key").then(r => r.text())) });
}
async function send(s, hello) { await post("/sub", { sub: flat(s), prefs, hello }); ls.set("ist-sent", JSON.stringify([db.gid, db.mid, prefs, s.endpoint, Date.now()])); }
async function enable() {
  if (busy) return; busy = true; msg = "";
  try {
    const p = await Notification.requestPermission();
    if (p !== "granted") msg = p === "denied" ? "جوالك رافض الإشعارات لهذا الموقع. فعّلها من إعدادات الجوال وجرب مرة ثانية" : "لازم تضغط سماح عشان توصلك";
    else { msg = "لحظة…"; draw(); await send(await subscribe(), true); on = true; ls.set("ist-push", "1"); msg = "تمام، بيوصلك إشعار تجربة الحين"; }
  } catch (e) { msg = "ما اشتغلت، تأكد من النت وجرب مرة ثانية"; console.log(e); }
  busy = false; draw();
}
async function disable() {
  busy = true; ls.set("ist-push", "0"); on = false;
  try { await post("/unsub", {}); const r = await navigator.serviceWorker.getRegistration(); await (await r?.pushManager.getSubscription())?.unsubscribe(); msg = "انقفلت الإشعارات على هذا الجهاز"; } catch { msg = "ما انحفظ، جرب مرة ثانية"; }
  busy = false; draw();
}
async function refresh() {   // يتأكد إن السيرفر عنده آخر معلومات هذا الجهاز
  if (!can || Notification.permission !== "granted" || ls.get("ist-push") !== "1") return;
  on = true;
  try { const s = await subscribe(), o = JSON.parse(ls.get("ist-sent") || "[]"); if (o[0] !== db.gid || o[1] !== db.mid || o[2] !== prefs || o[3] !== s.endpoint || Date.now() - o[4] > 20 * H) await send(s); } catch (e) { console.log(e); }
}

// ---------- البطاقة ----------
const css = document.createElement("style");
css.textContent = `
#pCard label.k{display:flex;align-items:center;gap:10px;min-height:48px;border-bottom:1px solid var(--line)}
#pCard label.k:last-of-type{border-bottom:0}
#pCard label.k input{width:24px;min-height:24px;flex:none;margin:0}
#pCard ol{margin:8px 0;padding-inline-start:22px}
#sPop{position:fixed;inset:0;background:#000a;display:grid;place-items:center;z-index:7;padding:16px}
#sPop>div{background:var(--card);border-radius:22px;padding:22px;max-width:380px;width:100%;text-align:center}
#sPop .row{margin-top:12px}#sPop button{flex:1;min-height:54px}`;
document.head.append(css);
const card = document.createElement("div"); card.className = "card"; card.id = "pCard"; $("meCard").after(card);
function draw() {
  const wasOpen = $("pSet")?.open;
  if (on) card.innerHTML = `<details id="pSet" ${wasOpen ? "open" : ""}><summary>الإشعارات شغّالة، اختر وش يوصلك</summary>${KINDS.map(([k, t]) => `<label class="k"><input type="checkbox" data-k="${k}" ${prefs.includes(k) ? "checked" : ""}>${t}</label>`).join("")}<button class="x" type="button" data-a="off">اقفل كل الإشعارات</button></details><div class="muted" role="status">${msg}</div>`;
  else if (can) card.innerHTML = `<h2>الإشعارات</h2><div class="muted">يوصلك إذا أحد وصل الاستراحة أو نزل خبر الأكل، حتى والموقع مقفل.</div><button class="pri wide" type="button" data-a="on">فعّل الإشعارات</button><div class="muted" role="status">${msg}</div>`;
  else if (ios) card.innerHTML = `<h2>الإشعارات</h2>${app ? `<div class="muted">لو جوالك iOS 16.4 أو أحدث: احذف أيقونة الموقع من الشاشة الرئيسية، ثم أضفها من جديد من سفاري. ولو أقدم حدّث الجوال أول.</div>` : ready ? `<ol><li>افتح الموقع من <b>سفاري</b> إذا ما كنت فيه</li><li>اضغط زر المشاركة</li><li>اختر <b>إضافة إلى الشاشة الرئيسية</b></li><li>افتح الموقع من الأيقونة الجديدة واضغط <b>فعّل الإشعارات</b></li></ol><div class="muted">لو طلب منك كود، ${db.isAdmin() ? "اكتب كود المشرف" : "الصق رابط الدعوة اللي بالقروب"}.</div>` : `<div class="muted">في الآيفون لازم تضيف الموقع للشاشة الرئيسية أول.</div><button class="pri wide" type="button" data-a="prep">وريني كيف</button>`}`;
  else card.innerHTML = `<h2>الإشعارات</h2><div class="muted">متصفحك ما يدعمها. افتح الموقع من كروم.</div>`;
}
card.onclick = async e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  if (b.dataset.a === "on") enable(); if (b.dataset.a === "off") disable();
  // نحط كود الدعوة بالرابط عشان الأيقونة الجديدة تدخله على طول
  if (b.dataset.a === "prep") { ready = true; draw(); if (!db.isAdmin()) try { const d = await db.read("devices/" + db.uid); if (d?.code?.length === 10) history.replaceState(null, "", "#j=" + d.code); } catch {} }
};
card.onchange = e => { const k = e.target.dataset.k; if (!k) return; prefs = KINDS.map(x => x[0]).filter(x => x === k ? e.target.checked : prefs.includes(x)).join(""); ls.set("ist-prefs", prefs); refresh(); };

// ---------- وصولي وطلوعي ----------
const pop = document.createElement("div"); pop.id = "sPop"; pop.hidden = true; pop.setAttribute("role", "dialog"); document.body.append(pop);
pop.innerHTML = `<div><h2>لسه بالاستراحة؟</h2><p class="muted">أنت مسجل موجود من فترة طويلة</p><div class="row"><button class="pri" type="button" id="sYes">إيه، لسه</button><button class="ghost" type="button" id="sNo">لا، طلعت</button></div></div>`;
let cur = null, me = null, off = null;
const age = () => me?.here ? Date.now() - Math.max(me.since, me.ok || 0) : 0;
const still = () => { pop.hidden = true; if (age() > H / 2) { me.ok = Date.now(); db.change("members/" + cur, { ok: me.ok }).catch(() => {}); ev("ok"); } };
$("sYes").onclick = still; $("sNo").onclick = () => { pop.hidden = true; if (me) db.depart({ id: cur, ...me }).catch(() => {}); };
addEventListener("ist-near", still);
function check() { if (!me?.here) { pop.hidden = true; return; } if (age() > GONE) { pop.hidden = true; db.depart({ id: cur, ...me }).catch(() => {}); } else pop.hidden = age() < ASK; }
function watchMe() {
  if (cur === db.mid) return; cur = db.mid; me = null; off?.(); off = null; refresh(); watchVote(); if (!cur) return check();
  let first = true;
  off = db.listenDoc("members/" + cur, d => {
    const was = me; me = d; if (!d) return;
    if (d.here && Date.now() - d.since < 60000 && (first || !was?.here || was.since !== d.since)) ev("arrive");
    else if (!first && was?.here && !d.here) ev("leave");
    first = false; check();
  }, () => {});
}

// ---------- خبر الأكل ----------
let meal = null, vOff = null, vKey = "";
function watchVote() {
  const key = meal && cur && meal.closeAt > Date.now() ? meal.id + "|" + cur : ""; if (key === vKey) return; vKey = key; vOff?.(); vOff = null; if (!key || ls.get("ist-voted") === key) return;
  const id = meal.id; vOff = db.listenDoc("meals/" + id + "/votes/" + cur, d => { if (d && ls.get("ist-voted") !== key) { ls.set("ist-voted", key); ev("vote", { id }); } }, () => {});
}
db.listen("meals", r => {
  const n = r[0] || null, old = meal, boss = m => m.uid === db.uid || db.isAdmin(); meal = n;
  if (n && n.uid === db.uid && n.closeAt > Date.now() && Date.now() - n.at < 120000 && old?.id !== n.id) ev("meal", { id: n.id });
  if (old && boss(old) && old.closeAt > Date.now() && (n?.id !== old.id || n.closeAt < Date.now())) ev("mealend", { id: old.id });
  watchVote();
}, () => {}, { by: "at", max: 1 });

// المشرف: لو انطرد جهاز توقف إشعاراته
if (db.isAdmin()) { let n = -1; db.listen("devices", r => { if (r.length < n || n < 0) setTimeout(() => ev("sync"), 1500); n = r.length; }, () => {}, { max: 100 }); }

on = can && Notification.permission === "granted" && ls.get("ist-push") === "1"; draw(); watchMe(); if (Date.now() - (window.istNear || 0) < 60000) setTimeout(still, 2000);
document.addEventListener("click", () => setTimeout(watchMe, 400));
document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
setInterval(() => { check(); watchVote(); }, 60000);
