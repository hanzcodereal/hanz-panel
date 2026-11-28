# Hanz Panel

Panel self-hosted untuk menjalankan dan memantau server Node.js dan Python: konsol langsung, file manager dengan editor kode, dan pemantauan CPU, RAM, serta jaringan per server.

## Cara kerja akun

Tidak ada pendaftaran mandiri. Semua akun dibuat oleh admin.

- **Admin** masuk lewat `/admin`. Hanya admin yang bisa membuat server, menambah user, dan memindahkan kepemilikan server.
- **User** masuk lewat `/login` memakai username dan password yang diberikan admin, lalu mengelola server miliknya (konsol, file, pengaturan).
- Login memakai **username**, bukan email. Username 3 sampai 32 karakter: huruf kecil, angka, titik, strip, underscore.
- Percobaan login yang gagal dibatasi: 6 kali salah dalam 10 menit mengunci kombinasi IP dan username selama 5 menit.

### Akun admin pertama

Saat panel pertama kali jalan dan belum ada admin, panel membuat akun `admin` dengan password acak. Kredensialnya muncul di log server dan disimpan di `data/admin-login.txt`. Masuk di `/admin`, ganti password, lalu hapus file itu.

Untuk menentukan sendiri, isi `.env` sebelum panel dijalankan:

```env
ADMIN_USERNAME=hanz
ADMIN_PASSWORD=ganti-dengan-password-kuat
ADMIN_NAME=Hanz
```

Panel yang sudah punya data lama (login email) dimigrasi otomatis: username diambil dari bagian sebelum `@` pada email lama.

## Durasi panel, memori, dan upload

- **Durasi panel:** admin mengisi durasi (hari) saat membuat server, dan bisa memperpanjang atau menghapus batas waktu di Pengaturan server. Kalau habis, server dihentikan otomatis (dicek tiap menit) dan user tidak bisa menyalakannya atau menjalankan perintah konsol.
- **Memori per server:** pilihan 64 MB sampai 5 GB, default 512 MB. Yang muncul di daftar hanya yang masih muat di sisa RAM host. Di Railway, yang dihitung adalah batas RAM container-nya. Ubah di `lib/resource-limits.ts`.
- **Upload file:** maksimal 50 MB per file (`MAX_UPLOAD_MB` di `lib/resource-limits.ts`). File dikirim sebagai base64 lewat JSON, jadi memakai RAM sekitar tiga kali ukuran file saat diproses.

## Menjalankan

Prasyarat: Node.js 20 atau lebih baru (disarankan 22) dan Python 3.10 atau lebih baru.

```bash
npm install
npm run dev      # pengembangan, port 3000
npm run build && npm start   # produksi
```

Di Ubuntu atau Debian, `install.sh` memasang Node.js, Python, membangun aplikasi, dan membuat layanan systemd:

```bash
sudo bash install.sh
sudo systemctl status hanz-panel
sudo journalctl -u hanz-panel -f
```

## Localhost server

Kalau kode yang dijalankan mencetak alamat localhost di konsol (misalnya `http://localhost:3000`), alamat itu otomatis jadi link yang bisa diklik. Selama server berjalan, kartu **Localhost server** di konsol juga menampilkan tombol **Buka** dan **Salin link**.

- Panel membuka aplikasi lewat reverse proxy di `/preview/<id>/<port>/<token>/`, jadi bisa diakses dari browser mana pun, bukan hanya dari mesin host.
- Port diambil dari `PORT` server dan dari port yang terdeteksi di output proses. Port panel sendiri dan port server lain tidak bisa dibuka.
- Link berlaku 12 jam dan hanya untuk satu server dan satu port. Siapa pun yang punya link bisa membukanya sampai kedaluwarsa, jadi jangan dibagikan sembarangan.
- Halaman aplikasi berjalan dalam sandbox tanpa akses ke sesi panel, dan cookie panel tidak diteruskan ke aplikasi.
- Gunakan `process.env.PORT` (Node.js) atau `os.environ["PORT"]` (Python) supaya aplikasi mendengarkan di port yang benar.

Batasan: WebSocket tidak diteruskan, `Set-Cookie` dari aplikasi dibuang (login berbasis cookie tidak jalan), dan aplikasi SPA dengan routing sisi klien atau dev server Vite bisa tidak tampil sempurna. Aplikasi Express, Flask, atau situs statis berjalan normal.

## Variabel lingkungan

| Variabel | Default | Fungsi |
| :--- | :--- | :--- |
| `PANEL_DATA_DIR` | `./data` | Lokasi `panel-db.json`, `.session-secret`, dan folder server. |
| `ADMIN_USERNAME` | kosong | Username admin yang dijamin ada saat panel start. |
| `ADMIN_PASSWORD` | kosong | Password admin tersebut (6 sampai 128 karakter). |
| `ADMIN_NAME` | `Admin` | Nama tampilan admin tersebut. |
| `APP_URL` | `RAILWAY_PUBLIC_DOMAIN` atau `http://localhost:3000` | Origin publik untuk metadata. |
| `PORT` | `3000` | Port HTTP. |

Kalau `ADMIN_USERNAME` dan `ADMIN_PASSWORD` diisi, password admin itu ikut diperbarui setiap panel start. Mau ganti password lewat panel? Kosongkan keduanya dari `.env`.

## Struktur

```
app/            halaman, route API, /login, /admin, dan /preview (proxy localhost)
components/     UI panel, konsol, file manager, admin
lib/            auth, database JSON, proses server, keamanan
```

## Desain

Tampilan mengikuti `DESIGN.md` gaya Apple: satu warna aksen biru, permukaan putih, parchment, dan hampir hitam, tanpa gradien dan tanpa bayangan pada elemen antarmuka. Token warna dan radius ada di `app/globals.css`.
