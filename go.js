// ينقل الشخص من العنوان القديم للجديد بنفس حسابه، برمز ينفع مرة وحدة
const NEW = "https://istirahatna.web.app/", V = "https://www.gstatic.com/firebasejs/12.19.0/", $ = i => document.getElementById(i), get = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const hash = location.hash, plain = NEW + (/^#[ja]=[A-Za-z0-9-]+$/.test(hash) ? hash : ""), gid = get("istiraha-group");
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), icon = navigator.standalone === true;
const go = u => { $("go").href = u; $("go").hidden = false; location.replace(u); }, late = p => Promise.race([p, new Promise((_, n) => setTimeout(() => n(new Error("late")), 12000))]);
async function ticket() {
  const [{ initializeApp }, A, F] = await Promise.all([import(V + "firebase-app.js"), import(V + "firebase-auth.js"), import(V + "firebase-firestore.js")]);
  const app = initializeApp({ apiKey: "AIzaSyA0X0t8ZOwltNxOORD4c1zo1drupYbmVRc", authDomain: "istirahatna-742f0.firebaseapp.com", projectId: "istirahatna-742f0", appId: "1:480607144256:web:850d9d72f46d434ff612a5" });
  const auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] }), fs = F.getFirestore(app); await auth.authStateReady(); const me = auth.currentUser; if (!me) return "";
  const d = await F.runTransaction(fs, t => t.get(F.doc(fs, "groups", gid, "devices", me.uid)), { maxAttempts: 2 }).catch(e => { if (/permission/.test(e.code || "")) return null; throw e; }); if (!d || !d.exists()) return "";
  const t = [...crypto.getRandomValues(new Uint8Array(24))].map(b => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b & 31]).join(""), { role, mid, code } = d.data();
  await F.setDoc(F.doc(fs, "moves", t), { gid, from: me.uid, at: F.serverTimestamp(), role, mid, code });
  // إشعارات العنوان القديم تنقفل عشان ما توصل مرتين
  try { const s = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription(); if (s) { await late(fetch("https://push.istirahatna.workers.dev/unsub", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: await me.getIdToken(), gid }) })); await s.unsubscribe(); } } catch {}
  return t;
}
const full = t => NEW + "#m=" + t + "&t=" + encodeURIComponent(get("ist-theme")) + (get("ist-auto") === "1" ? "&u=1" : "") + (/^#j=/.test(plain.slice(NEW.length)) ? "&" + plain.slice(NEW.length + 1) : "");
if (!gid) go(plain);
else if (ios && icon) { // الأيقونة القديمة بالآيفون ما تشارك حسابها مع Safari، فالنقل بالرمز
  $("m").textContent = "أيقونتك القديمة تحتاج تتبدل. حسابك محفوظ:"; $("ios").hidden = false;
  $("copy").onclick = async () => { $("copy").textContent = "لحظة…"; try { const t = await late(ticket()); if (!t) { go(plain); return; } const s = t.match(/.{4}/g).join("-"); $("out").innerHTML = '<div class="code"></div>'; $("out").firstChild.textContent = s; try { await navigator.clipboard.writeText(s); $("copy").textContent = "انتسخ، صالح نص ساعة"; } catch { $("copy").textContent = "انسخه من هنا"; } } catch { $("copy").textContent = "ما اشتغل، جرب مرة ثانية"; } };
} else {
  const run = async () => { try { const t = await late(ticket()); go(t ? full(t) : plain); } catch (e) { console.log(e); $("m").textContent = "ما قدرنا ننقل حسابك. تأكد من النت، ثم حدّث الصفحة."; $("go").textContent = "جرب مرة ثانية"; $("go").href = "#"; $("go").hidden = false; $("go").onclick = ev => { ev.preventDefault(); location.reload(); }; } };
  run();
}
