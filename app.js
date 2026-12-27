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
const ikonJenis = (jenis) => svg('ik', (JENIS.find(([r]) => r.test(jenis)) || [0, 'M12 7v5l3 2M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z'])[1]);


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

/* Jadual satu hari: acara sebenar dan post stok pada tarikh anggarannya. */
const acaraHari = (t) => [...data.acara, ...(data.stok || []).filter((x) => x.status === 'tunggu' && x.jangka > Date.now()).map((x) => ({ id: x.id, masa: x.jangka, nama: x.nama, jenis: 'Post TikTok', siri: x.jenis, cover: x.cover, status: 'akan', nota: 'Anggaran, belum dijadual' }))]
  .filter((a) => a.masa >= t && a.masa < t + HARI).sort((a, b) => a.masa - b.masa);

/* skrin 1: jadual */
const tag = (s, teks) => h('span', { class: `tag ${s}` }, teks || STATUS[s]);
const PANAH = () => svg('panah', 'm7 10 5 5 5-5');
/* anak panah melekat pada perkataan akhir, tak jatuh seorang ke baris baru */
const berpanah = (x) => { const i = x.lastIndexOf(' ') + 1; return [x.slice(0, i), h('span', { class: 'satu' }, x.slice(i), PANAH())]; };
/* kotak 60x80: cover sebenar, atau ikon bila tiada cover */
function gambar(cover, ganti) {
  const kotak = h('span', { class: 'jubin cover' }), ikonSahaja = () => { kotak.classList.remove('cover'); kotak.replaceChildren(ganti()); };
  if (/^[0-9a-f]{12}$/.test(cover || '')) kotak.append(h('img', { src: `cover/${cover}.jpg`, alt: '', width: 60, height: 80, decoding: 'async', onerror: ikonSahaja }));
  else ikonSahaja();
  return kotak;
}
/* Kad untuk kerja yang tiada gambar: warna ikut bidang, ikon dan tajuk pendek. Post Threads tunjuk petikan teksnya. */
const BIDANG = [['k-lain', /Linktree/], ['k-threads', /Threads|balas komen/], ['k-wa', /WhatsApp|Murpati|Lead|auto-reply|Follow-up/i], ['k-google', /Google|review/i], ['k-meta', /Meta Ads|Laporan|Digest|Markah/], ['k-tiktok', /TikTok|POV|Talking|RAW/], ['k-tele', /Telegram/]];
const PENDEK = [[/auto-reply/i, 'Auto-reply'], [/Lead WhatsApp/, 'Report lead'], [/Threads KLIKI/, 'Post Threads'], [/TikTok KLIKI/, 'Post TikTok'], [/RAW Talking/, 'Talking head'], [/RAW POV|POV-\d/, 'RAW POV'], [/Linktree/, 'Sheet Linktree'],
  [/Google Business.*review/, 'Balas review'], [/Google Business.*post/, 'Post Google'], [/Google Business/, 'Semak Google'], [/Google Review/, 'Google Review'], [/Report Content/, 'Report content'], [/Kira Content/, 'Kira content'], [/Isi Content/, 'Isi content'],
  [/balas komen/, 'Balas komen'], [/channel Telegram/, 'Draf channel'], [/Kemas data/, 'Data jadual'], [/Peta Kerja/, 'Peta kerja'], [/Digest/, 'Digest ClickUp'], [/Laporan/, 'Laporan bulanan'], [/Meta Ads/, 'Meta Ads'], [/Report RAW/, 'Report RAW'], [/Walk-in/, 'Lead walk-in'], [/Markah/, 'Report markah'], [/follow-up/i, 'Follow-up']];
function kad(nama, jenis) {
  const bidang = /^(Post Threads|Status WhatsApp)$/.test(jenis) ? jenis : nama;
  const teks = jenis === 'Post Threads' ? nama : PENDEK.find(([r]) => jenis !== 'Status WhatsApp' && r.test(nama))?.[1] || nama.replace(/^(Isnin|Selasa|Rabu|Khamis|Jumaat|Sabtu|Ahad) - /, '').replace(/\s*\(.*$/, '').split(' ').slice(0, 3).join(' ').replace('SPayLater', 'SPay Later');
  return h('span', { class: `kad ${(BIDANG.find(([, r]) => r.test(bidang)) || ['k-lain'])[0]}${jenis === 'Post Threads' ? ' petik' : ''}`, 'aria-hidden': 'true' }, ikonJenis(/^Tugas|^Follow/.test(jenis) ? `${nama} Mac` : jenis), h('span', {}, teks));
}
/* muka setiap baris: cover sebenar dengan lambang platform, atau kad */
const muka = (cover, nama, jenis) => h('span', { class: 'muka' }, gambar(cover, () => kad(nama, jenis)), cover && h('span', { class: 'lambang' }, ikonJenis(jenis)));
/* platform untuk panel, titik hari dan baris: [nama, padanan jenis] */
const PLATFORM = { tiktok: ['TikTok', /TikTok/], threads: ['Threads', /^Post Threads/], wa: ['WhatsApp', /WhatsApp/], tugas: ['Tugas', /./] };
const platform = (a) => Object.keys(PLATFORM).find((k) => PLATFORM[k][1].test(a.jenis));
/* Status hanya disebut bila perlu perhatian; yang siap ada dalam lipatan, yang akan jalan di bawah garis masa. */
const isiBaris = (a, nota, s = a.status) => [h('time', {}, jam(a.masa)), muka(a.cover, a.nama, a.jenis),
  h('div', { class: 'butir' }, h('h3', {}, a.nama), h('p', { class: 'meta' }, (s === 'gagal' || s === 'belum') && [tag(s), ' · '], a.jenis.replace(/^(Post|Status) /, ''), a.siri && s !== 'gagal' && s !== 'belum' && ` · ${STOK[a.siri][0]}`), nota && h('p', { class: 'nota' }, nota))];
const baris = (a) => h('li', { class: 'baris' }, isiBaris(a, jam24(a.nota)));
/* Tugas yang jalan lebih 4 kali sehari jadi satu baris dalam setiap bahagian (dah siap, baki, akan datang). */
function barisKumpul(k) {
  const s = UTAMA.find((x) => k.some((a) => a.status === x));
  return h('li', {}, h('details', { class: 'kumpul' }, h('summary', { class: 'baris' }, isiBaris(k[0], berpanah(`${k.length} kali${s === 'akan' ? ' lagi' : ''}, hingga ${jam(k.at(-1).masa)}`), s)),
    h('ul', { class: 'anak' }, k.map((a) => h('li', {}, h('span', {}, jam(a.masa)), h('span', {}, jam24(a.nota)), tag(a.status))))));
}
/* Corak jam di belakang panel. Setiap jejari = setengah jam, 6 pagi (kiri) ke 12 malam (kanan), menyala bila masanya dah lepas. */
function corak(mula, lengkung) {
  const g = document.createElementNS(NS, 'svg'), titik = (s, r) => `${(r * Math.cos(s)).toFixed(1)} ${(-r * Math.sin(s)).toFixed(1)}`;
  const garis = (kelas, s, a, b, pudar) => { const l = document.createElementNS(NS, 'path'); l.setAttribute('class', kelas); l.setAttribute('d', `M${titik(s, a)}L${titik(s, b)}`); if (pudar) l.setAttribute('stroke-opacity', pudar); g.append(l); };
  g.setAttribute('class', 'corak'); g.setAttribute('aria-hidden', 'true');
  for (let i = 0; i <= 36; i++) for (let r = 66, n = 0; r < (!lengkung || (i > 1 && i < 35) ? 420 : i % 36 ? 170 : 0); r += 15, n++) garis('sinar', Math.PI * (1 - i / 36), r, r + 8, Math.max(.03, .15 - n * .012).toFixed(3));
  for (let i = 0; i < 36; i++) {
    const lepas = mula + 6 * JAM + (i + 1) * 30 * MIN <= Date.now();
    for (const r of [35, 43, 51]) garis(lepas ? 'slot lepas' : 'slot', Math.PI * (1 - (i + .5) / 36), r, r + 5.5);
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
    const p = pecah(t), hariItu = acaraHari(t), gagal = hariItu.filter((a) => a.status === 'gagal').length;
    const post = ['tiktok', 'threads', 'wa'].map((k) => [k, hariItu.filter((a) => platform(a) === k).length]);
    butang.push(h('button', { type: 'button', class: t < hariIni ? 'lepas' : null, 'aria-pressed': String(t === hari), 'aria-label': `${tarikh(t)}, ${post.map(([k, n]) => `${n} ${PLATFORM[k][0]}`).join(', ')}${gagal ? `, ${gagal} kerja gagal` : ''}`, onclick: () => { hari = t; tapis = null; lukis(); } },
      h('span', {}, t === hariIni ? 'Hari ni' : HARI_P[p.w]), h('b', {}, String(p.h)), h('small', {}, post.map(([k, n]) => h('i', { class: n ? `${k} ada` : k })))));
  }
  $('jalur').replaceChildren(...butang);
}
function skrinJadual() {
  const hariIni = mulaHari(Date.now()), beza = Math.round((hari - hariIni) / HARI);
  const semua = acaraHari(hari).map(kini);
  const luar = hari < data.mula || hari >= data.tamat;
  const kira = (k) => semua.filter((a) => platform(a) === k).length;
  if (tapis && !kira(tapis)) tapis = null;
  const petak = (k, nama, n) => h('button', { type: 'button', class: k || 'semua', disabled: !!k && !n, 'aria-pressed': String(tapis === k), onclick: () => { tapis = k; lukis(); } }, h('b', {}, String(n)), h('span', {}, nama));
  const panel = h('div', { class: 'panel', role: 'group', 'aria-label': 'Tapis ikut platform' }, petak(null, 'Semua', semua.length), Object.keys(PLATFORM).map((k) => petak(k, PLATFORM[k][0], kira(k))));
  const papar = tapis ? semua.filter((a) => platform(a) === tapis) : semua;
  const isi = [];
  if (papar.length) {
    const lepas = papar.filter((a) => a.masa <= Date.now()), depan = papar.filter((a) => a.masa > Date.now());
    const siap = lepas.filter((a) => a.status === 'siap'), baki = lepas.filter((a) => a.status !== 'siap');
    if (siap.length) isi.push(h('details', { class: 'lipat', open: !baki.length && !depan.length }, h('summary', {}, `${siap.length} dah siap`, PANAH()), senaraiRata(siap, papar)));
    if (baki.length) isi.push(senaraiRata(baki, papar));
    if (hari === hariIni) isi.push(h('p', { class: 'kini' }, h('strong', {}, h('span', { class: 'sr' }, 'Sekarang '), jam(Date.now())), h('span', {}, depan.length ? `Seterusnya dalam ${lama(depan[0].masa - Date.now() + MIN - 1)}` : 'Tiada lagi hari ni')));
    if (depan.length) isi.push(senaraiRata(depan, papar));
  } else isi.push(h('p', { class: 'kosong' }, luar ? 'Tarikh ni di luar data terakhir. Muat semula bila ada internet.' : data.sumber.some((x) => !x.ok) ? 'Tiada kerja dalam data yang ada. Ada sumber yang tak dapat dibaca, jadi senarai ni mungkin tak lengkap.' : 'Tiada kerja berjadual pada hari ni.'));
  return [h('div', { class: 'tajuk' }, corak(hari), h('h2', {}, tarikh(hari)), h('span', {}, beza === 0 ? 'Hari ni' : beza === 1 ? 'Esok' : beza === -1 ? 'Semalam' : '')), panel, $('amaran'), isi];
}

/* skrin 2: kena buat */
/* header pendek dengan corak jam hari ni; tajuk untuk pembaca skrin sahaja */
function kepalaJam(teks) {
  const hariIni = mulaHari(Date.now());
  return h('div', { class: 'tajuk pendek jam' }, corak(hariIni, true), h('h2', { class: 'sr' }, teks));
}
const kepalaPendek = (teks, sisi) => h('div', { class: 'tajuk pendek' }, h('h2', {}, teks), sisi && h('span', {}, sisi));
function barisBuat(b, dah) {
  const tukar = () => { const s = siapSaya(); if (dah) delete s[b.id]; else s[b.id] = Date.now(); if (!simpan.tulis('dah-buat', JSON.stringify(s))) mesej = 'Tanda tak dapat disimpan dalam telefon ni.'; lukis(); };
  return h('li', { class: `buat${dah ? ' dah' : ''}` }, muka(b.cover, b.jenis === 'Status WhatsApp' ? b.sebab.split('. ')[0] : `${b.tajuk} ${b.sebab}`, b.jenis), h('div', { class: 'butir' }, h('h3', {}, b.tajuk), !dah && h('p', {}, jam24(b.langkah)), h('p', { class: 'meta' }, h('span', { class: 'satu' }, `${bila(b.masa)}.`), ` ${jam24(b.sebab)}`)),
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
/* masa pertama dalam jadual, untuk lajur kiri dan susunan */
const masaTugas = (t) => (jam24(t.jadual).match(/\d\d:\d\d/) || [''])[0];
/* jadual tanpa jam bila jam tu dah ada di kiri */
const jadualRingkas = (t) => { const x = jam24(t.jadual); return x.match(/\d\d:\d\d/g)?.length === 1 ? x.replace(/, \d\d:\d\d$/, '') : x; };
function barisTugas(t) {
  const a = t.akhir, s = a?.status, ingat = a && s !== 'siap';
  return h('li', {}, h('details', { class: 'tugas' }, h('summary', { class: 'baris' }, h('time', {}, masaTugas(t)), muka(t.cover, t.nama, t.jenis), h('div', { class: 'butir' }, h('h3', {}, t.nama),
    h('p', { class: 'meta' }, ingat && [tag(s), ' · '], a ? [`${jadualRingkas(t)}, `, h('span', { class: 'satu' }, `${ingat ? 'kali terakhir' : 'terakhir jalan'} ${hb(a.masa)} ${jam(a.masa)}`, PANAH())] : berpanah(jadualRingkas(t))))),
    h('dl', {}, pasangan('Terakhir', a ? `${bila(a.masa)}, ${STATUS[s].toLowerCase()}` : 'Tiada rekod'),
      pasangan('Seterusnya', !t.aktif ? 'Ditutup' : !t.seterusnya ? 'Tiada' : t.seterusnya > Date.now() ? bila(t.seterusnya) : `${bila(t.seterusnya)} (belum disahkan)`),
      /^Tugas /.test(t.jenis) && pasangan('Jalan di', t.jenis === 'Tugas cloud' ? 'Cloud' : 'Mac'), t.nota && pasangan('Nota', jam24(t.nota)))));
}
function skrinTugas() {
  const kumpulan = (t) => /^Tugas /.test(t.jenis) ? 'Tugas Claude' : t.jenis;
  const urut = data.tugas.slice().sort((a, b) => masaTugas(a).localeCompare(masaTugas(b)) || (a.seterusnya || 0) - (b.seterusnya || 0));
  const aktif = urut.filter((t) => t.aktif), tutup = urut.filter((t) => !t.aktif);
  const seksyen = (tajuk, l) => l.length > 0 && h('section', {}, h('h2', { class: 'sek' }, tajuk, ' ', h('span', {}, String(l.length))), h('ul', { class: 'rata' }, l));
  return [kepalaJam(`${aktif.length} tugas aktif`), $('amaran'),
    [...new Set(data.tugas.map(kumpulan))].map((k) => seksyen(k, aktif.filter((t) => kumpulan(t) === k).map(barisTugas))),
    seksyen('Ditutup', tutup.map(barisTugas)),
    seksyen('Sumber data', data.sumber.map((x) => h('li', { class: 'baris' }, h('div', { class: 'butir' }, h('h3', {}, x.nama), h('p', { class: 'meta' }, tag(x.ok ? 'siap' : 'gagal', x.ok ? 'Dapat dibaca' : 'Tak dapat dibaca'), ' · ', x.terakhir ? `kali terakhir ${hb(x.terakhir)} ${jam(x.terakhir)}` : 'belum pernah berjaya')))))];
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
function barisStok(x) {
  const [warna, teks] = STATUS_STOK[x.status], takSempat = x.status === 'tunggu' && x.tamat && !x.jangka;
  const amaranStok = takSempat ? tag('belum', 'Tak sempat naik') : x.status !== 'tunggu' && tag(warna, teks);
  return h('li', { class: 'baris stok' }, h('time', {}, x.jangka ? hb(x.jangka) : 'Tiada slot'), gambar(x.cover, () => svg('ik', STOK[x.jenis][1])), h('div', { class: 'butir' }, h('h3', {}, x.nama),
    h('p', { class: 'meta' }, amaranStok, amaranStok && ' · ', STOK[x.jenis][0], x.jangka ? `, ${jam(x.jangka)}` : ''),
    x.tamat && h('p', { class: 'nota' }, `Guna sampai ${hb(x.tamat)}`)));
}
/* "Hari ni" atau "Esok" di depan tarikh yang dekat */
const hinggaBila = (t) => { const b = Math.round((mulaHari(t) - mulaHari(Date.now())) / HARI); return `${b === 0 ? 'Hari ni, ' : b === 1 ? 'Esok, ' : ''}${tarikh(t)}`; };
function skrinStok() {
  const semua = data.stok, kepala = kepalaJam('Stok');
  if (!semua) return [kepala, $('amaran'), h('p', { class: 'kosong' }, 'Data stok belum ada. Ia masuk bila data dikemas kini.')];
  const guna = (j) => semua.filter((x) => x.jenis === j);
  if (tapisStok && !guna(tapisStok).length) tapisStok = null;
  const ringkas = Object.keys(STOK).filter((j) => guna(j).length || STOK[j][2]).map((j) => {
    const l = guna(j), n = l.filter((x) => x.status === 'tunggu').length, akhir = Math.max(0, ...l.map((x) => x.jangka || 0));
    return h('li', {}, h('button', { type: 'button', class: 'baris', disabled: !l.length, 'aria-pressed': String(tapisStok === j), onclick: () => { tapisStok = tapisStok === j ? null : j; lukis(); } },
      h('span', { class: 'muka kecil' }, gambar(l.find((x) => x.cover)?.cover, () => svg('ik', STOK[j][1]))), h('span', { class: 'butir' }, h('b', {}, akhir ? hinggaBila(akhir) : n ? 'Belum ada slot' : 'Dah habis'),
        h('span', { class: 'meta' }, n > 0 && n < STOK[j][2] && [tag('belum', 'Stok rendah'), ' · '], `${STOK[j][0]} · ${n} post menunggu`))));
  });
  const threads = data.acara.filter((a) => a.jenis === 'Post Threads' && kini(a).status === 'akan');
  ringkas.push(h('li', { class: 'baris' }, h('span', { class: 'muka kecil' }, h('span', { class: 'jubin' }, h('span', { class: 'kad k-threads' }, ikonJenis('Threads')))), h('div', { class: 'butir' }, h('b', {}, threads.length ? hinggaBila(threads.at(-1).masa) : 'Belum ada jadual'), h('span', { class: 'meta' }, `Threads · ${threads.length} post dah dijadual`))));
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
