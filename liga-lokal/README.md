# Papan Liga (versi lokal)

Aplikasi liga sederhana: tambah tim, input skor tiap laga, klasemen dihitung otomatis.
Jalan di laptop kamu lewat VS Code, dan HP bisa ikut membuka lewat port yang di-forward.

Data disimpan di memori server. Aman selama server hidup, hilang saat server dimatikan.
Laptop dan HP melihat data yang sama, skor yang diisi di salah satu langsung muncul di yang lain.

## Yang dibutuhkan

- Node.js versi 18 atau lebih baru (cek dengan `node -v`, unduh di nodejs.org jika belum ada)
- VS Code
- Internet di perangkat yang membuka halaman (Tailwind dan font dimuat dari CDN)

Tidak ada `npm install`. Server hanya memakai fitur bawaan Node.

## Menjalankan

1. Ekstrak zip, lalu di VS Code pilih File, Open Folder, dan buka folder `liga-lokal`.
2. Buka terminal (Ctrl + `) dan jalankan:

   ```
   node server.js
   ```

3. Buka http://localhost:3000 di laptop. Pertama kali akan muncul data contoh,
   tekan Kosongkan untuk mulai dengan tim sendiri.

## Membuka dari HP lewat Forward a Port

1. Di VS Code buka panel **PORTS**. Letaknya di samping tab Terminal. Jika tidak terlihat,
   pilih menu View, Terminal, lalu klik tab Ports.
2. Port 3000 biasanya muncul sendiri setelah server jalan. Jika belum, klik **Forward a Port**
   dan ketik `3000`. Pertama kali, VS Code akan meminta login GitHub atau Microsoft.
3. Klik kanan port 3000, pilih **Port Visibility**, lalu **Public** supaya HP bisa membukanya
   tanpa login. Jika dibiarkan Private, HP harus login dengan akun yang sama.
4. Salin **Forwarded Address** (ikon salin di barisnya), kirim ke HP, dan buka di browser HP.

Nama menu bisa sedikit berbeda tergantung versi VS Code.

Selama port Public, siapa pun yang tahu alamatnya bisa melihat dan mengubah data.
Hentikan forward atau matikan server setelah selesai main.

### Alternatif: Wi-Fi yang sama

Saat server jalan, terminal menampilkan alamat seperti `http://192.168.1.5:3000`.
Jika HP dan laptop ada di Wi-Fi yang sama, buka alamat itu di HP tanpa forward port.
Jika tidak bisa terbuka, kemungkinan firewall laptop menahannya. Izinkan Node.js saat
Windows bertanya, atau pakai cara forward port di atas.

## Port 3000 sedang dipakai

Pakai port lain.

PowerShell (Windows):

```
$env:PORT=3001; node server.js
```

Mac atau Linux:

```
PORT=3001 node server.js
```

Lalu forward port 3001 yang sama di panel Ports.

## Cadangan data

Karena data hanya di memori, buka tab Tim, bagian Cadangan data, lalu **Salin cadangan**
dan simpan teksnya di catatan. Jika server mati, nyalakan lagi dan tempel teksnya di
**Pulihkan dari teks**.

## Isi folder

- `server.js` server Node, menyimpan data dan melayani halaman
- `public/index.html` tampilan aplikasi (Tailwind)
- `public/logic.js` perhitungan klasemen dan pembuatan jadwal, dipakai server dan halaman
- `package.json` hanya untuk `npm start` (sama dengan `node server.js`)
