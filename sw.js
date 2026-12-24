// Service worker: เปิดแอปได้แม้ออฟไลน์ และดึงเวอร์ชันใหม่เมื่อออนไลน์
const CACHE = 'lotto-lab-v6';
const CORE = ['./', './index.html', './manifest.webmanifest', './data/draws.csv',
              './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)
    // รางวัลที่ 2–5 ไฟล์ใหญ่ เก็บไว้ตรวจงวดเก่าตอนออฟไลน์ ถ้าโหลดพลาดไม่ให้การติดตั้งล้ม
    .then(() => { c.add('./data/prizes.csv').catch(() => {}); })).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('lotto-lab-') && k !== CACHE)   // ไม่แตะแคชของแอปอื่นในโดเมนเดียวกัน
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// ลองเน็ตก่อน ถ้าไม่ได้ใช้ของในแคช (ไฟล์ในเว็บนี้, ไลบรารีกราฟ และฟอนต์)
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const ok = url.origin === location.origin || /cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(url.host);
  if (!ok) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r ||
      (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});

// ================= แจ้งเตือนเมื่อผลออก =================
// GitHub ส่งมาแค่สัญญาณเปล่า ผลรางวัลและการตรวจสลากทำในเครื่องนี้ทั้งหมด
// แอปเก็บสำเนา "สลากของฉัน" ไว้ในแคช lotto-mine เพราะตรงนี้อ่าน localStorage ไม่ได้
const TH_M = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const money = n => '฿' + n.toLocaleString('en-US');
function winOf(t, d, more){   // d = แถวใน draws.csv, more = แถวใน prizes.csv
  let w = 0;
  if (t === d[1]) w += 6e6;
  if ([999999, 1].some(k => String((+d[1] + k) % 1e6).padStart(6, '0') === t)) w += 1e5;
  if (more) [2e5, 8e4, 4e4, 2e4].forEach((a, i) => { if (more[i+2].split(' ').includes(t)) w += a; });
  `${d[2]} ${d[3]}`.split(' ').forEach(x => { if (x && t.slice(0,3) === x) w += 4000; });
  `${d[4]} ${d[5]}`.split(' ').forEach(x => { if (x && t.slice(3) === x) w += 4000; });
  if (t.slice(4) === d[6]) w += 2000;
  return w;
}
async function resultNote(){
  const get = async u => { const r = await fetch(u, { cache:'no-store' }); if (!r.ok) throw 0; return (await r.text()).trim().split(/\r?\n/).map(l => l.split(',')); };
  const d = (await get('./data/draws.csv')).at(-1), [y, m, day] = d[0].split('-').map(Number);
  const when = `งวด ${day} ${TH_M[m-1]} ${y+543}`, head = `รางวัลที่ 1 ${d[1]} · 2 ตัวท้าย ${d[6]}`;
  const saved = await caches.open('lotto-mine').then(c => c.match('./__mine')).then(r => r ? r.json() : []).catch(() => []);
  const mine = saved.filter(x => Math.abs(Date.parse(x.date) - Date.parse(d[0])) <= 4*864e5);
  if (!mine.length) return { title:`ผลออกแล้ว ${when}`, body:head, tag:d[0] };
  const more = await get('./data/prizes.csv').then(p => p.find(r => r[0] === d[0] && r[1] === d[1])).catch(() => null);
  const n = mine.reduce((s, x) => s + x.qty, 0), won = mine.map(x => [x, winOf(x.num, d, more)]).filter(x => x[1]);
  const sum = won.reduce((s, [x, w]) => s + w * x.qty, 0);
  if (won.length) return { title:`🎉 ถูกรางวัล ${money(sum)}`, body:`${when}: ${won.map(([x]) => x.num).join(', ')}${more ? '' : ' (ยังไม่ได้ตรวจรางวัลที่ 2–5)'}`, tag:d[0] };
  return more ? { title:`${n} ใบของคุณไม่ถูกรางวัล`, body:`${when} · ${head}`, tag:d[0] }
              : { title:`ผลออกแล้ว ${when}`, body:'ยังตรวจไม่ครบ อย่าเพิ่งทิ้งสลาก แตะเพื่อตรวจ', tag:d[0] };
}
const notifyResult = () => resultNote().catch(() => ({ title:'ผลสลากออกแล้ว', body:'แตะเพื่อดูผลและตรวจสลาก', tag:'result' }))
  .then(x => self.registration.showNotification(x.title, { body:x.body, tag:x.tag, renotify:true, icon:'./icons/icon-192.png', lang:'th' }));
self.addEventListener('push', e => e.waitUntil(notifyResult()));
self.addEventListener('message', e => { if (e.data === 'preview') e.waitUntil(notifyResult()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./#check', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type:'window' }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.focus().then(() => c.postMessage('open-mine')) : self.clients.openWindow(url);
  }));
});
