# Jadual KLIKI

PWA untuk pantau kerja berjadual KLIKI. Pantau sahaja: ia tak boleh mula, ubah atau padam jadual.
Data dalam `data.enc.json` disulitkan (AES-256-GCM). Tanpa kunci, tiada siapa boleh membacanya.

## Kemas kini data

```bash
node tools/kemas.mjs --push
```

- Tanpa `--push`, data dikemas kini dalam Mac sahaja.
- Tugas Mac dan waktu report Apps Script dibaca terus. Zernio, Murpati dan tugas cloud datang dari `sumber/awan-terkini.json`, yang ditulis oleh Claude ikut `sumber/ARAHAN-TUGAS.md`.
- Kalau satu sumber gagal, data terakhirnya kekal dan app tunjuk bila kali terakhir ia berjaya dibaca.
- Kalau ubah fail app (`app.js`, `gaya.css`, `index.html`), naikkan nombor `v1` dalam `sw.js`. Kalau tidak, telefon kekal guna versi lama.

## Sambung telefon baru

1. Dalam Mac, jalankan `node tools/kemas.mjs --link`. Link disalin ke clipboard dan tak dipaparkan.
2. Di iPhone, buka alamat app dalam Safari, tekan Share, kemudian Add to Home Screen.
3. Buka app dari Home Screen dan tampal link. Clipboard Mac dan iPhone berkongsi kalau Apple ID sama dan Handoff hidup. Kalau tidak, hantar link melalui AirDrop atau Notes, kemudian padam.

Sesiapa yang ada link itu boleh baca semua data app. Jangan hantar dalam group.

## Kalau kunci bocor

1. Jalankan `node tools/kemas.mjs --kunci-baru --push`. Link lama terus tak boleh buka data baru.
2. Sambung semula setiap telefon dengan link baru.
3. Data lama dalam sejarah Git masih boleh dibuka dengan kunci lama. Untuk buang terus, padam repo dan terbitkan semula dengan sejarah kosong.

App KLIKI lain pada domain github.io yang sama berkongsi storan pelayar, jadi terbitkan hanya app yang dipercayai dalam akaun ini.

## Fail yang tak masuk Git

`.kunci` dan `sumber/` (data mentah). Simpan salinan `sumber/tetapan.json` dan `sumber/ARAHAN-TUGAS.md` sendiri.
