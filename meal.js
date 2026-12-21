// خبر الغداء والعشاء: معكم أو لا، أرقام بدون أسماء، ويتقفل بوقته (القفل والسرية في قواعد Firestore)
import { getApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getFirestore, doc, runTransaction } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import * as db from "./db.js?v=10";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clock = at => new Date(at).toLocaleTimeString("ar-SA-u-nu-latn", { hour: "numeric", minute: "2-digit" });
const NAME = { lunch: "الغداء", dinner: "العشاء" };
const KEEP = 5 * 3600e3;   // الخبر يبقى ظاهر 5 ساعات بعد ما يتقفل

const css = document.createElement("style");
css.textContent = `
.meal{border:2px solid var(--sun)}
.meal h2{font-size:22px;margin:0}
.mnums{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin:12px 0}
.mnums div{background:var(--bg);border-radius:14px;padding:10px;text-align:center;font-size:15px}
.mnums b{display:block;font-size:40px;line-height:1.1}
.mnums .y b{color:var(--here)}
.mbtn{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.mbtn button{min-height:54px;font-size:18px;border:2px solid var(--line);background:transparent}
.mbtn .y.on{background:var(--here);border-color:var(--here);color:#fff}
.mbtn .n.on{background:var(--ink);border-color:var(--ink);color:var(--card)}
.mlock{font-weight:700;color:var(--bad)}
.mtimes{display:flex;flex-wrap:wrap;gap:6px;padding-bottom:8px}
.mtimes span{background:var(--bg);border-radius:999px;padding:4px 12px;font-size:14px}
#mPop{position:fixed;inset:0;background:#000a;display:grid;place-items:center;z-index:7;padding:16px}
#mPop>div{background:var(--card);border-radius:22px;padding:22px;max-width:380px;width:100%;text-align:center}
#mPop h2{font-size:28px;margin:0 0 4px}
#mForm label{display:block;font-size:14px;color:var(--soft);margin-top:10px}`;
document.head.append(css);

const card = document.createElement("div"); card.className = "card"; card.id = "mCard"; $("v-here").prepend(card);
const pop = document.createElement("div"); pop.id = "mPop"; pop.hidden = true; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "خبر الأكل"); document.body.append(pop);

let meal = null, mine = null, taken = false, later = "", form = false, armed = "", busy = false, msg = "", asked = "";
const fs = getFirestore(getApp());
const mealRef = () => doc(fs, "groups", db.gid, "meals", meal.id), voteRef = () => doc(fs, "groups", db.gid, "meals", meal.id, "votes", db.mid);
const isOpen = () => meal && meal.closeAt > Date.now();
const boss = () => meal && (db.isAdmin() || meal.uid === db.uid);
const left = () => { const m = Math.ceil((meal.closeAt - Date.now()) / 60000); return m >= 60 ? "باقي " + Math.floor(m / 60) + " س" + (m % 60 ? " و" + m % 60 + " د" : "") : "باقي " + m + " دقيقة"; };
const why = e => /permission/.test(e.code || "") ? (isOpen() ? "ما عندك صلاحية لهذا الشي" : "تقفل التسجيل، كلّم اللي يطبخ") : /exhausted/.test(e.code || "") ? "وصلنا الحد المجاني لليوم" : "ما انحفظ، تأكد من النت وجرب مرة ثانية";

// جواب الشخص نفسه بس، ما أحد يقدر يقرا جواب غيره
async function loadMine() {
  const key = meal ? meal.id + db.mid : ""; if (!key || key === asked) return; asked = key; mine = null; taken = false;
  if (db.mid) try { const s = await runTransaction(fs, t => t.get(voteRef())); if (key === asked) mine = s.exists() ? s.data() : null; } catch (e) { if (/permission/.test(e.code || "")) taken = true; else asked = ""; }
  draw();
}
async function vote(v) {
  if (busy) return; if (!db.mid) { later = meal.id; msg = "اختر اسمك تحت أول، بعدها جاوب"; return draw(); }
  busy = true; msg = "";
  try {
    const at = Date.now();
    const send = () => runTransaction(fs, async t => {
      const s = await t.get(voteRef()), m = (await t.get(mealRef())).data(), old = s.exists() ? s.data() : null;
      if (old && old.v === v) return;
      const times = m.times.filter(x => !(old && old.v === "yes" && x === old.at)), d = k => (v === k ? 1 : 0) - (old && old.v === k ? 1 : 0);
      t.set(voteRef(), { v, at, uid: db.uid });
      t.update(mealRef(), { yes: m.yes + d("yes"), no: m.no + d("no"), times: v === "yes" ? [...times, at] : times });
    });
    // لو صوّت أكثر من واحد بنفس اللحظة السيرفر يرفض الثاني، فنعيد المحاولة
    for (let n = 0; ; n++) try { await send(); break; } catch (e) { if (n > 7 || !isOpen() || !/permission|aborted|failed-precondition/.test(e.code || "")) throw e; await new Promise(r => setTimeout(r, 150 + Math.random() * 400 * (n + 1))); }
    if (!mine || mine.v !== v) mine = { v, at };
  } catch (e) { msg = why(e); } finally { busy = false; draw(); }
}
const buttons = () => `<div class="mbtn"><button type="button" class="y ${mine?.v === "yes" ? "on" : ""}" data-v="yes">معكم</button><button type="button" class="n ${mine?.v === "no" ? "on" : ""}" data-v="no">لا</button></div>`;

function draw() {
  if (form) return;
  const show = meal && Date.now() < meal.closeAt + KEEP, open = isOpen();
  card.classList.toggle("meal", !!show);
  if (!show) card.innerHTML = `<button class="ghost wide" type="button" data-a="form" style="margin:0">أعلن عن غداء أو عشاء</button>`;
  else {
    const wasOpen = $("mTimes")?.open;
    card.innerHTML = `<h2>${NAME[meal.type]}${meal.what ? ": " + esc(meal.what) : ""}</h2>
<div class="${open ? "muted" : "mlock"}">${open ? "يتقفل " + esc(clock(meal.closeAt)) + " · " + esc(left()) : "تقفل التسجيل " + esc(clock(meal.closeAt))}</div>
<div class="mnums"><div class="y"><b class="num">${+meal.yes || 0}</b>معكم</div><div><b class="num">${+meal.no || 0}</b>لا</div></div>
${open && !taken ? buttons() : ""}
<div class="muted" style="margin-top:8px">${taken ? "اسمك مسجل من جهاز ثاني، غيّر جوابك منه" : mine ? (mine.v === "yes" ? "قلت معكم " : "قلت لا ") + esc(clock(mine.at)) : open ? "" : "ما سجلت جوابك"}</div>
${meal.times?.length ? `<details id="mTimes" ${wasOpen ? "open" : ""}><summary>متى قالوا معكم</summary><div class="mtimes">${[...meal.times].sort((a, b) => a - b).map(t => `<span>${esc(clock(t))}</span>`).join("")}</div></details>` : ""}
<div class="muted" role="status">${esc(msg)}</div>
<div class="row">${boss() && open ? `<button class="x" type="button" data-a="close">${armed === "close" ? "متأكد؟ اقفل" : "اقفل التسجيل الحين"}</button>` : ""}${boss() ? `<button class="x" type="button" data-a="del">${armed === "del" ? "متأكد؟ احذف" : "احذف الخبر"}</button>` : ""}${open ? "" : `<button class="x" type="button" data-a="form">خبر جديد</button>`}</div>`;
  }
  const ask = open && !mine && !taken && later !== meal.id && asked === meal.id + db.mid;
  if (ask) pop.innerHTML = `<div><h2>${NAME[meal.type]} اليوم</h2>${meal.what ? `<p style="font-size:20px;margin:0">${esc(meal.what)}</p>` : ""}<p class="muted">يتقفل ${esc(clock(meal.closeAt))} · ${esc(left())}</p>${buttons()}<p class="muted">جوابك ما يطلع باسمك، بس يزيد الرقم</p><button class="x" type="button" data-a="later">بعدين</button><div class="muted">${esc(msg)}</div></div>`;
  pop.hidden = !ask;
}
function openForm() {
  form = true; const h = new Date().getHours(), d = new Date(Date.now() + 3600e3), t = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  card.classList.add("meal");
  card.innerHTML = `<h2>خبر جديد</h2><form id="mForm"><label for="mType">وش هو؟</label><select id="mType"><option value="dinner">عشاء</option><option value="lunch" ${h >= 5 && h < 15 ? "selected" : ""}>غداء</option></select>
<label for="mWhat">وش الطبخة؟ (اختياري)</label><input id="mWhat" maxlength="40" placeholder="مثلًا: كبسة لحم">
<label for="mTime">متى يتقفل التسجيل؟</label><input id="mTime" type="time" value="${t}" required>
<div class="row" style="margin-top:12px"><button class="pri" style="flex:1">انشر الخبر</button><button class="ghost" type="button" data-a="cancel">إلغاء</button></div><div class="muted" id="mErr" role="status"></div></form>`;
  $("mForm").onsubmit = async e => { e.preventDefault(); if (busy) return;
    const [hh, mm] = $("mTime").value.split(":").map(Number), c = new Date(); c.setHours(hh, mm, 0, 0); if (+c <= Date.now()) c.setDate(c.getDate() + 1);
    if (+c - Date.now() > 12 * 3600e3) return $("mErr").textContent = "هذا الوقت فات. اختر وقت خلال 12 ساعة";
    busy = true;
    try { await db.put("meals/" + db.nid(), { type: $("mType").value, what: $("mWhat").value.trim(), closeAt: +c, at: Date.now(), uid: db.uid, yes: 0, no: 0, times: [] }); form = false; msg = ""; draw(); }
    catch (x) { $("mErr").textContent = why(x); } finally { busy = false; } };
}
async function act(a) {
  if (a === "form") return openForm();
  if (a === "cancel") { form = false; return draw(); }
  if (a === "later") { later = meal.id; return draw(); }
  if (armed !== a) { armed = a; draw(); setTimeout(() => { armed = ""; draw(); }, 4000); return; }
  armed = "";
  try { if (a === "close") await db.change("meals/" + meal.id, { closeAt: Date.now() - 60000 }); if (a === "del") await db.del("meals/" + meal.id); } catch (e) { msg = why(e); }
  draw();
}
const tap = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.v) vote(b.dataset.v); else if (b.dataset.a) act(b.dataset.a); };
card.onclick = tap; pop.onclick = tap;

draw();
db.listen("meals", r => { const n = r[0] || null; if (n?.id !== meal?.id) { mine = null; taken = false; msg = ""; } meal = n; draw(); loadMine(); }, e => { msg = why(e); draw(); }, { by: "at", max: 1 });
setInterval(() => { if (meal) { loadMine(); if (!busy) draw(); } }, 15000);
document.addEventListener("click", () => setTimeout(() => { if (meal) loadMine(); }, 300));   // بعد ما يختار اسمه
