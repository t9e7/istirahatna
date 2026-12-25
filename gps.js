// الحضور بالموقع (GPS): ما أحد يطلع أخضر إلا وهو فعلًا بالاستراحة
// موقع الشخص ينحسب داخل جواله فقط، وما ينرسل ولا ينحفظ. المحفوظ هو موقع الاستراحة بس.
// المشرف بس يقدر يحدد مكان الاستراحة أو يغيره.
import * as db from "./db.js?v=10";
const RADIUS = 300;      // كم متر حول الاستراحة ينحسب "موجود"
const MAX_ACC = 300;    // لو دقة الجوال أسوأ من كذا بالمتر ما نعتمدها
const $ = id => document.getElementById(id);
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

const btn = $("toggleHere");
const isHere = () => btn.classList.contains("out");

const css = document.createElement("style");
css.textContent = `
#gpsMsg{margin-top:8px;font-size:14px;color:var(--soft)}
#gpsMsg.bad{color:var(--bad);font-weight:500}
#gpsSetup input{direction:ltr;text-align:left}
#gpsSetup .pri{width:100%;margin-top:8px}`;
document.head.append(css);
const msg = document.createElement("div"); msg.id = "gpsMsg"; msg.setAttribute("role", "status");
$("meCard").append(msg);
const say = (t, bad) => { msg.textContent = t; msg.classList.toggle("bad", !!bad); };

// المسافة بالمتر بين نقطتين
function dist(a, b) {
  const r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const far = m => m < 1000 ? Math.round(m / 10) * 10 + " متر" : (m / 1000).toFixed(1) + " كم";
function where() {
  return new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error("جهازك ما يدعم تحديد الموقع"));
    navigator.geolocation.getCurrentPosition(
      p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      e => no(new Error(e.code === 1 ? "لازم تسمح بالموقع عشان تسجل حضورك. فعّله من إعدادات الجوال لمتصفحك وجرب مرة ثانية"
        : "ما قدرنا نحدد موقعك. تأكد إن خدمات الموقع شغالة وجرب مرة ثانية")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}

// ---------- موقع الاستراحة ----------
const store = { get: () => db.read("settings/place"), save: d => db.put("settings/place", d) };
const ready = store.get();
ready.catch(() => {});
let place = null;

// ---------- زر الحضور ----------
let pass = false, busy = false;
const press = () => { pass = true; try { btn.click(); } finally { pass = false; } };
document.addEventListener("click", async e => {
  if (pass || !e.target.closest || !e.target.closest("#toggleHere")) return;
  if (isHere()) { ls.set("istiraha-left", Date.now()); say(""); return; }   // الطلوع ما يحتاج موقع
  e.stopImmediatePropagation(); e.preventDefault();
  if (busy) return;
  busy = true; say("نتأكد من موقعك…");
  try {
    try { place = place || await ready || await store.get(); } catch { throw new Error("ما قدرنا نوصل للبيانات. تأكد من النت وحدّث الصفحة"); }
    if (!place) { say(""); press(); return; }        // ما انحفظ موقع الاستراحة للحين
    const me = await where(), d = dist(me, place);
    if (me.acc > MAX_ACC) throw new Error("دقة الموقع ضعيفة. فعّل \"الموقع الدقيق\" لمتصفحك من الإعدادات وجرب مرة ثانية");
    if (d > RADIUS + Math.min(me.acc, 100)) throw new Error("أنت بعيد عن الاستراحة " + far(d) + "، سجّل حضورك إذا وصلت");
    if (!isHere()) press();
    say("تأكدنا إنك بالاستراحة (تبعد عنها " + far(d) + ")");
  } catch (err) { say(err.message, true); }
  finally { busy = false; }
}, true);

// ---------- تلقائي عند فتح الموقع (لو سبق وسمح بالموقع) ----------
let lastAuto = 0;
async function auto() {
  if (busy || !place || $("meCard").hidden || Date.now() - lastAuto < 60000) return;
  let st; try { st = (await navigator.permissions.query({ name: "geolocation" })).state; } catch { return; }
  if (st !== "granted" || busy) return;
  busy = true; lastAuto = Date.now();
  try {
    const me = await where(); if (me.acc > MAX_ACC) return;
    const d = dist(me, place), near = d <= RADIUS + Math.min(me.acc, 100), gone = d > RADIUS + me.acc + 200;
    if (gone) ls.set("istiraha-left", 0);
    if (near && !isHere() && Date.now() - (+ls.get("istiraha-left") || 0) > 3 * 3600e3) { press(); say("وصلت، وسجلنا حضورك تلقائيًا"); }
    else if (gone && isHere()) { press(); say("أنت بعيد عن الاستراحة، فسجلنا طلوعك"); }
    else if (near && isHere()) { window.istNear = Date.now(); dispatchEvent(new Event("ist-near")); }
  } catch {} finally { busy = false; }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) auto(); });

// ---------- موقع الاستراحة (للمشرف) ----------
function setupCard(edit) {
  const c = document.createElement("div"); c.className = "card"; c.id = "gpsSetup"; place && !edit ? $("v-here").append(c) : $("v-here").prepend(c);
  if (place && !edit) { c.innerHTML = "<h2>موقع الاستراحة محفوظ</h2><button class='ghost' id='gpsEdit' type='button'>غيّر الموقع</button>"; $("gpsEdit").onclick = () => { c.remove(); setupCard(true); $("scr").scrollTop = 0; }; return; }
  c.innerHTML = `<h2>حدد موقع الاستراحة</h2><div class="muted">بعدها ما أحد يقدر يسجل حضوره إلا وهو قريب من الاستراحة.</div>
<button class="pri" id="gpsNow" type="button">أنا بالاستراحة الحين، احفظ موقعي</button>
<div class="muted" style="margin:12px 0 4px">أو الصق الإحداثيات من خرائط قوقل:</div>
<form id="gpsForm"><input id="gpsText" placeholder="24.12345, 46.12345" aria-label="الإحداثيات" required><button class="pri">احفظ الإحداثيات</button></form>
<div id="gpsOut" class="muted" role="status" style="margin-top:8px"></div>`;
  const out = t => { $("gpsOut").textContent = t; };
  const save = async (lat, lng) => { try { await store.save({ lat, lng, at: Date.now() }); place = { lat, lng }; c.remove(); setupCard(); } catch (e) { out("ما انحفظ: " + e.message); } };
  $("gpsNow").onclick = async () => { out("نحدد موقعك…"); try { const p = await where();
    if (p.acc > 60) return out("الدقة الحين " + Math.round(p.acc) + " متر، وهذي ضعيفة. اطلع للحوش وجرب مرة ثانية"); await save(p.lat, p.lng); } catch (e) { out(e.message); } };
  $("gpsForm").onsubmit = e => { e.preventDefault(); const m = $("gpsText").value.match(/(-?\d+\.\d+)\s*[,،\s]\s*(-?\d+\.\d+)/);
    if (!m || Math.abs(m[1]) > 90 || Math.abs(m[2]) > 180) return out("الإحداثيات مو واضحة. لازم تكون مثل: 24.12345, 46.12345"); save(+m[1], +m[2]); };
}

try { place = await ready; if (db.isAdmin()) setupCard(); } catch {}
if (place) {
  if (!$("meCard").hidden) auto();
  new MutationObserver(() => auto()).observe($("meCard"), { attributes: true, attributeFilter: ["hidden"] });
}
