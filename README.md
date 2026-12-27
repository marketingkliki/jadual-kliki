# Jadual KLIKI

PWA untuk pantau kerja berjadual KLIKI. Pantau sahaja: ia tak boleh mula, ubah atau padam jadual.

**Data dalam `data.json` terbuka kepada umum.** Sesiapa yang ada alamat app atau jumpa repo ni boleh membacanya. Jangan masukkan nama, nombor telefon, alamat atau IMEI customer, kata laluan atau token.

## Kemas kini data

```bash
node tools/kemas.mjs --push
```

- Tanpa `--push`, data dikemas kini dalam Mac sahaja.
- `cover/` dijana sendiri dari cover post dalam stok. Gambar ni pun terbuka kepada umum.
- Tugas Mac, waktu report Apps Script dan stok post (`giliran.json` TikTok) dibaca terus. Zernio, Murpati dan tugas cloud datang dari `sumber/awan-terkini.json`, yang ditulis oleh Claude ikut `sumber/ARAHAN-TUGAS.md`.
- Kalau satu sumber gagal, data terakhirnya kekal dan app tunjuk bila kali terakhir ia berjaya dibaca.
- Kalau ubah fail app (`app.js`, `gaya.css`, `index.html`), naikkan nombor versi `CACHE` dalam `sw.js` dan semua `?v=` dalam `index.html` dan `manifest.webmanifest`. Kalau tidak, telefon kekal guna versi lama.

## Pasang dalam telefon baru

Buka alamat app dalam Safari, tekan Share, kemudian Add to Home Screen. Tiada kunci atau login.

## Kalau maklumat sensitif termasuk dalam data

Betulkan sumbernya dan push semula. Data lama masih ada dalam sejarah Git, jadi untuk buang terus, padam repo dan terbitkan semula dengan sejarah kosong.

## Fail yang tak masuk Git

`sumber/` (data mentah). Simpan salinan `sumber/tetapan.json` dan `sumber/ARAHAN-TUGAS.md` sendiri.
