// صندوق الاقتراحات: ملف مستقل، يضيف نفسه لصفحة الحضور ويستخدم نفس Firebase
import * as db from "./db.js?v=10";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nid = db.nid, meId = () => db.mid;
const rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
const ago = at => { const s = (Date.now() - at) / 1000; if (s < 60) return "الحين"; if (s < 3600) return rtf.format(-Math.round(s / 60), "minute"); if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour"); return rtf.format(-Math.round(s / 86400), "day"); };

const css = document.createElement("style");
css.textContent = `
#sugCard textarea{font:inherit;font-size:16px;width:100%;min-height:84px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--card);color:inherit;resize:vertical}
#sugCard .opts{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap}
#sugCard label{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--soft);min-height:44px}
#sugCard label input{width:18px;min-height:18px;margin:0}
#sugList li{align-items:flex-start}
#sugList .txt{white-space:pre-wrap;overflow-wrap:anywhere}
#sugList .done .txt{color:var(--soft)}
.like{min-height:40px;min-width:56px;padding:0 10px;border:1px solid var(--line);background:transparent;border-radius:999px;font-weight:700;display:flex;align-items:center;gap:6px;flex:none}
.like svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.like.on{background:var(--sun);border-color:var(--sun);color:var(--sunInk)}
.like.on svg{fill:currentColor}
.tag{display:inline-block;font-size:12px;font-weight:700;padding:1px 8px;border-radius:999px;background:var(--here);color:#fff;margin-inline-start:6px}
.sacts{display:flex;gap:4px;margin-top:2px}`;
document.head.append(css);

const card = document.createElement("div");
card.className = "card"; card.id = "sugCard";
card.innerHTML = `<h2>صندوق الاقتراحات</h2>
<form id="sugForm"><textarea id="sugText" maxlength="200" placeholder="عندك فكرة للاستراحة أو للتطبيق؟ اكتبها هنا" required></textarea>
<div class="opts"><label><input type="checkbox" id="sugAnon">بدون اسم</label><button class="pri">أرسل الاقتراح</button></div></form>
<ul class="list" id="sugList" style="margin-top:8px"></ul>`;
$("v-here").append(card);

let rows = [], names = {}, armed = "";
const THUMB = '<svg viewBox="0 0 24 24"><path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 1H7"/></svg>';

function draw() {
  const me = meId();
  const list = [...rows].sort((a, b) => (a.done - b.done) || ((b.likes || []).length - (a.likes || []).length) || b.at - a.at);
  $("sugList").innerHTML = list.length ? list.map(s => { const n = (s.likes || []).length, mine = (s.likes || []).includes(me);
    return `<li class="${s.done ? "done" : ""}"><span class="grow"><span class="txt">${esc(s.text)}</span>${s.done ? '<span class="tag">تم</span>' : ""}<br>
<span class="muted">${esc(s.by && names[s.by] ? names[s.by] : "بدون اسم")} · ${esc(ago(s.at))}</span>
<span class="sacts"><button class="x adm" type="button" data-done="${esc(s.id)}">${s.done ? "رجّعه" : "تم تنفيذه"}</button><button class="x adm" type="button" data-del="${esc(s.id)}">${armed === s.id ? "متأكد؟ احذف" : "حذف"}</button></span></span>
<button class="like ${mine ? "on" : ""}" type="button" data-like="${esc(s.id)}" aria-label="${mine ? "إلغاء التأييد" : "أؤيد"}، ${n}">${THUMB}<span class="num">${n}</span></button></li>`; }).join("")
    : `<li class="muted">ما فيه اقتراحات للحين، كن أول واحد</li>`;
}

const fail = e => alertNote(/permission/.test(e.code || "") ? "ما عندك صلاحية لهذا الشي" : "ما انحفظ: " + e.message);
const save = (id, d) => db.put("suggestions/" + id, d).catch(fail), edit = (id, d) => db.change("suggestions/" + id, d).catch(fail);
const alertNote = t => { const n = $("note"); if (n) { n.textContent = t; n.style.display = "block"; } };
const flash = t => { const e = $("toast"); if (!e) return; e.textContent = t; e.classList.add("on"); setTimeout(() => e.classList.remove("on"), 2200); };

$("sugForm").onsubmit = e => { e.preventDefault(); const text = $("sugText").value.trim(); if (!text) return;
  save(nid(), { text, by: $("sugAnon").checked ? "" : meId(), at: Date.now(), likes: [], done: false });
  $("sugText").value = ""; $("sugAnon").checked = false; flash("وصل اقتراحك، شكرًا"); };
$("sugList").onclick = e => { const b = e.target.closest("button"); if (!b) return; const me = meId();
  if (b.dataset.like) { if (!me) return alertNote("اكتب اسمك فوق أول عشان تأيد"); const s = rows.find(x => x.id === b.dataset.like); if (!s) return;
    const likes = (s.likes || []).includes(me) ? s.likes.filter(x => x !== me) : [...(s.likes || []), me]; edit(s.id, { likes }); }
  if (b.dataset.done) { const s = rows.find(x => x.id === b.dataset.done); if (!s) return; edit(s.id, { done: !s.done }); }
  if (b.dataset.del) { if (armed !== b.dataset.del) { armed = b.dataset.del; draw(); setTimeout(() => { armed = ""; draw(); }, 4000); return; } armed = ""; db.del("suggestions/" + b.dataset.del).catch(fail); } };

draw();
db.listen("members", r => { names = Object.fromEntries(r.map(m => [m.id, m.name])); draw(); }, fail);
db.listen("suggestions", r => { rows = r; draw(); }, fail, { by: "at", max: 50 });
setInterval(draw, 60000);
