"use strict";
const $ = s => document.querySelector(s);
const DAYS = [["25", "五"], ["26", "六"], ["27", "日"]];
const W = 1080, H = 1350, R = 19.9;
/* 各區在地圖上的範圍：手機點一下會先放大到這一區 */
const AREAS = [[185,160,340,720],[740,160,900,720],[376,245,720,720],[160,875,372,1165],[765,900,855,1115],[392,875,690,1140]];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe = u => /^https?:\/\//i.test(u || "") ? u : "";
const linkName = u => /instagram\.com/.test(u) ? "Instagram" : /facebook\.com/.test(u) ? "Facebook" : "品牌連結";
const small = () => matchMedia("(max-width:860px),(max-aspect-ratio:1/1)").matches;
const store = {
  get(){ try { return JSON.parse(localStorage.getItem("lole-xmas-2026")) || []; } catch { return []; } },
  set(v){ try { localStorage.setItem("lole-xmas-2026", JSON.stringify(v)); } catch {} }
};
const byId = new Map(BRANDS.map(b => [b.id, b]));
const at = {}; // at[日期][攤位] = 品牌
DAYS.forEach(([d]) => at[d] = {});
BRANDS.forEach(b => Object.entries(b.pos).forEach(([d, n]) => at[d][n] = b));

const today = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Taipei"}).format(new Date());
const todayDay = (today.match(/^2026-12-(25|26|27)$/) || [])[1];
let day = todayDay || "25", cat = "", favOnly = false, query = "", sel = null;
const favs = new Set(store.get().filter(id => byId.has(id)));

$("#total").textContent = BRANDS.length;

/* ---------- 地圖：flat＝平面圖，solid＝立體圖，兩種用法相同 ---------- */
const map = $("#map"), stage = $("#stage"), svg = $("#svg");
/* 手機版品牌卡蓋住地圖下緣的高度 */
const covered = () => sel && small() ? Math.max(0, map.getBoundingClientRect().bottom - $("#card").getBoundingClientRect().top) : 0;
const flat = (() => {
  const node = {}, v = {x:0, y:0, s:.3}; let anim = 0;
  const init = () => {
    if (svg.childNodes.length) return;
    const im = stage.querySelector("img"); im.src = im.dataset.src;
    /* 先鋪一層奶油黃蓋住原圖上的編號，再畫每一攤 */
    svg.innerHTML = Object.values(BOOTHS).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20.3" fill="#fffab7"/>`).join("") + Object.entries(BOOTHS).map(([n, [x, y]]) =>
      `<g class="b" data-n="${n}"><circle cx="${x}" cy="${y}" r="17"/><circle class="ring" cx="${x}" cy="${y}" r="16"/><text x="${x}" y="${y}">${n}</text><circle class="todo" cx="${x + 13}" cy="${y - 13}" r="5.5" visibility="hidden"/></g>`).join("");
    svg.querySelectorAll(".b").forEach(g => node[g.dataset.n] = g);
  };
  /* 最小倍率＝填滿整個地圖框，四周不留白 */
  const fitS = () => Math.max(map.clientWidth / W, map.clientHeight / H);
  const apply = () => {
    v.s = Math.min(3, Math.max(fitS(), v.s));
    v.x = Math.min(0, Math.max(map.clientWidth - W * v.s, v.x));
    v.y = Math.min(0, Math.max(map.clientHeight - H * v.s - covered(), v.y));
    stage.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.s})`;
  };
  const stop = () => cancelAnimationFrame(anim);
  const fly = (x, y, s, now) => {
    stop();
    if (now || matchMedia("(prefers-reduced-motion:reduce)").matches){ Object.assign(v, {x, y, s}); return apply(); }
    const a = {...v}, t0 = performance.now();
    const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / 380)), e = 1 - (1 - k) ** 3;
      v.x = a.x + (x - a.x) * e; v.y = a.y + (y - a.y) * e; v.s = a.s + (s - a.s) * e; apply(); if (k < 1) anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step);
  };
  const center = (cx, cy, s, h = map.clientHeight, now) => fly(map.clientWidth / 2 - cx * s, h / 2 - cy * s, s, now);
  return {
    init, stop, view:v, resize(){ apply(); return true; },
    panBy(dx, dy){ v.x += dx; v.y += dy; apply(); },
    zoomBy(f, px = map.clientWidth / 2, py = map.clientHeight / 2){ stop(); const s = Math.min(3, Math.max(fitS(), v.s * f)), k = s / v.s; v.x = px - (px - v.x) * k; v.y = py - (py - v.y) * k; v.s = s; apply(); },
    fitAll:now => center(W / 2, H / 2, fitS(), undefined, now),
    focus(n, h){ const [x, y] = BOOTHS[n]; center(x, y, Math.max(v.s, small() ? 1.15 : 1), h); },
    tap(px, py, touch){
      const x = (px - v.x) / v.s, y = (py - v.y) / v.s;
      if (touch && R * 2 * v.s < 25){
        const a = AREAS.find(a => x > a[0] - 20 && x < a[2] + 20 && y > a[1] - 20 && y < a[3] + 20);
        if (a) center((a[0] + a[2]) / 2, (a[1] + a[3]) / 2, Math.min(map.clientWidth / (a[2] - a[0] + 24), map.clientHeight / (a[3] - a[1] + 24), 1.7));
        return;
      }
      let best = null, bd = R + 6;
      for (const [n, p] of Object.entries(BOOTHS)){ const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd){ bd = d; best = n; } }
      if (best) pickBooth(best);
    },
    setState(st){ for (const n in node){ const t = st[n];
      node[n].setAttribute("class", "b" + (t.off ? " off" : t.dim ? " dim" : "") + (t.sel ? " sel" : ""));
      node[n].querySelector(".todo").setAttribute("visibility", t.todo ? "visible" : "hidden"); } }
  };
})();
let solid = null, mode = "", loading = null, touched = false;
const M = () => mode === "solid" ? solid : mode === "flat" ? flat : null;
function useMode(m){
  mode = m; const three = m === "solid";
  stage.hidden = three; $("#wait").hidden = true; map.classList.toggle("is-solid", three);
  if (!three) flat.init();
  $("#mode").hidden = !solid; $("#mode").textContent = three ? "平面" : "立體";
  drawMap();
  if (M().resize()){ if (sel) focusBooth(); else M().fitAll(true); }
}
/* 立體地圖的檔案同時下載；停在首頁時先在背景抓好 */
let files = null;
const warm = () => files ||= (() => {
  const kitFile = fetch("kit.glb").then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }); kitFile.catch(() => {});
  const engine = import("./map3d.js?v=6"); engine.catch(() => {});
  return {kitFile, engine};
})();
/* 第一次打開地圖才啟動立體引擎；裝置不支援或載太久，就先用平面地圖 */
function loadMap(){
  if (mode){ if (M().resize() && sel) focusBooth(); return; }
  if (loading) return;
  if (new URLSearchParams(location.search).has("flat")) return useMode("flat");
  let late = false;
  const giveUp = setTimeout(() => { late = true; if (!mode) useMode("flat"); }, 12000);
  loading = warm().engine.then(m => m.create(map, {booths:BOOTHS, areas:AREAS, kitFile:files.kitFile, onPick:pickBooth,
    onLost(){ if (solid){ solid.destroy(); solid = null; } if (mode !== "flat") useMode("flat"); $("#mode").hidden = true; }}))
    .then(s => { solid = s; clearTimeout(giveUp); if (late && (touched || sel)){ map.classList.remove("is-solid"); $("#mode").hidden = false; $("#mode").textContent = "立體"; } else useMode("solid"); })
    .catch(e => { console.warn("立體地圖無法使用，改用平面地圖", e); clearTimeout(giveUp); solid = null; if (mode !== "flat") useMode("flat"); });
}
function pickBooth(n){
  const b = at[day][n];
  if (b) return select(b.id);
  toast(DAYS.some(([d]) => at[d][n]) ? `${n} 今日空攤（12/${day}）` : `${n} 沒有品牌`);
}
const pts = new Map(); let moved = false, start = null, pinch = 0, twist = 0, turned = 0;
const rel = e => { const r = map.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
map.addEventListener("pointerdown", e => {
  if (e.target.closest("button") || !M()) return;
  touched = true; M().stop(); map.setPointerCapture(e.pointerId); pts.set(e.pointerId, rel(e));
  if (pts.size === 1){ moved = false; start = rel(e); }
  if (pts.size === 2){ moved = true; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); twist = Math.atan2(b[1] - a[1], b[0] - a[0]); turned = 0; }
});
map.addEventListener("pointermove", e => {
  const old = pts.get(e.pointerId); if (!old || !M()) return;
  const p = rel(e); pts.set(e.pointerId, p);
  if (Math.hypot(p[0] - start[0], p[1] - start[1]) > 7) moved = true;
  if (pts.size === 2){
    const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    M().panBy((p[0] - old[0]) / 2, (p[1] - old[1]) / 2);
    if (pinch) M().zoomBy(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d;
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]); let dt = t - twist; dt -= Math.round(dt / Math.PI / 2) * Math.PI * 2; twist = t; turned += dt;
    if (M().turnBy && Math.abs(turned) > .12) M().turnBy(dt, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); // 轉超過約 7 度才開始，避免縮放時誤轉
  } else if (M().turnBy && e.pointerType === "mouse" && (e.buttons & 2 || e.shiftKey)){ moved = true; M().turnBy((old[0] - p[0]) * .006);
  } else if (moved){ map.classList.add("drag"); M().panBy(p[0] - old[0], p[1] - old[1]); }
});
const lift = e => {
  if (!pts.delete(e.pointerId)) return;
  map.classList.remove("drag");
  if (e.type === "pointerup" && !moved && !pts.size && M()) M().tap(...rel(e), e.pointerType !== "mouse");
};
map.addEventListener("pointerup", lift); map.addEventListener("pointercancel", lift);
/* 避免同一次點擊又按到剛彈出的品牌卡 */
map.addEventListener("touchend", e => { if (!e.target.closest("button")) e.preventDefault(); }, {passive:false});
map.addEventListener("wheel", e => { e.preventDefault(); if (M()) M().zoomBy(Math.exp(-e.deltaY * .0016), ...rel(e)); }, {passive:false});
$("#zin").onclick = () => M()?.zoomBy(1.5); $("#zout").onclick = () => M()?.zoomBy(1 / 1.5); $("#zfit").onclick = () => M()?.fitAll();
map.addEventListener("contextmenu", e => e.preventDefault());
$("#tl").onclick = () => M()?.turnStep?.(-.26); $("#tr").onclick = () => M()?.turnStep?.(.26);
$("#mode").onclick = () => useMode(mode === "solid" ? "flat" : "solid");

/* ---------- 篩選 ---------- */
const norm = s => String(s).toLowerCase().normalize("NFKC").replace(/\s+/g, "");
const boothQ = q => { const m = norm(q).match(/^([a-e])0?(\d{1,2})$/); return m ? m[1].toUpperCase() + m[2].padStart(2, "0") : ""; };
BRANDS.forEach(b => b.hay = norm([b.name, b.cat, b.items, b.desc].join("|")));
function hit(b){
  if (cat && b.cat !== cat) return false;
  if (favOnly && !favs.has(b.id)) return false;
  if (!query) return true;
  const n = boothQ(query);
  return n ? Object.values(b.pos).includes(n) : b.hay.includes(norm(query));
}
const first = b => b.pos[day] || Object.values(b.pos)[0];

/* ---------- 畫面 ---------- */
function drawDays(){
  $("#days").innerHTML = DAYS.map(([d, w]) => `<button type="button" data-d="${d}" aria-pressed="${d === day}"><b>12/${d}</b>${d === todayDay ? "<em>今天</em>" : `週${w}`}</button>`).join("");
}
function drawChips(){
  const c = {}; BRANDS.forEach(b => { if (b.pos[day]) c[b.cat] = (c[b.cat] || 0) + 1; });
  const cats = [...new Set(BRANDS.map(b => b.cat))].sort((a, b) => (c[b] || 0) - (c[a] || 0));
  $("#chips").innerHTML = `<button type="button" class="fav" data-fav aria-pressed="${favOnly}">待辦清單 ${favs.size}</button>`
    + `<button type="button" data-c="" aria-pressed="${!cat}">全部</button>`
    + cats.map(k => `<button type="button" data-c="${esc(k)}" aria-pressed="${k === cat}">${esc(k)} ${c[k] || 0}</button>`).join("");
}
const row = b => { const n = b.pos[day];
  const sub = n ? b.items.replace(/\s*\n\s*/g, "、") : "改到 " + Object.entries(b.pos).map(([d, p]) => `12/${d} ${p}`).join("、");
  return `<div class="row${b.id === sel ? " on" : ""}" data-id="${esc(b.id)}"><button type="button" class="open"><span class="no${n ? "" : " away"}">${n || "—"}</span><span class="tx"><span class="nm">${esc(b.name)}</span><span class="it">${esc(n ? sub : sub.replace("改到", "出攤日："))}</span></span></button><button type="button" class="star" aria-pressed="${favs.has(b.id)}" aria-label="把 ${esc(b.name)} 加入待辦清單"><span class="box">✓</span></button></div>`; };
function drawList(){
  const all = BRANDS.filter(hit).sort((a, b) => first(a).localeCompare(first(b)));
  const on = all.filter(b => b.pos[day]), off = (query || favOnly) ? all.filter(b => !b.pos[day]) : [];
  let html = "", z = "";
  on.forEach(b => { const k = b.pos[day][0]; if (k !== z){ z = k; html += `<h2 class="zone">${k} 區</h2>`; } html += row(b); });
  if (off.length) html += `<h2 class="zone">12/${day} 沒出攤</h2>` + off.map(row).join("");
  if (!html) html = `<p class="empty">${favOnly && !favs.size ? "待辦清單還是空的。<br>勾選品牌右邊的方框，就會收進這裡。" : "找不到符合的品牌，換個關鍵字或品類試試。"}</p>`;
  $("#list").innerHTML = html;
  $("#count").textContent = `12/${day} 有 ${on.length} 家${cat || query || favOnly ? "符合" : "品牌出攤"}`;
}
function drawMap(){
  $("#hint").textContent = small() ? "點一區放大，再點攤位" : "點攤位看品牌，灰色是當天空攤";
  if (!M()) return;
  const filtering = !!(cat || query || favOnly), st = {};
  for (const n in BOOTHS){ const b = at[day][n], ok = !!b && filtering && hit(b);
    st[n] = {off:!b, dim:!!b && filtering && !ok, hit:ok, sel:!!b && b.id === sel, todo:!!b && favs.has(b.id), name:b ? b.name : ""}; }
  M().setState(st);
}
function drawCard(){
  document.body.classList.toggle("has-card", !!sel);
  const c = $("#card"), b = byId.get(sel);
  if (!b){ c.hidden = true; return; }
  const u = safe(b.link);
  c.innerHTML = `<button type="button" class="x" aria-label="關閉">×</button>
    <h2>${esc(b.name)}</h2><p class="meta">${esc(b.cat)}${b.year ? `，創立於 ${esc(b.year)} 年` : ""}</p>
    <div class="where">${DAYS.map(([d, w]) => b.pos[d] ? `<button type="button" data-d="${d}" aria-pressed="${d === day}">12/${d} 週${w}<b>${b.pos[d]}</b></button>` : `<span>12/${d} 週${w}<b>沒出攤</b></span>`).join("")}</div>
    <h3>販售項目</h3><p class="body clamp">${esc(b.items)}</p>
    <h3>品牌介紹</h3><p class="body clamp">${esc(b.desc)}</p>
    <div class="acts">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${linkName(u)}</a>` : ""}
    <button type="button" data-star aria-pressed="${favs.has(b.id)}"><span class="box">✓</span>待辦清單</button>
    <button type="button" data-share>複製連結</button>${view === "brands" && b.pos[day] ? `<button type="button" data-map>在地圖上看</button>` : ""}</div>`;
  c.hidden = false; c.scrollTop = 0;
  c.querySelectorAll(".clamp").forEach(p => { if (p.scrollHeight > p.clientHeight + 2) p.insertAdjacentHTML("afterend", `<button type="button" class="more">看全部</button>`); });
}
function drawFiles(){ const k = BRANDS.filter(b => b.pos[day]).length; $("#f-map").textContent = `12/${day} ${day === todayDay ? "今天" : ""}有 ${k} 家出攤`; $("#f-brands").textContent = `三天共 ${BRANDS.length} 家，可以搜尋和分類`; }
function draw(){ drawFiles(); drawDays(); drawChips(); drawList(); drawMap(); }

/* ---------- 動作 ---------- */
function focusBooth(){
  const n = byId.get(sel)?.pos[day]; if (!n) return;
  if (view === "map" && M()) M().focus(n, small() ? Math.max(120, map.clientHeight - covered()) : map.clientHeight);
  const on = $("#list .on"), l = $("#list");
  if (on && !small() && view === "map"){ const a = on.getBoundingClientRect(), b = l.getBoundingClientRect(); if (a.top < b.top + 36 || a.bottom > $("#card").getBoundingClientRect().top) l.scrollTop += a.top - b.top - 44; }
}
const setHash = h => history.replaceState(null, "", "#" + h);
function select(id){
  const b = byId.get(id); if (!b) return;
  sel = id;
  if (!b.pos[day]) day = Object.keys(b.pos)[0];
  draw(); drawCard(); if (view === "map") M()?.resize(); focusBooth(); setHash(encodeURIComponent(id));
}
function close(){ sel = null; draw(); drawCard(); setHash(view); if (view === "map") M()?.resize(); }

/* ---------- 換頁：網址 #map、#brands、#info；其他當成品牌代碼或攤位編號 ---------- */
const VIEWS = ["home", "map", "brands", "info"];
let view = "home";
function show(v){
  view = v; document.body.dataset.view = v; scrollTo(0, 0);
  document.querySelectorAll(".views a").forEach(a => a.getAttribute("href") === "#" + v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (sel && v !== "map" && v !== "brands") sel = null;
  drawCard(); drawList(); if (v === "map") loadMap(); else M()?.stop();
}
function route(){
  let h = ""; try { h = decodeURIComponent(location.hash.slice(1)); } catch {}
  if (!h || VIEWS.includes(h)){ if (sel){ sel = null; draw(); } return show(h || "home"); }
  const n = boothQ(h), b = byId.get(h) || at[day][n] || DAYS.map(([d]) => at[d][n]).find(Boolean);
  if (!b) return show("home");
  sel = b.id; if (!b.pos[day]) day = Object.keys(b.pos)[0];
  draw(); show("map"); if (M()){ M().resize(); focusBooth(); }
}
/* 點文件夾：抽出來變成整頁 */
$(".files").onclick = e => {
  const f = e.target.closest(".file");
  if (!f || e.metaKey || e.ctrlKey || !document.startViewTransition || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  e.preventDefault(); const page = $("#page"); f.style.viewTransitionName = "sheet";
  const t = document.startViewTransition(() => { f.style.viewTransitionName = ""; page.style.viewTransitionName = "sheet"; history.pushState(null, "", f.getAttribute("href")); route(); });
  t.finished.finally(() => page.style.viewTransitionName = "");
};
function setDay(d){
  day = d;
  if (sel && !byId.get(sel).pos[d]) { sel = null; setHash(view); }
  draw(); drawCard(); if (sel) focusBooth();
}
function toggle(id){ favs.has(id) ? favs.delete(id) : favs.add(id); store.set([...favs]); draw(); }
function toast(t){ const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2000); }

$("#days").onclick = e => { const b = e.target.closest("[data-d]"); if (b) setDay(b.dataset.d); };
$("#chips").onclick = e => { const b = e.target.closest("button"); if (!b) return;
  const x = $("#chips").scrollLeft;
  if ("fav" in b.dataset) favOnly = !favOnly; else cat = b.dataset.c === cat ? "" : b.dataset.c;
  draw(); $("#chips").scrollLeft = x; };
$("#q").oninput = e => { query = e.target.value.trim(); drawList(); drawMap(); };
$("#list").onclick = e => { const r = e.target.closest(".row"); if (!r) return; e.target.closest(".star") ? toggle(r.dataset.id) : select(r.dataset.id); };
$("#card").onclick = async e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.matches(".x")) return close();
  if (t.dataset.d) return setDay(t.dataset.d);
  if (t.matches(".more")){ const p = t.previousElementSibling, open = p.classList.toggle("clamp"); t.textContent = open ? "看全部" : "收合"; return; }
  if ("star" in t.dataset){ toggle(sel); t.setAttribute("aria-pressed", favs.has(sel)); return; }
  if ("map" in t.dataset){ const id = sel; setHash("brands"); history.pushState(null, "", "#" + encodeURIComponent(id)); return route(); }
  if ("share" in t.dataset){ try { await navigator.clipboard.writeText(location.href); toast("已複製品牌連結"); } catch { toast("無法複製，請直接複製網址"); } }
};
addEventListener("keydown", e => { if (e.key === "Escape" && sel) close(); });
let lastW = innerWidth;
addEventListener("resize", () => { const wide = innerWidth !== lastW; lastW = innerWidth; if (view !== "map" || !M()) return; M().resize(); drawMap(); if (wide) sel ? focusBooth() : M().fitAll(true); });
addEventListener("hashchange", route); addEventListener("popstate", route);
draw(); route();
/* 首頁畫面先出來，再抓立體地圖；開省流量模式就不預抓 */
if (!navigator.connection?.saveData && !new URLSearchParams(location.search).has("flat")){
  if (document.readyState === "complete") setTimeout(warm, 300); else addEventListener("load", () => setTimeout(warm, 300));
}
