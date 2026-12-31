Status: DISETUJUI user (2026-12-27)

# Sampul: dokumen desain

Diary pribadi untuk menilai buku, manga, comic, dan album musik. Dibangun dari kode Cinescope 2.5.0 (`D:\media-notelist`, commit `8553fda`, versi terakhir sebelum fitur blog). Cinescope sendiri tidak diubah.

Nama "Sampul" dipilih karena buku, manga, comic, dan album sama-sama punya sampul.

## Keputusan yang sudah diambil user (2026-12-27)

| Topik | Keputusan |
|---|---|
| Bentuk | App baru di `D:\book-music-rate`, memakai basis kode Cinescope |
| Satuan bacaan | Buku per judul. Manga dan comic per seri atau per volume, dipilih saat mencatat |
| Album | Rating untuk album, ditambah rating dan tanda favorit opsional per lagu |
| Proses | Satu dokumen desain ini, lalu implementasi bertahap dengan commit dan log |

## Fitur

| ID | Kebutuhan | Asal |
|---|---|---|
| F1 | Cari buku, manga, comic, dan album. Buku dan comic bisa dicari dengan judul atau ISBN. Isi manual bila tidak ditemukan | Sumber data baru |
| F2 | Catatan: rating 1,0–10,0 (boleh kosong), status, tanggal, review, spoiler, suka, dan ulang | Cinescope |
| F3 | Manga dan comic: pilih "Seluruh seri" atau nomor volume | Baru |
| F4 | Album: daftar lagu dengan rating dan favorit opsional | Baru |
| F5 | Diary per bulan dengan pencarian dan filter jenis, status, rating, tahun, dan suka | Cinescope |
| F6 | Halaman judul berisi pengarang atau artis, data terbitan, dan semua catatan. Halaman seri juga menampilkan volume yang sudah dicatat | Disesuaikan |
| F7 | Kartu Instagram Story. Kartu album bisa memuat lagu favorit | Disesuaikan |
| F8 | Ulasan panjang menjadi slide TikTok, dengan nama bagian bawaan per jenis | Disesuaikan |
| F9 | List berperingkat atau biasa, boleh campuran jenis | Cinescope |
| F10 | Statistik per jenis, tahun, rating, dan genre | Disesuaikan |
| F11 | Backup dan impor JSON, bisa dipasang sebagai PWA, dan diary terbuka tanpa internet | Cinescope |

**Belum termasuk:** akun dan sinkronisasi, daftar "ingin dibaca/didengar", progres halaman, dan pemutar musik.

## Sumber data

Semua diuji langsung pada 2026-12-27. Syaratnya: gratis, tanpa kunci API, dan mengizinkan akses dari browser (CORS), termasuk gambarnya supaya bisa digambar di kartu Story.

| Jenis | Sumber | Hasil uji |
|---|---|---|
| Manga, manhwa, manhua | AniList | Berhasil. Jumlah volume kosong untuk seri yang masih terbit, jadi nomor volume diketik sendiri |
| Buku | Open Library | Berhasil. "Bumi Manusia" ditemukan dengan sampul. Buku Indonesia yang lebih baru mungkin tidak ada |
| Comic | Open Library | Berhasil, tetapi datanya kurang rapi (lihat Risiko) |
| Album | iTunes Search | Berhasil, termasuk daftar lagu, sampul 1000 px, dan artis Indonesia (toko ID) |

Tidak dipakai:

- **Google Books:** kuota harian tanpa kunci sudah habis saat diuji (429).
- **MusicBrainz:** dua kali menjawab 503. User memutuskan isi manual sudah cukup untuk album yang tidak ada di iTunes.
- **Deezer:** tidak mengizinkan akses dari browser.
- **Comic Vine dan Metron:** butuh kunci atau akun, dan jawabannya tidak menyertakan izin CORS.

### ISBN

Pencarian lewat ISBN di Open Library berhasil untuk 6 dari 6 buku uji, dan data edisinya lebih tepat daripada pencarian judul: "Batman" menjadi "Batman: Year One", dan *Bleach* menunjuk volume 15. App mengenali sendiri apakah yang diketik judul atau ISBN.

### Isi manual

Dipakai untuk judul yang tidak ada di sumber mana pun. Hasilnya setara dengan judul dari sumber.

- Gambar sampul dipilih dari perangkat, diperkecil, lalu disimpan sebagai JPEG di dalam data judul supaya ikut backup.
- Daftar lagu ditempel sekaligus, satu lagu per baris. Nomor dan durasi dikenali.

## Arsitektur

Sama dengan Cinescope: situs statis tanpa server, tanpa build step, dan tanpa dependensi. Data disimpan di IndexedDB pada perangkat. Permintaan keluar hanya pencarian, data judul, dan gambar sampul ke sumber di atas. Biaya Rp0.

Bila tayang di GitHub Pages akun yang sama, Sampul dan Cinescope berbagi satu origin (`postfoxes.github.io`), sehingga penyimpanan browser juga berada di tempat yang sama. Karena itu semua nama dipisah:

| | Cinescope | Sampul |
|---|---|---|
| Database | `cinescope` | `sampul` |
| localStorage | `cs.*` | `sampul.*` |
| Cache offline | `cinescope-*` | `sampul-*` |
| File backup | format Cinescope | format `sampul`; file Cinescope ditolak dengan pesan jelas |

Pembersihan cache Cinescope hanya menyentuh awalan `cinescope-`, jadi tidak menghapus cache Sampul.

## Data

Database `sampul`, skema mulai dari versi 1 tanpa membawa migrasi lama Cinescope.

### Kunci judul

| Jenis (`kind`) | Kunci |
|---|---|
| `manga` | `anilist-manga:<id>` atau `anilist-manga:<id>:v<n>` |
| `book` | `ol-book:<OL…W>` |
| `comic` | `ol-comic:<OL…W>` atau `ol-comic:<OL…W>:v<n>` |
| `album` | `itunes:<id>` |
| semua | `manual:<uuid>` |

Kunci tanpa `:v<n>` berarti seluruh seri. Volume adalah judul tersendiri, seperti musim di Cinescope, sehingga catatan, List, dan statistik tidak perlu aturan khusus. Volume memakai sampul serinya karena AniList tidak menyediakan sampul per volume.

### Penyimpanan

- **`titles`**: `id`, `kind`, `source`, `title {main, english, native}`, `creators[]` (nama dan peran), `year`, `format`, `volumeNumber`, `volumes`, `pages`, `genres[]`, `cover {medium, large, color}`, `tracks[]` (khusus album: `id`, `disc`, `number`, `name`, `durationMs`), `fetchedAt`.
- **`entries`**: `id`, `titleId`, `rating` (10–100 atau `null`), `status`, `finishedOn`, `liked`, `repeat`, `review`, `spoiler`, `trackRatings` (khusus album), `createdAt`, `updatedAt`. Index: `byFinished`, `byTitle`.
- **`longReviews`**, **`rankings`**, **`meta`**: sama seperti Cinescope.

`trackRatings` berbentuk `{ "<id lagu>": { "rating": 85, "favorite": true } }`. Rating lagu melekat pada catatan, sehingga mendengar ulang bisa menghasilkan penilaian berbeda. Daftar lagu ikut disimpan dan masuk backup, jadi rating lagu tetap terbaca bila sumbernya berubah.

### Aturan

1. Rating album tidak dihitung dari rating lagu. Rata-rata lagu hanya ditampilkan sebagai pembanding.
2. Rating seri tidak dihitung dari rating volume. Halaman seri menampilkan rata-rata volume di sampingnya.
3. Status: Selesai, Sedang dibaca/didengar, dan Drop. Bawaan untuk album adalah Selesai.
4. Catatan kedua untuk judul yang sama otomatis ditandai "Baca ulang" atau "Dengar ulang", dan bisa diubah.
5. Statistik menghitung catatan. Seri dan volume yang sama-sama dicatat dihitung sebagai dua catatan.

## Tampilan

Kerangka layarnya sama dengan Cinescope: Diary, Cari, List, Statistik, Pengaturan. Identitasnya dibedakan supaya kedua app tidak tertukar di HP.

**Ide utama: obi**, yaitu pita kertas yang melingkari buku, manga, dan piringan hitam terbitan Jepang. Di Sampul, pita ini memuat rating pada sampul, dan warnanya menunjukkan jenis:

| Jenis | Warna pita | Teks |
|---|---|---|
| Buku | Hijau `#1c6b50` | Putih |
| Manga | Merah `#c22f22` | Putih |
| Comic | Biru `#2450b8` | Putih |
| Album | Kuning `#f0b429` | Hitam |

- Obi dipakai di sampul, kartu Story, dan slide. Bagian lain tetap netral, dengan mode terang dan gelap.
- Nama jenis selalu ikut ditulis, jadi warna bukan satu-satunya penanda.
- Sampul buku, manga, dan comic berbentuk 2:3, sedangkan album 1:1. Gambar tidak dipotong; di Diary semuanya rata bawah seperti berdiri di rak.
- Huruf memakai satu keluarga yang disimpan di app: Bricolage Grotesque (lisensi OFL).

## Risiko

- **Data comic kurang rapi.** Di Open Library, beberapa volume *Saga* hanya berjudul "Saga", dan *Batman: Year One* tertulis "Batman". Penanganannya: hasil pencarian menampilkan pengarang dan tahun, judul bisa diperbaiki sebelum disimpan, dan nomor volume bisa diisi. Open Library juga tidak memisahkan buku dari comic, jadi jenisnya mengikuti tab pencarian yang dipakai.
- **iTunes membatasi sekitar 20 pencarian per menit.** Pencarian menunggu ketikan berhenti dan hasilnya disimpan sementara.
- **Data bisa hilang bila penyimpanan browser dihapus.** Pengingat backup dari Cinescope ikut dibawa.

## Langkah implementasi

Setiap langkah ditutup dengan tes otomatis, pemeriksaan di browser, commit, dan log, lalu menunggu konfirmasi user.

| # | Langkah | Hasil yang bisa dicoba |
|---|---|---|
| 1 | Fondasi: salin kerangka, ganti identitas, model data, tema obi | App terbuka; isi manual, catatan, dan Diary berjalan |
| 2 | Pencarian empat jenis, volume, halaman judul | Mencari dan mencatat judul nyata |
| 3 | Rating lagu | Menilai lagu di dalam catatan album |
| 4 | Kartu Story, ulasan panjang, dan List | Kartu dan slide untuk semua jenis |
| 5 | Statistik, backup, Pengaturan, dan mode offline | App lengkap dan bisa dipasang |
| 6 | Tayang di GitHub Pages | Alamat publik; repo dan push hanya dengan izin user |

## Catatan revisi saat implementasi

- **2026-12-27, Langkah 1 (huruf):** app sementara memakai Archivo dari Cinescope. Bricolage Grotesque belum ada di komputer dan perlu diunduh dengan izin user.
- **2026-12-27, Langkah 2 (pencarian):** Comic dicari dengan saringan subjek, ISBN juga berlaku untuk manga, dan judul dari Open Library bisa diperbaiki. Detail: [Langkah 2](../implementation/step-02-search.md).
- **2026-12-27, Langkah 3 (rating lagu):** Album yang sudah tersimpan beserta lagunya tidak diperbarui dari iTunes. Detail: [Langkah 3](../implementation/step-03-tracks.md).
- **2026-12-27, Langkah 4 (kartu dan List):** Podium Cinescope diganti rak sampul, dan review di kartu Story dipotong bila tidak muat. Detail: [Langkah 4](../implementation/step-04-share.md).
- **2026-12-27, Langkah 5 (kelengkapan):** Pengaturan dibuka dari ikon di kanan atas, bukan tab. Sampul yang pernah tampil disimpan untuk dipakai tanpa internet. Detail: [Langkah 5](../implementation/step-05-complete.md).
- **2026-12-27, versi 1.0.2:** Di kartu Story dan slide pembuka album, sampul tidak lagi terselip di bawah obi. Tepi kirinya sejajar dengan tulisan Sampul dan judul album.
- **2026-12-28, versi 1.1.0:** Review dan List bisa dikirim ke blog. Permintaan ke `api.github.com` hanya terjadi bila blog dihubungkan. Detail: [Langkah 7](../implementation/step-07-blog.md).
- **2026-12-31, versi 1.2.0:** Slide ulasan panjang bisa dibuat 9:16 (1080×1920) atau 3:4 (1080×1440). Pilihannya tersimpan per ulasan. Ukuran 3:4 dianggap untuk feed, jadi tidak menyisakan ruang untuk tombol TikTok.
