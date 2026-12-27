#!/usr/bin/env node
// Baca semua sumber, gabung ke data.json. Fail tu PUBLIC: jangan masukkan data customer. Baca sahaja: tak pernah ubah mana-mana jadual.
//   node tools/kemas.mjs              kemas kini data.json
//   node tools/kemas.mjs --push       kemas kini, commit dan push data.json dan cover/ sahaja
//   node tools/kemas.mjs --perlu      senarai larian yang tunggu tindakan (untuk diringkaskan)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SUMBER = process.env.JADUAL_SUMBER || path.join(AKAR, 'sumber');
const KELUAR = process.env.JADUAL_KELUAR || path.join(AKAR, 'data.json');
const STOR = process.env.JADUAL_STOR || path.join(os.homedir(), 'Library/Application Support/Claude/claude-code-sessions');
const args = new Set(process.argv.slice(2));
const KINI = Date.now();
const MIN = 60e3, JAM = 60 * MIN, HARI = 24 * JAM, KL = 8 * JAM;
const LEPAS = 7, DEPAN = 7;

const baca = (f, lalai) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return lalai; throw e; } };
const tulis = (f, teks, mode) => { const t = `${f}.tmp`; fs.writeFileSync(t, teks, mode ? { mode } : {}); fs.renameSync(t, f); };

/* ---------- masa (Asia/Kuala_Lumpur, tiada DST) ---------- */
const kl = (t) => { const d = new Date(t + KL); return { y: d.getUTCFullYear(), b: d.getUTCMonth(), h: d.getUTCDate(), w: d.getUTCDay(), j: d.getUTCHours(), m: d.getUTCMinutes() }; };
const mulaHari = (t) => Math.floor((t + KL) / HARI) * HARI - KL;
const AWAL = mulaHari(KINI) - LEPAS * HARI;
let AKHIR = mulaHari(KINI) + (DEPAN + 1) * HARI; // dipanjangkan sampai hari terakhir stok, paling jauh 45 hari
const NAMA_HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const waktu = (j, m) => `${j % 12 || 12}:${String(m).padStart(2, '0')} ${j < 12 ? 'pagi' : j < 14 ? 'tengah hari' : j < 19 ? 'petang' : 'malam'}`;
const jamKL = (t) => { const k = kl(t); return waktu(k.j, k.m); };
const dan = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} dan ${a.at(-1)}`);

/* ---------- cron ---------- */
function medan(s, lo, hi) {
  const set = new Set();
  for (const b of s.split(',')) {
    const [julat, langkah] = b.split('/');
    let [a, z] = julat === '*' ? [lo, hi] : julat.split('-').map(Number);
    if (z === undefined) z = langkah ? hi : a;
    for (let i = a; i <= z; i += Number(langkah || 1)) set.add(i);
  }
  return set;
}
function cron(teks) {
  const p = teks.replace(/^CRON_TZ=\S+\s+/, '').trim().split(/\s+/);
  if (p.length !== 5) throw new Error('cron tak difahami');
  const [m, j, dom, bln, dow] = p;
  const w = new Set([...medan(dow, 0, 7)].map((x) => x % 7));
  return { m: medan(m, 0, 59), j: medan(j, 0, 23), dom: medan(dom, 1, 31), bln: medan(bln, 1, 12), w, domT: dom, dowT: dow };
}
function kejadian(c, dari, hingga, anjak = 0) {
  const hasil = [];
  for (let d = mulaHari(dari) - HARI; d < hingga; d += HARI) {
    const k = kl(d);
    if (!c.bln.has(k.b + 1)) continue;
    const ikutDom = c.dom.has(k.h), ikutDow = c.w.has(k.w);
    const domBebas = c.domT.startsWith('*'), dowBebas = c.dowT.startsWith('*');
    if (!(domBebas || dowBebas ? ikutDom && ikutDow : ikutDom || ikutDow)) continue;
    for (const j of c.j) for (const m of c.m) {
      const t = d + j * JAM + m * MIN + anjak;
      if (t >= dari && t < hingga) hasil.push(t);
    }
  }
  return hasil.sort((a, b) => a - b);
}
function ayat(c, anjak = 0) {
  const masa = [...c.j].sort((a, b) => a - b).flatMap((j) => [...c.m].map((m) => { const k = kl(j * JAM + m * MIN + anjak - KL); return waktu(k.j, k.m); }));
  let hari = 'Setiap hari';
  const lk = c.domT.match(/^\*\/(\d+)$/);
  if (lk) hari = lk[1] === '2' ? 'Setiap 2 hari (hari bulan ganjil)' : `Setiap ${lk[1]} hari (1, ${1 + +lk[1]}, ${1 + 2 * +lk[1]} hb dan seterusnya)`;
  else if (c.domT !== '*') hari = `Setiap ${dan([...c.dom].map(String))} hb`;
  else if (c.w.size < 7) hari = `Setiap ${dan([...c.w].sort().map((x) => NAMA_HARI[x]))}`;
  return `${hari}, ${masa.length > 4 ? `setiap jam dari ${masa[0]} hingga ${masa.at(-1)}` : dan(masa)}`;
}

/* ---------- penapis data peribadi ---------- */
let ditapis = 0;
const CORAK = [/\b\d{15}\b/g, /\+?6?0?1\d(?:[ -]?\d){7,8}\b/g, /[\w.+-]+@[\w-]+\.[\w.]+/g];
const bersih = (s) => CORAK.reduce((a, r) => a.replace(r, () => { ditapis++; return '[dibuang]'; }), String(s ?? ''));
const bersihSemua = (o) => typeof o === 'string' ? bersih(o) : Array.isArray(o) ? o.map(bersihSemua)
  : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'id' || k === 'tugas' || k === 'cover' ? v : bersihSemua(v)])) : o;
const baris1 = (s, n = 90) => { const b = String(s || '').split('\n')[0].trim(); return b.length > n ? `${b.slice(0, n).replace(/\s+\S*$/, '')}…` : b; };

/* ---------- sumber 1: tugas Claude dalam Mac ---------- */
function bacaMac() {
  const calon = [];
  for (const a of fs.readdirSync(STOR)) for (const b of (() => { try { return fs.readdirSync(path.join(STOR, a)); } catch { return []; } })()) {
    const dir = path.join(STOR, a, b), f = path.join(dir, 'scheduled-tasks.json');
    if (fs.existsSync(f)) calon.push({ dir, d: baca(f), t: fs.statSync(f).mtimeMs });
  }
  const pilih = calon.filter((c) => c.d.scheduledTasks?.length).sort((x, y) => y.t - x.t)[0];
  if (!pilih) throw new Error('rekod tugas tak dijumpai');
  const larian = [];
  for (const n of fs.readdirSync(pilih.dir)) {
    if (!/^local_.*\.json$/.test(n)) continue;
    const teks = fs.readFileSync(path.join(pilih.dir, n), 'utf8');
    if (!teks.includes('"scheduledTaskId"')) continue;
    let s; try { s = JSON.parse(teks); } catch { continue; } // fail sedang ditulis
    if (!s.scheduledTaskId) continue;
    larian.push({
      id: s.sessionId, tugas: s.scheduledTaskId, mula: s.createdAt, aktiviti: s.lastActivityAt || s.createdAt,
      selesai: (s.completedTurns || 0) > 0, ralat: s.error ? String(s.error) : '', tanya: !!s.unansweredAsk,
      perlu: s.postTurnSummary?.needs_action || '',
    });
  }
  larian.sort((a, b) => a.mula - b.mula);
  return {
    tugas: pilih.d.scheduledTasks.map((t) => ({ id: t.id, nama: t.displayName || t.id, cron: t.cronExpression || null, aktif: !!t.enabled, sejak: Math.max(t.createdAt || 0, t.changedByClaudeAt || 0) })),
    larian,
  };
}
function nilaiLarian(l) {
  if (l.selesai) return { status: 'siap', nota: l.perlu ? 'Siap, tapi tunggu tindakan kau' : '' };
  if (/limit/i.test(l.ralat)) return { status: 'gagal', nota: 'Had penggunaan Claude penuh' };
  if (l.ralat) return { status: 'gagal', nota: 'Ralat semasa jalan' };
  if (KINI - l.aktiviti < JAM) return { status: 'belum', nota: 'Dah mula, mungkin masih jalan' };
  return { status: 'gagal', nota: l.tanya ? 'Terhenti: tunggu kebenaran yang tak dijawab' : 'Terhenti separuh jalan' };
}

/* ---------- sumber 2: report Apps Script (waktu dibaca daripada kod .gs) ---------- */
function bacaSkrip(tetapan) {
  return (tetapan.skrip || []).map((s) => {
    const kod = fs.readFileSync(s.gs.replace(/^~/, os.homedir()), 'utf8');
    const j = kod.match(/\.atHour\((\d+)\)/)?.[1] ?? kod.match(/SEND_HOUR\s*=\s*(\d+)/)?.[1];
    if (j === undefined) throw new Error(`waktu ${s.nama} tak dijumpai`);
    return { id: s.id, nama: s.nama, jam: +j, hari: s.hari, nota: s.nota || '' };
  });
}
function hariSkrip(s, t) {
  const k = kl(t);
  if (s.hari?.setiap) { const n = Math.round((mulaHari(t) - mulaHari(Date.parse(`${s.hari.dari}T00:00:00+08:00`))) / HARI); return n >= 0 && n % s.hari.setiap === 0; }
  if (s.hari?.hb) { const akhir = new Date(Date.UTC(k.y, k.b + 1, 0)).getUTCDate(); return s.hari.hb.includes(k.h) || (s.hari.hb.includes('akhir') && k.h === akhir); }
  return true;
}
const ayatSkrip = (s) => `${s.hari?.setiap ? `Setiap ${s.hari.setiap} hari` : s.hari?.hb ? `Setiap ${dan(s.hari.hb.map((x) => (x === 'akhir' ? 'hari akhir bulan' : `${x} hb`)))}` : 'Setiap hari'}, sekitar ${waktu(s.jam, 0)}`;

/* ---------- sumber: stok post TikTok (giliran.json diisi sendiri bila video siap dihantar ke Telegram) ---------- */
function bacaStok(tetapan) {
  const f = tetapan.giliran?.replace(/^~/, os.homedir()), l = f && baca(f, null);
  if (!Array.isArray(l)) throw new Error('giliran.json tak dijumpai');
  return l.map((v) => ({ nama: v.nama, jenis: v.jenis, status: v.status, masa: v.masa, masuk: v.masuk, mula: v.mula, tamat: v.tamat, pada: v.pada, cover: v.cover, post: v.post_id, ada: (v.gambar || [v.video]).every((g) => g && fs.existsSync(g)) }));
}
/* Cover kecil 180x240 untuk app. Nama fail ikut cover dan masa ia diubah; yang tak dipakai lagi dibuang. */
const KAD = path.join(path.dirname(KELUAR), 'cover');
function janaCover(l) {
  const sips = (...a) => execFileSync('/usr/bin/sips', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), guna = new Set();
  fs.mkdirSync(KAD, { recursive: true });
  for (const v of l) {
    v.kad = null;
    if (!v.cover || (!v.tetap && !['tunggu', 'gagal'].includes(v.status) && !(v.post && Date.parse(`${v.masa}+08:00`) >= AWAL))) continue;
    try {
      const nama = cincang(`${v.cover}@${fs.statSync(v.cover).mtimeMs}`), f = path.join(KAD, `${nama}.jpg`);
      if (!fs.existsSync(f)) {
        const [w, t] = sips('-g', 'pixelWidth', '-g', 'pixelHeight', v.cover).match(/(?<=pixel\w+: )\d+/g).map(Number);
        sips(...(w * 4 > t * 3 ? ['--resampleHeight', '240'] : ['--resampleWidth', '180']), '-c', '240', '180', '-s', 'format', 'jpeg', '-s', 'formatOptions', '60', v.cover, '--out', `${f}.tmp`);
        fs.renameSync(`${f}.tmp`, f);
      }
      v.kad = nama; guna.add(`${nama}.jpg`);
    } catch { /* tiada cover: app papar ikon */ }
  }
  for (const f of fs.readdirSync(KAD)) if (/^[0-9a-f]{12}\.jpg(\.tmp)?$/.test(f) && !guna.has(f)) fs.rmSync(path.join(KAD, f));
}
const namaStok = (v) => v.jenis === 'slide' ? v.nama.replace(/^\d\d /, '') : v.nama, jenisStok = (v) => ['th', 'pov', 'slide'].includes(v.jenis) ? v.jenis : 'lain';
/* Anggar slot setiap post ikut peraturan pilih() dalam tiktok.py: satu talking head, satu POV dan satu slide sehari.
   Slide ganti slot yang kosong. Slide dibuat baru bila habis, jadi jenis lain tak ambil slot slide. */
const SLOT = [['14:00', 'th'], ['16:30', 'pov'], ['20:30', 'slide']];
function binaStok(l) {
  const iso = (t) => new Date(t + KL).toISOString().slice(0, 10), hariIni = iso(KINI), jangka = new Map();
  const terisi = l.filter((v) => v.masa && v.status !== 'tunggu').map((v) => v.masa.slice(0, 10)).sort().at(-1) || '';
  let hari = mulaHari(KINI) + (terisi >= hariIni || kl(KINI).j >= 9 ? HARI : 0);
  while (iso(hari) <= terisi) hari += HARI;
  let baki = l.filter((v) => v.status === 'tunggu' && v.ada).sort((a, b) => (a.tamat || '9999').localeCompare(b.tamat || '9999') || a.masuk.localeCompare(b.masuk));
  for (let n = 0; n < 180 && baki.length; n++, hari += HARI) {
    const d = iso(hari), boleh = baki.filter((v) => (!v.mula || v.mula <= d) && (!v.tamat || v.tamat >= d));
    for (const [jam, jenis] of SLOT) {
      const v = boleh.filter((x) => x.pada && x.pada.slice(11) === jam && x.pada.slice(0, 10) <= d).sort((a, b) => a.pada.localeCompare(b.pada))[0]
        || boleh.find((x) => !x.pada && x.jenis === jenis) || boleh.find((x) => !x.pada && x.jenis === 'slide');
      if (!v) continue;
      jangka.set(v, Date.parse(`${d}T${jam}:00+08:00`)); boleh.splice(boleh.indexOf(v), 1); baki = baki.filter((x) => x !== v);
    }
  }
  return l.filter((v) => v.status === 'tunggu' || v.status === 'gagal').map((v) => ({
    id: v.nama, nama: namaStok(v), jenis: jenisStok(v),
    status: v.status === 'gagal' ? 'gagal' : v.tamat && v.tamat < hariIni ? 'luput' : v.ada ? 'tunggu' : 'hilang',
    cover: v.kad || null, jangka: jangka.get(v) || null, tamat: v.tamat ? Date.parse(`${v.tamat}T00:00:00+08:00`) : null,
  })).sort((a, b) => (a.jangka || Infinity) - (b.jangka || Infinity) || a.nama.localeCompare(b.nama));
}

/* ---------- simpanan: data terakhir yang berjaya bagi setiap sumber ---------- */
const NAMA_SUMBER = { mac: 'Tugas Claude dalam Mac', cloud: 'Tugas Claude cloud', zernio: 'Zernio (Threads dan TikTok)', murpati: 'Murpati: status WhatsApp', followup: 'Murpati: follow-up', skrip: 'Report Telegram (Apps Script)', stok: 'Giliran post TikTok' };
function gabungSimpanan(simpan, tetapan) {
  const lokal = (id, fn) => { const s = (simpan[id] ||= {}); try { s.data = fn(); s.ok = true; s.terakhir = KINI; s.ralat = ''; } catch (e) { s.ok = false; s.ralat = baris1(e.code || e.message, 80); } };
  lokal('mac', bacaMac);
  lokal('skrip', () => bacaSkrip(tetapan));
  lokal('stok', () => bacaStok(tetapan));
  let awan = null;
  try { awan = baca(path.join(SUMBER, 'awan-terkini.json'), null); } catch { for (const id of ['cloud', 'zernio', 'murpati', 'followup']) Object.assign((simpan[id] ||= {}), { ok: false, ralat: 'fail data rosak' }); }
  if (awan) for (const id of ['cloud', 'zernio', 'murpati', 'followup']) {
    const baru = awan[id], s = (simpan[id] ||= {}), masa = Date.parse(awan.masa);
    if (!baru || (s.dicuba && masa <= s.dicuba)) continue;
    s.dicuba = masa;
    if (!baru.ok) { s.ok = false; s.ralat = baris1(baru.ralat || 'tak dapat dibaca', 80); continue; }
    if (baru.posts) { // kumpul sejarah ikut id; rekod baru ganti yang lama
      const lama = (s.data?.posts || []).filter((p) => {
        const t = Date.parse(p.masa);
        return t > AWAL - HARI && !(t > masa && !baru.posts.some((x) => x.id === p.id)); // post akan datang yang dah tiada = dibatalkan
      });
      baru.posts = [...new Map([...lama, ...baru.posts].map((p) => [p.id, p])).values()];
    }
    s.sejak ||= mulaHari(masa); s.data = baru; s.ok = true; s.terakhir = masa; s.ralat = '';
  }
  if (awan?.anjak) simpan.anjak = awan.anjak;
  if (awan?.tindakan) simpan.tindakan = { ...simpan.tindakan, ...awan.tindakan };
  return simpan;
}

/* ---------- bina data app ---------- */
function bina(simpan) {
  const acara = [], tugas = [], buat = [];
  const mac = simpan.mac?.data, sejakMac = simpan.mac?.terakhir;
  const stok = binaStok(simpan.stok?.data || []), hujung = Math.max(0, ...stok.map((x) => x.jangka || 0));
  if (hujung) AKHIR = Math.max(AKHIR, Math.min(mulaHari(hujung) + HARI, mulaHari(KINI) + 45 * HARI));
  const tambah = (a) => { if (a.masa >= AWAL && a.masa < AKHIR) acara.push(a); };

  for (const t of mac?.tugas || []) {
    const anjak = Math.round((simpan.anjak?.[t.id] || 0) / 60) * MIN;
    const larian = mac.larian.filter((l) => l.tugas === t.id);
    const c = t.cron && cron(t.cron), jenis = 'Tugas Mac';
    const semua = c ? kejadian(c, Math.max(AWAL, t.sejak), t.aktif ? AKHIR : Math.min(AKHIR, larian.at(-1)?.mula || 0), anjak) : [];
    const guna = new Set();
    let terlepas = null;
    semua.forEach((m, i) => {
      const had = semua[i + 1] ?? m + HARI;
      const padan = larian.filter((l) => !guna.has(l.id) && l.mula >= m - anjak - MIN && l.mula < had - anjak - MIN);
      const l = padan.at(-1); padan.forEach((x) => guna.add(x.id));
      if (l) {
        const n = nilaiLarian(l), lewat = l.mula - m > 15 * MIN;
        tambah({ id: l.id, masa: m, nama: t.nama, jenis, tugas: t.id, ...n, nota: [n.nota, lewat ? `Jalan lewat, ${jamKL(l.mula)}` : ''].filter(Boolean).join('. ') });
        terlepas = null;
      } else if (m > sejakMac) tambah({ id: `${t.id}@${m}`, masa: m, nama: t.nama, jenis, tugas: t.id, status: 'akan', nota: '' });
      else { tambah({ id: `${t.id}@${m}`, masa: m, nama: t.nama, jenis, tugas: t.id, status: 'belum', nota: 'Tiada rekod larian' }); if (sejakMac - m > 30 * MIN) terlepas = m; }
    });
    for (const l of larian) if (!guna.has(l.id)) tambah({ id: l.id, masa: l.mula, nama: t.nama, jenis, tugas: t.id, ...nilaiLarian(l) });

    const akhir = larian.at(-1);
    if (t.cron) tugas.push({ id: t.id, nama: t.nama, jenis, aktif: t.aktif, jadual: ayat(c, anjak),
      akhir: akhir ? { masa: akhir.mula, status: nilaiLarian(akhir).status } : null,
      seterusnya: t.aktif ? kejadian(c, KINI, KINI + 62 * HARI, anjak)[0] ?? null : null });

    if (akhir && t.aktif && nilaiLarian(akhir).status === 'gagal') buat.push({ id: akhir.id, tajuk: t.nama, sebab: `Gagal. ${nilaiLarian(akhir).nota}`, langkah: 'Buka tugas ni dalam app Claude di Mac, jalankan semula kalau masih perlu.', masa: akhir.mula, jenis });
    if (terlepas) buat.push({ id: `${t.id}@${terlepas}`, tajuk: t.nama, sebab: 'Lewat. Masa dah lepas tapi tiada rekod ia jalan', langkah: 'Pastikan Mac hidup dan app Claude terbuka.', masa: terlepas, jenis });
    const nampak = new Set();
    for (const l of [...larian].reverse()) {
      if (l.mula < AWAL || !l.selesai || !l.perlu) continue;
      const r = simpan.tindakan?.[l.id];
      if (r?.abai) continue;
      const kunci = r?.kunci || (r ? l.id : 'umum'); // tanpa ringkasan: larian terbaru sahaja
      if (nampak.has(kunci)) continue;
      nampak.add(kunci);
      buat.push({ id: l.id, tajuk: r?.tajuk || t.nama, sebab: r ? `Daripada ${t.nama}` : 'Larian ni siap, tapi ada soalan atau langkah untuk kau', langkah: r?.langkah || 'Buka larian terakhir tugas ni dalam app Claude di Mac.', masa: l.mula, jenis });
    }
  }

  const cloud = simpan.cloud;
  for (const t of cloud?.data?.tugas || []) {
    const c = cron(t.cron), jenis = 'Tugas cloud';
    const cetus = t.dicetus ? Date.parse(t.dicetus) : 0;
    for (const m of t.aktif ? kejadian(c, Math.max(AWAL, cloud.sejak), AKHIR) : []) {
      const akan = m > cloud.terakhir;
      tambah({ id: `${t.id}@${m}`, masa: m, nama: t.nama, jenis, tugas: t.id, status: akan ? 'akan' : 'belum', nota: akan ? '' : cetus >= m && cetus < m + JAM ? 'Dah dicetuskan, tapi hasilnya tak dapat dibaca' : 'Tiada rekod larian' });
    }
    tugas.push({ id: t.id, nama: t.nama, jenis, aktif: t.aktif, jadual: ayat(c), akhir: cetus ? { masa: cetus, status: 'belum' } : null, seterusnya: t.aktif ? kejadian(c, KINI, KINI + 62 * HARI)[0] ?? null : null });
  }

  const z = simpan.zernio;
  for (const p of z?.data?.posts || []) {
    const masa = Date.parse(p.masa), jenis = p.platform === 'tiktok' ? 'Post TikTok' : 'Post Threads', g = p.platform === 'tiktok' && (simpan.stok?.data || []).find((v) => v.post === p.id), nama = g ? namaStok(g) : baris1(p.teks);
    const st = { published: 'siap', failed: 'gagal', partial: 'gagal', cancelled: null, draft: null }[p.status];
    if (st === null) continue;
    const status = st || (p.status === 'scheduled' && masa > z.terakhir ? 'akan' : 'belum');
    tambah({ id: p.id, masa, nama, jenis, status, ...(g ? { siri: jenisStok(g), cover: g.kad || null } : {}), nota: status === 'gagal' ? 'Post tak naik' : status === 'belum' ? 'Belum ada bukti post dah naik' : '' });
    if (status === 'gagal' && masa >= AWAL) buat.push({ id: p.id, tajuk: `${jenis} tak naik`, sebab: nama, langkah: 'Semak dan cuba semula dalam Zernio.', masa, jenis });
  }

  const mp = simpan.murpati, jenisW = 'Status WhatsApp';
  const kumpul = new Map();
  for (const p of mp?.data?.posts || []) { const k = `${p.nama}@${Math.floor(Date.parse(p.masa) / MIN)}`; (kumpul.get(k) || kumpul.set(k, []).get(k)).push(p); }
  const kadStatus = (nama) => simpan.kadStatus?.find((x) => new RegExp(x.padan, 'i').test(nama))?.kad || null;
  const hantar = [...kumpul.entries()].map(([id, ps]) => {
    const masa = Date.parse(ps[0].masa), gagal = ps.filter((p) => p.status === 'not_sent' || p.status === 'failed');
    const status = gagal.length ? 'gagal' : ps.every((p) => p.status === 'posted') ? 'siap' : masa > mp.terakhir ? 'akan' : 'belum';
    const outlet = dan(ps.map((p) => p.outlet));
    return { id, masa, nama: ps[0].nama, jadual: ps[0].jadual, status, gagal, sebab: gagal[0]?.sebab || '', nota: gagal.length ? `Tak keluar: ${dan(gagal.map((p) => p.outlet))}` : outlet };
  }).sort((a, b) => a.masa - b.masa);
  for (const h of hantar) {
    tambah({ id: h.id, masa: h.masa, nama: h.nama, jenis: jenisW, cover: kadStatus(h.nama), tugas: h.jadual, status: h.status, nota: h.nota });
    if (h.status === 'gagal' && KINI - h.masa < HARI) buat.push({ id: h.id, tajuk: 'Post status WhatsApp dari phone', sebab: `${h.nama}. ${h.nota}${h.sebab ? `. ${h.sebab}` : ''}`, langkah: 'Naikkan status ni terus dari phone outlet.', masa: h.masa, jenis: jenisW, cover: kadStatus(h.nama) });
  }
  for (const s of mp?.data?.jadual || []) {
    const [j, m] = s.jam.split(':'), c = cron(`${+m} ${+j} * * ${s.hari.map((x) => x % 7).join(',')}`);
    for (const t of s.aktif ? kejadian(c, Math.max(AWAL, mp.sejak), AKHIR) : []) {
      if (hantar.some((h) => h.jadual === s.id && Math.abs(h.masa - t) < 2 * JAM)) continue;
      const akan = t > mp.terakhir;
      tambah({ id: `${s.id}@${t}`, masa: t, nama: s.nama, jenis: jenisW, cover: kadStatus(s.nama), tugas: s.id, status: akan ? 'akan' : 'belum', nota: akan ? dan(s.outlet) : 'Tiada rekod status ni dihantar' });
    }
    const akhir = hantar.filter((h) => h.jadual === s.id && h.masa <= KINI).at(-1);
    tugas.push({ id: s.id, nama: s.nama, jenis: jenisW, cover: kadStatus(s.nama), aktif: s.aktif, jadual: ayat(c), nota: dan(s.outlet), akhir: akhir ? { masa: akhir.masa, status: akhir.status } : null, seterusnya: s.aktif ? kejadian(c, KINI, KINI + 8 * HARI)[0] ?? null : null });
  }

  const fu = simpan.followup;
  if (fu?.data?.jumlah > 0) buat.push({ id: `followup@${fu.terakhir}`, tajuk: `${fu.data.jumlah} follow-up tunggu kelulusan`, sebab: 'Draf follow-up dalam Murpati', langkah: 'Buka Murpati, semak dan luluskan.', masa: fu.terakhir, jenis: 'Follow-up' });

  for (const s of simpan.skrip?.data || []) {
    const jenis = 'Report Telegram', hari = [];
    for (let d = AWAL; d < AKHIR + 40 * HARI; d += HARI) if (hariSkrip(s, d)) hari.push(d + s.jam * JAM);
    for (const m of hari) tambah({ id: `${s.id}@${m}`, masa: m, nama: s.nama, jenis, tugas: s.id, status: m > KINI ? 'akan' : 'belum', nota: m > KINI ? s.nota : 'App tak boleh semak Apps Script. Tengok topik Telegram' });
    tugas.push({ id: s.id, nama: s.nama, jenis, aktif: true, jadual: ayatSkrip(s), nota: s.nota, akhir: null, seterusnya: hari.find((m) => m > KINI) ?? null });
  }

  acara.sort((a, b) => a.masa - b.masa || a.nama.localeCompare(b.nama));
  buat.sort((a, b) => b.masa - a.masa);
  return bersihSemua({
    v: 1, dikemas: KINI, mula: AWAL, tamat: AKHIR,
    sumber: Object.entries(NAMA_SUMBER).map(([id, nama]) => ({ id, nama, ok: !!simpan[id]?.ok, terakhir: simpan[id]?.terakhir || null, ralat: simpan[id]?.ralat || (simpan[id] ? '' : 'belum pernah dibaca') })),
    acara: samar(acara), tugas: samar(tugas), buat: samar(buat), stok: samar(stok),
  });
}

/* ---------- ID sesi dan trigger tak perlu diketahui umum: ganti dengan cincangan ---------- */
const cincang = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);
const samar = (l) => l.map((x) => ({ ...x, id: cincang(x.id), ...(x.tugas ? { tugas: cincang(x.tugas) } : {}) }));

/* ---------- push: hanya data.json dan cover/, dan hanya kalau tiada fail mentah dalam repo ---------- */
function push() {
  const git = (...a) => execFileSync('git', ['-C', AKAR, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  let akarGit = ''; try { akarGit = git('rev-parse', '--show-toplevel'); } catch { /* bukan repo */ }
  if (!akarGit || fs.realpathSync(akarGit) !== fs.realpathSync(AKAR)) throw new Error('Folder ni belum jadi repo Git. Tiada apa yang dipush.');
  const dijejak = git('ls-files').split('\n').filter(Boolean);
  const haram = dijejak.filter((f) => /^(\.kunci|sumber\/)/.test(f));
  if (haram.length) throw new Error(`Dibatalkan: fail sulit dijejak Git: ${haram.join(', ')}`);
  const laluan = ['data.json', ...(git('ls-files', '--', 'cover') || (fs.existsSync(KAD) && fs.readdirSync(KAD).length) ? ['cover'] : [])];
  git('add', '-A', '--', ...laluan);
  git('commit', '-m', 'Kemas kini data', '--', ...laluan);
  git('push');
  console.log('Data dah dipush.');
}

/* ---------- jalan ---------- */
process.on('uncaughtException', (e) => { console.error(`GAGAL: ${e.stderr?.trim() || e.message}`); process.exit(1); });
const tetapan = baca(path.join(SUMBER, 'tetapan.json'), {});
{
  fs.mkdirSync(SUMBER, { recursive: true });
  const fs1 = path.join(SUMBER, 'simpanan.json');
  const simpan = gabungSimpanan(baca(fs1, {}), tetapan);
  if (args.has('--perlu')) {
    const nama = Object.fromEntries((simpan.mac?.data?.tugas || []).map((t) => [t.id, t.nama]));
    console.log(JSON.stringify((simpan.mac?.data?.larian || []).filter((l) => l.mula >= AWAL && l.selesai && l.perlu && !simpan.tindakan?.[l.id]).map((l) => ({ id: l.id, tugas: nama[l.tugas], mula: new Date(l.mula).toISOString(), perlu: l.perlu })), null, 1));
  } else {
    // design status WhatsApp: dipadan ikut nama, senarai dalam tetapan.json
    const status = (tetapan.gambarStatus || []).map((x) => ({ padan: x.padan, cover: x.fail.replace(/^~/, os.homedir()), tetap: true }));
    if (simpan.stok?.ok) { janaCover([...simpan.stok.data, ...status]); simpan.kadStatus = status.filter((x) => x.kad).map(({ padan, kad }) => ({ padan, kad })); }
    tulis(fs1, JSON.stringify(simpan), 0o600);
    const data = bina(simpan);
    tulis(KELUAR, JSON.stringify(data));
    console.log(`${data.acara.length} acara, ${data.tugas.length} tugas, ${data.buat.length} perlu dibuat, ${ditapis} teks peribadi dibuang.`);
    for (const s of data.sumber) console.log(`${s.ok ? 'OK   ' : 'GAGAL'} ${s.nama}${s.ralat ? ` (${s.ralat})` : ''}`);
    if (args.has('--push')) push();
  }
}
