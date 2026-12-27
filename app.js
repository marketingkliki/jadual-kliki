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
const label = (s, teks) => h('span', { class: `st ${s}` }, teks || STATUS[s]);

/* keadaan */
let kunci = null, data = null, offline = false, skrin = 'jadual', hari = mulaHari(Date.now()), tapis = null, mesej = '';

/* Masa dah lepas selepas kemas kini terakhir = tiada bukti, jadi jangan kekal "Akan jalan". */
const kini = (a) => (a.status === 'akan' && a.masa <= Date.now() ? { ...a, status: 'belum', nota: 'Masa dah lepas, data belum dikemas kini' } : a);

/* kunci dan data */
const POLA = /(?:^|[#&?]k=)([\w-]{43})(?:$|[&\s])/;
const dariB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
class KunciSalah extends Error {}
async function buka(k, bungkus) {
  try {
    const ck = await crypto.subtle.importKey('raw', dariB64(k), 'AES-GCM', false, ['decrypt']);
    const mampat = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: dariB64(bungkus.iv) }, ck, dariB64(bungkus.ct));
    return await new Response(new Blob([mampat]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  } catch { throw new KunciSalah(); }
}
async function ambil() {
  const r = await fetch('data.enc.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error(String(r.status));
  return { bungkus: await r.json(), simpanan: r.headers.get('x-jadual-kliki') === 'simpanan' };
}
async function muat(calon) {
  const guna = calon || kunci;
  if (!guna) return lukis();
  $('muat').classList.add('pusing');
  try {
    const { bungkus, simpanan } = await ambil();
    const d = await buka(guna, bungkus);
    if (calon) { kunci = calon; if (!simpan.tulis('kunci', calon)) mesej = 'Telefon ni tak benarkan simpanan. Kunci hilang bila app ditutup.'; else mesej = ''; }
    data = d; offline = simpanan;
  } catch (e) {
    if (e instanceof KunciSalah) {
      if (calon && data) mesej = 'Link baru tak padan. App kekal guna sambungan lama.';
      else { data = null; mesej = 'Kunci tak padan dengan data. Salin semula link sambungan dari Mac, kemudian tampal di sini.'; if (!calon) { kunci = null; } }
    } else {
      offline = true;
      if (calon && !kunci) { kunci = calon; simpan.tulis('kunci', calon); }
    }
  }
  $('muat').classList.remove('pusing');
  lukis();
}

/* skrin sambung */
function skrinSambung() {
  const kotak = h('textarea', { id: 'link', rows: '3', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://…#k=…' });
  const ralat = h('p', { class: 'ralat', role: 'alert' }, mesej);
  const hantar = () => { const m = kotak.value.trim().match(POLA); kotak.value = ''; if (!m) { ralat.textContent = 'Link tu tak lengkap. Pastikan ada bahagian #k= di hujungnya.'; return; } mesej = ''; muat(m[1]); };
  return h('section', { class: 'sambung' },
    h('h2', {}, 'Sambung telefon ni'),
    h('p', {}, 'Data app ni disulitkan. Tampal link sambungan sekali sahaja untuk membukanya.'),
    h('label', { for: 'link' }, 'Link sambungan'), kotak, ralat,
    h('button', { class: 'utama', type: 'button', onclick: hantar }, 'Sambung'),
    h('p', { class: 'kecil' }, 'Link disalin dari Mac dengan arahan node tools/kemas.mjs --link. App di Home Screen perlu ditampal sendiri walaupun Safari dah disambung.'));
}

/* skrin 1: jadual */
function baris(a) {
  return h('li', { class: `baris ${a.status}` }, jamDua(a.masa), ikon(a.status),
    h('div', { class: 'butir' }, h('h3', {}, a.nama), h('p', { class: 'meta' }, h('span', {}, a.jenis), label(a.status)), a.nota && h('p', { class: 'nota' }, a.nota)));
}
function barisKumpul(senarai) {
  const kira = (s) => senarai.filter((a) => a.status === s).length;
  const s = ['gagal', 'belum', 'akan', 'siap'].find(kira);
  return h('li', { class: `baris ${s}` }, jamDua(senarai[0].masa), ikon(s),
    h('details', { class: 'butir' }, h('summary', {}, h('h3', {}, senarai[0].nama), h('p', { class: 'meta' }, h('span', {}, `${senarai[0].jenis}, ${senarai.length} kali hingga ${jam(senarai.at(-1).masa)}`)),
      h('p', { class: 'meta' }, Object.keys(STATUS).filter(kira).map((x) => label(x, `${kira(x)} ${STATUS[x].toLowerCase()}`)))),
      h('ul', { class: 'anak' }, senarai.map((a) => h('li', {}, h('span', {}, jam(a.masa)), h('span', {}, label(a.status), a.nota && h('small', {}, a.nota)))))));
}
function skrinJadual() {
  const hariIni = mulaHari(Date.now()), jalur = h('div', { class: 'jalur', role: 'group', 'aria-label': 'Pilih tarikh' });
  for (let t = data.mula; t < data.tamat; t += HARI) {
    const p = pecah(t), gagal = data.acara.some((a) => a.masa >= t && a.masa < t + HARI && a.status === 'gagal');
    jalur.append(h('button', { type: 'button', class: t === hariIni ? 'ini' : null, 'aria-pressed': String(t === hari), 'aria-label': `${tarikh(t)}${gagal ? ', ada kerja gagal' : ''}`, onclick: () => { hari = t; tapis = null; lukis(); } },
      h('small', {}, t === hariIni ? 'Hari ni' : HARI_P[p.w]), h('b', {}, String(p.h)), h('i', { class: gagal ? 'titik' : null })));
  }
  const semua = data.acara.filter((a) => a.masa >= hari && a.masa < hari + HARI).map(kini);
  const luar = hari < data.mula || hari >= data.tamat;
  const ringkas = h('div', { class: 'ringkas', role: 'group', 'aria-label': 'Tapis ikut status' }, Object.keys(STATUS).map((s) => {
    const n = semua.filter((a) => a.status === s).length;
    return h('button', { type: 'button', class: s, disabled: !n, 'aria-pressed': String(tapis === s), onclick: () => { tapis = tapis === s ? null : s; lukis(); } }, h('b', {}, String(n)), h('span', {}, STATUS[s]));
  }));
  const senarai = h('ol', { class: 'garis' }), nampak = tapis ? semua.filter((a) => a.status === tapis) : semua;
  const banyak = new Map(); // tugas yang jalan lebih 4 kali sehari digabung jadi satu baris
  if (!tapis) for (const a of nampak) if (a.tugas) banyak.set(a.tugas, [...(banyak.get(a.tugas) || []), a]);
  let garisKini = hari !== hariIni;
  for (const a of nampak) {
    const k = a.tugas && banyak.get(a.tugas);
    const kumpul = k && k.length > 4;
    if (kumpul && k[0] !== a) continue;
    if (!garisKini && a.masa > Date.now()) { senarai.append(h('li', { class: 'kini' }, h('span', {}, `Sekarang, ${jam(Date.now())}`))); garisKini = true; }
    senarai.append(kumpul ? barisKumpul(k) : baris(a));
  }
  return [jalur, h('h2', { class: 'tajuk-hari' }, tarikh(hari)), semua.length > 0 && ringkas,
    nampak.length ? senarai : h('p', { class: 'kosong' }, luar ? 'Tarikh ni di luar data terakhir. Muat semula bila ada internet.' : data.sumber.some((x) => !x.ok) ? 'Tiada kerja dalam data yang ada. Ada sumber yang tak dapat dibaca, jadi senarai ni mungkin tak lengkap.' : 'Tiada kerja berjadual pada hari ni.')];
}

/* skrin 2: kena buat */
function kadBuat(b, dah) {
  const tukar = () => { const s = siapSaya(); if (dah) delete s[b.id]; else s[b.id] = Date.now(); if (!simpan.tulis('dah-buat', JSON.stringify(s))) mesej = 'Tanda tak dapat disimpan dalam telefon ni.'; lukis(); };
  return h('li', { class: `kad${dah ? ' dah' : ''}` }, h('p', { class: 'meta' }, h('span', {}, `${b.jenis}, ${bila(b.masa)}`)), h('h3', {}, b.tajuk), h('p', { class: 'sebab' }, b.sebab), !dah && h('p', {}, b.langkah),
    h('button', { type: 'button', class: dah ? 'kedua' : 'utama', onclick: tukar, 'aria-label': `${dah ? 'Batal tanda' : 'Dah buat'}: ${b.tajuk}` }, dah ? 'Batal tanda' : 'Dah buat'));
}
function skrinBuat() {
  const s = siapSaya(), belum = data.buat.filter((b) => !s[b.id]), dah = data.buat.filter((b) => s[b.id]);
  return [h('h2', {}, belum.length ? `${belum.length} perlu kau buat` : 'Tiada yang perlu kau buat'),
    h('p', { class: 'kecil' }, 'Tanda "Dah buat" disimpan dalam telefon ni sahaja.'),
    h('ul', { class: 'senarai' }, belum.map((b) => kadBuat(b, false))),
    dah.length > 0 && h('details', { class: 'lipat' }, h('summary', {}, `Dah ditanda (${dah.length})`), h('ul', { class: 'senarai' }, dah.map((b) => kadBuat(b, true))))];
}

/* skrin 3: tugas */
function kadTugas(t) {
  return h('li', { class: 'tugas' }, h('h3', {}, t.nama), h('p', {}, t.jadual), t.nota && h('p', { class: 'nota' }, t.nota),
    h('dl', {}, h('div', {}, h('dt', {}, 'Terakhir'), h('dd', {}, t.akhir ? [`${bila(t.akhir.masa)} `, label(t.akhir.status)] : 'Tiada rekod')),
      h('div', {}, h('dt', {}, 'Seterusnya'), h('dd', {}, !t.aktif ? 'Ditutup' : !t.seterusnya ? 'Tiada' : t.seterusnya > Date.now() ? bila(t.seterusnya) : `${bila(t.seterusnya)} (belum disahkan)`))));
}
function skrinTugas() {
  const jenis = [...new Set(data.tugas.map((t) => t.jenis))], tutup = data.tugas.filter((t) => !t.aktif);
  return [jenis.map((j) => { const l = data.tugas.filter((t) => t.jenis === j && t.aktif); return l.length > 0 && h('section', {}, h('h2', {}, `${j} (${l.length})`), h('ul', { class: 'senarai rapat' }, l.map(kadTugas))); }),
    tutup.length > 0 && h('section', {}, h('h2', {}, `Ditutup (${tutup.length})`), h('ul', { class: 'senarai rapat' }, tutup.map(kadTugas))),
    h('section', {}, h('h2', {}, 'Sumber data'), h('ul', { class: 'senarai rapat' }, data.sumber.map((s) => h('li', { class: 'tugas' }, h('h3', {}, s.nama), h('p', {}, label(s.ok ? 'siap' : 'gagal', s.ok ? 'Dapat dibaca' : 'Tak dapat dibaca')), h('p', { class: 'nota' }, s.terakhir ? `Kali terakhir berjaya: ${bila(s.terakhir)}` : 'Belum pernah berjaya dibaca'))))),
    h('section', {}, h('h2', {}, 'Telefon ni'), h('p', { class: 'kecil' }, 'Untuk app di Home Screen: salin link di sini, buka app dari Home Screen, kemudian tampal.'),
      h('button', { type: 'button', class: 'kedua', onclick: salin }, 'Salin link sambungan'), h('button', { type: 'button', class: 'kedua', onclick: putus }, 'Putuskan sambungan'))];
}
async function salin(e) {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#k=${kunci}`); b.textContent = 'Dah disalin'; } catch { b.textContent = 'Tak dapat salin'; }
}
function putus() {
  if (!confirm('Putuskan telefon ni? Kau perlu tampal link sambungan semula.')) return;
  simpan.buang('kunci'); kunci = null; data = null; mesej = ''; lukis();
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
  const isi = $('isi'), geser = document.querySelector('.jalur')?.scrollLeft;
  $('bar').hidden = !data;
  $('muat').hidden = !kunci;
  $('amaran').replaceChildren(...amaran());
  $('dikemas').textContent = data ? `Dikemas kini ${tarikh(data.dikemas)}, ${jam(data.dikemas)}` : kunci ? 'Data belum dapat dimuat' : 'Belum disambung';
  if (!data) {
    isi.replaceChildren(kunci ? h('section', { class: 'sambung' }, h('h2', {}, 'Tak dapat muat data'), h('p', {}, 'Semak internet, kemudian cuba lagi. Kunci dah disimpan dalam telefon ni.'), h('button', { class: 'utama', type: 'button', onclick: () => muat() }, 'Cuba lagi')) : skrinSambung());
    return;
  }
  const n = data.buat.filter((b) => !siapSaya()[b.id]).length;
  $('lencana').textContent = n; $('lencana').hidden = !n;
  for (const b of $('bar').children) { if (b.dataset.skrin === skrin) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  isi.replaceChildren(...[{ jadual: skrinJadual, buat: skrinBuat, tugas: skrinTugas }[skrin]()].flat(3).filter(Boolean));
  isi.className = skrin;
  const j = document.querySelector('.jalur');
  if (j) { const p = j.querySelector('[aria-pressed="true"]'); if (geser == null && p) j.scrollLeft = p.offsetLeft - (j.clientWidth - p.offsetWidth) / 2; else j.scrollLeft = geser || 0; }
}

/* mula */
$('bar').addEventListener('click', (e) => { const b = e.target.closest('[data-skrin]'); if (b) { skrin = b.dataset.skrin; lukis(); scrollTo(0, 0); } });
$('muat').addEventListener('click', () => muat());
function dariAlamat() {
  if (!location.hash.includes('k=')) return null;
  const m = location.hash.match(POLA);
  history.replaceState(null, '', location.pathname + location.search); // buang kunci dari alamat serta-merta
  if (!m) mesej = 'Link tu tak lengkap. Salin semula dari Mac.';
  return m?.[1] || null;
}
kunci = simpan.baca('kunci');
muat(dariAlamat());
addEventListener('hashchange', () => { const k = dariAlamat(); if (k) muat(k); });
let hariTadi = mulaHari(Date.now());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const t = mulaHari(Date.now()); if (t !== hariTadi) { if (hari === hariTadi) hari = t; hariTadi = t; }
  if (kunci) muat();
});
setInterval(() => { if (!document.hidden && data && skrin === 'jadual' && !document.querySelector('details[open]')) lukis(); }, MIN);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* app tetap jalan tanpa mod offline */ });
