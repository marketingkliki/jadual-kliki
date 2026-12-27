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
const UTAMA = ['gagal', 'belum', 'akan', 'siap']; // status paling penting dulu
const $ = (id) => document.getElementById(id);

/* storan */
const simpan = { baca: (k) => { try { return localStorage.getItem(P + k); } catch { return null; } }, tulis: (k, v) => { try { localStorage.setItem(P + k, v); return true; } catch { return false; } }, buang: (k) => { try { localStorage.removeItem(P + k); } catch { /* tiada storan */ } } };
const siapSaya = () => { try { return JSON.parse(simpan.baca('dah-buat')) || {}; } catch { return {}; } };

/* masa: sentiasa Asia/Kuala_Lumpur (UTC+8, tiada DST), tak ikut zon telefon */
const pecah = (t) => { const d = new Date(t + KL); return { y: d.getUTCFullYear(), b: d.getUTCMonth(), h: d.getUTCDate(), w: d.getUTCDay(), j: d.getUTCHours(), m: d.getUTCMinutes() }; };
const mulaHari = (t) => Math.floor((t + KL) / HARI) * HARI - KL;
const jam = (t) => { const { j, m } = pecah(t); return `${String(j).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
/* data.json tulis waktu 12 jam ("2:02 petang"); app papar 24 jam */
const jam24 = (x) => x && x.replace(/\b(\d{1,2}):(\d\d) (pagi|tengah hari|petang|malam)\b/g, (_, j, m, w) => `${String((j % 12) + (w === 'pagi' || (w === 'malam' && +j === 12) ? 0 : 12)).padStart(2, '0')}:${m}`);
const lama = (ms) => { const m = Math.max(0, Math.floor(ms / MIN)), j = Math.floor(m / 60); return m < 60 ? `${m} min` : j < 24 ? `${j} jam${m % 60 ? ` ${m % 60} min` : ''}` : `${Math.floor(j / 24)} hari`; };
const tarikh = (t) => { const p = pecah(t); return `${HARI_N[p.w]}, ${p.h} ${BULAN[p.b]}`; };
const bila = (t) => { const b = Math.round((mulaHari(t) - mulaHari(Date.now())) / HARI); return `${b === 0 ? 'Hari ni' : b === 1 ? 'Esok' : b === -1 ? 'Semalam' : tarikh(t)}, ${jam(t)}`; };

/* DOM: teks sentiasa melalui textContent, tiada innerHTML */
function h(tag, atr = {}, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atr)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  e.append(...anak.flat(2).filter((x) => x != null && x !== false));
  return e;
}
const NS = 'http://www.w3.org/2000/svg';
function svg(kelas, laluan) {
  const g = document.createElementNS(NS, 'svg'), l = document.createElementNS(NS, 'path');
  g.setAttribute('viewBox', '0 0 24 24'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('class', kelas); l.setAttribute('d', laluan); g.append(l);
  return g;
}
const ikon = (s) => svg(`ik ${s}`, LUKIS[s]);
/* Ikon jenis kerja: padanan pertama dalam nama jenis */
const JENIS = [
  [/WhatsApp/, 'M12 3.5a8.5 8.5 0 0 0-7.3 12.8L3.5 20.5l4.3-1.1A8.5 8.5 0 1 0 12 3.5zM8.5 11h7M8.5 14h4'],
  [/TikTok/, 'M13.5 4v11.2a3.6 3.6 0 1 1-3.6-3.6M13.5 4c.3 2.7 2 4.4 4.8 4.6'],
  [/Threads/, 'M15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0zm0 0v1.4c0 3.4 4.4 2.8 4.4-1.6a8 8 0 1 0-3.2 6.6'],
  [/Telegram/, 'M21 4 3 11l6 2.3L21 4l-3 16-6-5M9 13.3V19l3-4'],
  [/cloud/i, 'M7 18a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 10.2 4 4 0 0 1 17.5 18z'],
  [/Mac/, 'M5 5h14v10H5zM2.5 19h19'],
];
const jubin = (jenis) => h('span', { class: 'jubin' }, svg('ik', (JENIS.find(([r]) => r.test(jenis)) || [0, 'M12 7v5l3 2M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z'])[1]));

/* keadaan */
let data = null, offline = false, skrin = 'jadual', hari = mulaHari(Date.now()), tapis = null, tapisStok = null, mesej = '';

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
const PANAH = () => svg('panah', 'm7 10 5 5 5-5');
/* anak panah melekat pada perkataan akhir, tak jatuh seorang ke baris baru */
const berpanah = (x) => { const i = x.lastIndexOf(' ') + 1; return [x.slice(0, i), h('span', { class: 'satu' }, x.slice(i), PANAH())]; };
const isiBaris = (a, nota, s = a.status) => [h('time', {}, jam(a.masa)), jubin(a.jenis), h('div', { class: 'butir' }, h('h3', {}, a.nama), h('p', { class: 'meta' }, tag(s), ` · ${a.jenis}`), nota && h('p', { class: 'nota' }, nota))];
const baris = (a) => h('li', { class: 'baris' }, isiBaris(a, jam24(a.nota)));
/* Tugas yang jalan lebih 4 kali sehari jadi satu baris dalam setiap bahagian (dah siap, baki, akan datang). */
function barisKumpul(k) {
  const s = UTAMA.find((x) => k.some((a) => a.status === x));
  return h('li', {}, h('details', { class: 'kumpul' }, h('summary', { class: 'baris' }, isiBaris(k[0], berpanah(`${k.length} kali${s === 'akan' ? ' lagi' : ''}, hingga ${jam(k.at(-1).masa)}`), s)),
    h('ul', { class: 'anak' }, k.map((a) => h('li', {}, h('span', {}, jam(a.masa)), h('span', {}, jam24(a.nota)), tag(a.status))))));
}
/* Corak jam di belakang panel. Setiap jejari = setengah jam, 6 pagi (kiri) ke 12 malam (kanan), menyala ikut status paling penting. */
function corak(semua, mula, lengkung) {
  const g = document.createElementNS(NS, 'svg'), titik = (s, r) => `${(r * Math.cos(s)).toFixed(1)} ${(-r * Math.sin(s)).toFixed(1)}`;
  const garis = (kelas, s, a, b, pudar) => { const l = document.createElementNS(NS, 'path'); l.setAttribute('class', kelas); l.setAttribute('d', `M${titik(s, a)}L${titik(s, b)}`); if (pudar) l.setAttribute('stroke-opacity', pudar); g.append(l); };
  g.setAttribute('class', 'corak'); g.setAttribute('aria-hidden', 'true');
  for (let i = 0; i <= 36; i++) for (let r = 66, n = 0; r < (!lengkung || (i > 1 && i < 35) ? 420 : i % 36 ? 170 : 0); r += 15, n++) garis('sinar', Math.PI * (1 - i / 36), r, r + 8, Math.max(.03, .15 - n * .012).toFixed(3));
  for (let i = 0; i < 36; i++) {
    const dari = mula + 6 * JAM + i * 30 * MIN, k = semua.filter((a) => a.masa >= dari && a.masa < dari + 30 * MIN), s = UTAMA.find((x) => k.some((a) => a.status === x));
    for (const r of [35, 43, 51]) garis(`slot ${s || ''}`, Math.PI * (1 - (i + .5) / 36), r, r + 5.5);
  }
  const j = (Date.now() - mula) / JAM;
  if (j >= 6 && j < 24) garis('jarum', Math.PI * (1 - (j - 6) / 18), 0, 25);
  return g;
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
    if (hari === hariIni) isi.push(h('p', { class: 'kini' }, h('strong', {}, h('span', { class: 'sr' }, 'Sekarang '), jam(Date.now())), h('span', {}, depan.length ? `Seterusnya dalam ${lama(depan[0].masa - Date.now() + MIN - 1)}` : 'Tiada lagi hari ni')));
    if (depan.length) isi.push(senaraiRata(depan, semua));
  } else isi.push(h('p', { class: 'kosong' }, luar ? 'Tarikh ni di luar data terakhir. Muat semula bila ada internet.' : data.sumber.some((x) => !x.ok) ? 'Tiada kerja dalam data yang ada. Ada sumber yang tak dapat dibaca, jadi senarai ni mungkin tak lengkap.' : 'Tiada kerja berjadual pada hari ni.'));
  return [h('div', { class: 'tajuk' }, corak(semua, hari), h('h2', {}, tarikh(hari)), h('span', {}, beza === 0 ? 'Hari ni' : beza === 1 ? 'Esok' : beza === -1 ? 'Semalam' : '')), panel, $('amaran'), isi];
}

/* skrin 2: kena buat */
const kepalaPendek = (teks, sisi) => h('div', { class: 'tajuk pendek' }, h('h2', {}, teks), sisi && h('span', {}, sisi));
function barisBuat(b, dah) {
  const tukar = () => { const s = siapSaya(); if (dah) delete s[b.id]; else s[b.id] = Date.now(); if (!simpan.tulis('dah-buat', JSON.stringify(s))) mesej = 'Tanda tak dapat disimpan dalam telefon ni.'; lukis(); };
  return h('li', { class: `buat${dah ? ' dah' : ''}` }, h('div', { class: 'butir' }, h('h3', {}, b.tajuk), !dah && h('p', {}, jam24(b.langkah)), h('p', { class: 'meta' }, h('span', { class: 'satu' }, `${bila(b.masa)}.`), ` ${jam24(b.sebab)}`)),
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
  return h('li', {}, h('details', { class: 'tugas' }, h('summary', {}, h('div', { class: 'butir' }, t.akhir ? tag(t.akhir.status) : h('span', { class: 'tag akan' }, 'Tiada rekod'), h('h3', {}, t.nama), h('p', { class: 'meta' }, berpanah(jam24(t.jadual))))),
    h('dl', {}, pasangan('Terakhir', t.akhir ? `${bila(t.akhir.masa)}, ${STATUS[t.akhir.status].toLowerCase()}` : 'Tiada rekod'),
      pasangan('Seterusnya', !t.aktif ? 'Ditutup' : !t.seterusnya ? 'Tiada' : t.seterusnya > Date.now() ? bila(t.seterusnya) : `${bila(t.seterusnya)} (belum disahkan)`), t.nota && pasangan('Nota', jam24(t.nota)))));
}
function skrinTugas() {
  const jenis = [...new Set(data.tugas.map((t) => t.jenis))], aktif = data.tugas.filter((t) => t.aktif), tutup = data.tugas.filter((t) => !t.aktif);
  const seksyen = (tajuk, n, l) => n > 0 && h('section', {}, h('h2', { class: 'sek' }, tajuk, ' ', h('span', {}, String(n))), h('ul', { class: 'rata' }, l));
  return [kepalaPendek(`${aktif.length} tugas aktif`), $('amaran'),
    jenis.map((j) => { const l = aktif.filter((t) => t.jenis === j); return seksyen(j, l.length, l.map(barisTugas)); }),
    seksyen('Ditutup', tutup.length, tutup.map(barisTugas)),
    seksyen('Sumber data', data.sumber.length, data.sumber.map((s) => h('li', { class: 'sumber' }, h('div', { class: 'butir' }, tag(s.ok ? 'siap' : 'gagal', s.ok ? 'Dapat dibaca' : 'Tak dapat dibaca'), h('h3', {}, s.nama), h('p', { class: 'meta' }, s.terakhir ? `Kali terakhir berjaya: ${bila(s.terakhir)}` : 'Belum pernah berjaya dibaca')))))];
}

/* skrin 4: stok post yang menunggu giliran */
const STOK = {
  th: ['Talking head', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0', 4],
  pov: ['POV', 'M8 3h8v18H8zM11 18h2', 2],
  slide: ['Slide', 'M4 8h11v12H4zM8 4h12v12', 3],
  lain: ['Lain', 'M5 5h14v14H5zM10.5 9.5v5l4-2.5z', 0],
};
const STATUS_STOK = { tunggu: ['akan', 'Menunggu'], gagal: ['gagal', 'Gagal'], luput: ['belum', 'Dah luput'], hilang: ['belum', 'Fail tak dijumpai'] };
const hb = (t) => { const p = pecah(t); return `${p.h} ${BULAN[p.b]}`; };
/* Cover sebenar. Kalau gambar tak dapat dimuat, ikon jenis ganti tempatnya. */
function gambarStok(x) {
  const kotak = h('span', { class: 'jubin cover' }), ikonJenis = () => kotak.replaceChildren(svg('ik', STOK[x.jenis][1]));
  if (/^[0-9a-f]{12}$/.test(x.cover || '')) kotak.append(h('img', { src: `cover/${x.cover}.jpg`, alt: '', width: 60, height: 80, decoding: 'async', onerror: ikonJenis }));
  else ikonJenis();
  return kotak;
}
function barisStok(x) {
  const [warna, teks] = STATUS_STOK[x.status], takSempat = x.status === 'tunggu' && x.tamat && !x.jangka;
  const amaranStok = takSempat ? tag('belum', 'Tak sempat naik') : x.status !== 'tunggu' && tag(warna, teks);
  return h('li', { class: 'baris stok' }, h('time', {}, x.jangka ? hb(x.jangka) : 'Tiada slot'), gambarStok(x), h('div', { class: 'butir' }, h('h3', {}, x.nama),
    h('p', { class: 'meta' }, amaranStok, amaranStok && ' · ', STOK[x.jenis][0], x.jangka ? `, ${jam(x.jangka)}` : ''),
    x.tamat && h('p', { class: 'nota' }, `Guna sampai ${hb(x.tamat)}`)));
}
/* "Hari ni" atau "Esok" di depan tarikh yang dekat */
const hinggaBila = (t) => { const b = Math.round((mulaHari(t) - mulaHari(Date.now())) / HARI); return `${b === 0 ? 'Hari ni, ' : b === 1 ? 'Esok, ' : ''}${tarikh(t)}`; };
function skrinStok() {
  const hariIni = mulaHari(Date.now()), semua = data.stok;
  const kepala = h('div', { class: 'tajuk pendek jam' }, corak(data.acara.filter((a) => a.masa >= hariIni && a.masa < hariIni + HARI).map(kini), hariIni, true), h('h2', { class: 'sr' }, 'Stok'));
  if (!semua) return [kepala, $('amaran'), h('p', { class: 'kosong' }, 'Data stok belum ada. Ia masuk bila data dikemas kini.')];
  const guna = (j) => semua.filter((x) => x.jenis === j);
  if (tapisStok && !guna(tapisStok).length) tapisStok = null;
  const ringkas = Object.keys(STOK).filter((j) => guna(j).length || STOK[j][2]).map((j) => {
    const l = guna(j), n = l.filter((x) => x.status === 'tunggu').length, akhir = Math.max(0, ...l.map((x) => x.jangka || 0));
    return h('li', {}, h('button', { type: 'button', class: 'baris', disabled: !l.length, 'aria-pressed': String(tapisStok === j), onclick: () => { tapisStok = tapisStok === j ? null : j; lukis(); } },
      h('span', { class: 'jubin' }, svg('ik', STOK[j][1])), h('span', { class: 'butir' }, h('b', {}, akhir ? hinggaBila(akhir) : n ? 'Belum ada slot' : 'Dah habis'),
        h('span', { class: 'meta' }, n > 0 && n < STOK[j][2] && [tag('belum', 'Stok rendah'), ' · '], `${STOK[j][0]} · ${n} post menunggu`))));
  });
  const threads = data.acara.filter((a) => a.jenis === 'Post Threads' && kini(a).status === 'akan');
  ringkas.push(h('li', { class: 'baris' }, jubin('Threads'), h('div', { class: 'butir' }, h('b', {}, threads.length ? hinggaBila(threads.at(-1).masa) : 'Belum ada jadual'), h('span', { class: 'meta' }, `Threads · ${threads.length} post dah dijadual`))));
  const senarai = tapisStok ? guna(tapisStok) : semua;
  return [kepala, $('amaran'),
    h('section', {}, h('h2', { class: 'sek' }, 'Stok sampai bila'), h('ul', { class: 'rata sampai' }, ringkas)),
    semua.length ? h('section', {}, h('h2', { class: 'sek' }, tapisStok ? `${STOK[tapisStok][0]}, belum berjadual` : 'Siap, belum berjadual', ' ', h('span', {}, String(senarai.length))), h('ul', { class: 'rata' }, senarai.map(barisStok)))
      : h('p', { class: 'kosong' }, 'Tiada post yang menunggu giliran.'),
    semua.length > 0 && h('p', { class: 'kaki' }, 'Tarikh ialah anggaran, susunan boleh berubah.')];
}

/* lukis */
function amaran() {
  const a = [];
  if (mesej && data) a.push(['belum', mesej]);
  if (offline && data) a.push(['belum', 'Offline. Ini data terakhir dalam telefon.']);
  if (data) {
    for (const s of data.sumber) if (!s.ok) a.push(['gagal', `${s.nama} tak dapat dibaca. ${s.terakhir ? `Kali terakhir berjaya: ${bila(s.terakhir)}.` : 'Belum pernah berjaya dibaca.'}`]);
    const basi = data.sumber.filter((s) => s.ok && s.terakhir && Date.now() - s.terakhir > 26 * JAM);
    if (Date.now() - data.dikemas > 26 * JAM) a.push(['belum', 'Data dah lebih sehari tak dikemas kini.']);
    else for (const s of basi) a.push(['belum', `${s.nama}: data lama. Kali terakhir dibaca: ${bila(s.terakhir)}.`]);
  }
  return a.map(([s, t]) => h('p', { class: `amaran ${s}` }, ikon(s), h('span', {}, t)));
}
const tulisDikemas = () => { const u = data && Date.now() - data.dikemas; $('dikemas').textContent = !data ? 'Data belum dapat dimuat' : u < MIN ? 'Data baru tadi' : `Data ${lama(u)} lepas`; };
function lukis() {
  const isi = $('isi'), jalur = $('jalur'), geser = jalur.childElementCount ? jalur.scrollLeft : null;
  $('bar').hidden = !data;
  jalur.hidden = !data || skrin !== 'jadual';
  document.body.dataset.skrin = data ? skrin : 'tiada';
  $('amaran').replaceChildren(...amaran());
  tulisDikemas();
  if (!data) {
    isi.replaceChildren(h('section', { class: 'sambung' }, h('h2', {}, 'Tak dapat muat data'), h('p', {}, 'Semak internet, kemudian cuba lagi.'), h('button', { class: 'utama', type: 'button', onclick: () => muat() }, 'Cuba lagi')));
    return;
  }
  const n = data.buat.filter((b) => !siapSaya()[b.id]).length;
  $('lencana').textContent = n; $('lencana').hidden = !n;
  for (const b of $('bar').children) { if (b.dataset.skrin === skrin) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  isi.replaceChildren(...[{ jadual: skrinJadual, buat: skrinBuat, stok: skrinStok, tugas: skrinTugas }[skrin]()].flat(3).filter(Boolean));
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
setInterval(() => { tulisDikemas(); if (!document.hidden && data && skrin === 'jadual' && !document.querySelector('details[open]')) lukis(); }, MIN);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* app tetap jalan tanpa mod offline */ });
