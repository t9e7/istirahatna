const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
import * as db from "./db.js?v=10";
const { nid, dayKey, monthKey } = db;
const money = n => (Math.round(n * 100) / 100).toLocaleString("en-US") + " ريال";

const note = t => { const n = $("note"); n.textContent = t; n.style.display = t ? "block" : "none"; };
let toastT; const toast = t => { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 2200); };

const rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
const ago = at => { const s = (Date.now() - at) / 1000; if (s < 60) return "الحين"; if (s < 3600) return rtf.format(-Math.round(s / 60), "minute"); if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour"); return rtf.format(-Math.round(s / 86400), "day"); };
const clock = at => new Date(at).toLocaleTimeString("ar-SA-u-nu-latn", { hour: "numeric", minute: "2-digit" });
const ltr = s => "\u2066" + s + "\u2069";
const GOAL = 152;
const ICON = { in: '<path d="M5 12l5 5 9-10"/>', money: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/>', out: '<path d="M12 5v14M5 12h14" transform="rotate(45 12 12)"/>', trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/>', bag: '<path d="M4 7h16l-1.5 12h-13z"/>' };

let me = db.mid, asked = false, kMax = 15, kOff;
const S = { members: [], visits: [], kitty: [], exp: [], stuff: [], games: [], game: { a: 0, b: 0, undo: [], ta: [], tb: [] }, sa: {}, sm: {} };
const mayDel = x => db.isAdmin() || x.uid === db.uid;
const nameOf = id => S.members.find(m => m.id === id)?.name ?? "؟";
const teamName = (ids, dflt) => ids?.length ? ids.map(nameOf).join(" و ") : dflt;

const bad = e => note(/permission/.test(e.code || "") ? "ما عندك صلاحية لهذا الشي، كلّم المشرف" : /exhausted/.test(e.code || "") ? "وصلنا الحد المجاني لليوم، يرجع يشتغل بكرة" : "ما انحفظ: " + e.message);
const put = (p, d) => db.put(p, d).catch(bad);
const del = p => db.del(p).catch(bad);

// ---------- tabs & dialog ----------
const VIEWS = ["here", "kitty", "split", "stuff", "baloot", "board"];
const route = v => {
  VIEWS.forEach(x => $("v-" + x).classList.toggle("on", x === v)); document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.dataset.v === v)); };
document.querySelectorAll("nav a").forEach(a => a.onclick = e => { e.preventDefault(); route(a.dataset.v); $("scr").scrollTop = 0; });
// الآيفون أحيانًا يترك الصفحة مزحزحة بعد ما يتقفل الكيبورد
document.addEventListener("focusout", () => setTimeout(() => { if (!/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) window.scrollTo(0, 0); }, 120));
route(VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "here");
let askCb = null;
const ask = (t, cb) => { $("askText").textContent = t; askCb = cb; $("ask").style.display = "grid"; };
$("askYes").onclick = () => { $("ask").style.display = "none"; askCb?.(); };
$("askNo").onclick = () => { $("ask").style.display = "none"; };

// ---------- attendance & feed ----------
function drawMembers() {
  const ms = [...S.members].sort((a, b) => (b.here - a.here) || a.name.localeCompare(b.name, "ar"));
  const here = ms.filter(m => m.here), king = boardFor("b", true)[0];
  $("liveN").textContent = here.length; $("liveT").textContent = here.length ? "بالاستراحة الحين" : "ما أحد بالاستراحة";
  $("faces").innerHTML = ms.map(m => `<div class="face ${m.here ? "on" : ""} ${king && king.id === m.id ? "crown" : ""}"><div class="av">${esc(m.name.slice(0, 1))}</div><span>${esc(m.name)}</span></div>`).join("");
  $("countLine").textContent = "الشباب (" + ms.length + ")";
  $("memberList").innerHTML = ms.length ? ms.map(m => `<li><span class="dot ${m.here ? "on" : ""}"></span><span class="grow"><b>${esc(m.name)}</b> <span class="muted">${m.here ? "موجود من " + esc(clock(m.since)) : "مو موجود"}</span></span><button class="x adm" data-del="${esc(m.id)}" aria-label="احذف ${esc(m.name)}">حذف</button></li>`).join("") : `<li class="muted">أضف الشباب عشان يطلعون هنا</li>`;
  const mine = S.members.find(m => m.id === me);
  $("joinCard").hidden = !!mine; $("meCard").hidden = !mine;
  if (mine) { $("meName").textContent = mine.name; const b = $("toggleHere"); b.textContent = mine.here ? "طلعت من الاستراحة" : "وصلت الاستراحة"; b.className = "big " + (mine.here ? "out" : "in");
    const days = S.sm.v?.[me] || 0; $("meStat").textContent = days ? "حضرت " + days + " أيام هذا الشهر" : ""; }
  $("pickNames").innerHTML = S.members.map(m => `<button class="ghost" type="button" data-pick="${esc(m.id)}">${esc(m.name)}</button>`).join("");
  const opts = ms.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join("");
  for (const sel of [$("kWho"), $("eWho")]) { const v = sel.value; sel.innerHTML = opts || `<option value="">أضف الشباب أول</option>`; sel.value = S.members.some(m => m.id === v) ? v : (S.members.some(m => m.id === me) ? me : ms[0]?.id ?? ""); }
  const chosen = new Set([...$("eAmong").querySelectorAll("input:checked")].map(i => i.value)), first = !$("eAmong").children.length;
  $("eAmong").innerHTML = ms.map(m => `<label class="chip"><input type="checkbox" value="${esc(m.id)}" ${first ? (m.here || !here.length ? "checked" : "") : chosen.has(m.id) ? "checked" : ""}>${esc(m.name)}</label>`).join("");
  drawKitty(); drawSplit(); drawStuff(); drawPlayers(); drawGames(); drawGame(); drawBoard(); drawFeed();
}
function drawFeed() {
  const ev = [
    ...S.visits.map(v => ({ at: v.at, i: "in", c: "g", t: nameOf(v.member) + " وصل الاستراحة" })),
    ...S.kitty.map(k => k.kind === "in" ? { at: k.at, i: "money", c: "y", t: nameOf(k.who) + " حط " + money(k.amount) + " بالقطة" } : { at: k.at, i: "out", c: "", t: "انصرف " + money(k.amount) + " من القطة" + (k.note ? " على " + k.note : "") }),
    ...S.games.map(g => ({ at: g.at, i: "trophy", c: "y", t: teamName(g.win === "a" ? g.ta : g.tb, g.win === "a" ? "لنا" : "لهم") + " فازوا بالصكة " + ltr(Math.max(g.a, g.b) + "\u2060–\u2060" + Math.min(g.a, g.b)) })),
    ...S.stuff.filter(s => s.done && s.doneAt).map(s => ({ at: s.doneAt, i: "bag", c: "", t: nameOf(s.by) + " جاب " + s.name })),
  ].sort((a, b) => b.at - a.at).slice(0, 7);
  $("feed").innerHTML = ev.length ? ev.map(e => `<li><span class="fi ${e.c}"><svg viewBox="0 0 24 24">${ICON[e.i]}</svg></span><span class="grow">${esc(e.t)}</span><span class="muted">${esc(ago(e.at))}</span></li>`).join("") : `<li class="muted">أول ما أحد يوصل أو يدفع يطلع هنا</li>`;
}
$("joinForm").onsubmit = e => { e.preventDefault(); const n = $("joinName").value.trim(); if (!n) return;
  const ex = S.members.find(m => m.name === n); const id = ex ? ex.id : nid();
  if (!ex) put("members/" + id, { name: n, here: false, since: 0, lastDay: "" }); setMe(id); $("joinName").value = ""; drawMembers(); toast("حياك يا " + n); };
$("pickNames").onclick = e => { const id = e.target.dataset.pick; if (id) { setMe(id); drawMembers(); } };
function setMe(id) { me = id; db.setMe(id).catch(bad); }
$("switchMe").onclick = () => { setMe(""); drawMembers(); };
$("toggleHere").onclick = () => { const m = S.members.find(x => x.id === me); if (!m) return;
  if (m.here) { db.depart(m).catch(bad); toast("في أمان الله"); } else { db.arrive(m).catch(bad); toast("نوّرت الاستراحة"); } };
$("addMember").onsubmit = e => { e.preventDefault(); const n = $("newMember").value.trim(); if (!n) return; put("members/" + nid(), { name: n, here: false, since: 0, lastDay: "" }); $("newMember").value = ""; toast("انضاف " + n); };
$("memberList").onclick = e => { const id = e.target.dataset.del; if (id) ask("تحذف " + nameOf(id) + " من القائمة؟", () => del("members/" + id)); };

// ---------- kitty ----------
let kMode = "in";
const setK = m => { kMode = m; $("kIn").classList.toggle("on", m === "in"); $("kOut").classList.toggle("on", m === "out"); $("kWho").hidden = m !== "in"; $("kNote").hidden = m !== "out"; };
$("kIn").onclick = () => setK("in"); $("kOut").onclick = () => setK("out");
function drawKitty() {
  const tin = S.sa.in || 0, tout = S.sa.out || 0; $("kMore").hidden = S.kitty.length < kMax;
  $("kittyTotal").textContent = money(tin - tout); $("kittyTotal").style.color = tin - tout < 0 ? "var(--bad)" : "";
  $("kittySub").textContent = tin || tout ? "انجمع " + money(tin) + " وانصرف " + money(tout) : "ما أحد دفع للحين";
  $("kList").innerHTML = S.kitty.length ? [...S.kitty].sort((a, b) => b.at - a.at).map(k => `<li><span class="grow"><b>${esc(k.kind === "in" ? nameOf(k.who) : k.note || "صرف")}</b><br><span class="muted">${esc(new Date(k.at).toLocaleDateString("ar-SA-u-nu-latn", { weekday: "short", day: "numeric", month: "short" }))}</span></span><span class="num ${k.kind === "in" ? "plus" : "minus"}">${k.kind === "in" ? "دفع " : "صرف "}${esc(money(k.amount))}</span>${mayDel(k) ? `<button class="x" data-del="${esc(k.id)}" aria-label="احذف">حذف</button>` : ""}</li>`).join("") : `<li class="muted">أول واحد يدفع يطلع هنا</li>`;
}
$("kForm").onsubmit = e => { e.preventDefault(); const amount = +$("kAmt").value; if (!(amount > 0)) return;
  if (kMode === "in" && !$("kWho").value) return note("أضف الشباب أول من قسم الحضور");
  db.addKitty(kMode === "in" ? { kind: "in", who: $("kWho").value, amount } : { kind: "out", note: $("kNote").value.trim(), amount }).catch(bad);
  toast(kMode === "in" ? "انضاف للقطة، الله يكثر خيرك" : "انسجل الصرف"); $("kAmt").value = ""; $("kNote").value = ""; };
$("kList").onclick = e => { const id = e.target.dataset.del; if (id) ask("تحذف هذا من سجل القطة؟", () => { const k = S.kitty.find(x => x.id === id); if (k) db.delKitty(k).catch(bad); }); };

// ---------- split ----------
function drawSplit() {
  const bal = {};
  for (const x of S.exp) { const among = (x.among || []).filter(Boolean); if (!among.length) continue; const share = x.amount / among.length;
    bal[x.payer] = (bal[x.payer] || 0) + x.amount; for (const id of among) bal[id] = (bal[id] || 0) - share; }
  const cred = Object.entries(bal).filter(([, v]) => v > 0.009).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  const debt = Object.entries(bal).filter(([, v]) => v < -0.009).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
  const pays = []; let i = 0, j = 0;
  while (i < debt.length && j < cred.length) { const p = Math.min(debt[i].v, cred[j].v); pays.push([debt[i].id, cred[j].id, p]); debt[i].v -= p; cred[j].v -= p; if (debt[i].v < 0.01) i++; if (cred[j].v < 0.01) j++; }
  $("settle").innerHTML = pays.length ? pays.map(([a, b, v]) => `<div class="pay"><span>${esc(nameOf(a))} يعطي ${esc(nameOf(b))}</span><span class="num">${esc(money(v))}</span></div>`).join("") : `<p class="muted">الحساب صافي، ما أحد يطلب أحد</p>`;
  $("eList").innerHTML = S.exp.length ? [...S.exp].sort((a, b) => b.at - a.at).map(x => `<li><span class="grow"><b>${esc(x.note || "فاتورة")}</b><br><span class="muted">دفعها ${esc(nameOf(x.payer))} · على ${(x.among || []).length} أشخاص</span></span><span class="num">${esc(money(x.amount))}</span>${mayDel(x) ? `<button class="x" data-del="${esc(x.id)}" aria-label="احذف">حذف</button>` : ""}</li>`).join("") : `<li class="muted">ما فيه فواتير للحين</li>`;
}
$("eForm").onsubmit = e => { e.preventDefault(); const amount = +$("eAmt").value, payer = $("eWho").value, among = [...$("eAmong").querySelectorAll("input:checked")].map(i => i.value);
  if (!(amount > 0) || !payer) return note("أضف الشباب أول من قسم الحضور"); if (!among.length) return note("اختر على مين تنقسم");
  put("expenses/" + nid(), { payer, amount, among, note: $("eNote").value.trim(), at: Date.now(), uid: db.uid }); toast("انضافت الفاتورة"); $("eAmt").value = ""; $("eNote").value = ""; };
$("eList").onclick = e => { const id = e.target.dataset.del; if (id) ask("تحذف هذي الفاتورة؟", () => del("expenses/" + id)); };
$("eClear").onclick = () => { if (S.exp.length) ask("تصفّر الحساب وتحذف كل الفواتير؟ ما تقدر ترجعها.", () => S.exp.forEach(x => del("expenses/" + x.id))); };

// ---------- stuff ----------
function drawStuff() {
  const rows = [...S.stuff].sort((a, b) => (a.done - b.done) || b.at - a.at), left = rows.filter(s => !s.done).length;
  $("stuffLine").textContent = rows.length ? (left ? left + " أغراض باقية نجيبها" : "كل الأغراض موجودة") : "الأغراض";
  $("sList").innerHTML = rows.length ? rows.map(s => `<li class="${s.done ? "done" : ""}"><button class="tick ${s.done ? "on" : ""}" data-tick="${esc(s.id)}" aria-label="${s.done ? "موجود" : "ناقص"}: ${esc(s.name)}">${s.done ? "✓" : ""}</button><span class="grow"><b>${esc(s.name)}</b><br><span class="muted">${s.done ? "جابه " + esc(nameOf(s.by)) : "ناقص"}</span></span><button class="x" data-del="${esc(s.id)}" aria-label="احذف">حذف</button></li>`).join("") : `<li class="muted">أضف اللي تحتاجونه، واللي يجيبه يصح عليه</li>`;
}
$("sForm").onsubmit = e => { e.preventDefault(); const n = $("sName").value.trim(); if (!n) return; put("stuff/" + nid(), { name: n, done: false, by: "", at: Date.now(), doneAt: 0 }); $("sName").value = ""; };
$("sList").onclick = e => { const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.tick) { const s = S.stuff.find(x => x.id === t.dataset.tick); if (s) { put("stuff/" + s.id, { name: s.name, done: !s.done, by: s.done ? "" : (me || ""), at: s.at, doneAt: s.done ? 0 : Date.now() }); if (!s.done) toast("كفو، انسجلت باسمك"); } }
  if (t.dataset.del) del("stuff/" + t.dataset.del); };

// ---------- baloot ----------
const G = () => ({ a: 0, b: 0, undo: [], ta: [], tb: [], ...S.game });
const saveGame = g => put("baloot/current", g);
// يقبل الأرقام العربية والإنجليزية
const pts = el => +el.value.replace(/[٠-٩۰-۹]/g, c => c.charCodeAt(0) & 15).replace(/\D/g, "");
$("bForm").onsubmit = e => { e.preventDefault(); const g = G(), a = pts($("cA")), b = pts($("cB")); if (!a && !b) { toast("اكتب رقم أول"); $("cA").focus(); return; } if (a > 999 || b > 999) { toast("الرقم كبير، تأكد منه"); return; }
  saveGame({ ...g, a: g.a + a, b: g.b + b, undo: [...g.undo, g.a + "," + g.b].slice(-30) }); $("cA").value = $("cB").value = ""; toast("انسجلت"); };
// السجل محسوب من المجاميع المحفوظة قبل كل تسجيل
function drawLog(g) {
  const t = [...g.undo.map(x => x.split(",").map(Number)), [g.a, g.b]], r = t.slice(1).map((x, i) => [i + 1, x[0] - t[i][0], x[1] - t[i][1], x[0], x[1]]).reverse(), c = (n, sum) => `<td><b>${n}</b> <small>${sum}</small></td>`;
  $("bLog").innerHTML = r.length ? r.map(x => `<tr><td>${x[0]}</td>${c(x[1], x[3])}${c(x[2], x[4])}</tr>`).join("") : `<tr><td colspan="3" class="muted">كل رقم تسجله يطلع هنا</td></tr>`;
}
$("bUndo").onclick = () => { const g = G(), u = g.undo[g.undo.length - 1]?.split(",").map(Number); if (u) saveGame({ ...g, a: u[0], b: u[1], undo: g.undo.slice(0, -1) }); };
$("bNew").onclick = () => { const g = G(); if (g.a || g.b) ask("تصفّر الصكة بدون ما تنسجل؟", () => saveGame({ ...g, a: 0, b: 0, undo: [] })); };
$("bSave").onclick = () => { const g = G(); if (!(Math.max(g.a, g.b) >= GOAL && g.a !== g.b)) return;
  db.addGame({ ta: g.ta, tb: g.tb, a: g.a, b: g.b, win: g.a > g.b ? "a" : "b" }).catch(bad); toast("انسجلت الصكة، يلا الثانية"); };
function drawPlayers() {
  const g = G();
  $("pList").innerHTML = S.members.length ? S.members.map(m => { const side = g.ta.includes(m.id) ? "a" : g.tb.includes(m.id) ? "b" : "";
    return `<li><span class="grow"><b>${esc(m.name)}</b></span><span class="seg"><button type="button" data-p="${esc(m.id)}" data-s="a" class="${side === "a" ? "on" : ""}">لنا</button><button type="button" data-p="${esc(m.id)}" data-s="" class="${side === "" ? "on" : ""}">ما يلعب</button><button type="button" data-p="${esc(m.id)}" data-s="b" class="${side === "b" ? "on" : ""}">لهم</button></span></li>`; }).join("") : `<li class="muted">أضف الشباب من قسم الحضور</li>`;
}
$("pList").onclick = e => { const b = e.target.closest("[data-p]"); if (!b) return; const g = G(), id = b.dataset.p, s = b.dataset.s;
  saveGame({ ...g, ta: g.ta.filter(x => x !== id).concat(s === "a" ? [id] : []), tb: g.tb.filter(x => x !== id).concat(s === "b" ? [id] : []) }); };
function drawGame() {
  const g = G(), done = Math.max(g.a, g.b) >= GOAL && g.a !== g.b, na = teamName(g.ta, "لنا"), nb = teamName(g.tb, "لهم");
  $("sA").textContent = g.a; $("sB").textContent = g.b; $("nA").textContent = na; $("nB").textContent = nb;
  $("barA").style.width = Math.min(100, g.a / GOAL * 100) + "%"; $("barB").style.width = Math.min(100, g.b / GOAL * 100) + "%";
  $("tA").classList.toggle("win", done && g.a > g.b); $("tB").classList.toggle("win", done && g.b > g.a);
  $("bResult").style.display = done ? "block" : "none";
  if (done) { $("bWin").textContent = (g.a > g.b ? na : nb) + " فازوا بالصكة"; $("bWinSub").textContent = Math.max(g.a, g.b) + " مقابل " + Math.min(g.a, g.b) + (g.ta.length || g.tb.length ? "" : " · اختر اللاعبين عشان تنحسب بالمتصدرين"); }
  drawLog(g); $("lA").textContent = na; $("lB").textContent = nb; $("bUndo").disabled = !g.undo.length; $("bUndo").style.opacity = g.undo.length ? 1 : .45;
}
function drawGames() {
  const rows = [...S.games].sort((a, b) => b.at - a.at).slice(0, 6);
  $("gList").innerHTML = rows.length ? rows.map(x => { const w = x.win === "a"; return `<li><span class="grow"><b>${esc(teamName(w ? x.ta : x.tb, w ? "لنا" : "لهم"))}</b> <span class="muted">فازوا على</span> ${esc(teamName(w ? x.tb : x.ta, w ? "لهم" : "لنا"))}<br><span class="muted">${esc(ago(x.at))}</span></span><b class="num" style="direction:ltr;unicode-bidi:isolate;display:inline-block;white-space:nowrap">${Math.max(x.a, x.b)}–${Math.min(x.a, x.b)}</b>${mayDel(x) ? `<button class="x" data-del="${esc(x.id)}" aria-label="احذف الصكة">حذف</button>` : ""}</li>`; }).join("") : `<li class="muted">أول صكة تخلص تنسجل هنا</li>`;
}
$("gList").onclick = e => { const id = e.target.dataset.del; if (id) ask("تحذف هذي الصكة من السجل؟", () => { const g = S.games.find(x => x.id === id); if (g) db.delGame(g).catch(bad); }); };

// ---------- leaderboard ----------
let period = "month";
$("pMonth").onclick = () => { period = "month"; $("pMonth").classList.add("on"); $("pAll").classList.remove("on"); drawBoard(); };
$("pAll").onclick = () => { period = "all"; $("pAll").classList.add("on"); $("pMonth").classList.remove("on"); drawBoard(); };
function boardFor(kind, monthOnly = period === "month") {
  const s = monthOnly ? S.sm : S.sa, sc = s[{ b: "w", a: "v", k: "p" }[kind]] || {}, extra = s.g || {};
  return Object.entries(sc).filter(([id, v]) => S.members.some(m => m.id === id) && v > 0).map(([id, v]) => ({ id, v, played: extra[id] || 0 })).sort((a, b) => b.v - a.v || a.played - b.played);
}
function drawBoard() {
  const draw = (kind, el, fmt, sub, emptyT) => { const r = boardFor(kind).filter(x => x.v > 0), max = r[0]?.v || 1;
    $(el).innerHTML = r.length ? `<div class="champ"><div class="av">${esc(nameOf(r[0].id).slice(0, 1))}</div><div><div class="t">الأول</div><div class="n">${esc(nameOf(r[0].id))}</div><div class="muted" style="color:#C9D6EA">${esc(sub(r[0]))}</div></div><div class="v num">${esc(fmt(r[0].v))}</div></div>`
      + `<ul class="list">${r.slice(1, 8).map((x, i) => `<li><span class="rk ${i === 0 ? "r2" : i === 1 ? "r3" : ""}">${i + 2}</span><span class="grow"><b>${esc(nameOf(x.id))}</b><div class="lbar" style="width:${Math.max(6, x.v / max * 100)}%"></div></span><span class="num" style="font-weight:700">${esc(fmt(x.v))}</span></li>`).join("")}</ul>`
      : `<div class="empty">${emptyT}</div>`; };
  draw("b", "lbB", v => v, x => "لعب " + x.played + " صكات", "ما فيه صكات مسجلة باللاعبين للحين");
  draw("a", "lbA", v => v, x => "يوم حضور", "ما أحد سجّل حضور للحين");
  draw("k", "lbK", v => money(v), () => "مجموع اللي دفعه", "ما أحد دفع للقطة للحين");
}

// ---------- start ----------
drawMembers();
// اللي نسى نفسه موجود 8 ساعات ينشال من الأخضر
const live = m => { const real = m.real ?? m.here; return { ...m, real, here: !!real && Math.max(m.since, m.ok || 0) > Date.now() - 8 * 3600e3 }; };
const L = (col, key, o) => db.listen(col, rows => { S[key] = key === "members" ? rows.map(live) : rows; if (key === "members") claim(); drawMembers(); }, bad, o);
// اللي كان مسجل قبل نظام الأكواد يرجع لاسمه تلقائيًا
function claim() { if (asked) return; asked = true; let old; try { old = localStorage.getItem("istiraha-me"); } catch {} if (!me && S.members.some(m => m.id === old)) setMe(old); }
L("members", "members"); L("visits", "visits", { by: "at", max: 7 }); L("expenses", "exp", { by: "at", max: 300 });
L("stuff", "stuff", { by: "at", max: 60 }); L("games", "games", { by: "at", max: 8 }); kOff = L("kitty", "kitty", { by: "at", max: kMax });
$("kMore").onclick = () => { kOff(); kMax += 50; kOff = L("kitty", "kitty", { by: "at", max: kMax }); };
const month = monthKey(Date.now());
db.listenDoc("stats/all", d => { S.sa = d || {}; drawMembers(); }, bad);
db.listenDoc("stats/" + month, d => { S.sm = d || {}; drawMembers(); }, bad);
db.listenDoc("baloot/current", d => { S.game = d || { a: 0, b: 0, undo: [], ta: [], tb: [] }; drawGame(); drawPlayers(); }, bad);
setInterval(() => { const n = S.members.map(live); if (n.some((m, i) => m.here !== S.members[i].here)) { S.members = n; drawMembers(); } else drawFeed(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && monthKey(Date.now()) !== month) location.reload(); });
