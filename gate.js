// بوابة الدخول: كود الدعوة، أو إنشاء استراحة جديدة، وبطاقة المشرف
import * as db from "./db.js?v=10";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
if (self !== top) { document.documentElement.hidden = true; throw new Error("framed"); }
const V = "?v=10", show = c => c.length === 10 ? c.slice(0, 5) + "-" + c.slice(5) : c.match(/.{1,4}/g).join("-");
const link = c => location.origin + location.pathname + "#j=" + c;
const invited = () => location.hash.startsWith("#j=") ? db.cleanCode(location.hash.slice(3)) : "";
const err = e => /permission/.test(e.code || "") ? "ما عندك صلاحية لهذا الشي" : /unavailable|network/.test((e.code || "") + e.message) ? "ما قدرنا نتصل. تأكد من النت وجرب مرة ثانية" : /exhausted/.test(e.code || "") ? "وصلنا الحد المجاني لليوم، جرب بكرة" : e.message;
const gate = $("gate"), say = t => { $("gateMsg").textContent = t; };
let busy = false, loaded = false;
const run = async f => { if (busy) return; busy = true; say("لحظة…"); try { await f(); } catch (e) { say(err(e)); } finally { busy = false; } };

async function copy(btn, text) { const t = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = "انتسخ"; } catch { btn.textContent = "انسخه من المربع"; let d = btn.nextElementSibling; if (!d?.classList.contains("shown")) { d = document.createElement("div"); d.className = "code shown"; d.dir = "ltr"; d.style.width = "100%"; btn.after(d); } d.textContent = text; } setTimeout(() => { btn.textContent = t; }, 1800); }

function openGate(msg) { document.body.classList.add("ready"); gate.hidden = false; $("app").hidden = true; say(msg || ""); const c = invited(); if (c) $("gCode").value = show(c); $("gBack").hidden = !db.saved();
  if (!db.saved()) navigator.serviceWorker?.getRegistration().then(r => r?.pushManager?.getSubscription()).then(s => s?.unsubscribe()).catch(() => {}); }
async function enter(id) {
  if (loaded) { db.keep(id); location.reload(); return; }
  if (!await db.open(id, () => { location.hash = ""; location.reload(); })) return openGate("هذا الجهاز ما عاد مسجل بالاستراحة. ادخل بكود الدعوة من جديد");
  loaded = true; document.body.classList.add("ready"); gate.hidden = true; $("app").hidden = false;
  document.body.classList.toggle("admin", db.isAdmin());
  $("gName").textContent = db.groupName; document.title = db.groupName;
  await import("./app.js?v=12"); await import("./suggest.js" + V); await import("./gps.js?v=12"); await import("./meal.js?v=11"); import("./push.js?v=12").catch(e => console.log(e));
  card();
}

$("gJoin").onsubmit = e => { e.preventDefault(); run(async () => { const id = await db.join($("gCode").value); say(""); await enter(id); }); };
$("gBack").onclick = () => { history.replaceState(null, "", location.pathname); say(""); if (loaded) { gate.hidden = true; $("app").hidden = false; } else run(() => enter(db.saved())); };
$("gNew").onsubmit = e => { e.preventDefault(); run(async () => {
  const name = $("gNewName").value.trim(); if (!name) return say("اكتب اسم الاستراحة");
  const r = await db.create(name); say("");
  $("gStart").hidden = true; $("gDone").hidden = false;
  $("gDone").innerHTML = `<h2>${esc(name)} جاهزة</h2>
<p>كود الدعوة، أرسله للشباب:</p><div class="code" dir="ltr">${show(r.member)}</div><button class="pri wide" type="button" id="cpM">انسخ رابط الدعوة</button>
<p><b>كود المشرف، لك أنت بس.</b> اللي معه هذا الكود يتحكم بكل شي. احفظه بمكان آمن، بتحتاجه لو غيّرت جوالك:</p><div class="code" dir="ltr">${show(r.admin)}</div><button class="ghost wide" type="button" id="cpA">انسخ كود المشرف</button>
<button class="pri wide" type="button" id="gGo">حفظته، دخّلني</button>`;
  $("cpM").onclick = ev => copy(ev.target, link(r.member)); $("cpA").onclick = ev => copy(ev.target, show(r.admin)); $("gGo").onclick = () => run(() => enter(r.gid));
}); };

// ---------- بطاقة الاستراحة داخل التطبيق ----------
let names = {}, armed = "";
function card() {
  const c = document.createElement("div"); c.className = "card"; c.id = "gCard"; $("v-here").append(c);
  c.innerHTML = `<h2>${esc(db.groupName)}</h2><div class="muted">${db.isAdmin() ? "أنت المشرف" : "أنت عضو. لدعوة أحد جديد كلّم المشرف"}</div>
<div class="adm"><div class="code" dir="ltr" id="cCode">…</div><div class="row"><button class="pri" type="button" id="cCopy" style="flex:1">انسخ رابط الدعوة</button><button class="ghost" type="button" id="cNew">غيّر الكود</button></div>
<button class="ghost wide" type="button" id="cAdm">انسخ كود المشرف (لا ترسله لأحد)</button>
<details id="cDev"><summary>الأجهزة المسجلة</summary><ul class="list" id="cList"></ul></details></div>
<button class="x" type="button" id="cOut" style="margin-top:8px">سجّل خروج من هذا الجهاز</button><div class="muted" id="cMsg" role="status"></div>`;
  const msg = t => { $("cMsg").textContent = t; };
  const sure = (btn, key, text, f) => { if (armed !== key) { armed = key; const t = btn.textContent; btn.textContent = text; setTimeout(() => { if (armed === key) armed = ""; btn.textContent = t; }, 4000); return; } armed = ""; f().catch(e => msg(err(e))); };
  $("cOut").onclick = e => sure(e.target, "out", "متأكد؟ بتحتاج الكود عشان ترجع", async () => { await db.leaveDevice(); location.hash = ""; location.reload(); });
  if (!db.isAdmin()) return;
  let code = ""; const setCode = x => { code = x; $("cCode").textContent = show(x); };
  db.codes().then(x => { setCode(x.member); $("cAdm").onclick = e => copy(e.target, show(x.admin)); }).catch(e => msg(err(e)));
  $("cCopy").onclick = e => copy(e.target, link(code));
  $("cNew").onclick = e => sure(e.target, "new", "متأكد؟", async () => { setCode(await db.newCode()); msg("تغيّر الكود. القديم ما عاد يدخّل أحد، والمسجلين ما يتأثرون"); });
  let devs = null;
  const draw = () => { if (!devs) return; $("cList").innerHTML = devs.map(d => `<li><span class="grow"><b>${esc(names[d.mid] || "ما اختار اسمه")}</b> <span class="muted">${d.id === db.uid ? "هذا الجهاز" : d.role === "admin" ? "مشرف" : ""} ${esc(new Date(d.at).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "short" }))}</span></span>${d.id === db.uid ? "" : `<button class="x" type="button" data-kick="${esc(d.id)}">اطرده</button>`}</li>`).join(""); };
  $("cDev").ontoggle = () => { if (devs || !$("cDev").open) return; devs = [];
    db.listen("members", r => { names = Object.fromEntries(r.map(m => [m.id, m.name])); draw(); }, e => msg(err(e)));
    db.listen("devices", r => { devs = r.sort((a, b) => b.at - a.at); draw(); }, e => msg(err(e)), { max: 100 }); };
  $("cList").onclick = e => { const k = e.target.dataset.kick; if (k) sure(e.target, k, "متأكد؟", async () => { setCode(await db.newCode(k)); msg("انطرد الجهاز، وتغيّر كود الدعوة عشان ما يرجع"); }); };
}

// ---------- البداية ----------
try {
  await db.boot();
  const g = db.saved(), c = invited();
  if (g && c && ![g, ""].includes(await db.lookup(c))) openGate("عندك دعوة لاستراحة ثانية. اضغط دخول، أو ارجع لاستراحتك");
  else if (g) await enter(g);
  else if (c) { openGate(); await run(async () => enter(await db.join(c))); }
  else openGate();
} catch (e) { openGate(err(e)); }
addEventListener("hashchange", () => { if (invited()) openGate("عندك دعوة لاستراحة، اضغط دخول"); });
