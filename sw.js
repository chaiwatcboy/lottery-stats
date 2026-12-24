// Service worker: เปิดแอปได้แม้ออฟไลน์ และดึงเวอร์ชันใหม่เมื่อออนไลน์
const CACHE = 'lotto-lab-v4';
const CORE = ['./', './index.html', './manifest.webmanifest', './data/draws.csv',
              './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)
    // รางวัลที่ 2–5 ไฟล์ใหญ่ เก็บไว้ตรวจงวดเก่าตอนออฟไลน์ ถ้าโหลดพลาดไม่ให้การติดตั้งล้ม
    .then(() => { c.add('./data/prizes.csv').catch(() => {}); })).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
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
