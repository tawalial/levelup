# LevelUp

Website pencatatan pengembangan diri dengan tiga kategori:
- **Workout / Kekuatan**
- **Sholat / Spiritual**
- **Belajar / Pengetahuan**

Fitur:
- Register dan login dengan username + password.
- Password disimpan dalam bentuk hash PBKDF2, bukan teks biasa.
- Sesi login menggunakan cookie HttpOnly.
- Data aktivitas terpisah untuk setiap akun.
- Checklist harian dan input aktivitas manual.
- XP tiap aktivitas.
- Level keseluruhan dan level terpisah tiap kategori.
- Riwayat aktivitas dan hapus catatan.
- Backend Hono.js + database Cloudflare D1.

## 1. Persiapan
Pastikan Node.js sudah terpasang. Buka folder proyek di VS Code, lalu terminal:

```bash
npm install
```

## 2. Buat database D1
Jalankan:

```bash
npx wrangler d1 create levelup-auth-db
```

Cloudflare akan menampilkan `database_id`. Salin ID tersebut ke `wrangler.toml`, menggantikan `GANTI_DENGAN_DATABASE_ID`.

Jika database `levelup-auth-db` sudah pernah dibuat, jangan membuat ulang. Gunakan database ID yang sudah ada.

## 3. Buat tabel database

Jalankan schema baru ini pada database yang masih kosong. Jika sebelumnya sudah menjalankan schema LevelUp versi lama, gunakan database D1 baru untuk menghindari benturan struktur tabel.
Untuk database lokal:

```bash
npm run db:init:local
```

Untuk database Cloudflare (remote):

```bash
npm run db:init:remote
```

## 4. Jalankan lokal

```bash
npm run dev
```

Buka alamat lokal yang ditampilkan Wrangler, biasanya `http://localhost:8787`.

## 5. Deploy

```bash
npm run deploy
```

Setelah deploy, buka URL Worker yang ditampilkan.

## 6. Push ke GitHub

```bash
git init
git add .
git commit -m "Create LevelUp project"
git branch -M main
git remote add origin URL_REPOSITORY_GITHUB
git push -u origin main
```

Jika folder sudah terhubung ke repository, jangan ulangi `git init` atau `git remote add origin`. Cukup:

```bash
git add .
git commit -m "Update LevelUp"
git push
```

## Catatan XP dan level
- Level dimulai dari Level 1.
- Setiap 100 XP menaikkan level satu tingkat.
- XP kategori spiritual dibuat lebih besar untuk sholat wajib (25 XP per checklist).
- XP hanya alat pencatatan kebiasaan, bukan ukuran kualitas iman atau nilai seseorang.
- Checklist harian hanya bisa dicatat satu kali per tugas per tanggal. Aktivitas manual bisa dicatat lebih dari sekali.

## Struktur folder

```text
levelup/
├── public/
│   ├── app.js
│   ├── index.html
│   └── style.css
├── src/
│   └── index.js
├── package.json
├── schema.sql
├── wrangler.toml
└── README.md
```

## Akun dan keamanan
- Username 3–20 karakter: huruf kecil, angka, dan garis bawah.
- Password minimal 8 karakter.
- Setiap akun hanya dapat melihat dan menghapus aktivitas miliknya sendiri.
- Sesi login berlaku 7 hari.
- Password diproses menggunakan PBKDF2 + salt; password asli tidak disimpan.
- Gunakan HTTPS saat deploy. Jangan membagikan password kepada siapa pun.
