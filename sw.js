// Origin github.io dikongsi dengan app KLIKI lain: hanya sentuh cache berawalan 'jadual-kliki-'.
const AWALAN = 'jadual-kliki-';
const CACHE = `${AWALAN}v12`; // naikkan nombor setiap kali fail app berubah
const FAIL = ['./', 'index.html', 'gaya.css', 'app.js', 'manifest.webmanifest', 'fon/inter.ttf', 'ikon/ikon-32.png', 'ikon/ikon-180.png', 'ikon/ikon-192.png', 'ikon/ikon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FAIL.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const lama = (await caches.keys()).filter((k) => k.startsWith(AWALAN) && k !== CACHE);
    // bawa data terakhir ke cache baru supaya offline tak kosong selepas app dikemas kini
    const baru = await caches.open(CACHE);
    for (const k of lama) { const d = await (await caches.open(k)).match('data.json'); if (d && !(await baru.match('data.json'))) await baru.put('data.json', d); }
    await Promise.all(lama.map((k) => caches.delete(k)));
    await self.clients.claim();
    // halaman yang masih buka versi lama dimuat semula sendiri
    if (lama.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  })());
});

async function rangkaianDulu(req, kunci, had) {
  const c = await caches.open(CACHE);
  const batal = new AbortController(), jam = setTimeout(() => batal.abort(), had);
  try {
    const r = await fetch(req, { cache: 'no-cache', signal: batal.signal });
    if (!r.ok) throw new Error(String(r.status));
    await c.put(kunci, r.clone());
    return r;
  } catch (ralat) {
    const s = await c.match(kunci);
    if (!s) throw ralat;
    const h = new Headers(s.headers); h.set('x-jadual-kliki', 'simpanan');
    return new Response(await s.blob(), { status: 200, headers: h });
  } finally { clearTimeout(jam); }
}

// Cover: nama fail bertukar bila gambar bertukar, jadi simpanan sentiasa sah. Simpan 120 terbaru.
async function cover(req, kunci) {
  const c = await caches.open(CACHE), ada = await c.match(kunci);
  if (ada) return ada;
  const r = await fetch(req);
  if (r.ok) {
    await c.put(kunci, r.clone());
    const semua = (await c.keys()).filter((k) => k.url.includes('/cover/'));
    await Promise.all(semua.slice(0, Math.max(0, semua.length - 120)).map((k) => c.delete(k)));
  }
  return r;
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), skop = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== skop.origin || !u.pathname.startsWith(skop.pathname)) return;
  const laluan = u.pathname.slice(skop.pathname.length);
  if (laluan === 'data.json') return e.respondWith(rangkaianDulu(e.request, 'data.json', 8000));
  if (/^cover\/[0-9a-f]{12}\.jpg$/.test(laluan)) return e.respondWith(cover(e.request, laluan));
  if (laluan === '' || FAIL.includes(laluan)) e.respondWith(caches.open(CACHE).then((c) => c.match(laluan || './')).then((r) => r || fetch(e.request)));
});
