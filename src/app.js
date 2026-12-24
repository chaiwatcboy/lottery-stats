// ================= สถานะ =================
let draws = [];
let page = 0, sel = -1, searchQ = '';
let score = 0, total = 0, answered = false;
let currentTab = 'home';
const PER = 8;

// ================= ตัวช่วย =================
const $ = id => document.getElementById(id);
function rndInt(max){
  const a = new Uint32Array(1), lim = Math.floor(2**32 / max) * max;
  do { crypto.getRandomValues(a); } while (a[0] >= lim);
  return a[0] % max;
}
const rnd = n => String(rndInt(10**n)).padStart(n,'0');
const p2 = n => String(n).padStart(2,'0');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmt = n => Math.round(n).toLocaleString('th-TH');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const argmax = arr => { let k = 0; for (let i = 1; i < arr.length; i++) if (arr[i] > arr[k]) k = i; return k; };
const TH_M = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const TH_D = ['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
function thDate(iso){ const [y,m,d] = iso.split('-'); return `${+d} ${TH_M[+m-1]} ${+y+543}`; }
const BALL_COLORS = ['#ff5a52','#ff9433','#ffc61a','#a3e635','#2fd07f','#22c3b6','#38b6ff','#6b8cff','#b57bff','#ff6fb5'];
const ballHTML = (d, cls) => `<span class="ball${cls ? ' '+cls : ''}" style="background:radial-gradient(circle at 35% 30%,#fff,${BALL_COLORS[d]} 45%)">${d}</span>`;
const ballsOf = (s, cls) => [...s].map(c => ballHTML(+c, cls)).join('');
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// จำค่าเล็ก ๆ ไว้ในเครื่อง (อ่าน/เขียนไม่ได้ก็ใช้งานต่อได้)
const mem = {
  get(k, def){ try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const baht = n => `${n < 0 ? '−' : ''}฿${fmt(Math.abs(n))}`;
// แจ้งผลสั้น ๆ เหนือเมนูล่าง ถ้ามี undo จะมีปุ่มย้อนกลับ
let toastTimer = null;
function toast(text, undo, label = 'ย้อนกลับ'){
  const t = $('toast'); clearTimeout(toastTimer);
  const hide = () => t.classList.remove('show');
  t.innerHTML = '<span></span>'; t.firstChild.textContent = text;
  if (undo) {
    const b = document.createElement('button'); b.textContent = label;
    b.onclick = () => { hide(); undo(); }; t.append(b);
  }
  t.classList.add('show'); toastTimer = setTimeout(hide, undo ? 7000 : 2800);
}
// กล่องสถานะแบบเดียวทั้งแอป: win | lose | warn | err | empty | load
const STATE_ICO = { win:'✓', lose:'–', warn:'!', err:'✕', empty:'?', load:'' };
const state = (kind, title, body = '', action = '') =>
  `<div class="state ${kind}"${kind === 'err' ? ' role="alert"' : ''}><i aria-hidden="true">${STATE_ICO[kind]}</i><div><b>${title}</b>${body ? `<div>${body}</div>` : ''}${action}</div></div>`;
const loadingBox = state('load', 'กำลังตรวจรางวัลให้ครบทุกชั้น');
// ดึงไฟล์ในเว็บ ไม่รอเกิน 10 วินาที
async function getText(url){
  const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
  try { const r = await fetch(url, { cache:'no-cache', signal:c.signal }); return r.ok ? await r.text() : ''; }
  finally { clearTimeout(t); }
}
// ปัดนิ้วแนวนอน: fn(-1) = ปัดซ้าย, fn(1) = ปัดขวา
function onSwipe(el, fn){
  let x = 0, y = 0;
  el.addEventListener('touchstart', e => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive:true });
  el.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)*2) fn(Math.sign(dx), e);
  }, { passive:true });
}

// ---- สถิติ ----
function gammaln(x){
  const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t);
  let s = 1.000000000190015; for (const k of c) s += k / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}
// Q(a,x) = 1 - P(a,x) ฟังก์ชันแกมมาไม่สมบูรณ์ส่วนบน
function gammaQ(a, x){
  if (x <= 0) return 1;
  const lead = Math.exp(-x + a*Math.log(x) - gammaln(a));
  if (x < a + 1) {
    let ap = a, sum = 1/a, del = sum;
    for (let n = 0; n < 1000; n++) { ap++; del *= x/ap; sum += del; if (Math.abs(del) < Math.abs(sum)*1e-13) break; }
    return Math.max(0, 1 - sum*lead);
  }
  let b = x + 1 - a, c = 1e300, d = 1/b, h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i*(i-a); b += 2;
    d = an*d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an/c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1/d; const del = d*c; h *= del; if (Math.abs(del-1) < 1e-13) break;
  }
  return lead*h;
}
const chiP = (chi, df) => gammaQ(df/2, chi/2);
function normP2(z){ // p-value สองทาง
  const t = 1/(1 + 0.2316419*Math.abs(z)), d = 0.3989422804*Math.exp(-z*z/2);
  return Math.min(1, 2*d*t*(0.319381530 + t*(-0.356563782 + t*(1.781477937 + t*(-1.821255978 + t*1.330274429)))));
}
function chiTest(obs){
  const n = obs.reduce((a,b) => a+b, 0), e = n/obs.length;
  const chi = obs.reduce((s,o) => s + (o-e)**2/e, 0);
  return { chi, df: obs.length-1, p: chiP(chi, obs.length-1), e };
}
function binomTail(N, p, h){ // P(X >= h)
  if (h <= 0) return 1;
  let lp = N*Math.log(1-p), s = 0;
  for (let x = 0; x <= N; x++) { if (x >= h) s += Math.exp(lp); lp += Math.log((N-x)/(x+1)) + Math.log(p/(1-p)); }
  return Math.min(1, s);
}
const fmtP = p => p < 0.001 ? '< 0.001' : p.toFixed(3);

// ---- กราฟ ----
const hasChart = typeof Chart !== 'undefined';
const charts = {};
if (!hasChart) $('chartWarn').style.display = 'block';
function chartTheme(){
  if (!hasChart) return;
  Chart.defaults.color = cssVar('--muted');
  Chart.defaults.borderColor = cssVar('--line');
  Chart.defaults.font.family = 'Figtree, "IBM Plex Sans Thai", sans-serif';
}
function drawChart(id, cfg){
  if (!hasChart) return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart($(id), cfg);
}
function clearChart(id){ if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

// ================= ธีม =================
function setTheme(t){
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  try { t ? localStorage.setItem('theme', t) : localStorage.removeItem('theme'); } catch {}
  const dark = isDark();
  $('themeBtn').innerHTML = `<svg class="i"><use href="#i-${dark ? 'sun' : 'moon'}"/></svg>`;
  document.querySelector('meta[name=theme-color]').content = dark ? '#0b0d11' : '#ffffff';
  chartTheme(); renderTab(currentTab);
}
const isDark = () => document.documentElement.dataset.theme === 'dark' ||
  (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
$('themeBtn').onclick = () => setTheme(isDark() ? 'light' : 'dark');

// ================= แท็บ =================
const TABS = ['home','check','explore','formula','sim','game','rng','data'];
function showTab(name, noHash){
  if (!TABS.includes(name)) name = 'home';
  currentTab = name;
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.id === name));
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  const inMore = ['sim','game','rng','data'].includes(name);
  $('moreBtn').classList.toggle('active', inMore);
  openSheet(false);
  if (!noHash && location.hash !== '#'+name) history.replaceState(null, '', '#'+name);
  window.scrollTo({ top: 0 });
  renderTab(name);
}
// ไม่มีข้อมูลงวด: ทุกหน้าที่ต้องใช้แสดงกล่องเดียวกัน พร้อมทางออกปุ่มเดียว
const emptyDraws = () => state('empty', 'ยังไม่มีผลรางวัลในแอป', 'โหลดผลจริงย้อนหลังทุกงวดได้ทันที ไม่ต้องใช้อินเทอร์เน็ต', '<button class="btn" onclick="loadReal()">โหลดผลรางวัลจริง</button>');
function renderEmpty(){
  document.body.classList.toggle('nodraws', !draws.length);
  if (!draws.length) document.querySelectorAll('.emptybox').forEach(b => b.innerHTML = emptyDraws());
}
function renderTab(name){
  renderEmpty();
  if (name === 'home' || name === 'check') cta(name === 'home' ? 'qtk' : 'tk');
  if (name === 'home') renderHomeMine();
  if (name === 'check') renderMine();
  if (name === 'home') renderHome();
  if (name === 'explore') renderExplore();
  if (name === 'formula') runFormulas();
  if (name === 'game' && !$('choices').children.length) newRound();
  if (name === 'sim') renderSim();
  if (name === 'data') { renderFresh(); renderPush(); }
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
function openSheet(on){ $('sheet').classList.toggle('open', on); $('moreBtn').setAttribute('aria-expanded', on); }
$('moreBtn').onclick = () => openSheet(!$('sheet').classList.contains('open'));
$('sheet').onclick = e => { if (e.target === $('sheet')) openSheet(false); };
{ let y = 0;   // ปัดลงเพื่อปิด
  $('sheet').addEventListener('touchstart', e => { y = e.touches[0].clientY; }, { passive:true });
  $('sheet').addEventListener('touchend', e => { if (e.changedTouches[0].clientY - y > 60) openSheet(false); }, { passive:true }); }
// ไปที่แท็บ แล้วเปิดหัวข้อที่ต้องการให้เลย
function goTo(tab, id){
  showTab(tab);
  const el = id && $(id); if (!el) return;
  if (el.tagName === 'DETAILS') el.open = true;
  el.scrollIntoView({ block:'start' });
}
// กราฟที่อยู่ในหัวข้อที่พับไว้ ต้องวัดขนาดใหม่ตอนเปิด
document.addEventListener('toggle', e => {
  if (e.target.open) e.target.querySelectorAll('canvas').forEach(c => { if (charts[c.id]) charts[c.id].resize(); });
}, true);
// ---- คีย์ลัด ----
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('keys').open || $('scan').open) return;
  if (e.key === 'Escape') { openSheet(false); return; }
  if (e.target.closest && e.target.closest('input,select,textarea')) return;
  const game = currentTab === 'game', side = { ArrowLeft:0, ArrowRight:1 }[e.key];
  if (e.key === '/') { e.preventDefault(); if (currentTab !== 'home') showTab('check'); const i = $(currentTab === 'home' ? 'qtk' : 'tk'); i.focus(); i.select(); }
  else if (e.key === '?') $('keys').showModal();
  else if (e.key === 's') { if (currentTab !== 'home') showTab('check'); openScan(currentTab === 'home' ? 'qtk' : 'tk'); }
  else if (/^[1-8]$/.test(e.key)) showTab(TABS[e.key - 1]);
  else if (side !== undefined && game) { const b = $('choices').children[side]; if (b && b.click) b.click(); }
  else if (side !== undefined && currentTab === 'explore') step(side ? -1 : 1);
  else if (e.key === 'Enter' && game && answered) { e.preventDefault(); newRound(); }
});
addEventListener('hashchange', () => showTab(location.hash.slice(1), true));

// ================= ข้อมูล =================
const isDraw = d => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && /^\d{6}$/.test(d.first) &&
  Array.isArray(d.f3) && d.f3.every(x => /^\d{3}$/.test(x)) &&
  Array.isArray(d.b3) && d.b3.every(x => /^\d{3}$/.test(x)) && /^\d{2}$/.test(d.b2);

function loadStored(){
  try {
    const raw = JSON.parse(localStorage.getItem('draws') || '[]');
    return Array.isArray(raw) ? raw.filter(isDraw) : [];
  } catch { return []; }
}
function getSrc(){ try { return localStorage.getItem('drawsSrc') || ''; } catch { return ''; } }
function save(msg, src){
  try {
    localStorage.setItem('draws', JSON.stringify(draws));
    if (src) localStorage.setItem('drawsSrc', src);
  } catch { msg = (msg || `มีข้อมูล ${draws.length} งวด`) + ' (บันทึกลงเครื่องไม่ได้ ข้อมูลจะหายเมื่อปิดหน้า)'; }
  $('dataStatus').textContent = msg || `มีข้อมูล ${draws.length} งวด`;
  sel = -1; page = 0; searchQ = ''; $('q').value = ''; $('searchInfo').textContent = '';
  resetGame(); fillCheckDraws(); invalidate();
  renderTab(currentTab);
}
function parseDate(s){
  let r, y, m, d;
  if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = r;
  else if ((r = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, d, m, y] = r;
  else return null;
  y = +y; m = +m; d = +d;
  if (y > 2400) y -= 543;
  const dt = new Date(Date.UTC(y, m-1, d));
  if (dt.getUTCMonth() !== m-1 || dt.getUTCDate() !== d) return null;
  return `${y}-${p2(m)}-${p2(d)}`;
}
function parseCSV(text){
  const byDate = new Map(); let bad = 0, dup = 0;
  text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach((line, idx) => {
    const p = line.split(',').map(s => s.trim());
    const date = parseDate(p[0] || ''), first = p[1] || '';
    if (!date && idx === 0) return;
    const cells = a => a.flatMap(x => (x || '').split(/\s+/)).filter(Boolean);
    const d = { date, first, f3: cells([p[2], p[3]]), b3: cells([p[4], p[5]]), b2: p[6] || '' };
    if (!isDraw(d)) { bad++; return; }
    if (byDate.has(date)) dup++;
    byDate.set(date, d);
  });
  return { byDate, bad, dup };
}
// opts: merge = รวมกับข้อมูลเดิม, silent = ไม่ถาม, src = แหล่งข้อมูล, msg = ข้อความ
function loadCSV(text, opts = {}){
  const { byDate, bad, dup } = parseCSV(typeof text === 'string' ? text : $('csv').value);
  if (!byDate.size) { $('dataStatus').innerHTML = '<span class="err">อ่านข้อมูลที่วางไม่ได้ ลองเทียบกับตัวอย่าง ข้อมูลเดิมยังอยู่ครบ</span>'; return; }
  const extra = (bad ? ` · ข้าม ${bad} บรรทัดที่รูปแบบไม่ถูกต้อง` : '') + (dup ? ` · พบวันที่ซ้ำ ${dup} บรรทัด (ใช้บรรทัดหลังสุด)` : '');
  if (opts.merge) {
    const all = new Map(draws.map(d => [d.date, d]));
    let added = 0, changed = 0;
    byDate.forEach((d, k) => { if (!all.has(k)) added++; else if (JSON.stringify(all.get(k)) !== JSON.stringify(d)) changed++; all.set(k, d); });
    draws = [...all.values()].sort((a,b) => a.date.localeCompare(b.date));
    save(opts.msg || `เพิ่ม ${added} งวด แก้ ${changed} งวด รวมเป็น ${draws.length} งวด` + extra, opts.src || (getSrc().startsWith('real') ? editVer() : 'user'));
    return { added, changed };
  }
  const snap = snapshot();
  draws = [...byDate.values()].sort((a,b) => a.date.localeCompare(b.date));
  save((opts.msg || `นำเข้า ${draws.length} งวด`) + extra, opts.src || 'user');
  if (snap.d.length && !opts.silent) toast(`ใช้ข้อมูลใหม่ ${draws.length} งวดแทนของเดิมแล้ว`, () => restore(snap));
}

// ---- ผลรางวัลจริง: ฝังในแอป และโหลดชุดใหม่จาก data/draws.csv เมื่อเปิดจากเว็บ ----
const EMBED_CSV = `__REAL_CSV__`;
let realCsv = EMBED_CSV, REAL = [];
const realVer = () => `real:${REAL.at(-1)}:${REAL.length}`;
const editVer = () => realVer().replace('real:', 'real+:');   // ผลจริงที่ผู้ใช้เพิ่ม/แก้เอง ยังรับงวดใหม่อัตโนมัติ
function setReal(csv){ realCsv = csv.trim(); REAL = realCsv.split('\n').slice(1).map(l => l.slice(0,10)).filter(Boolean); }
setReal(EMBED_CSV);
function loadReal(silent){
  loadCSV(realCsv, { silent, src: realVer(), msg: `โหลดผลรางวัลจริง ${REAL.length} งวด (ถึง ${thDate(REAL.at(-1))})` });
}
const newerReal = () => { const max = draws.length ? draws.at(-1).date : ''; return REAL.filter(d => d > max).length; };
function mergeNewReal(){
  const max = draws.at(-1).date;
  loadCSV(realCsv.split('\n').filter((l,i) => i === 0 || l.slice(0,10) > max).join('\n'), { merge: true });
}
function addDraw(){
  const v = id => $(id).value.trim();
  const d = { date:v('nDate'), first:v('nFirst'), f3:[v('nF3a'),v('nF3b')].filter(Boolean), b3:[v('nB3a'),v('nB3b')].filter(Boolean), b2:v('nB2') };
  if (!isDraw(d) || !parseDate(d.date)) { $('addMsg').innerHTML = '<span class="err">ยังไม่ครบ ต้องมีวันที่ รางวัลที่ 1 (6 หลัก) และ 2 ตัวท้าย ส่วน 3 ตัวใส่ช่องละ 3 หลัก</span>'; return; }
  const r = loadCSV(`date\n${d.date},${d.first},${d.f3[0]||''},${d.f3[1]||''},${d.b3[0]||''},${d.b3[1]||''},${d.b2}`, { merge: true });
  $('addMsg').textContent = '';
  toast(`${r && r.added ? 'เพิ่ม' : 'แก้'}ผลงวด ${thDate(d.date)} แล้ว`);
  ['nFirst','nF3a','nF3b','nB3a','nB3b','nB2'].forEach(id => $(id).value = '');
}
function exportCSV(){
  if (!draws.length) return;
  const two = a => a.length > 2 ? [a.slice(0, Math.ceil(a.length/2)).join(' '), a.slice(Math.ceil(a.length/2)).join(' ')] : [a[0]||'', a[1]||''];
  const csv = 'date,first,f3_1,f3_2,b3_1,b3_2,b2\n' + draws.map(d => [d.date, d.first, ...two(d.f3), ...two(d.b3), d.b2].join(',')).join('\n') + '\n';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = `lottery-${draws[0].date}-to-${draws.at(-1).date}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
}
// เก็บข้อมูลก่อนแทนที่ เพื่อกดย้อนกลับได้
const snapshot = () => ({ d: draws.slice(), src: getSrc() });
function restore(s){ draws = s.d; save(`ย้อนกลับแล้ว ใช้ข้อมูลเดิม ${draws.length} งวด`, s.src || 'user'); toast('ย้อนกลับเป็นข้อมูลเดิมแล้ว'); }
function genSample(){
  const snap = snapshot();
  draws = [];
  const yNow = new Date().getFullYear();
  for (let y = yNow - 29; y <= yNow; y++) for (let m = 1; m <= 12; m++) for (const d of [1,16])
    draws.push({ date:`${y}-${p2(m)}-${p2(d)}`, first:rnd(6), f3:[rnd(3),rnd(3)], b3:[rnd(3),rnd(3)], b2:rnd(2) });
  save(`สร้างข้อมูลจำลอง ${draws.length} งวด (เลขสุ่ม ไม่ใช่ผลจริง)`, 'sample');
  toast('เปลี่ยนเป็นเลขสุ่มแล้ว ไม่ใช่ผลจริง', snap.d.length ? () => restore(snap) : null);
}
function clearData(){
  if (!draws.length) return;
  const snap = snapshot();
  draws = []; save('ล้างข้อมูลแล้ว', 'user');
  toast(`ลบ ${snap.d.length} งวดแล้ว`, () => restore(snap));
}

// ---- งวดถัดไป ----
const todayISO = () => { const t = new Date(); return `${t.getFullYear()}-${p2(t.getMonth()+1)}-${p2(t.getDate())}`; };
function nextNominal(iso){
  const [y,m,d] = iso.split('-').map(Number);
  // งวดวันที่ 1 ที่เลื่อนมาออกปลายเดือนก่อน เช่น 30 ธ.ค., 31 ก.ค. → งวดถัดไปคือวันที่ 16 ของเดือนหน้า
  if (d >= 28) return m === 12 ? `${y+1}-01-16` : `${y}-${p2(m+1)}-16`;
  // d 14–15 คืองวดวันที่ 16 ที่ออกเร็วขึ้น
  if (d < 14) return `${y}-${p2(m)}-16`;
  return m === 12 ? `${y+1}-01-01` : `${y}-${p2(m+1)}-01`;
}
// วันออกรางวัลที่ประกาศแล้ว (ใช้ก่อนการเดาจากรอบปกติ) — ที่มา: ข่าวกองสลาก ธ.ค. 2569
const SCHEDULE = ['2027-01-02', '2027-01-17'];
// วันที่มักเลื่อน: 1 ม.ค. → 2 ม.ค. (ปีใหม่), 16 ม.ค. → 17 ม.ค. (วันครู), 1 พ.ค. → 2 พ.ค. (วันแรงงาน)
function likelyDate(nom){
  const [y,m,d] = nom.split('-').map(Number);
  if (m === 1 && d === 1) return `${y}-01-02`;
  if (m === 1 && d === 16) return `${y}-01-17`;
  if (m === 5 && d === 1) return `${y}-05-02`;
  return nom;
}
function nextDrawInfo(){
  if (!draws.length) return null;
  const last = draws.at(-1).date, nom = nextNominal(last);
  const known = SCHEDULE.find(d => d > last);
  const date = known && known <= likelyDate(nom) ? known : likelyDate(nom);
  const today = todayISO();
  return { date, nom, overdue: today > date, today, confirmed: date === known };
}

// ถึงเวลาประกาศผลแล้ว (14:30 น. วันออก) แต่ผลยังไม่เข้าแอป
function pendingDraw(){
  const nx = nextDrawInfo(); if (!nx) return null;
  const [y,m,d] = nx.date.split('-').map(Number);
  return Date.now() >= Date.UTC(y, m-1, d, 7, 30) ? nx : null;
}
const drawToday = () => { const nx = nextDrawInfo(); return nx && nx.today === nx.date && !pendingDraw() ? nx : null; };
// ข้อความกำกับผลตรวจ เมื่องวดใหม่ประกาศแล้วแต่ยังไม่เข้าแอป
const pendingNote = d => { const p = pendingDraw(); return p && d === draws.at(-1) ?
  state('warn', `ผลงวด ${thDate(p.date)} ยังไม่เข้าแอป`, `ผลข้างบนตรวจกับงวด ${thDate(d.date)}`) : ''; };

// ---- เช็กผลใหม่จากเว็บ: ตอนเปิดแอป และเมื่อกลับมาที่แอประหว่างรอผล ----
let lastFetch = 0, fetching = false;
async function refreshData(manual){
  if (!location.protocol.startsWith('http') || fetching) { if (manual) toast('เช็กผลใหม่ได้เมื่อเปิดแอปจากเว็บเท่านั้น'); return; }
  fetching = true; lastFetch = Date.now();
  const before = draws.length ? draws.at(-1).date : '';
  if (manual) { const b = $('heroRefresh'); if (b) { b.disabled = true; b.classList.add('busy'); } }
  try {
    const txt = await getText('data/draws.csv');
    if (txt) {
      const last = txt.trim().split('\n').at(-1).slice(0,10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(last) && (last > REAL.at(-1) || txt.trim().split('\n').length - 1 !== REAL.length)) { setReal(txt); syncReal(false); }
    }
    const now = draws.length ? draws.at(-1).date : '';
    if (now > before && before) {
      const mineNew = mine.some(x => drawFor(x.date) === draws.at(-1));
      toast(`ผลงวด ${thDate(now)} เข้ามาแล้ว`, () => mineNew ? goTo('check','mineCard') : showTab('home'), mineNew ? 'ดูสลากของฉัน' : 'ดูผล');
    } else if (manual) toast(txt ? 'ยังไม่มีผลใหม่ แอปจะเช็กให้อีกเมื่อกลับมาเปิด' : 'เช็กผลไม่ได้ ลองใหม่เมื่อมีอินเทอร์เน็ต');
  } catch { if (manual) toast('เช็กผลไม่ได้ ลองใหม่เมื่อมีอินเทอร์เน็ต'); }
  finally { fetching = false; if (manual && currentTab === 'home') renderHome(); }
}
// ---- ออฟไลน์ ----
function netState(){
  const off = navigator.onLine === false;
  $('netbar').hidden = !off;
  if (off) $('netbar').textContent = draws.length ? `ไม่มีอินเทอร์เน็ต ยังตรวจได้ถึงงวด ${thDate(draws.at(-1).date)}` : 'ไม่มีอินเทอร์เน็ต';
}
addEventListener('offline', netState);
addEventListener('online', () => {   // เน็ตกลับมา: เช็กผลใหม่ และตรวจส่วนที่ค้างให้เอง
  netState(); refreshData(false);
  if (!pzFail) return;
  pzFail = false; mineTried = false;
  if (currentTab === 'home' && $('qtk').value.length === 6) quickCheck();
  if (currentTab === 'check') { renderMine(); autoCheck(); }
});
const watchResult = gap => { if (document.visibilityState === 'visible' && pendingDraw() && Date.now() - lastFetch > gap) refreshData(false); };
document.addEventListener('visibilitychange', () => watchResult(2*60e3));
setInterval(() => watchResult(4*60e3), 60e3);   // เปิดแอปค้างไว้รอผล: เช็กให้เองทุก 4–5 นาที

function renderFresh(){
  $('realN').textContent = REAL.length; $('realFrom').textContent = thDate(REAL[0]); $('realTo').textContent = thDate(REAL.at(-1));
  
  if (!draws.length) { $('fresh').innerHTML = emptyDraws(); return; }
  const src = getSrc(), nx = nextDrawInfo(), nr = newerReal();
  // ถึงวันออกแล้วแต่ยังไม่มีผล: ใส่วันที่งวดนั้นรอไว้ให้
  if (!$('nDate').value && nx.today >= nx.date) $('nDate').value = nx.date;
  const kind = src.startsWith('real+') ? 'ผลรางวัลจริง + งวดที่เพิ่ม/แก้เอง' : src.startsWith('real') ? 'ผลรางวัลจริง' : src === 'sample' ? '<span class="warn">ข้อมูลจำลอง (เลขสุ่ม ไม่ใช่ผลจริง)</span>' : 'ข้อมูลที่นำเข้าเอง';
  $('fresh').innerHTML = `<p>ใช้อยู่: <b>${kind}</b> · ${draws.length} งวด · งวดล่าสุด <b>${thDate(draws.at(-1).date)}</b></p>
    <p>${nx.overdue ? `<span class="badge w">ยังไม่มีผลงวด ${thDate(nx.date)}</span> ถ้างวดนั้นออกแล้ว ${location.protocol.startsWith('http') && src.startsWith('real') ? 'ผลจะเข้ามาเองภายใน 1 วัน หรือ' : ''} <button class="link" onclick="goTo('data','addBox')">เพิ่มเองตอนนี้</button>`
                    : `<span class="badge">✓ ข้อมูลล่าสุดแล้ว</span> งวดหน้า ${thDate(nx.date)}`}</p>
    ${nr ? `<p><button class="btn" onclick="mergeNewReal()">เพิ่มผลจริงที่ยังขาด ${nr} งวด</button></p>` : ''}
    ${src.startsWith('real') ? '' : '<p><button class="btn" onclick="loadReal()">กลับไปใช้ผลรางวัลจริง</button></p>'}`;
}

// ================= หน้าแรก =================
let homeCache = null;
function invalidate(){ homeCache = null; btCache = null; }
function simulateExtremes(N, sims){
  let maxGE = 0, gapGE = 0, obsMax = 0, obsGap = 0;
  const cnt = new Uint16Array(100), last = new Int32Array(100);
  const res = { maxs: [], gaps: [] };
  for (let s = 0; s < sims; s++) {
    cnt.fill(0); last.fill(-1);
    for (let i = 0; i < N; i++) { const n = (Math.random()*100)|0; cnt[n]++; last[n] = i; }
    let mx = 0, gp = 0;
    for (let n = 0; n < 100; n++) { if (cnt[n] > mx) mx = cnt[n]; const g = last[n] < 0 ? N : N - 1 - last[n]; if (g > gp) gp = g; }
    res.maxs.push(mx); res.gaps.push(gp);
  }
  return res;
}
function homeStats(){
  if (homeCache) return homeCache;
  const N = draws.length, f2 = Array(100).fill(0), last = Array(100).fill(-1), dig = Array(10).fill(0);
  let rep = 0;
  draws.forEach((d, i) => { f2[+d.b2]++; last[+d.b2] = i; [...d.first].forEach(c => dig[+c]++); if (new Set(d.first).size < 6) rep++; });
  const hot = argmax(f2), gaps = last.map(l => l < 0 ? N : N - 1 - l), cold = argmax(gaps), never = last.filter(l => l < 0).length;
  const sim = simulateExtremes(N, 1500);
  const pMax = sim.maxs.filter(m => m >= f2[hot]).length / sim.maxs.length;
  const pGap = sim.gaps.filter(g => g >= gaps[cold]).length / sim.gaps.length;
  homeCache = { N, f2, hot, cold, gaps, never, dig: chiTest(dig), rep, pMax, pGap };
  return homeCache;
}
function renderHome(){
  if (!draws.length) {
    $('ask').innerHTML = ''; $('insSub').textContent = ''; $('nextCard').hidden = true; return;
  }
  const d = draws.at(-1), group = arr => arr.length ? arr.join('<br>') : '–';
  const pend = pendingDraw(), today = drawToday();
  $('nextCard').hidden = false;
  $('hero').innerHTML = `
    ${pend ? `<div class="hstate"><span class="badge w">ผลงวด ${thDate(pend.date)} ยังไม่เข้าแอป</span>
        <button class="link" id="heroRefresh" onclick="refreshData(true)">เช็กอีกครั้ง</button></div>`
      : today ? `<div class="hstate"><span class="badge w">หวยออกวันนี้ 14:30 น.</span></div>` : ''}
    <div class="lbl">ผลสลากกินแบ่งรัฐบาล${getSrc() === 'sample' ? ' (ข้อมูลจำลอง)' : ''}${pend ? ' · งวดก่อน' : ''}</div>
    <h2>งวดวันที่ ${thDate(d.date)}</h2>
    <div class="lbl">รางวัลที่ 1</div>
    <div>${ballsOf(d.first, 'lg')}</div>
    <div class="prizes">
      <div><div class="lbl">3 ตัวหน้า</div><div class="mono">${group(d.f3)}</div></div>
      <div><div class="lbl">3 ตัวท้าย</div><div class="mono">${group(d.b3)}</div></div>
      <div><div class="lbl">2 ตัวท้าย</div><div class="mono big">${d.b2}</div></div>
    </div>
    <button class="share" id="shareBtn" onclick="shareResult()" title="ส่งผลงวดนี้เป็นรูป"><svg class="i" width="18" height="18"><use href="#i-share"/></svg>แชร์</button>`;
  renderRecent();
  renderCountdown();
  const S = homeStats(), cost = S.N * PRICE, back = S.N * EV_PER_TICKET;
  const bt = backtestSummary();
  const theoRep = (1 - 10*9*8*7*6*5/1e6) * 100;
  const pc = x => Math.round(x*100), names = f => S.f2.map((c,n) => f(c) ? p2(n) : null).filter(Boolean);
  const good = S.dig.p > 0.05;
  ASK = [
    { q:'เลขไหนออกบ่อยสุด?', c:'--blue', b:`${names(c => c === S.f2[S.hot]).join(', ')} ออก ${S.f2[S.hot]} ครั้ง`,
      p:`เฉลี่ยแล้วแต่ละเลขออก ${(S.N/100).toFixed(1)} ครั้ง แต่ต่อให้สุ่มล้วน ๆ ก็มีบางเลขออกถึง ${S.f2[S.hot]} ครั้งได้ ${pc(S.pMax)}% ของเวลา จึงยังไม่ใช่เลขเด่น`, go:['explore','heatBox'], a:'ดูทุกเลข' },
    S.never ? { q:'มีเลขที่ไม่เคยออกไหม?', c:'--red', b:`มี ${S.never} เลข: ${names(c => !c).slice(0,6).join(', ')}`,
      p:`ไม่เคยออกเลยใน ${S.N} งวด ฟังดูแปลก แต่การสุ่มปกติก็เกิดแบบนี้ได้ ${pc(S.pGap)}% ของเวลา และไม่ได้แปลว่าใกล้ออก`, go:['explore','gapBox'], a:'ดูว่าเลขทิ้งช่วงกันแค่ไหน' } :
    { q:'เลขไหนหายไปนานสุด?', c:'--red', b:`${p2(S.cold)} หายไป ${S.gaps[S.cold]} งวด`,
      p:`การสุ่มปกติก็มีเลขที่หายนานขนาดนี้ได้ ${pc(S.pGap)}% ของเวลา ลูกบอลจำอดีตไม่ได้ จึงไม่ได้แปลว่าใกล้ออก`, go:['explore','gapBox'], a:'ดูว่าเลขทิ้งช่วงกันแค่ไหน' },
    { q:'เลขท้ายของฉันเคยออกไหม?', c:'--green', mine:true },
    bt && { q:'สูตรไหนแม่นสุด?', c:'--amber', b: bt.sig ? `${bt.best.F.name}` : 'ไม่มีสูตรไหนแม่นกว่าเดา',
      p:`ลอง ${bt.tested.length} สูตรกับ ${bt.N} งวดที่ผ่านมา สูตรที่ดีสุดคือ "${bt.best.F.name}" ถูก ${bt.best.h} งวด (${(bt.best.rate*100).toFixed(1)}%) เดามั่วถูกราว 1% ${bt.sig ? 'ควรดูผลงวดใหม่ ๆ ต่อ' : 'ต่างกันแค่นี้ยังเป็นโชคได้'}`, go:['formula','fBox'], a:'ดูคะแนนทุกสูตร' },
    { q:'ซื้อทุกงวด คุ้มไหม?', c:'--red', b:`ขาดทุนราว ${baht(cost - back)}`,
      p:`ถ้าซื้องวดละ 1 ใบมาตลอด ${S.N} งวด จะจ่าย ${baht(cost)} และได้คืนเฉลี่ย ${baht(back)} หรือ 60 บาทจากทุก 100 บาท`, go:['sim'], a:'ลองแบบที่ฉันซื้อ' },
    { q:'ผลออกแบบสุ่มจริงไหม?', c:'--green', b: good ? 'ไม่พบความผิดปกติ' : 'มีจุดที่ควรดูต่อ',
      p:`นับเลข 0–9 ทุกหลักของรางวัลที่ 1 ใน ${S.N} งวด ${good ? 'ออกใกล้เคียงกันแบบที่การสุ่มปกติควรเป็น' : 'ออกต่างกันมากกว่าที่การสุ่มปกติควรเป็น ลองตรวจข้อมูลอีกครั้ง'} สถิติบอกได้แค่ว่าผลดูสุ่มหรือไม่ พิสูจน์เรื่องอื่นไม่ได้`, go:['explore','testBox'], a:'ดูการทดสอบทั้งหมด' },
    { q:'เลขซ้ำอย่าง 11 ออกยากกว่าไหม?', c:'--amber', b:'ไม่ ทุกเลขเท่ากัน',
      p:`รางวัลที่ 1 มีเลขซ้ำกันในตัว ${(S.rep/S.N*100).toFixed(1)}% ใกล้กับที่ควรเป็นคือ ${theoRep.toFixed(1)}% เลขที่ไม่ซ้ำกันเลยต่างหากที่เจอน้อย`, go:['game'], a:'ลองทายว่าเลขไหนจริง' },
  ].filter(Boolean);
  $('insSub').textContent = `คำตอบคำนวณจากผล${getSrc() === 'sample' ? 'จำลอง' : 'รางวัล'} ${S.N} งวดในแอป (${thDate(draws[0].date)} – ${thDate(d.date)})`;
  renderAsk();
}
// ---- ปุ่มถามสำเร็จรูป ----
let ASK = [], askAt = -1;
function renderAsk(){
  const x = ASK[askAt];
  if (!x) { $('ask').innerHTML = `<div class="chips">${ASK.map((y, i) => `<button class="chip" onclick="askAt=${i};renderAsk()">${y.q}</button>`).join('')}</div>`; return; }
  $('ask').innerHTML = `<div class="answer" style="--c:var(${x.c})"><span class="sub">${x.q}</span>
      ${x.mine ? `<div style="margin:6px 0"><input id="askN" maxlength="2" inputmode="numeric" autocomplete="off" placeholder="เช่น 45" aria-label="เลขท้าย 2 ตัว" value="${(recent()[0] || '').slice(-2)}"></div><div id="askOut"></div>`
               : `<b class="big">${x.b}</b><p>${x.p}</p>`}</div>
    <div class="acts"><button class="btn gray" onclick="askAt=-1;renderAsk()">← ถามอย่างอื่น</button>
      ${x.go ? `<button class="btn gray" onclick="goTo(${x.go.map(g => `'${g}'`).join(',')})">${x.a}</button>` : ''}</div>`;
  if (x.mine) { onDigits('askN', 2, askNumber); askNumber(); }
}
function askNumber(){
  const n = $('askN').value; if (!/^\d{2}$/.test(n)) { $('askOut').innerHTML = '<p class="sub">ใส่เลขท้าย 2 ตัว</p>'; return; }
  const hit = draws.filter(d => d.b2 === n);
  $('askOut').innerHTML = `<b class="big">${hit.length ? `${n} เคยออก ${hit.length} ครั้ง` : `${n} ยังไม่เคยออก`}</b>
    <p>${hit.length ? `ล่าสุดงวด ${thDate(hit.at(-1).date)} ` : ''}เฉลี่ยแล้วแต่ละเลขออก ${(draws.length/100).toFixed(1)} ครั้ง งวดหน้ามีโอกาสออก 1 ใน 100 เท่ากับทุกเลข</p>`;
}
let cdTimer = null, cdOpened = false;
function renderCountdown(){
  const nx = nextDrawInfo();
  clearInterval(cdTimer);
  $('nextCard').hidden = !nx; if (!nx) return;
  const [y,m,d] = nx.date.split('-').map(Number);
  const target = Date.UTC(y, m-1, d, 14 - 7, 30);   // 14:30 น. เวลาไทย
  const dow = TH_D[new Date(Date.UTC(y, m-1, d)).getUTCDay()];
  const isToday = nx.today === nx.date, days = Math.round((Date.parse(nx.date) - Date.parse(nx.today)) / 864e5);
  const sum = t => { if ($('nextSum').textContent !== t) $('nextSum').textContent = t; };
  if (isToday && !cdOpened) { cdOpened = true; $('nextCard').open = true; }   // วันหวยออก: เปิดนับถอยหลังให้เลย
  const tick = () => {
    const ms = target - Date.now();
    sum(ms <= 0 ? `รอผลงวด ${thDate(nx.date)}` : isToday ? 'หวยออกวันนี้ 14:30 น.' : `งวดหน้า ${thDate(nx.date)} · ${days <= 1 ? 'พรุ่งนี้' : `อีก ${days} วัน`}`);
    if (ms <= 0) {
      $('nextDraw').innerHTML = `<p><b>วัน${dow}ที่ ${thDate(nx.date)}</b></p><p class="sub">${nx.overdue ? 'งวดนี้น่าจะออกแล้ว ' + (location.protocol.startsWith('http') ? 'ผลจะเข้ามาในแอปเองภายใน 1 วัน' : 'เพิ่มผลเองได้ที่เมนูข้อมูล') : 'กำลังออกรางวัล'}</p>`;
      clearInterval(cdTimer); return;
    }
    const s = Math.floor(ms/1000), D = Math.floor(s/86400), H = Math.floor(s%86400/3600), M = Math.floor(s%3600/60), S = s%60;
    $('nextDraw').innerHTML = `<p style="margin:0">วัน${dow}ที่ <b>${thDate(nx.date)}</b> ประมาณ 14:30 น.</p>
      <div class="count"><div><b>${D}</b><span>วัน</span></div><div><b>${p2(H)}</b><span>ชั่วโมง</span></div><div><b>${p2(M)}</b><span>นาที</span></div><div><b>${p2(S)}</b><span>วินาที</span></div></div>
      <p class="sub" style="margin:0">${nx.confirmed ? 'ตามกำหนดที่กองสลากประกาศ' : 'วันที่โดยประมาณจากรอบปกติ วันหยุดอาจทำให้เลื่อน ตรวจกับกองสลากอีกครั้ง'}</p>`;
  };
  tick(); cdTimer = setInterval(tick, 1000);
}
// ช่องกรอกเลข: รับเฉพาะตัวเลข (วางเลขที่มีเว้นวรรคได้) ครบหลักแล้วทำงานให้เอง
function onDigits(id, len, done, partial){
  const el = $(id); el.removeAttribute('maxlength');
  let last = '';
  el.addEventListener('input', () => {
    const v = el.value.replace(/[๐-๙]/g, c => '๐๑๒๓๔๕๖๗๘๙'.indexOf(c)).replace(/\D/g, '').slice(0, len);
    if (el.value !== v) el.value = v;
    if (v === last) return; last = v;
    if (v.length === len) done(); else if (partial) partial(v);
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter') { last = el.value; done(); } });
}
const recent = () => { const a = mem.get('recentNums', []); return Array.isArray(a) ? a.filter(x => /^\d{6}$/.test(x)).slice(0, 4) : []; };
function remember(t){ mem.set('recentNums', [t, ...recent().filter(x => x !== t)].slice(0, 4)); renderRecent(); }
function renderRecent(){
  const a = recent();
  [['qRecent','qtk','quickCheck'], ['ckRecent','tk','checkTicket']].forEach(([box, input, fn]) => {
    $(box).innerHTML = a.length ? a.map(t => `<button class="chip" onclick="$('${input}').value='${t}';${fn}()">${t}</button>`).join('')
      + '<button class="chip txt" onclick="clearRecent()">ล้าง</button>' : ''; });
}
function clearRecent(){ const old = recent(); mem.set('recentNums', []); renderRecent(); toast('ล้างเลขที่เคยตรวจแล้ว', () => { mem.set('recentNums', old); renderRecent(); }); }
const need6 = v => v ? `<p class="err">ใส่ให้ครบ 6 หลัก (ตอนนี้มี ${v.length})</p>` : '<p class="err">ใส่เลขสลาก 6 หลักก่อน</p>';
// ปุ่มต่อหลังรู้ผล: ถ้ายังไม่ได้เก็บเลขนี้ในงวดนั้น เสนอให้เก็บ
const keepBtn = (t, date) => getSrc() === 'sample' || mine.some(x => x.num === t && dayDiff(x.date, date) <= 4) ? '' :
  `<button class="btn gray" onclick="keep('${t}','${date}',this)">ซื้อใบนี้ไว้ เก็บลงสลากของฉัน</button>`;
function keep(num, date, btn){
  const x = { date, num, qty:1, price:lastPrice() };
  mine.push(x); mineTried = false; const ok = saveMine(); if (btn) btn.remove(); refreshMine();
  toast(ok ? `เก็บ ${num} แล้ว` : 'เก็บได้ชั่วคราว เบราว์เซอร์นี้ไม่ให้บันทึก', () => { mine = mine.filter(y => y !== x); saveMine(); refreshMine(); });
}
// ---- ปุ่มหลักของช่องตรวจ: บอกเสมอว่ากดแล้วจะเกิดอะไร ----
const CHECKS = { qtk:{ btn:'qGo', out:'qres', run:() => quickCheck(), draw:() => draws.at(-1) },
                 tk:{ btn:'ckGo', out:'ckRes', run:() => checkTicket(), draw:() => draws[+$('ckDraw').value] } };
function cta(id, busy){
  const c = CHECKS[id], b = $(c.btn), n = $(id).value.length, d = c.draw();
  b.disabled = !!busy;
  b.textContent = busy ? 'กำลังตรวจ…' : n === 6 ? 'ตรวจใบต่อไป' : n ? `ใส่อีก ${6 - n} หลัก` : d ? `ตรวจงวด ${thDate(d.date)}` : 'ตรวจ';
}
function pressCheck(id){
  const el = $(id), c = CHECKS[id], n = el.value.length;
  if (n === 6 && $(c.out).innerHTML) { el.value = ''; el.dispatchEvent(new Event('input')); }   // ล้างช่อง พร้อมใส่ใบถัดไป
  else c.run();
  el.focus();
}
// มือถือ: ปิดแป้นพิมพ์แล้วเลื่อนให้เห็นผล
function reveal(id){
  cta(id);
  if (!matchMedia('(pointer:coarse)').matches) return;
  $(id).blur(); $(CHECKS[id].out).scrollIntoView({ block:'nearest', behavior:'smooth' });
}
async function quickCheck(){
  const t = $('qtk').value.trim();
  if (!/^\d{6}$/.test(t)) { $('qres').innerHTML = need6(t); return; }
  if (!draws.length) return;
  const d = draws.at(-1);
  if (!moreOf(d)) { $('qres').innerHTML = loadingBox; cta('qtk', true); await loadPrizes(); if ($('qtk').value.trim() !== t) return; }
  remember(t);
  $('qres').innerHTML = resultHTML(t, d) + pendingNote(d) + `<div class="acts">${keepBtn(t, d.date)}
    <button class="btn gray" onclick="$('tk').value='${t}';showTab('check');checkTicket()">ตรวจงวดอื่น</button></div>`;
  reveal('qtk');
}
onDigits('qtk', 6, quickCheck, () => { $('qres').innerHTML = ''; cta('qtk'); });

// ================= ตรวจหวย =================
const PRIZE = { first:6e6, adj:1e5, f3:4000, b3:4000, b2:2000 };
const PRICE = 80;
// เงินรางวัลรวมต่อสลาก 1,000,000 ใบ ÷ 1,000,000 = ค่าคาดหวังต่อใบ (48 บาท)
const EV_PER_TICKET = (6e6 + 2*1e5 + 5*2e5 + 10*8e4 + 50*4e4 + 100*2e4 + 2*1000*4000 + 2*1000*4000 + 10000*2000) / 1e6;
function fillCheckDraws(){
  // อยู่ที่งวดล่าสุด → เลื่อนไปงวดล่าสุดใหม่, เลือกงวดเก่าไว้ → คงวันที่เดิม
  const el = $('ckDraw'), old = el.selectedIndex > 0 ? el.options[el.selectedIndex].dataset.date : '';
  $('ckDraw').innerHTML = draws.map((d,i) => `<option value="${i}" data-date="${d.date}">${thDate(d.date)}</option>`).reverse().join('');
  const k = old ? draws.findIndex(d => d.date === old) : -1;
  if (k >= 0) el.value = k;
}
// ---- รางวัลที่ 2–5: ฝัง 6 งวดล่าสุด ที่เหลือโหลดจาก data/prizes.csv เมื่อตรวจ ----
const MORE = [['รางวัลที่ 2', 2e5], ['รางวัลที่ 3', 8e4], ['รางวัลที่ 4', 4e4], ['รางวัลที่ 5', 2e4]];
const PZ = new Map();   // วันที่ → { first, sets:[Set × 4] }
function parsePrizes(txt){
  const lines = txt.trim().split(/\r?\n/);
  if (!lines[0].startsWith('date,first,p2')) return false;
  lines.slice(1).forEach(l => {
    const [date, first, ...c] = l.split(',');
    const sets = c.map(x => new Set(x.split(' ')));
    if ([5,10,50,100].every((n, i) => c[i] && c[i].split(' ').length === n)) PZ.set(date, { first, sets });
  });
  return true;
}
parsePrizes(`__RECENT_PRIZES__`);
let pzLoad = null, pzFail = false;
function loadPrizes(){   // โหลดครั้งเดียว ถ้าพลาดลองใหม่ได้ในครั้งถัดไป
  if (!pzLoad) pzLoad = getText('data/prizes.csv')
    .then(t => { if (!t || !parsePrizes(t)) throw 0; pzFail = false; return true; })
    .catch(() => { pzLoad = null; pzFail = true; return false; });
  return pzLoad;
}
// ต้องตรงทั้งวันที่และรางวัลที่ 1 จึงไม่ปนกับข้อมูลจำลองหรืองวดที่กรอกเอง
const moreOf = d => { const z = PZ.get(d.date); return z && z.first === d.first ? z.sets : null; };
const GLO = '<a href="https://www.glo.or.th" target="_blank" rel="noopener">glo.or.th</a>';
// ยังตรวจไม่ครบ: แยกให้ชัดว่าโหลดพลาด (ลองใหม่ได้) หรือยังไม่มีข้อมูลจริง ๆ
function notFull(d, won){
  const part = won ? '' : `ไม่ถูกรางวัลที่ 1, ข้างเคียง, 3 ตัว และ 2 ตัว งวด ${thDate(d.date)}<br>`;
  return pzFail
    ? state('err', 'โหลดรางวัลที่ 2–5 ไม่สำเร็จ', `${part}อย่าเพิ่งทิ้งสลาก เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง`, '<button class="btn" onclick="recheck()">ลองอีกครั้ง</button>')
    : state('warn', 'ยังตรวจไม่ครบ อย่าเพิ่งทิ้งสลาก', `${part}ยังไม่มีผลรางวัลที่ 2–5 ของงวดนี้ ตรวจกับ ${GLO} ก่อน`);
}
const recheck = () => currentTab === 'home' ? quickCheck() : checkTicket();
function resultHTML(t, d){
  const w = prizesFor(t, d), full = moreOf(d), sum = w.reduce((s,x) => s + x[1], 0);
  return (w.length
    ? state('win', w.length > 1 ? `ถูก ${w.length} รางวัล รวม ฿${fmt(sum)}` : 'ถูกรางวัล', `${w.map(([n,a]) => `${n} ฿${fmt(a)}`).join('<br>')}<br><small>งวด ${thDate(d.date)}</small>`)
    : full ? state('lose', 'ไม่ถูกรางวัล', `งวด ${thDate(d.date)} ตรวจครบทุกรางวัลแล้ว`) : '')
    + (full ? '' : notFull(d, w.length));
}

function prizesFor(t, d){
  const out = [], adj = [(+d.first+999999)%1e6, (+d.first+1)%1e6].map(x => String(x).padStart(6,'0'));
  if (t === d.first) out.push(['รางวัลที่ 1', PRIZE.first]);
  if (adj.includes(t)) out.push(['ข้างเคียงรางวัลที่ 1', PRIZE.adj]);
  const more = moreOf(d);
  if (more) more.forEach((set, i) => { if (set.has(t)) out.push(MORE[i]); });
  d.f3.forEach(x => { if (t.slice(0,3) === x) out.push(['เลขหน้า 3 ตัว', PRIZE.f3]); });
  d.b3.forEach(x => { if (t.slice(3) === x) out.push(['เลขท้าย 3 ตัว', PRIZE.b3]); });
  if (t.slice(4) === d.b2) out.push(['เลขท้าย 2 ตัว', PRIZE.b2]);
  return out;
}
async function checkTicket(){
  const t = $('tk').value.trim();
  if (!/^\d{6}$/.test(t)) { $('ckRes').innerHTML = need6(t); return; }
  if (!draws.length) return;
  const at = $('ckDraw').value, d = draws[+at];
  const moved = () => $('tk').value.trim() !== t || $('ckDraw').value !== at;   // เปลี่ยนเลขหรืองวดระหว่างรอ
  $('ckHistBox').hidden = true;
  if (!moreOf(d)) { $('ckRes').innerHTML = loadingBox; cta('tk', true); await loadPrizes(); if (moved()) return; }
  remember(t);
  $('ckRes').innerHTML = resultHTML(t, d) + pendingNote(d) + `<div class="acts">${keepBtn(t, d.date)}</div>`;
  reveal('tk');
  // ยอดย้อนหลังทุกงวดต้องโหลดเพิ่ม จึงแสดงผลงวดที่ถามก่อน ไม่ให้รอ
  if (!pzFail && draws.some(x => !moreOf(x))) { await loadPrizes(); if (moved()) return; }
  const lack = draws.filter(x => !moreOf(x)).length;
  if (pzFail && lack) return;   // ยอดจะผิดเพราะขาดรางวัลที่ 2–5
  let won = 0; const hits = [];
  draws.forEach(x => { const p = prizesFor(t, x); if (p.length) { const a = p.reduce((s,y) => s + y[1], 0); won += a; hits.push([x, p, a]); } });
  const cost = draws.length * PRICE, net = won - cost;
  $('ckHistBox').hidden = false;
  $('ckHistSum').textContent = `${net < 0 ? 'ขาดทุน' : 'ได้กำไร'} ฿${fmt(Math.abs(net))}`;
  $('ckHist').innerHTML = `<div class="grid">
      <div class="kpi"><span class="l">ซื้อ ${draws.length} งวด</span><b>฿${fmt(cost)}</b></div>
      <div class="kpi"><span class="l">ถูกรางวัล</span><b>${hits.length} งวด</b></div>
      <div class="kpi"><span class="l">ได้รางวัลรวม</span><b>฿${fmt(won)}</b></div>
      <div class="kpi"><span class="l">สุทธิ</span><b class="${net < 0 ? 'neg' : 'pos'}">${net < 0 ? '−' : ''}฿${fmt(Math.abs(net))}</b></div></div>
    ${hits.length ? `<div class="tblwrap"><table style="margin-top:10px"><tr><th>งวด</th><th class="l">รางวัล</th><th>เงิน</th></tr>` +
      hits.reverse().map(([x,p,a]) => `<tr><td>${thDate(x.date)}</td><td class="l">${p.map(y => y[0]).join(', ')}</td><td>฿${fmt(a)}</td></tr>`).join('') + '</table></div>' : ''}
    <p class="sub">คิดตามอัตรารางวัลปัจจุบัน ใบละ ${PRICE} บาท ${lack ? `<b>${lack} งวดไม่มีข้อมูลรางวัลที่ 2–5</b> จึงนับเฉพาะรางวัลอื่น` : 'รวมทุกรางวัลแล้ว'} ลองใส่เลขอื่นดู ผลจะออกมาขาดทุนแทบทุกเลข เพราะโดยเฉลี่ยกองสลากจ่ายคืน 60% ของราคาสลาก</p>`;
}
const clearCheck = () => { $('ckRes').innerHTML = ''; $('ckHistBox').hidden = true; cta('tk'); };
const autoCheck = () => { if ($('tk').value.length === 6) checkTicket(); else cta('tk'); };
onDigits('tk', 6, checkTicket, clearCheck);

// ================= สลากของฉัน =================
const okTicket = x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && /^\d{6}$/.test(x.num) &&
  Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 100 && x.price > 0 && x.price <= 10000;
let mine = [];
try { const raw = JSON.parse(localStorage.getItem('myTickets') || '[]'); mine = Array.isArray(raw) ? raw.filter(okTicket) : []; } catch {}
// สำเนาให้ตัวแจ้งเตือน (sw.js) ตรวจสลากได้ตอนไม่ได้เปิดแอป อยู่ในเครื่องนี้เท่านั้น
function mirrorMine(){ if (window.caches) caches.open('lotto-mine').then(c => c.put('./__mine', new Response(JSON.stringify(mine)))).catch(() => {}); }
function saveMine(){
  mirrorMine();
  try { localStorage.setItem('myTickets', JSON.stringify(mine)); return true; } catch { return false; }
}
const dayDiff = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
// วันออกรางวัลอาจเลื่อนจากที่คาดไว้ตอนบันทึก จึงจับคู่กับงวดที่ห่างไม่เกิน 4 วัน
function drawFor(date){
  let best = null;
  for (let i = draws.length - 1; i >= 0; i--) {
    const k = dayDiff(draws[i].date, date);
    if (k <= 4 && (!best || k < best.k)) best = { d:draws[i], k };
    if (Date.parse(draws[i].date) < Date.parse(date) - 5*864e5) break;
  }
  return best && best.d;
}
function mineRows(){
  return mine.map((x, i) => {
    const d = getSrc() === 'sample' ? null : drawFor(x.date), w = d ? prizesFor(x.num, d) : [];
    return { ...x, i, d, w, cost:x.qty*x.price, won:x.qty * w.reduce((s,y) => s + y[1], 0), full:!!d && !!moreOf(d) };
  }).sort((a,b) => b.date.localeCompare(a.date) || a.i - b.i);
}
let mineTried = false;
async function ensureMine(){   // งวดเก่ากว่า 6 งวดล่าสุดต้องโหลดรางวัลที่ 2–5 เพิ่ม
  if (mineTried || !mineRows().some(x => x.d && !x.full)) return;
  mineTried = true;
  await loadPrizes(); renderMine(); renderHomeMine();
}
function fillMineDraws(){
  const nx = nextDrawInfo(), cur = $('mDraw').value;
  $('mDraw').innerHTML = (nx ? `<option value="${nx.date}">${thDate(nx.date)} (งวดหน้า)</option>` : '') +
    draws.slice(-24).reverse().map(d => `<option value="${d.date}">${thDate(d.date)}</option>`).join('');
  if (cur && [...$('mDraw').options].some(o => o.value === cur)) $('mDraw').value = cur;
}
const lastPrice = () => mine.length ? mine.at(-1).price : PRICE;   // ราคาที่จ่ายครั้งล่าสุด
let mineInit = false;
function mineSummary(){
  if (!mineInit) { mineInit = true; $('mPrice').value = lastPrice(); }
  const date = $('mDraw').value;
  $('mSum').innerHTML = date ? `งวด <b>${thDate(date)}</b> · ${+$('mQty').value || 1} ใบ · ใบละ ${+$('mPrice').value || PRICE} บาท <span style="color:var(--blue);font-weight:600">แก้</span>` : 'เลือกงวด';
}
function refreshMine(){ if (currentTab === 'check') renderMine(); if (currentTab === 'home') renderHomeMine(); }
function addMine(){
  const num = $('mNum').value.trim(), date = $('mDraw').value, err = t => { $('mMsg').innerHTML = `<span class="err">${t}</span>`; };
  if (!/^\d{6}$/.test(num)) return err('ใส่เลขให้ครบ 6 หลักก่อน');
  if (!date) return err('ยังไม่มีงวดให้เลือก โหลดผลรางวัลก่อน');
  const [qty] = numIn('mQty', 1, 100, 1), [price] = numIn('mPrice', 1, 10000, 80);
  const same = mine.find(x => x.num === num && x.date === date && x.price === price);
  if (same && same.qty + qty > 100) return err('เลขเดียวกันเก็บได้ไม่เกิน 100 ใบต่องวด');
  const before = mine.map(x => ({ ...x }));
  if (same) same.qty += qty; else mine.push({ date, num, qty, price });
  mineTried = false; $('mMsg').textContent = '';
  toast(saveMine() ? `เก็บ ${num} งวด ${thDate(date)} แล้ว` : 'เก็บได้ชั่วคราว เบราว์เซอร์นี้ไม่ให้บันทึก', () => { mine = before; saveMine(); refreshMine(); });
  $('mNum').value = ''; $('mQty').value = 1;
  renderMine();
}
function delMine(i){
  const [x] = mine.splice(i, 1); if (!x) return;
  saveMine(); renderMine();
  toast(`ลบ ${x.num} แล้ว`, () => { mine.splice(i, 0, x); saveMine(); refreshMine(); });
}
function mineStatus(x){
  if (!x.d) return '<span class="badge w">รอผลออก</span>';
  if (x.w.length) return `<span class="badge">✓ ถูกรางวัล</span><div class="sub">${x.w.map(y => y[0]).join(', ')}${x.full ? '' : ' (ยังไม่ได้ตรวจรางวัลที่ 2–5)'}</div>`;
  return x.full ? 'ไม่ถูกรางวัล' : '<span class="badge w">ยังตรวจไม่ครบ</span><div class="sub">ไม่มีข้อมูลรางวัลที่ 2–5</div>';
}
function renderMine(){
  fillMineDraws(); mineSummary(); renderRecent();
  const R = mineRows(), done = R.filter(x => x.d), cost = done.reduce((s,x) => s + x.cost, 0), won = done.reduce((s,x) => s + x.won, 0);
  $('mKpi').innerHTML = !R.length ? '' : `
    <div class="kpi"><span class="l">จ่ายไป</span><b>฿${fmt(cost)}</b></div>
    <div class="kpi"><span class="l">ได้รางวัล</span><b>฿${fmt(won)}</b></div>
    <div class="kpi"><span class="l">สุทธิ</span><b class="${won < cost ? 'neg' : 'pos'}">${won < cost ? '−' : ''}฿${fmt(Math.abs(won - cost))}</b></div>
    <div class="kpi"><span class="l">รอผล</span><b>${R.filter(x => !x.d).reduce((s,x) => s + x.qty, 0)} ใบ</b></div>`;
  $('mList').innerHTML = !R.length ? '<p class="sub" style="margin:0">เก็บเลขที่ซื้อไว้ พอผลออก แอปจะตรวจให้ทุกใบ</p>' :
    R.map(x => `<div class="tk" data-i="${x.i}"><div><b class="mono">${x.num}</b><div class="sub">${thDate(x.d ? x.d.date : x.date)} · ${x.qty} ใบ</div></div>
      <div class="st">${mineStatus(x)}${x.won ? `<div class="amt pos">+฿${fmt(x.won)}</div>` : ''}</div>
      <button class="del" onclick="delMine(${x.i})" aria-label="ลบเลข ${x.num}">✕</button></div>`).join('');
  if (pzFail && R.some(x => x.d && !x.full)) $('mList').insertAdjacentHTML('beforeend', state('err', 'โหลดรางวัลที่ 2–5 ไม่สำเร็จ', 'บางใบยังตรวจไม่ครบ อย่าเพิ่งทิ้งสลาก', '<button class="btn" onclick="retryMine()">ลองอีกครั้ง</button>'));
  ensureMine();
}
function retryMine(){ mineTried = false; pzFail = false; renderMine(); }
function renderHomeMine(){
  const R = mineRows(), last = draws.at(-1), go = t => `<button class="link" onclick="goTo('check','mineCard')">${t}</button>`;
  $('homeMineCard').hidden = !R.length;
  const cur = last ? R.filter(x => x.d && x.d.date === last.date) : [], wait = R.filter(x => !x.d).reduce((s,x) => s + x.qty, 0);
  let h = '';
  if (cur.length) {
    const won = cur.reduce((s,x) => s + x.won, 0), n = cur.reduce((s,x) => s + x.qty, 0), lack = cur.some(x => !x.full);
    h = won ? `<div class="win"><b>🎉 งวด ${thDate(last.date)} ถูกรางวัล ฿${fmt(won)}</b><br>${cur.filter(x => x.won).map(x => `${x.num} × ${x.qty} ใบ`).join('<br>')}</div>`
      : `<div class="${lack ? 'note' : 'lose'}" style="margin:0 0 10px">งวด ${thDate(last.date)}: ${n} ใบ ${lack ? 'ยังตรวจรางวัลที่ 2–5 ไม่ได้ อย่าเพิ่งทิ้งสลาก' : 'ไม่ถูกรางวัล'}</div>`;
  }
  if (wait) h += `<p style="margin:0 0 6px">รอผล ${wait} ใบ</p>`;
  $('homeMine').innerHTML = R.length ? h + go('ดูสลากทั้งหมด') : '';
  ensureMine();
}
onDigits('mNum', 6, () => { $('mMsg').textContent = ''; });
$('mNum').addEventListener('keydown', e => { if (e.key === 'Enter') addMine(); });
onSwipe($('mList'), (dir, e) => { const k = e.target.closest('.tk'); if (k && dir < 0) delMine(+k.dataset.i); });

// ================= สแกนสลากด้วยกล้อง =================
// โค้ดบนสลากมีงวด เลขสลาก ชุด และเล่ม แต่กองสลากไม่ได้เปิดเผยลำดับข้อมูล
// จึงให้ผู้ใช้ยืนยันเลขครั้งแรกของแต่ละรูปแบบ แล้วค่อยเชื่อรูปแบบนั้น (scanTrust)
const codeShape = t => t.trim().replace(/\d/g, '9').slice(0, 60);
function ticketFrom(text){
  const t = text.trim();
  if (/[a-z]{3,}|:\/\//i.test(t)) return null;             // ลิงก์หรือข้อความ ไม่ใช่สลาก
  if (/^\d{16}$/.test(t)) return t.slice(6, 12);           // ปี 2 · งวด 2 · ชุด 2 · เลข 6 · ท้าย 4
  const six = t.match(/(?<!\d)\d{6}(?!\d)/g);
  return six && new Set(six).size === 1 ? six[0] : null;  // มีเลข 6 หลักชุดเดียวเท่านั้น
}
let zxLoad = null;
function loadReader(){
  if (!zxLoad) zxLoad = new Promise((ok, no) => {
    const el = document.createElement('script'); el.src = 'vendor/zxing/reader.js'; el.onload = ok; el.onerror = no; document.head.append(el);
  }).then(() => ZXingWASM.prepareZXingModule({ overrides:{ locateFile:f => 'vendor/zxing/' + f }, fireImmediately:true }))
    .catch(e => { zxLoad = null; throw e; });
  return zxLoad;
}
const readCodes = async (img, hard) => (await ZXingWASM.readBarcodes(img, { formats:['DataMatrix','QRCode','ITF','Code128','PDF417'], tryHarder:hard, tryRotate:true, maxNumberOfSymbols:4 }))
  .filter(x => x.isValid).map(x => x.text);
const scan = { to:'tk', stream:null, run:0, last:'', text:'' };
const scanSay = (html, live) => { $('scanMsg').innerHTML = html; $('scanView').hidden = !live; };
const NO_CAM = body => scanSay(state('err', 'เปิดกล้องไม่ได้', body), false);
function stopCam(){ scan.run++; if (scan.stream) scan.stream.getTracks().forEach(t => t.stop()); scan.stream = null; $('scanVid').srcObject = null; $('torch').hidden = true; }
async function openScan(to){
  if (to) scan.to = to;
  if (!$('scan').open) $('scan').showModal();
  stopCam(); const run = scan.run; scan.last = '';
  scanSay(state('load', 'กำลังเปิดกล้อง', 'ถ้ามีคำถามขึ้นมา ให้กดอนุญาต'), false);
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return NO_CAM('เบราว์เซอร์นี้ไม่ให้ใช้กล้องสด ใช้ปุ่มถ่ายรูปด้านล่างแทนได้');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'environment', width:{ ideal:1920 }, height:{ ideal:1080 } } }); }
  catch (e) { if (run === scan.run) NO_CAM(e.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง เปิดได้ในการตั้งค่าของเบราว์เซอร์ หรือใช้ปุ่มถ่ายรูปด้านล่าง' : 'ไม่พบกล้อง หรือแอปอื่นใช้อยู่ ใช้ปุ่มถ่ายรูปด้านล่างแทนได้'); return; }
  if (run !== scan.run || !$('scan').open) { stream.getTracks().forEach(t => t.stop()); return; }   // ปิดไปก่อนกล้องพร้อม
  scan.stream = stream;
  try { await loadReader(); } catch { if (run === scan.run) { stopCam(); scanSay(state('err', 'โหลดตัวอ่านโค้ดไม่สำเร็จ', 'ครั้งแรกต้องใช้อินเทอร์เน็ต', '<button class="btn" onclick="openScan()">ลองอีกครั้ง</button>'), false); } return; }
  if (run !== scan.run) return;
  const v = $('scanVid'), track = stream.getVideoTracks()[0]; v.srcObject = stream;
  scanSay('<p class="sub" style="margin:10px 0 0">ให้โค้ดสี่เหลี่ยมหรือบาร์โค้ดบนสลากอยู่ในกรอบ</p>', true);
  await v.play().catch(() => {});
  const caps = track.getCapabilities ? track.getCapabilities() : {};
  if (caps.torch) { $('torch').hidden = false; $('torch').setAttribute('aria-pressed', false); }
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently:true });
  const began = Date.now(); let tip = false;
  while (run === scan.run) {
    if (v.videoWidth) {
      // อ่านเฉพาะตรงกลางภาพ ชัดกว่าและไม่ติดสลากใบข้าง ๆ
      const w = Math.min(v.videoWidth, v.videoHeight*4/3)*.8, h = w*.75;
      c.width = Math.round(w); c.height = Math.round(h);
      x.drawImage(v, (v.videoWidth-w)/2, (v.videoHeight-h)/2, w, h, 0, 0, c.width, c.height);
      let got = []; try { got = await readCodes(x.getImageData(0, 0, c.width, c.height), false); } catch {}
      if (run !== scan.run) return;
      if (got.length && gotCodes(got, true)) return;
    }
    if (!tip && Date.now() - began > 8000) { tip = true; scanSay('<p class="sub" style="margin:10px 0 0">ยังอ่านไม่ได้ ลองขยับให้ใกล้ขึ้น เพิ่มแสง หรือกดถ่ายรูป</p>', true); }
    await sleep(120);
  }
}
function torch(){
  const t = scan.stream && scan.stream.getVideoTracks()[0]; if (!t) return;
  const on = $('torch').getAttribute('aria-pressed') !== 'true';
  t.applyConstraints({ advanced:[{ torch:on }] }).then(() => $('torch').setAttribute('aria-pressed', on)).catch(() => {});
}
// คืน true เมื่อหยุดสแกนได้แล้ว
function gotCodes(texts, live){
  const found = texts.map(t => [ticketFrom(t), t]).filter(y => y[0]), nums = new Set(found.map(y => y[0]));
  if (nums.size > 1) { scanSay('<p class="warn" style="margin:10px 0 0"><b>เห็นสลากหลายใบ</b> ขยับให้เหลือใบเดียวในกรอบ</p>', live); return false; }
  const key = nums.size ? [...nums][0] : texts[0];
  if (live && scan.last !== key) { scan.last = key; return false; }   // ต้องอ่านได้เหมือนกัน 2 ครั้งติด
  stopCam();
  if (!nums.size) {
    scanSay(state('warn', 'อ่านได้ แต่ไม่พบเลขสลาก', 'โค้ดนี้อาจไม่ใช่ของสลาก หรือเป็นรูปแบบที่แอปยังไม่รู้จัก', '<div id="scanRaw" class="sub" style="overflow-wrap:anywhere;margin-top:6px"></div><button class="btn" onclick="openScan()">สแกนใหม่</button>'), false);
    $('scanRaw').textContent = 'รูปแบบที่อ่านได้: ' + codeShape(texts[0]);   // แสดงแค่รูปแบบ ไม่แสดงเลขจริง
    return true;
  }
  const [num, text] = found[0]; scan.text = text;
  if (mem.get('scanTrust', []).includes(codeShape(text))) { useScan(num); return true; }
  scanSay(`<div style="text-align:center;margin-top:6px"><p style="margin:0">อ่านได้เลขนี้ ตรงกับบนสลากไหม?</p><div class="mono scannum">${num}</div>
    <button class="btn wide cta" onclick="trustScan('${num}')">ตรงกัน ใช้เลขนี้</button><button class="btn gray wide" style="margin-top:8px" onclick="wrongScan()">ไม่ตรง พิมพ์เอง</button>
    <p class="sub" style="margin-bottom:0">ถามแค่ครั้งแรก ครั้งต่อไปจะใช้เลขให้เลย</p></div>`, false);
  return true;
}
function trustScan(num){ mem.set('scanTrust', [...new Set([codeShape(scan.text), ...mem.get('scanTrust', [])])].slice(0, 8)); useScan(num); }
function useScan(num){
  $('scan').close();
  const el = $(scan.to); el.value = num; el.dispatchEvent(new Event('input'));
  if (scan.to === 'mNum') { toast(`อ่านได้ ${num} เทียบกับสลาก แล้วกดเก็บเลขนี้`); return; }
  const c = CHECKS[scan.to]; if (!$(c.out).innerHTML) c.run();   // เลขเดิมซ้ำ: input ไม่ทำงาน
}
function wrongScan(){ $('scan').close(); const el = $(scan.to); el.value = ''; el.dispatchEvent(new Event('input')); el.focus(); }
async function scanPhoto(input){
  const f = input.files[0]; input.value = ''; if (!f) return;
  stopCam(); const run = scan.run; scanSay(state('load', 'กำลังอ่านรูป'), false);
  try {
    await loadReader(); const got = await readCodes(f, true); if (run !== scan.run) return;
    if (!got.length || !gotCodes(got, false)) { if (!got.length) scanSay(state('warn', 'ไม่พบโค้ดในรูป', 'ถ่ายใกล้ ๆ ให้เห็นโค้ดสี่เหลี่ยมชัดและไม่มีแสงสะท้อน'), false); }
  } catch { if (run === scan.run) scanSay(state('err', 'อ่านรูปนี้ไม่ได้', 'ลองถ่ายใหม่ หรือพิมพ์เลขเอง'), false); }
}
$('scan').addEventListener('close', stopCam);
document.addEventListener('visibilitychange', () => { if (document.hidden && scan.stream) $('scan').close(); });

// ================= แชร์ผลเป็นรูป =================
// ผลที่กรอกเองหรือข้อมูลจำลองต้องมีป้ายกำกับบนรูป ไม่ให้เข้าใจผิดว่าเป็นผลจริง
function isOfficial(d){ const o = parseCSV(realCsv).byDate.get(d.date); return !!o && JSON.stringify(o) === JSON.stringify(d); }
async function resultImage(d){
  const F = 'Figtree, "IBM Plex Sans Thai", sans-serif', W = 1080, H = 1080;
  try { await Promise.all([document.fonts.load(`800 60px Figtree`), document.fonts.load(`700 40px "IBM Plex Sans Thai"`, 'งวด')]); } catch {}
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), text = (t, px, y, size, color, w = 700, al = 'center') => {
    x.font = `${w} ${size}px ${F}`; x.fillStyle = color; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(t, px, y); };
  x.fillStyle = '#0e1116'; x.fillRect(0, 0, W, H);
  ['#e6261f','#0a5cff','#ffb400','#00a05a'].forEach((k, i) => { x.fillStyle = k; x.fillRect(i*W/4, 0, W/4, 16); });
  text('ผลสลากกินแบ่งรัฐบาล', W/2, 118, 44, '#aeb6c0', 400);
  text(`งวดวันที่ ${thDate(d.date)}`, W/2, 200, 68, '#fff', 800);
  text('รางวัลที่ 1', W/2, 292, 38, '#aeb6c0', 400);
  [...d.first].forEach((n, i) => {
    const bx = W/2 + (i - 2.5)*156, by = 392, g = x.createRadialGradient(bx-20, by-24, 6, bx, by, 68);
    g.addColorStop(0, '#fff'); g.addColorStop(.45, BALL_COLORS[n]); g.addColorStop(1, BALL_COLORS[n]);
    x.beginPath(); x.arc(bx, by, 68, 0, 7); x.fillStyle = g; x.fill(); text(n, bx, by + 27, 78, '#111', 800);
  });
  const box = (bx, w, label, val, color, size) => {
    x.fillStyle = '#1b212a'; x.beginPath(); x.roundRect(bx, 520, w, 300, 28); x.fill();
    text(label, bx + w/2, 584, 36, '#aeb6c0', 400);
    const rows = val.length > 2 ? [val.slice(0,2).join('  '), val.slice(2).join('  ')] : val;
    rows.forEach((v, i) => text(v, bx + w/2, (rows.length > 1 ? 678 : 736) + i*92, rows[0].length > 3 ? 60 : size, color, 800)); };
  box(60, 304, '3 ตัวหน้า', d.f3.length ? d.f3 : ['–'], '#fff', 76);
  box(388, 304, '3 ตัวท้าย', d.b3.length ? d.b3 : ['–'], '#fff', 76);
  box(716, 304, '2 ตัวท้าย', [d.b2], '#ffb400', 140);
  if (isOfficial(d)) text('ตรวจทานกับ glo.or.th ก่อนขึ้นเงินทุกครั้ง', W/2, 912, 34, '#aeb6c0', 400);
  else { x.fillStyle = '#ffb400'; x.beginPath(); x.roundRect(60, 856, 960, 88, 20); x.fill();
    text(getSrc() === 'sample' ? 'ข้อมูลจำลอง ไม่ใช่ผลรางวัลจริง' : 'ผลที่ผู้ใช้กรอกเอง ยังไม่ได้ยืนยัน', W/2, 914, 42, '#111', 700); }
  text('Lottery Stats Lab', W/2, 1010, 34, '#fff', 800);
  return new Promise(res => c.toBlob(res, 'image/png'));
}
async function shareResult(){
  const d = draws.at(-1), btn = $('shareBtn'); if (!d) return;
  btn.disabled = true; toast('กำลังทำรูป…');
  try {
    const blob = await resultImage(d), file = new File([blob], `lottery-${d.date}.png`, { type:'image/png' });
    if (navigator.canShare && navigator.canShare({ files:[file] })) {
      try { await navigator.share({ files:[file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('บันทึกรูปลงเครื่องแล้ว');
  } finally { btn.disabled = false; }
}

// ================= สถิติ =================
function matchQ(d){
  if (!searchQ) return true;
  const q = searchQ;
  return q.length === 6 ? d.first === q : q.length === 3 ? d.f3.includes(q) || d.b3.includes(q) : d.b2 === q;
}
function yearList(){
  const y = $('yearSel').value || 'all';
  return draws.map((d,i) => ({...d, i})).filter(d => y === 'all' || d.date.startsWith(y)).reverse();
}
const currentList = () => yearList().filter(matchQ);
function syncSel(list, jump){
  if (!list.some(d => d.i === sel)) { sel = list.length ? list[0].i : -1; jump = true; }
  if (jump) { const k = list.findIndex(d => d.i === sel); page = k > 0 ? Math.floor(k / PER) : 0; }
}
function refreshList(jump){ const list = currentList(); syncSel(list, jump); renderDetail(list); renderTable(list); }
function pick(i){ sel = i; refreshList(false); }
function step(dir){
  const list = currentList(), k = list.findIndex(d => d.i === sel), n = k + dir;
  if (k < 0 || n < 0 || n >= list.length) return;
  sel = list[n].i; refreshList(true);
}
function renderExplore(){
  if (!draws.length) {
    ['drawTable','pager','drawDetail','tests','heat','heatInfo','scatterNote'].forEach(id => $(id).innerHTML = '');
    $('yearSel').innerHTML = '<option value="all">ทุกปี</option>';
    $('kpis').innerHTML = ''; $('rangeLbl').textContent = '';
    ['chart2','chartDigit','chartScatter','chartGap'].forEach(clearChart); return;
  }
  const years = [...new Set(draws.map(d => d.date.slice(0,4)))].reverse();
  const cur = $('yearSel').value || 'all';
  $('yearSel').innerHTML = '<option value="all">ทุกปี</option>' + years.map(y => `<option value="${y}">${+y+543}</option>`).join('');
  $('yearSel').value = years.includes(cur) ? cur : 'all';
  refreshList(false);
  renderStats(yearList().slice().reverse());   // เรียงเก่า → ใหม่
}
function renderTable(list){
  const pages = Math.max(1, Math.ceil(list.length / PER));
  page = Math.max(0, Math.min(page, pages-1));
  const rows = list.slice(page*PER, page*PER+PER);
  if (!rows.length) {   // ค้นแล้วไม่เจอ: บอกทางไปต่อ
    const y = $('yearSel').value, inYear = y !== 'all' && draws.some(matchQ);
    $('drawTable').innerHTML = '';
    $('pager').innerHTML = state('empty', `ไม่พบเลข ${searchQ}${y !== 'all' ? ` ในปี ${+y+543}` : ''}`, inYear ? 'แต่เคยออกในปีอื่น' : `ยังไม่เคยออกในรางวัลที่ 1, 3 ตัว หรือ 2 ตัวท้าย ใน ${draws.length} งวดที่มี`,
      inYear ? `<button class="btn" onclick="$('yearSel').value='all';searchNum()">ค้นทุกปี</button>` : '<button class="btn gray" onclick="clearSearch()">ล้างคำค้น</button>');
    return;
  }
  $('drawTable').innerHTML = '<tr><th>งวดวันที่</th><th>รางวัลที่ 1</th><th>3 ตัวหน้า</th><th>3 ตัวท้าย</th><th>2 ตัว</th></tr>' +
    (rows.length ? rows.map(d => `<tr class="row ${d.i === sel ? 'sel' : ''}" onclick="pick(${d.i})">
      <td>${thDate(d.date)}</td><td class="mono">${d.first}</td><td class="mono">${d.f3.join(' ') || '–'}</td>
      <td class="mono">${d.b3.join(' ') || '–'}</td><td class="mono">${d.b2}</td></tr>`).join('')
      : '<tr><td colspan="5">ไม่พบงวดที่ตรงเงื่อนไข</td></tr>');
  $('pager').innerHTML = pages > 1 ? `
    <button class="btn gray" ${page === 0 ? 'disabled' : ''} onclick="page--;renderTable(currentList())">ใหม่กว่า</button>
    <span class="sub">${page+1} / ${pages}</span>
    <button class="btn gray" ${page >= pages-1 ? 'disabled' : ''} onclick="page++;renderTable(currentList())">เก่ากว่า</button>`
    : `<span class="sub">${list.length} งวด</span>`;
}
function renderDetail(list){
  const k = list.findIndex(d => d.i === sel);
  if (k < 0) { $('drawDetail').innerHTML = ''; return; }
  const d = draws[sel];
  const group = arr => arr.length ? arr.map(x => ballsOf(x, 'sm')).join('<span class="gap"></span>') : '<span class="sub">ไม่มีในงวดนี้</span>';
  $('drawDetail').innerHTML = `<div class="detail">
    <div class="dnav">
      <button class="btn gray" ${k >= list.length-1 ? 'disabled' : ''} onclick="step(1)" aria-label="งวดก่อน">◀</button>
      <b style="font-size:1.1rem">งวด ${thDate(d.date)}</b>
      <button class="btn gray" ${k <= 0 ? 'disabled' : ''} onclick="step(-1)" aria-label="งวดถัดไป">▶</button>
    </div>
    <div class="lbl">รางวัลที่ 1</div><div>${ballsOf(d.first)}</div>
    <div style="display:flex;justify-content:center;gap:24px;flex-wrap:wrap">
      <div><div class="lbl">3 ตัวหน้า</div>${group(d.f3)}</div>
      <div><div class="lbl">3 ตัวท้าย</div>${group(d.b3)}</div>
      <div><div class="lbl">2 ตัวท้าย</div>${ballsOf(d.b2, 'sm')}</div>
    </div></div>`;
}
onSwipe($('drawDetail'), dir => step(dir));
let heatSel = -1, statList = [];
function renderStats(list){   // list เรียงเก่า → ใหม่
  statList = list;
  const N = list.length;
  if (!N) { $('kpis').innerHTML = '<p>ไม่มีงวดในช่วงที่เลือก</p>'; return; }
  const f2 = Array(100).fill(0), dig = Array(10).fill(0), pos = Array.from({length:6}, () => Array(10).fill(0));
  list.forEach(d => { f2[+d.b2]++; [...d.first].forEach((c, j) => { dig[+c]++; pos[j][+c]++; }); });
  const exp = N/100, y = $('yearSel').value;
  $('rangeLbl').textContent = y === 'all' ? '(ทุกปี)' : `(ปี ${+y+543})`;
  $('kpis').innerHTML = `
    <div class="kpi"><span class="l">จำนวนงวด</span><b>${N}</b></div>
    <div class="kpi"><span class="l">ช่วงข้อมูล</span><b style="font-size:1rem">${thDate(list[0].date)}<br>ถึง ${thDate(list[N-1].date)}</b></div>
    <div class="kpi"><span class="l">ค่าเฉลี่ยต่อเลข 2 ตัว</span><b>${exp.toFixed(2)}</b></div>
    <div class="kpi"><span class="l">ออกมากสุด / น้อยสุด</span><b>${Math.max(...f2)} / ${Math.min(...f2)}</b></div>`;

  // ---- ชุดทดสอบ ----
  const T = [];
  const dT = chiTest(dig);
  T.push({ n:'ทุกหลักของรางวัลที่ 1 (0–9)', p:dT.p, d:`χ² = ${dT.chi.toFixed(2)}, df = 9 จาก ${N*6} หลัก` });
  const posP = pos.map(a => chiTest(a).p);
  const posBad = posP.filter(p => p < 0.05).length;
  T.push({ n:'แยกทีละตำแหน่ง (หลักแสน → หลักหน่วย)', p:Math.min(1, Math.min(...posP)*6),
           d:`p-value ทั้ง 6 ตำแหน่ง: ${posP.map(fmtP).join(', ')} (ปรับ Bonferroni แล้ว) ${posBad ? `มี ${posBad} ตำแหน่งต่ำกว่า 0.05 ซึ่งเกิดได้เองเมื่อทดสอบหลายครั้ง` : ''}` });
  if (exp >= 5) { const t2 = chiTest(f2); T.push({ n:'เลข 2 ตัวท้าย (00–99)', p:t2.p, d:`χ² = ${t2.chi.toFixed(2)}, df = 99` }); }
  else T.push({ n:'เลข 2 ตัวท้าย (00–99)', p:null, d:`ต้องมีอย่างน้อย 500 งวด (ตอนนี้มี ${N}) จึงจะทดสอบได้แม่น` });
  // runs test: คู่/คี่ ของ 2 ตัวท้าย เรียงตามเวลา
  const par = list.map(d => +d.b2 % 2), n1 = par.filter(x => x === 0).length, n2 = N - n1;
  let runs = 1; for (let i = 1; i < N; i++) if (par[i] !== par[i-1]) runs++;
  const mu = 2*n1*n2/N + 1, vr = 2*n1*n2*(2*n1*n2 - N) / (N*N*(N-1));
  const zr = vr > 0 ? (runs - mu)/Math.sqrt(vr) : 0;
  T.push({ n:'เลขคู่กับคี่สลับกันแบบปกติไหม', p:normP2(zr), d:`เกิดช่วงต่อเนื่อง ${runs} ช่วง คาดไว้ ${mu.toFixed(1)} ช่วง ถ้าผลงวดก่อนมีผลต่องวดถัดไป ตัวเลขนี้จะต่างกันมาก` });
  // งวดติดกัน: 2 ตัวท้ายซ้ำงวดก่อน
  let same = 0; for (let i = 1; i < N; i++) if (list[i].b2 === list[i-1].b2) same++;
  T.push({ n:'2 ตัวท้ายซ้ำกับงวดก่อน', p:Math.min(1, 2*Math.min(binomTail(N-1, 0.01, same), 1 - binomTail(N-1, 0.01, same+1))),
           d:`เกิด ${same} ครั้ง จาก ${N-1} คู่งวด คาดไว้ ${((N-1)/100).toFixed(1)} ครั้ง` });
  // อดีต vs อนาคต
  const H = Math.floor(N/2), a = Array(100).fill(0), b = Array(100).fill(0);
  list.forEach((d, i) => (i < H ? a : b)[+d.b2]++);
  const ma = a.reduce((s,x) => s+x, 0)/100, mb = b.reduce((s,x) => s+x, 0)/100;
  let sab = 0, saa = 0, sbb = 0; for (let k = 0; k < 100; k++) { sab += (a[k]-ma)*(b[k]-mb); saa += (a[k]-ma)**2; sbb += (b[k]-mb)**2; }
  const r = saa && sbb ? sab/Math.sqrt(saa*sbb) : 0, tr = r*Math.sqrt(98/(1 - r*r || 1e-9));
  T.push({ n:'เลขที่ออกบ่อยในอดีต ออกบ่อยต่อไหม', p:normP2(tr), d:`ความเกี่ยวข้องระหว่างครึ่งแรกกับครึ่งหลัง r = ${r.toFixed(3)} ใกล้ 0 แปลว่าอดีตบอกอนาคตไม่ได้` });
  const bad = T.filter(t => t.p !== null && t.p < 0.05).length, did = T.filter(t => t.p !== null).length;
  $('testSum').textContent = bad ? `ทดสอบ ${did} แบบ มี ${bad} แบบที่ดูแปลก` : `ดูสุ่มปกติ ผ่านทั้ง ${did} แบบ`;
  const top2 = Math.max(...f2); $('heatSum').textContent = `มากสุด ${f2.map((c,n) => c === top2 ? p2(n) : null).filter(Boolean).slice(0,5).join(', ')} (${top2} ครั้ง)`;
  $('tests').innerHTML = T.map(t => {
    const ok = t.p === null ? null : t.p >= 0.05;
    return `<div class="verdict"><div class="ico${ok === false ? ' w' : ''}">${ok === null ? '–' : ok ? '✓' : '!'}</div>
      <div><b>${t.n}</b> ${t.p === null ? '' : `<span class="badge${ok ? '' : ' w'}">p = ${fmtP(t.p)}</span>`}<p>${t.d}</p></div></div>`;
  }).join('') + `<p class="sub" style="margin-top:10px">ถ้าข้อมูลสุ่มจริง การทดสอบแต่ละอันยังมีโอกาส 1 ใน 20 ที่จะขึ้น "!" ได้เองโดยบังเอิญ</p>`;

  // ---- heatmap ----
  const mx = Math.max(...f2), mn = Math.min(...f2);
  let h = '<div class="h"></div>' + [...'0123456789'].map(c => `<div class="h">${c}</div>`).join('');
  for (let t = 0; t < 10; t++) {
    h += `<div class="h">${t}</div>`;
    for (let u = 0; u < 10; u++) {
      const n = t*10 + u, k = mx > mn ? (f2[n]-mn)/(mx-mn) : 0.5;
      h += `<div class="c${n === heatSel ? ' on' : ''}" data-n="${n}" title="${p2(n)}: ${f2[n]} ครั้ง" style="background:color-mix(in srgb,var(--blue) ${Math.round(8 + k*92)}%,var(--card));color:${k > .55 ? '#fff' : 'var(--ink)'}">${f2[n]}</div>`;
    }
  }
  $('heat').innerHTML = h;
  $('heat').onclick = e => { const n = e.target.dataset.n; if (n !== undefined) { heatSel = +n; renderStats(statList); } };
  if (heatSel >= 0) {
    const idx = list.map((d,i) => d.b2 === p2(heatSel) ? i : -1).filter(i => i >= 0);
    const gaps = idx.slice(1).map((v,i) => v - idx[i]);
    $('heatInfo').innerHTML = `<b>${p2(heatSel)}</b> ออก ${f2[heatSel]} ครั้ง (ค่าเฉลี่ย ${exp.toFixed(1)})
      ${idx.length ? `· ล่าสุด ${thDate(list[idx.at(-1)].date)} (${N - 1 - idx.at(-1)} งวดก่อน)` : ''}
      ${gaps.length ? `· ห่างกันเฉลี่ย ${(gaps.reduce((s,x) => s+x, 0)/gaps.length).toFixed(0)} งวด นานสุด ${Math.max(...gaps)} งวด` : ''}`;
  } else $('heatInfo').innerHTML = '<span class="sub">แตะช่องตัวเลขเพื่อดูรายละเอียด</span>';

  // ---- กราฟ ----
  const blue = cssVar('--blue'), amber = cssVar('--amber'), red = cssVar('--red');
  drawChart('chartScatter', { type:'scatter', data:{ datasets:[{ label:'เลข 00–99', data:a.map((x,k) => ({ x:x + (Math.random()-.5)*.3, y:b[k] + (Math.random()-.5)*.3, n:k })), backgroundColor:blue + 'aa', pointRadius:4 }] },
    options:{ animation:false, plugins:{ legend:{ display:false }, tooltip:{ callbacks:{ label:c => `${p2(c.raw.n)}: ครึ่งแรก ${a[c.raw.n]}, ครึ่งหลัง ${b[c.raw.n]}` } } },
      scales:{ x:{ title:{ display:true, text:`ครึ่งแรก (${thDate(list[0].date)} – ${thDate(list[H-1].date)})` } }, y:{ title:{ display:true, text:'ครึ่งหลัง' } } } } });
  $('scatterNote').innerHTML = `${Math.abs(r) < 0.2 ? '<b>ไม่ออกบ่อยต่อ</b> จุดกระจายไม่เป็นรูปแบบ' : '<b>มีแนวโน้มเล็กน้อย</b>'} <span class="sub">(r = ${r.toFixed(3)})</span>`;
  // ช่วงห่าง
  const lastSeen = Array(100).fill(-1), gapsAll = [];
  list.forEach((d, i) => { const n = +d.b2; if (lastSeen[n] >= 0) gapsAll.push(i - lastSeen[n]); lastSeen[n] = i; });
  const W = 25, bins = 10, obs = Array(bins).fill(0);
  gapsAll.forEach(g => obs[Math.min(bins-1, Math.floor((g-1)/W))]++);
  const G = gapsAll.length, cdf = g => 1 - 0.99**g;
  const expG = obs.map((_, k) => G*((k === bins-1 ? 1 : cdf((k+1)*W)) - cdf(k*W)));
  drawChart('chartGap', { type:'bar', data:{ labels:obs.map((_,k) => k === bins-1 ? `${k*W+1}+` : `${k*W+1}–${(k+1)*W}`),
      datasets:[{ label:'เกิดจริง', data:obs, backgroundColor:blue },
                { label:'ทฤษฎีคาดไว้', type:'line', data:expG.map(v => +v.toFixed(1)), borderColor:amber, backgroundColor:amber, pointRadius:3 }] },
    options:{ animation:false, scales:{ x:{ title:{ display:true, text:'ห่างกันกี่งวด' } }, y:{ title:{ display:true, text:'จำนวนครั้ง' } } } } });
  drawChart('chart2', { type:'bar', data:{ labels:f2.map((_,i) => p2(i)),
    datasets:[{ label:'จำนวนครั้ง', data:f2, backgroundColor:blue },
              { label:'ค่าเฉลี่ย', data:Array(100).fill(exp), type:'line', borderColor:amber, pointRadius:0 }] }, options:{ animation:false } });
  drawChart('chartDigit', { type:'bar', data:{ labels:[...'0123456789'],
    datasets:[{ label:'จำนวนครั้ง', data:dig, backgroundColor:BALL_COLORS }] }, options:{ animation:false, plugins:{ legend:{ display:false } } } });
}
function searchNum(){
  const q = $('q').value.trim();
  if (q && !/^(\d{2}|\d{3}|\d{6})$/.test(q)) { $('searchInfo').textContent = 'ใส่เลข 2, 3 หรือ 6 หลัก'; return; }
  searchQ = q; page = 0;
  const list = currentList();
  $('searchInfo').textContent = q && list.length ? `เลข ${q} พบ ${list.length} งวด${list.length ? ` (ล่าสุด ${thDate(list[0].date)})` : ''}` : '';
  sel = list.length ? list[0].i : -1;
  renderExplore();
}
function clearSearch(){ $('q').value = ''; searchQ = ''; page = 0; $('searchInfo').textContent = ''; renderExplore(); }
$('q').addEventListener('input', () => {   // ค้นให้ระหว่างพิมพ์
  const v = $('q').value = $('q').value.replace(/\D/g, '');
  if (!v) clearSearch(); else if ([2,3,6].includes(v.length)) searchNum(); else $('searchInfo').textContent = 'ใส่เลข 2, 3 หรือ 6 หลัก';
});

// ================= เกม =================
function resetGame(){
  score = 0; total = 0; answered = false;
  $('score').textContent = ''; $('gameReset').hidden = true; $('nextBtn').textContent = 'ข้ามข้อนี้'; $('gameMsg').textContent = ''; $('choices').innerHTML = '';
}
function newRound(){
  if (!draws.length) { $('choices').innerHTML = ''; $('gameMsg').textContent = ''; return; }
  answered = false; $('gameMsg').textContent = ''; $('nextBtn').textContent = 'ข้ามข้อนี้';
  const real = draws[rndInt(draws.length)], realLeft = rndInt(2) === 0;
  let fake; do { fake = rnd(6); } while (fake === real.first);
  const opts = realLeft ? [real.first, fake] : [fake, real.first];
  $('choices').innerHTML = '';
  opts.forEach((n, i) => {
    const b = document.createElement('button'); b.textContent = n;
    b.onclick = () => {
      if (answered) return; answered = true; total++;
      const correct = (i === 0) === realLeft; if (correct) score++;
      [...$('choices').children].forEach((x, j) => x.classList.add(((j === 0) === realLeft) ? 'ok' : 'bad'));
      $('gameMsg').textContent = (correct ? '✓ ถูก ' : '✕ ผิด ') + `เลขจริงคือรางวัลที่ 1 งวด ${thDate(real.date)}`;
      $('nextBtn').textContent = 'ข้อถัดไป'; $('gameReset').hidden = false;
      $('score').textContent = `คะแนน ${score} / ${total} (${(score/total*100).toFixed(0)}%)`;
    };
    $('choices').appendChild(b);
  });
}

// ================= ทดสอบสูตร =================
const WARM = 20;
const FORMULAS = [
  { g:'สูตรพื้นบ้าน', name:'เลขร้อน (ออกบ่อยที่สุด)', how:'เลขที่ออกบ่อยที่สุดในทุกงวดที่ผ่านมา', f:s => s.hot },
  { g:'สูตรพื้นบ้าน', name:'เลขดับ (ไม่ออกนานที่สุด)', how:'เลขที่ไม่ออกนานที่สุด เชื่อกันว่า "ถึงคิว" แล้ว', f:s => s.cold },
  { g:'สูตรพื้นบ้าน', name:'ซ้ำกับงวดก่อน', how:'ทายเลขเดิมของงวดก่อน', f:s => s.prev.b2 },
  { g:'สูตรพื้นบ้าน', name:'กลับเลขงวดก่อน', how:'สลับหลักของเลขงวดก่อน เช่น 38 → 83', f:s => [...s.prev.b2].reverse().join('') },
  { g:'สูตรพื้นบ้าน', name:'2 ตัวท้ายรางวัลที่ 1 งวดก่อน', how:'เอา 2 หลักท้ายของรางวัลที่ 1 งวดก่อน', f:s => s.prev.first.slice(-2) },
  { g:'สูตรพื้นบ้าน', name:'ผลรวมหลักรางวัลที่ 1 งวดก่อน', how:'บวกทุกหลักของรางวัลที่ 1 งวดก่อน', f:s => p2([...s.prev.first].reduce((a,c) => a + +c, 0) % 100) },
  { g:'สถิติ/ML', name:'ออกบ่อยใน 1 ปีล่าสุด', how:'เลขที่ออกบ่อยที่สุดในปีล่าสุด', f:s => s.recent },
  { g:'สถิติ/ML', name:'ออกบ่อย เน้นงวดใหม่', how:'นับความถี่โดยให้งวดใหม่มีน้ำหนักมากกว่างวดเก่า', f:s => s.ewma },
  { g:'สถิติ/ML', name:'หลักสิบเด่น + หลักหน่วยเด่น', how:'หาหลักสิบที่ออกบ่อยสุด กับหลักหน่วยที่ออกบ่อยสุด แยกกัน แล้วเอามาต่อกัน', f:s => s.digit },
  { g:'สถิติ/ML', name:'เลขที่มักออกตามหลัง (Markov)', how:'ดูว่าในอดีต หลังเลขเดียวกับงวดก่อน งวดถัดไปออกเลขอะไรบ่อยที่สุด', f:s => s.markov },
  { g:'สถิติ/ML', name:'งวดที่คล้ายกันในอดีต', how:'หางวดในอดีตที่รางวัลที่ 1 ใกล้กับงวดล่าสุดที่สุด แล้วทายเลขที่ออกงวดถัดจากงวดนั้น', f:s => s.knn },
  { g:'สถิติ/ML', name:'โหวตรวมทุกสูตร', how:'ให้ทุกวิธีข้างบนโหวต เลขที่ได้เสียงมากที่สุดชนะ', ensemble:true },
  { g:'กลุ่มควบคุม', name:'เดาสุ่ม (คอมพิวเตอร์)', how:'คอมพิวเตอร์สุ่มเลข 00–99 ไว้เป็นตัวเทียบ', f:() => rnd(2), isRandom:true },
];
function backtest(){
  const cnt = Array(100).fill(0), first = Array(100).fill(Infinity), last = Array(100).fill(-1);
  const ew = Array(100).fill(0), tens = Array(10).fill(0), units = Array(10).fill(0);
  const trans = Array.from({length:100}, () => Array(100).fill(0));
  const rows = [];
  const guessAt = i => {
      const prev = draws[i-1];
      let hot = 0; for (let n = 1; n < 100; n++) if (cnt[n] > cnt[hot] || (cnt[n] === cnt[hot] && first[n] < first[hot])) hot = n;
      let cold = 0; for (let n = 1; n < 100; n++) if (i - last[n] > i - last[cold]) cold = n;
      const win = Array(100).fill(0); for (let j = Math.max(0, i-24); j < i; j++) win[+draws[j].b2]++;
      const tr = trans[+prev.b2], markov = tr.some(x => x) ? argmax(tr) : hot;
      let nn = -1, nd = Infinity; const pf = +prev.first;
      for (let j = 0; j < i-1; j++) { const dd = Math.abs(+draws[j].first - pf); if (dd < nd) { nd = dd; nn = j; } }
      const st = { prev, hot:p2(hot), cold:p2(cold), recent:p2(argmax(win)), ewma:p2(argmax(ew)),
                   digit:`${argmax(tens)}${argmax(units)}`, markov:p2(markov), knn: nn >= 0 ? draws[nn+1].b2 : p2(hot) };
      const guess = FORMULAS.map(F => F.ensemble ? null : F.f(st));
      const votes = new Map(); guess.forEach((g, k) => { if (g && !FORMULAS[k].isRandom) votes.set(g, (votes.get(g) || 0) + 1); });
      let ens = null, bv = 0; votes.forEach((v, g) => { if (v > bv) { bv = v; ens = g; } });
      guess[FORMULAS.findIndex(F => F.ensemble)] = ens;
      return guess;
  };
  draws.forEach((d, i) => {
    if (i >= WARM) rows.push({ d, guess: guessAt(i) });
    const n = +d.b2;
    if (first[n] === Infinity) first[n] = i;
    cnt[n]++; last[n] = i; tens[+d.b2[0]]++; units[+d.b2[1]]++;
    for (let k = 0; k < 100; k++) ew[k] *= 0.95; ew[n] += 1;
    if (i > 0) trans[+draws[i-1].b2][n]++;
  });
  rows.next = guessAt(draws.length);   // เลขที่แต่ละสูตรให้สำหรับงวดหน้า (ใช้ข้อมูลทุกงวด)
  return rows;
}
let btCache = null;
function backtestSummary(){
  if (draws.length < WARM + 40) return null;
  if (btCache) return btCache;
  const rows = backtest(), N = rows.length, H = Math.floor(N/2);
  const hitOf = (k, from, to) => rows.slice(from, to).filter(r => r.guess[k] === r.d.b2).length;
  const R = FORMULAS.map((F, k) => { const h = hitOf(k, 0, N); return { F, k, h, h1:hitOf(k, 0, H), h2:hitOf(k, H, N), rate:h/N, p:binomTail(N, 0.01, h) }; });
  const tested = R.filter(r => !r.F.isRandom), alpha = 0.05 / tested.length;
  const best = [...tested].sort((a,b) => b.h - a.h);
  btCache = { rows, N, H, R, tested, alpha, best:best[0], ranked:best, sig: tested.filter(r => r.p < alpha).length, next: rows.next };
  return btCache;
}
function runFormulas(){
  const need = WARM + 40;
  if (draws.length < need) {
    $('fInfo').textContent = `ต้องมีข้อมูลอย่างน้อย ${need} งวด (ตอนนี้มี ${draws.length})`;
    ['fTable','fRecent','fNote','fKpi','fHow'].forEach(id => $(id).innerHTML = ''); clearChart('chartF'); clearChart('chartCum'); return;
  }
  btCache = null;   // แถวเดาสุ่มเปลี่ยนทุกครั้ง
  const B = backtestSummary(), { rows, N, H, R, tested, alpha } = B, m = tested.length, exp = N/100;
  const b0 = B.best, bestFirst = [...tested].sort((a,b) => b.h1 - a.h1)[0];
  $('fInfo').textContent = `ทดสอบ ${m} วิธี × ${N} งวด (${thDate(rows[0].d.date)} – ${thDate(rows[N-1].d.date)})`;
  const sig = tested.filter(r => r.p < alpha);
  $('fKpi').innerHTML = `
    <div class="kpi"><span class="l">วิธีที่ทดสอบ</span><b>${m}</b></div>
    <div class="kpi"><span class="l">ทายไปทั้งหมด</span><b>${fmt(m*N)} ครั้ง</b></div>
    <div class="kpi"><span class="l">ดีที่สุด</span><b style="font-size:1rem">${b0.F.name}<br>${(b0.rate*100).toFixed(1)}%</b></div>
    <div class="kpi"><span class="l">แม่นกว่าเดาสุ่มจริง</span><b class="${sig.length ? 'pos' : 'neg'}">${sig.length} วิธี</b></div>`;
  let g = '';
  $('fTable').innerHTML = '<tr><th class="l">วิธี</th><th>ถูก</th><th>อัตรา</th><th>เทียบเดาสุ่ม</th><th>ครึ่งแรก</th><th>ครึ่งหลัง</th><th>p</th></tr>' +
    R.map(r => {
      const head = r.F.g !== g ? `<tr><td colspan="7" class="l" style="padding-top:14px"><b>${g = r.F.g}</b></td></tr>` : '';
      return head + `<tr><td class="l">${r.F.name}</td><td>${r.h}</td><td>${(r.rate*100).toFixed(1)}%</td>
        <td>${(r.h/exp).toFixed(2)} เท่า</td><td>${(r.h1/H*100).toFixed(1)}%</td><td>${(r.h2/(N-H)*100).toFixed(1)}%</td>
        <td${!r.F.isRandom && r.p < alpha ? ' class="hit"' : ''}>${fmtP(r.p)}</td></tr>`;
    }).join('');
  const blue = cssVar('--blue'), green = cssVar('--green'), amber = cssVar('--amber'), muted = cssVar('--muted');
  drawChart('chartF', { type:'bar', data:{ labels:R.map(r => r.F.name),
      datasets:[{ label:'อัตราทายถูก (%)', data:R.map(r => +(r.rate*100).toFixed(2)),
                  backgroundColor:R.map(r => r.F.isRandom ? muted : r.F.g === 'สถิติ/ML' ? green : blue) },
                { label:'เดาสุ่ม 1%', type:'line', data:R.map(() => 1), borderColor:amber, borderDash:[6,4], pointRadius:0 }] },
    options:{ indexAxis:'y', animation:false, scales:{ x:{ beginAtZero:true, title:{ display:true, text:'%' } } } } });
  const COLS = [green, blue, cssVar('--red')];
  const cum = k => { let c = 0; return rows.map(r => (c += r.guess[k] === r.d.b2 ? 1 : 0)); };
  drawChart('chartCum', { type:'line', data:{ labels:rows.map(r => thDate(r.d.date)),
      datasets:[...B.ranked.slice(0,3).map((r,j) => ({ label:r.F.name, data:cum(r.k), borderColor:COLS[j], pointRadius:0, stepped:true })),
                { label:'เดาสุ่ม (ค่าคาดหวัง)', data:rows.map((_,i) => (i+1)/100), borderColor:amber, borderDash:[6,4], pointRadius:0 }] },
    options:{ animation:false, scales:{ x:{ ticks:{ maxTicksLimit:8 } }, y:{ beginAtZero:true, title:{ display:true, text:'ทายถูกสะสม (งวด)' } } } } });
  const keep = b0.h2/(N-H) > 0.015;
  $('fNote').innerHTML = `
    <p>1. <b>วิธีที่ดีที่สุดคือ "${b0.F.name}"</b> ทายถูก ${b0.h} จาก ${N} งวด (${(b0.rate*100).toFixed(1)}%) p-value = ${fmtP(b0.p)}</p>
    <p>2. <b>แต่เราลองถึง ${m} วิธี</b> ถ้าลองหลายวิธี ยังไงก็มีสักวิธีที่บังเอิญได้ผลดี จึงต้องใช้เกณฑ์ที่เข้มขึ้น คือค่า p ต้องต่ำกว่า ${alpha.toFixed(4)} ผลคือ
       ${sig.length ? `มี ${sig.length} วิธีผ่านเกณฑ์: ${sig.map(r => r.F.name).join(', ')} ควรตรวจกับงวดใหม่ ๆ ต่อ เพราะยังอาจเป็นความบังเอิญ` : '<b>ไม่มีวิธีไหนผ่านเลย</b>'}</p>
    <p>3. <b>ทดสอบความคงเส้นคงวา:</b> วิธีที่เก่งที่สุดในครึ่งแรกคือ "${bestFirst.F.name}" (${(bestFirst.h1/H*100).toFixed(1)}%) แต่ครึ่งหลังได้ ${(bestFirst.h2/(N-H)*100).toFixed(1)}%
       ${bestFirst.h2/(N-H) <= 0.015 ? 'กลับมาอยู่ระดับเดาสุ่ม แบบที่โชคมักจะเป็น' : ''}${bestFirst === b0 ? '' : ` ส่วน "${b0.F.name}" ครึ่งหลังได้ ${(b0.h2/(N-H)*100).toFixed(1)}%${keep ? '' : ' ซึ่งก็ไม่ได้ทิ้งห่างการเดาสุ่ม'}`}</p>
    <p>4. <b>แม้แต่สูตรแบบคอมพิวเตอร์</b> ที่ใช้หลักเดียวกับ machine learning ก็ทำได้ไม่ต่างจากเดาสุ่ม เพราะในข้อมูลไม่มีรูปแบบให้เรียนรู้</p>
    <p class="sub">แถว "เดาสุ่ม" เปลี่ยนทุกครั้งที่กดปุ่ม ลองกดหลาย ๆ ครั้ง จะเห็นว่าบางรอบการเดามั่ว ๆ ก็ชนะหลายวิธีได้</p>`;
  const rec = rows.slice(-12).reverse();
  $('fRecent').innerHTML = '<tr><th>งวด</th><th>ออกจริง</th>' + FORMULAS.map(F => `<th style="white-space:normal;min-width:84px">${F.name}</th>`).join('') + '</tr>' +
    rec.map(r => `<tr><td>${thDate(r.d.date)}</td><td class="mono"><b>${r.d.b2}</b></td>` +
      r.guess.map(x => `<td class="mono${x === r.d.b2 ? ' hit' : ''}">${x}</td>`).join('') + '</tr>').join('');
  $('fSum').textContent = sig.length ? `มี ${sig.length} สูตรที่ผ่านเกณฑ์ แต่ยังอาจเป็นโชค ซื้อเท่าที่เสียได้` : 'ไม่มีสูตรไหนแม่นกว่าเดามั่ว ทุกเลขมีโอกาส 1 ใน 100 เท่ากัน เล่นเอาสนุก ซื้อเท่าที่เสียได้';
  renderPicks(B);
  $('fHow').innerHTML = FORMULAS.map(F => `<p><b>${F.name}</b> <span class="sub">(${F.g})</span><br>${F.how}</p>`).join('');
}

// ---- เลขงวดหน้าตามสูตร ----
let pickAll = false, pickK = mem.get('pickFormula', -1), tickets = [];
function renderPicks(B){
  if (!B) return;
  const nx = nextDrawInfo(), N = B.N;
  const list = B.R.filter(r => !r.F.isRandom).sort((a,b) => b.h - a.h);
  if (!list.some(r => r.k === pickK)) pickK = list[0].k;
  // แสดง 4 สูตรแรก + สูตรที่เลือกไว้ล่าสุด
  const show = pickAll ? list : list.filter((r, j) => j < 4 || r.k === pickK);
  $('pickTitle').textContent = `เลขท้าย 2 ตัวตามสูตร งวด ${thDate(nx.date)}`;
  $('picks').innerHTML = show.map(r => `<button class="pick${r.k === pickK ? ' on' : ''}" aria-pressed="${r.k === pickK}" onclick="pickFormula(${r.k})">
      <span class="t">${r.F.name}</span><b class="mono">${B.next[r.k]}</b>
      <span class="sub">เคยถูก ${r.h} จาก ${N} งวด</span></button>`).join('');
  $('pickMore').textContent = pickAll ? 'ย่อรายการ' : `ดูครบ ${list.length} สูตร`;
}
function pickFormula(k){ pickK = k; mem.set('pickFormula', k); renderPicks(backtestSummary()); if (tickets.length) genTicket(); }
function genTicket(){
  const B = backtestSummary(); if (!B) return;
  tickets.push({ t:rnd(4) + B.next[pickK], k:pickK }); renderTicket();
}
function renderTicket(){
  const x = tickets.at(-1), nx = nextDrawInfo(); if (!x) { $('ticketOut').innerHTML = ''; return; }
  $('ticketOut').innerHTML = `<div style="margin:12px 0 6px">${ballsOf(x.t, 'lg')}</div>
    <p class="sub" style="margin:0">4 หลักแรกสุ่ม 2 หลักท้ายมาจาก "${FORMULAS[x.k].name}"<br>โอกาสถูกรางวัลที่ 1 คือ 1 ในล้าน เท่ากับทุกเลข</p>
    <div class="acts" style="justify-content:center">
      ${tickets.length > 1 ? '<button class="btn gray" onclick="tickets.pop();renderTicket()">← เลขก่อนหน้า</button>' : ''}
      ${keepBtn(x.t, nx.date)}</div>`;
}

// ================= จำลอง =================
function drawPrizes(){
  const first = rnd(6);
  const adj = [(+first+999999)%1e6, (+first+1)%1e6].map(x => String(x).padStart(6,'0'));
  const used = new Set([first, ...adj]);
  const take = n => { const s = new Set(); while (s.size < n) { const x = rnd(6); if (!used.has(x)) { used.add(x); s.add(x); } } return s; };
  return { first, adj, p2:take(5), p3:take(10), p4:take(50), p5:take(100), f3:[rnd(3),rnd(3)], b3:[rnd(3),rnd(3)], b2:rnd(2) };
}
function prizeOf(t, P){
  let w = 0;
  if (t === P.first) w += 6e6;
  if (P.adj.includes(t)) w += 1e5;
  if (P.p2.has(t)) w += 2e5;
  if (P.p3.has(t)) w += 8e4;
  if (P.p4.has(t)) w += 4e4;
  if (P.p5.has(t)) w += 2e4;
  P.f3.forEach(x => { if (t.slice(0,3) === x) w += 4000; });
  P.b3.forEach(x => { if (t.slice(3) === x) w += 4000; });
  if (t.slice(4) === P.b2) w += 2000;
  return w;
}
function numIn(id, min, max, def){
  const v = Math.floor(Number($(id).value));
  const r = Number.isFinite(v) && $(id).value !== '' ? Math.min(max, Math.max(min, v)) : def;
  const changed = String(r) !== $(id).value;
  $(id).value = r;
  return [r, changed];
}
function simPresets(){
  const n = new Set(mine.map(x => x.date)).size, q = mine.reduce((a,x) => a + x.qty, 0);
  const own = n ? [{ l:'แบบที่ฉันซื้อ', y:10, t:Math.min(100, Math.max(1, Math.round(q/n))), p:lastPrice() }] : [];
  return [...own, { l:'งวดละ 1 ใบ 5 ปี', y:5, t:1, p:PRICE }, { l:'งวดละ 2 ใบ 10 ปี', y:10, t:2, p:PRICE }, { l:'งวดละ 10 ใบ 20 ปี', y:20, t:10, p:PRICE }];
}
function renderSim(){
  if (!$('simSum').innerHTML) { if (mine.length) setSim(0); else setSim(1); }   // เปิดมาเห็นผลเลย
  else drawSimPre();
}
function setSim(i){ const x = simPresets()[i]; $('years').value = x.y; $('tickets').value = x.t; $('price').value = x.p; runSim(); }
function drawSimPre(){
  $('simPre').innerHTML = simPresets().map((x, i) => `<button class="chip${+$('years').value === x.y && +$('tickets').value === x.t && +$('price').value === x.p ? ' on' : ''}" onclick="setSim(${i})">${x.l}</button>`).join('');
}
function runSim(){
  const [Y, c1] = numIn('years', 1, 50, 10), [T, c2] = numIn('tickets', 1, 100, 2), [price, c3] = numIn('price', 1, 10000, 80);
  $('simMsg').textContent = (c1 || c2 || c3) ? 'ปรับตัวเลขให้แล้ว ใส่ได้ 1–50 ปี, 1–100 ใบ และ 1–10,000 บาท' : '';
  const nDraw = Y*24;
  let spent = 0, won = 0, best = 0, wins = 0; const hist = [];
  for (let i = 0; i < nDraw; i++) {
    const P = drawPrizes();
    for (let k = 0; k < T; k++) { const w = prizeOf(rnd(6), P); spent += price; won += w; if (w) wins++; best = Math.max(best, w); }
    hist.push(won - spent);
  }
  const bal = won - spent;
  drawSimPre();
  $('simSum').innerHTML = `<div class="answer" style="--c:var(${bal < 0 ? '--red' : '--green'})"><span class="sub">งวดละ ${T} ใบ ใบละ ${fmt(price)} บาท นาน ${Y} ปี</span>
    <b class="big ${bal < 0 ? 'neg' : 'pos'}">${bal < 0 ? 'ขาดทุน' : 'ได้กำไร'} ฿${fmt(Math.abs(bal))}</b>
    <p>จ่าย ฿${fmt(spent)} ได้คืน ฿${fmt(won)} หรือ ${(won/spent*100).toFixed(0)} บาทจากทุก 100 บาท</p></div>`;
  $('simKpi').innerHTML = `
    <div class="kpi"><span class="l">จ่ายไปทั้งหมด</span><b>฿${fmt(spent)}</b></div>
    <div class="kpi"><span class="l">ได้รางวัลรวม</span><b>฿${fmt(won)}</b></div>
    <div class="kpi"><span class="l">กำไร/ขาดทุนสุทธิ</span><b class="${bal < 0 ? 'neg' : 'pos'}">${baht(bal)}</b></div>
    <div class="kpi"><span class="l">ได้คืนจริง</span><b>${(won/spent*100).toFixed(1)}%</b></div>
    <div class="kpi"><span class="l">ตามทฤษฎีได้คืน</span><b>${(EV_PER_TICKET/price*100).toFixed(1)}%</b></div>
    <div class="kpi"><span class="l">ใบที่ถูกรางวัล</span><b>${fmt(wins)} / ${fmt(nDraw*T)}</b></div>
    <div class="kpi"><span class="l">รางวัลสูงสุดที่ได้</span><b>฿${fmt(best)}</b></div>`;
  drawChart('chartSim', { type:'line', data:{ labels:hist.map((_,i) => i+1),
    datasets:[{ label:'ยอดได้/เสียสะสม (บาท)', data:hist, borderColor:cssVar('--red'), pointRadius:0, fill:false },
              { label:'ตามทฤษฎี', data:hist.map((_,i) => (i+1)*T*(EV_PER_TICKET - price)), borderColor:cssVar('--amber'), borderDash:[6,4], pointRadius:0 }] },
    options:{ animation:false, scales:{ x:{ title:{ display:true, text:'งวดที่' } } } } });
}

// ================= ตู้สุ่มลูกบอล =================
const cv = $('drum'), ctx = cv.getContext('2d');
const CX = 180, CY = 180, R = 150, BR = 19;
let mixing = false, busy = false;
const balls = Array.from({length:10}, (_,d) => ({ d, x: CX + (Math.random()-0.5)*150, y: CY + 60 + Math.random()*60, vx:0, vy:0, out:false }));
function physics(){
  balls.forEach(b => {
    if (b.out) return;
    if (mixing) {
      const dx = b.x-CX, dy = b.y-CY;
      b.vx += -dy*0.004 + (Math.random()-0.5)*1.6;
      b.vy +=  dx*0.004 + (Math.random()-0.5)*1.6 + 0.15;
      if (b.y > CY + R*0.4) b.vy -= 0.9;
    } else b.vy += 0.45;
    b.vx *= 0.985; b.vy *= 0.985;
    const sp = Math.hypot(b.vx, b.vy), MAX = 11;
    if (sp > MAX) { b.vx *= MAX/sp; b.vy *= MAX/sp; }
    b.x += b.vx; b.y += b.vy;
    const dx = b.x-CX, dy = b.y-CY, dist = Math.hypot(dx, dy) || 0.01, lim = R-BR;
    if (dist > lim) {
      const nx = dx/dist, ny = dy/dist;
      b.x = CX + nx*lim; b.y = CY + ny*lim;
      const dot = b.vx*nx + b.vy*ny;
      if (dot > 0) { b.vx -= 1.8*dot*nx; b.vy -= 1.8*dot*ny; }
    }
  });
  for (let i = 0; i < 10; i++) for (let j = i+1; j < 10; j++) {
    const a = balls[i], b = balls[j];
    if (a.out || b.out) continue;
    const dx = b.x-a.x, dy = b.y-a.y, dist = Math.hypot(dx, dy) || 0.01;
    if (dist < BR*2) {
      const nx = dx/dist, ny = dy/dist, ov = (BR*2-dist)/2;
      a.x -= nx*ov; a.y -= ny*ov; b.x += nx*ov; b.y += ny*ov;
      const rel = (b.vx-a.vx)*nx + (b.vy-a.vy)*ny;
      if (rel < 0) { a.vx += rel*nx; a.vy += rel*ny; b.vx -= rel*nx; b.vy -= rel*ny; }
    }
  }
}
function drawBall(x, y, d){
  const g = ctx.createRadialGradient(x-6, y-7, 2, x, y, BR);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, BALL_COLORS[d]); g.addColorStop(1, '#1e1b4b');
  ctx.beginPath(); ctx.arc(x, y, BR, 0, Math.PI*2); ctx.fillStyle = g; ctx.fill();
  ctx.fillStyle = '#111'; ctx.font = 'bold 18px Figtree, system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(d, x, y+1);
}
function render(){
  if (busy || currentTab === 'rng') {
    physics();
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#334155'; ctx.fillRect(CX-26, CY+R-10, 52, cv.height-(CY+R-10));
    ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(148,163,184,0.08)'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = mixing ? '#ffb400' : '#64748b'; ctx.stroke();
    balls.forEach(b => drawBall(b.x, b.y, b.d));
    ctx.beginPath(); ctx.arc(CX-50, CY-60, 60, Math.PI*1.1, Math.PI*1.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 6; ctx.stroke();
  }
  requestAnimationFrame(render);
}
function tween(b, tx, ty, ms){
  return new Promise(res => {
    const sx = b.x, sy = b.y, t0 = performance.now();
    (function f(t){
      const k = Math.min(1, Math.max(0, (t-t0)/ms)), e = k*k*(3-2*k);
      b.x = sx + (tx-sx)*e; b.y = sy + (ty-sy)*e;
      k < 1 ? requestAnimationFrame(f) : res();
    })(t0);
  });
}
async function drawOneBall(){
  const spd = +$('speed').value || 1000;
  mixing = true;
  await sleep(spd);
  const b = balls[rndInt(10)];
  b.out = true; b.vx = 0; b.vy = 0;
  await tween(b, CX, CY+R-BR-4, spd*0.3);
  await tween(b, CX, cv.height-BR-4, spd*0.3);
  const d = b.d;
  b.x = CX + (Math.random()-0.5)*60; b.y = CY - R + 40; b.vx = 0; b.vy = 0; b.out = false;
  return d;
}
const GROUPS = { first:[6], f3:[3,3], b3:[3,3], b2:[2] };
function emptySlots(key){ $('slot-'+key).innerHTML = GROUPS[key].map(n => '<span class="ball empty">?</span>'.repeat(n)).join('<span class="gap"></span>'); }
function resetResults(){ if (busy) return; Object.keys(GROUPS).forEach(emptySlots); }
async function fillGroup(key){
  emptySlots(key);
  $('row-'+key).classList.add('live');
  const slots = [...$('slot-'+key).querySelectorAll('.ball')];
  try { for (const s of slots) { const d = await drawOneBall(); s.outerHTML = ballHTML(d); } }
  finally { $('row-'+key).classList.remove('live'); }
}
function lock(on){ busy = on; document.querySelectorAll('.rb').forEach(b => b.disabled = on); }
async function runGroup(key){ if (busy) return; lock(true); try { await fillGroup(key); } finally { mixing = false; lock(false); } }
async function runAll(){
  if (busy) return; lock(true);
  try { Object.keys(GROUPS).forEach(emptySlots); for (const key of Object.keys(GROUPS)) await fillGroup(key); }
  finally { mixing = false; lock(false); }
}

// ================= ติดตั้งเป็นแอป (PWA) =================
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('installBtn').style.display = 'inline-flex'; });
$('installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('installBtn').style.display = 'none'; };
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost'))
  navigator.serviceWorker.register('sw.js').catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  if (e.data === 'open-mine') refreshData(false).then(() => goTo('check', 'mineCard'));
});

// ================= แจ้งเตือนเมื่อผลออก =================
// ไม่มีเซิร์ฟเวอร์: แอปสร้างกุญแจเอง รวมกับที่อยู่แจ้งเตือนของเครื่องเป็น "รหัสเครื่อง" ให้เจ้าของวางใน GitHub Secrets
const u8 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const repoUrl = () => { const o = location.hostname.match(/^([\w-]+)\.github\.io$/), n = location.pathname.split('/')[1]; return o && n ? `https://github.com/${o[1]}/${n}` : ''; };
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function pushSub(){ const r = await navigator.serviceWorker.getRegistration(); return r ? r.pushManager.getSubscription() : null; }
async function renderPush(){
  const box = $('pushBody'); let sub = null;
  if (canPush()) sub = await pushSub().catch(() => null);
  const code = mem.get('pushCode', ''), gh = repoUrl();
  $('pushSum').textContent = sub && code ? 'เครื่องนี้พร้อมแล้ว ใส่รหัสใน GitHub ให้เรียบร้อยด้วย' : 'บอกผลสลากของคุณโดยไม่ต้องเปิดแอป';
  if (!canPush()) { box.innerHTML = isIOS ? state('warn', 'ต้องติดตั้งแอปก่อน', 'ใน Safari กดปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม แล้วเปิดแอปจากไอคอนนั้น จึงจะตั้งแจ้งเตือนได้')
    : state('warn', 'เบราว์เซอร์นี้แจ้งเตือนไม่ได้', 'ลองเปิดด้วย Chrome หรือ Edge'); return; }
  if (Notification.permission === 'denied') { box.innerHTML = state('err', 'ปิดการแจ้งเตือนของแอปนี้ไว้', 'เปิดได้ในการตั้งค่าของเบราว์เซอร์หรือของเครื่อง แล้วกลับมาหน้านี้อีกครั้ง'); return; }
  if (!sub || !code) { box.innerHTML = `<p class="sub">พอผลออก เครื่องนี้จะตรวจ "สลากของฉัน" ให้แล้วบอกผล เช่น "3 ใบของคุณไม่ถูกรางวัล"</p>
      <button class="btn" onclick="pushOn(this)">เปิดแจ้งเตือนในเครื่องนี้</button><div id="pushMsg" role="alert"></div>`; return; }
  box.innerHTML = `<p>เหลือ 2 ขั้น ทำครั้งเดียวต่อเครื่อง</p>
    <ol class="steps"><li>คัดลอกรหัสเครื่องนี้<br><button class="btn" onclick="copyText(mem.get('pushCode',''),'คัดลอกรหัสแล้ว')">คัดลอกรหัส</button></li>
    <li>เปิด GitHub ใส่ช่อง Name ว่า <b class="mono">PUSH_DEVICE</b> วางรหัสในช่อง Secret แล้วกด Add secret<br>
      ${gh ? `<a class="btn gray" href="${gh}/settings/secrets/actions/new" target="_blank" rel="noopener">เปิดหน้าใส่รหัส</a>` : '<span class="sub">Settings → Secrets and variables → Actions → New repository secret</span>'}</li></ol>
    <div class="acts"><button class="btn gray" onclick="pushTest()">ดูตัวอย่างแจ้งเตือน</button><button class="btn gray" onclick="pushOff()">ปิดแจ้งเตือน</button></div>
    <p class="sub">เครื่องที่สองใช้ชื่อ PUSH_DEVICE_2 เครื่องที่สามใช้ PUSH_DEVICE_3<br>รหัสนี้ใช้ส่งแจ้งเตือนมาเครื่องนี้ได้ อย่าวางในที่สาธารณะ เลขสลากไม่ได้อยู่ในรหัส</p>`;
}
async function pushOn(btn){
  btn.disabled = true; btn.textContent = 'กำลังเปิด…';
  try {
    if (await Notification.requestPermission() !== 'granted') { renderPush(); return; }
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
    if (old) await old.unsubscribe();
    const pair = await crypto.subtle.generateKey({ name:'ECDSA', namedCurve:'P-256' }, true, ['sign', 'verify']);
    const pub = await crypto.subtle.exportKey('raw', pair.publicKey), jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:pub });
    mem.set('pushCode', u8(new TextEncoder().encode(JSON.stringify({ e:sub.endpoint, k:u8(pub), d:jwk.d }))));
    mirrorMine(); renderPush();
  } catch { btn.disabled = false; btn.textContent = 'ลองอีกครั้ง'; $('pushMsg').innerHTML = state('err', 'เปิดแจ้งเตือนไม่สำเร็จ', 'เช็กอินเทอร์เน็ต หรือลองเปิดแอปใหม่ โหมดไม่ระบุตัวตนใช้ไม่ได้'); }
}
async function pushOff(){ const s = await pushSub().catch(() => null); if (s) await s.unsubscribe(); mem.set('pushCode', ''); renderPush(); toast('ปิดแจ้งเตือนในเครื่องนี้แล้ว'); }
async function pushTest(){ mirrorMine(); const r = await navigator.serviceWorker.ready; r.active.postMessage('preview'); }
async function copyText(t, ok){
  try { await navigator.clipboard.writeText(t); toast(ok); }
  catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const done = document.execCommand('copy'); a.remove(); toast(done ? ok : 'คัดลอกไม่ได้ ลองเปิดด้วยเบราว์เซอร์อื่น'); }
}

// ================= เริ่มต้น =================
(function start(){
  let t = null; try { t = localStorage.getItem('theme'); } catch {}
  if (t) document.documentElement.dataset.theme = t;
  $('themeBtn').innerHTML = `<svg class="i"><use href="#i-${isDark() ? 'sun' : 'moon'}"/></svg>`;
  chartTheme();
  draws = loadStored();
  syncReal(true);
  fillCheckDraws(); resetResults();
  showTab(location.hash.slice(1) || 'home', true);
  render(); netState(); mirrorMine();
  // เปิดจากทางลัดของแอป (กดไอคอนค้าง → สแกนสลาก)
  if (new URLSearchParams(location.search).has('scan')) { history.replaceState(null, '', location.pathname + '#check'); showTab('check'); openScan('tk'); }
  // เปิดจากเว็บ: โหลดผลชุดล่าสุดที่ GitHub Actions อัปเดตไว้
  refreshData(false);
})();
// ใช้ผลจริงชุดล่าสุด: ถ้ายังไม่มีข้อมูล หรือข้อมูลที่ใช้อยู่คือผลจริงชุดเก่า ให้แทนที่เงียบ ๆ
function syncReal(first){
  const src = getSrc();
  const fromReal = draws.length > 400 && draws[0].date === REAL[0];
  const legacyReal = !src && fromReal;
  // มีงวดที่เพิ่ม/แก้เอง: รวมกับผลจริงชุดใหม่ (วันที่ตรงกันใช้ผลจริง) ไม่ลบงวดที่เพิ่มไว้
  if ((src.startsWith('real+') && src !== editVer()) || (src === 'user' && fromReal)) {
    loadCSV(realCsv, { merge: true, src: editVer(), msg: `อัปเดตผลรางวัลจริงแล้ว (ถึง ${thDate(REAL.at(-1))}) งวดที่เพิ่มเองยังอยู่` });
    return;
  }
  if (!draws.length || legacyReal || (src.startsWith('real:') && src !== realVer())) {
    const had = draws.length;
    loadReal(true);
    if (had) $('dataStatus').textContent = `อัปเดตผลรางวัลจริงเป็นชุดล่าสุดแล้ว (ถึง ${thDate(REAL.at(-1))})`;
  } else {
    $('dataStatus').textContent = `มีข้อมูล ${draws.length} งวด`;
    if (!first) renderTab(currentTab);
  }
}
