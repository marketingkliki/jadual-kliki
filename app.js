const P = 'jadual-kliki-'; // awalan wajib: origin github.io dikongsi
const KL = 8 * 3600e3, HARI = 864e5, JAM = 3600e3, MIN = 60e3;
const HARI_N = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const HARI_P = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];
const BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
const STATUS = { gagal: 'Gagal', belum: 'Belum disahkan', akan: 'Akan jalan', siap: 'Dah siap' };
const LUKIS = {
  siap: 'M5 12.5l4.5 4.5L19 7.5', gagal: 'M7 7l10 10M17 7L7 17', akan: 'M12 7v5l3 2',
  belum: 'M9.3 9.2a2.8 2.8 0 1 1 4 2.6c-.9.5-1.3 1-1.3 2M12 17h.01',
};
const $ = (id) => document.getElementById(id);

/* storan */
const simpan = { baca: (k) => { try { return localStorage.getItem(P + k); } catch { return null; } }, tulis: (k, v) => { try { localStorage.setItem(P + k, v); return true; } catch { return false; } }, buang: (k) => { try { localStorage.removeItem(P + k); } catch { /* tiada storan */ } } };
const siapSaya = () => { try { return JSON.parse(simpan.baca('dah-buat')) || {}; } catch { return {}; } };

/* masa: sentiasa Asia/Kuala_Lumpur (UTC+8, tiada DST), tak ikut zon telefon */
const pecah = (t) => { const d = new Date(t + KL); return { y: d.getUTCFullYear(), b: d.getUTCMonth(), h: d.getUTCDate(), w: d.getUTCDay(), j: d.getUTCHours(), m: d.getUTCMinutes() }; };
const mulaHari = (t) => Math.floor((t + KL) / HARI) * HARI - KL;
const jam = (t) => { const { j, m } = pecah(t); return `${j % 12 || 12}:${String(m).padStart(2, '0')} ${j < 12 ? 'pagi' : j < 14 ? 'tengah hari' : j < 19 ? 'petang' : 'malam'}`; };
const jamDua = (t) => { const [a, ...b] = jam(t).split(' '); return h('time', {}, a, h('small', {}, b.join(' '))); };
const tarikh = (t) => { const p = pecah(t); return `${HARI_N[p.w]}, ${p.h} ${BULAN[p.b]}`; };
const bila = (t) => { const b = Math.round((mulaHari(t) - mulaHari(Date.now())) / HARI); return `${b === 0 ? 'Hari ni' : b === 1 ? 'Esok' : b === -1 ? 'Semalam' : tarikh(t)}, ${jam(t)}`; };

/* DOM: teks sentiasa melalui textContent, tiada innerHTML */
function h(tag, atr = {}, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atr)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  e.append(...anak.flat().filter((x) => x != null && x !== false));
  return e;
}
function ikon(s) {
  const n = 'http://www.w3.org/2000/svg', g = document.createElementNS(n, 'svg'), l = document.createElementNS(n, 'path');
  g.setAttribute('viewBox', '0 0 24 24'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('class', `ik ${s}`); l.setAttribute('d', LUKIS[s]); g.append(l);
  return g;
}

/* keadaan */
let data = null, offline = false, skrin = 'jadual', hari = mulaHari(Date.now()), tapis = null, mesej = '';

/* Masa dah lepas selepas kemas kini terakhir = tiada bukti, jadi jangan kekal "Akan jalan". */
const kini = (a) => (a.status === 'akan' && a.masa <= Date.now() ? { ...a, status: 'belum', nota: 'Masa dah lepas, data belum dikemas kini' } : a);

/* data */
async function muat() {
  $('muat').classList.add('pusing');
  try {
    const r = await fetch('data.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    data = await r.json(); offline = r.headers.get('x-jadual-kliki') === 'simpanan';
  } catch { offline = true; }
  $('muat').classList.remove('pusing');
  lukis();
}

/* skrin 1: jadual */
const tag = (s, teks) => h('span', { class: `tag ${s}` }, teks || STATUS[s]);
const PANAH = () => { const g = ikon('siap'); g.setAttribute('class', 'panah'); g.firstChild.setAttribute('d', 'm7 10 5 5 5-5'); return g; };
function baris(a) {
  return h('li', { class: 'baris' }, jamDua(a.masa), h('div', { class: 'butir' }, tag(a.status), h('h3', {}, a.nama), h('p', { class: 'meta' }, [a.jenis, a.nota].filter(Boolean).join('. '))));
}
/* Tugas yang jalan lebih 4 kali sehari jadi satu baris dalam setiap bahagian (dah siap, baki, akan datang). */
function barisKumpul(k) {
  const s = ['gagal', 'belum', 'akan', 'siap'].find((x) => k.some((a) => a.status === x));
  return h('li', {}, h('details', { class: 'kumpul' }, h('summary', { class: 'baris' }, jamDua(k[0].masa), h('div', { class: 'butir' }, tag(s), h('h3', {}, k[0].nama), h('p', { class: 'meta' }, `${k[0].jenis}. ${k.length} kali${s === 'akan' ? ' lagi' : ''}, hingga ${jam(k.at(-1).masa)}`, PANAH()))),
    h('ul', { class: 'anak' }, k.map((a) => h('li', {}, h('span', {}, jam(a.masa)), h('span', {}, a.nota), tag(a.status))))));
}
function senaraiRata(bahagian, semua) {
  const kira = (id) => semua.filter((a) => a.tugas === id).length, dah = new Set();
  return h('ul', { class: 'rata' }, bahagian.map((a) => {
    const k = a.tugas && kira(a.tugas) > 4 ? bahagian.filter((x) => x.tugas === a.tugas) : [a];
    if (k.length === 1) return baris(a);
    if (dah.has(a.tugas)) return null;
    dah.add(a.tugas);
    return barisKumpul(k);
  }));
}
function lukisJalur() {
  const hariIni = mulaHari(Date.now()), butang = [];
  for (let t = data.mula; t < data.tamat; t += HARI) {
    const p = pecah(t), gagal = data.acara.filter((a) => a.masa >= t && a.masa < t + HARI && a.status === 'gagal').length;
    butang.push(h('button', { type: 'button', class: t < hariIni ? 'lepas' : null, 'aria-pressed': String(t === hari), 'aria-label': `${tarikh(t)}${gagal ? `, ${gagal} kerja gagal` : ''}`, onclick: () => { hari = t; tapis = null; lukis(); } },
      h('span', {}, t === hariIni ? 'Hari ni' : HARI_P[p.w]), h('b', {}, String(p.h)), h('small', {}, gagal ? `${gagal} gagal` : '')));
  }
  $('jalur').replaceChildren(...butang);
}
function skrinJadual() {
  const hariIni = mulaHari(Date.now()), beza = Math.round((hari - hariIni) / HARI);
  const semua = data.acara.filter((a) => a.masa >= hari && a.masa < hari + HARI).map(kini);
  const luar = hari < data.mula || hari >= data.tamat;
  const panel = h('div', { class: 'panel', role: 'group', 'aria-label': 'Tapis ikut status' }, Object.keys(STATUS).map((s) => {
    const n = semua.filter((a) => a.status === s).length;
    return h('button', { type: 'button', class: n ? s : null, disabled: !n, 'aria-pressed': String(tapis === s), onclick: () => { tapis = tapis === s ? null : s; lukis(); } }, h('b', {}, String(n)), h('span', {}, STATUS[s]));
  }));
  const isi = [];
  if (tapis && !semua.some((a) => a.status === tapis)) tapis = null;
  if (tapis) isi.push(h('ul', { class: 'rata' }, semua.filter((a) => a.status === tapis).map(baris)));
  else if (semua.length) {
    const lepas = semua.filter((a) => a.masa <= Date.now()), depan = semua.filter((a) => a.masa > Date.now());
    const siap = lepas.filter((a) => a.status === 'siap'), baki = lepas.filter((a) => a.status !== 'siap');
    if (siap.length) isi.push(h('details', { class: 'lipat', open: !baki.length && !depan.length }, h('summary', {}, `${siap.length} dah siap`, PANAH()), senaraiRata(siap, semua)));
    if (baki.length) isi.push(senaraiRata(baki, semua));
    if (hari === hariIni) isi.push(h('p', { class: 'kini' }, h('strong', {}, h('span', { class: 'sr' }, 'Sekarang '), jam(Date.now()))));
    if (depan.length) isi.push(senaraiRata(depan, semua));
  } else isi.push(h('p', { class: 'kosong' }, luar ? 'Tarikh ni di luar data terakhir. Muat semula bila ada internet.' : data.sumber.some((x) => !x.ok) ? 'Tiada kerja dalam data yang ada. Ada sumber yang tak dapat dibaca, jadi senarai ni mungkin tak lengkap.' : 'Tiada kerja berjadual pada hari ni.'));
  return [h('div', { class: 'tajuk' }, h('h2', {}, tarikh(hari)), h('span', {}, beza === 0 ? 'Hari ni' : beza === 1 ? 'Esok' : beza === -1 ? 'Semalam' : '')), panel, $('amaran'), isi];
}

/* skrin 2: kena buat */
const kepalaPendek = (teks, sisi) => h('div', { class: 'tajuk pendek' }, h('h2', {}, teks), sisi && h('span', {}, sisi));
function barisBuat(b, dah) {
  const tukar = () => { const s = siapSaya(); if (dah) delete s[b.id]; else s[b.id] = Date.now(); if (!simpan.tulis('dah-buat', JSON.stringify(s))) mesej = 'Tanda tak dapat disimpan dalam telefon ni.'; lukis(); };
  return h('li', { class: `buat${dah ? ' dah' : ''}` }, h('div', { class: 'butir' }, h('h3', {}, b.tajuk), !dah && h('p', {}, b.langkah), h('p', { class: 'meta' }, h('span', { class: 'satu' }, `${bila(b.masa)}.`), ` ${b.sebab}`)),
    h('button', { type: 'button', class: 'tanda', onclick: tukar, 'aria-label': `${dah ? 'Batal tanda' : 'Dah buat'}: ${b.tajuk}` }, h('span', {}, dah ? 'Batal' : 'Dah buat')));
}
function skrinBuat() {
  const s = siapSaya(), belum = data.buat.filter((b) => !s[b.id]), dah = data.buat.filter((b) => s[b.id]);
  return [kepalaPendek(belum.length ? `${belum.length} perlu kau buat` : 'Tiada yang perlu kau buat'), $('amaran'),
    belum.length > 0 && h('ul', { class: 'rata' }, belum.map((b) => barisBuat(b, false))),
    dah.length > 0 && h('details', { class: 'lipat' }, h('summary', {}, `${dah.length} dah ditanda`, PANAH()), h('ul', { class: 'rata' }, dah.map((b) => barisBuat(b, true)))),
    data.buat.length > 0 ? h('p', { class: 'kaki' }, 'Tanda "Dah buat" disimpan dalam telefon ni sahaja.') : h('p', { class: 'kosong' }, 'Kerja yang gagal, lewat atau tunggu jawapan kau akan keluar di sini.')];
}

/* skrin 3: tugas */
const pasangan = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
function barisTugas(t) {
  return h('li', {}, h('details', { class: 'tugas' }, h('summary', {}, h('div', { class: 'butir' }, t.akhir ? tag(t.akhir.status) : h('span', { class: 'tag akan' }, 'Tiada rekod'), h('h3', {}, t.nama), h('p', { class: 'meta' }, t.jadual, PANAH()))),
    h('dl', {}, pasangan('Terakhir', t.akhir ? `${bila(t.akhir.masa)}, ${STATUS[t.akhir.status].toLowerCase()}` : 'Tiada rekod'),
      pasangan('Seterusnya', !t.aktif ? 'Ditutup' : !t.seterusnya ? 'Tiada' : t.seterusnya > Date.now() ? bila(t.seterusnya) : `${bila(t.seterusnya)} (belum disahkan)`), t.nota && pasangan('Nota', t.nota))));
}
function skrinTugas() {
  const jenis = [...new Set(data.tugas.map((t) => t.jenis))], aktif = data.tugas.filter((t) => t.aktif), tutup = data.tugas.filter((t) => !t.aktif);
  const seksyen = (tajuk, n, l) => n > 0 && h('section', {}, h('h2', { class: 'sek' }, tajuk, ' ', h('span', {}, String(n))), h('ul', { class: 'rata' }, l));
  return [kepalaPendek(`${aktif.length} tugas aktif`), $('amaran'),
    jenis.map((j) => { const l = aktif.filter((t) => t.jenis === j); return seksyen(j, l.length, l.map(barisTugas)); }),
    seksyen('Ditutup', tutup.length, tutup.map(barisTugas)),
    seksyen('Sumber data', data.sumber.length, data.sumber.map((s) => h('li', { class: 'sumber' }, h('div', { class: 'butir' }, tag(s.ok ? 'siap' : 'gagal', s.ok ? 'Dapat dibaca' : 'Tak dapat dibaca'), h('h3', {}, s.nama), h('p', { class: 'meta' }, s.terakhir ? `Kali terakhir berjaya: ${bila(s.terakhir)}` : 'Belum pernah berjaya dibaca')))))];
}

/* lukis */
function amaran() {
  const a = [];
  if (mesej && data) a.push(['belum', mesej]);
  if (offline && data) a.push(['belum', 'Offline. Ini data terakhir dalam telefon.']);
  if (data) {
    for (const s of data.sumber) if (!s.ok) a.push(['gagal', `${s.nama} tak dapat dibaca. ${s.terakhir ? `Kali terakhir berjaya: ${bila(s.terakhir)}.` : 'Belum pernah berjaya dibaca.'}`]);
    const lama = data.sumber.filter((s) => s.ok && s.terakhir && Date.now() - s.terakhir > 26 * JAM);
    if (Date.now() - data.dikemas > 26 * JAM) a.push(['belum', 'Data dah lebih sehari tak dikemas kini.']);
    else for (const s of lama) a.push(['belum', `${s.nama}: data lama. Kali terakhir dibaca: ${bila(s.terakhir)}.`]);
  }
  return a.map(([s, t]) => h('p', { class: `amaran ${s}` }, ikon(s), h('span', {}, t)));
}
function lukis() {
  const isi = $('isi'), jalur = $('jalur'), geser = jalur.childElementCount ? jalur.scrollLeft : null;
  $('bar').hidden = !data;
  jalur.hidden = !data || skrin !== 'jadual';
  document.body.dataset.skrin = data ? skrin : 'tiada';
  $('amaran').replaceChildren(...amaran());
  $('dikemas').replaceChildren(...(data ? [h('span', {}, 'Dikemas kini '), h('span', {}, `${mulaHari(data.dikemas) === mulaHari(Date.now()) ? 'hari ni' : tarikh(data.dikemas).split(', ')[1]}, ${jam(data.dikemas)}`)] : ['Data belum dapat dimuat']));
  if (!data) {
    isi.replaceChildren(h('section', { class: 'sambung' }, h('h2', {}, 'Tak dapat muat data'), h('p', {}, 'Semak internet, kemudian cuba lagi.'), h('button', { class: 'utama', type: 'button', onclick: () => muat() }, 'Cuba lagi')));
    return;
  }
  const n = data.buat.filter((b) => !siapSaya()[b.id]).length;
  $('lencana').textContent = n; $('lencana').hidden = !n;
  for (const b of $('bar').children) { if (b.dataset.skrin === skrin) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  isi.replaceChildren(...[{ jadual: skrinJadual, buat: skrinBuat, tugas: skrinTugas }[skrin]()].flat(3).filter(Boolean));
  if (skrin === 'jadual') {
    lukisJalur();
    const p = jalur.querySelector('[aria-pressed="true"]');
    jalur.scrollLeft = geser == null && p ? p.offsetLeft - (jalur.clientWidth - p.offsetWidth) / 2 : geser || 0;
  }
}

/* mula */
$('bar').addEventListener('click', (e) => { const b = e.target.closest('[data-skrin]'); if (b) { skrin = b.dataset.skrin; lukis(); scrollTo(0, 0); } });
$('muat').addEventListener('click', () => muat());
if (location.hash) history.replaceState(null, '', location.pathname + location.search); // link lama ada #k=
simpan.buang('kunci'); // versi lama simpan kunci di sini
muat();
addEventListener('scroll', () => document.body.classList.toggle('tatal', scrollY > 40), { passive: true });
let hariTadi = mulaHari(Date.now());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const t = mulaHari(Date.now()); if (t !== hariTadi) { if (hari === hariTadi) hari = t; hariTadi = t; }
  muat();
});
setInterval(() => { if (!document.hidden && data && skrin === 'jadual' && !document.querySelector('details[open]')) lukis(); }, MIN);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* app tetap jalan tanpa mod offline */ });
