Status: MENUNGGU KONFIRMASI

# Langkah 7: Kirim ke blog

**Tujuan:** review dan List pilihan bisa diterbitkan ke blog publik (`postfoxes/blog`), dengan cara yang sama seperti Cinescope 2.7.0. Sampul hanya mengirim data; halamannya dibuat app blog.

Acuan: `docs/kontrak-data-sampul.md` di repo app blog (`D:\blog`).

## Cara kerja

- Sampul hanya menulis `sampul/reviews.json` dan `sampul/lists.json`. Berkas Cinescope dan app blog tidak dibaca (kecuali `blog/site.json`) dan tidak diubah.
- Satu tindakan = satu commit di atas keadaan terakhir. Bila branch berubah di tengah jalan, perubahan diterapkan lagi, paling banyak 3 kali.
- Repo tanpa `blog/site.json` ditolak sebelum ada penulisan. Data diperiksa dengan aturan blog sebelum dikirim.
- Pesan commit umum, dan penulisnya memakai alamat noreply.
- Blok **Blog** ada di halaman catatan yang punya review dan di halaman List. Status dan daftar kiriman ada di Pengaturan.

## Yang tidak dikirim

- Rating dan favorit per lagu, ulasan panjang, dan genre.
- Gambar sampul yang dipilih dari perangkat. Blog menampilkan huruf pertama judulnya.
- Rating di List, kecuali **Sertakan rating** dinyalakan untuk List itu.

## Penyimpanan

`sampul.githubToken`, `sampul.blog`, `sampul.blogPosts`, `sampul.blogLists`. Semuanya di luar backup. Kunci `cs.*` dan `bk.*` tidak disentuh. Token disamarkan di laporan error.

## Pengujian

- `tests/blog.test.mjs` memakai GitHub tiruan.
- Keluaran Sampul dengan judul asli dari Open Library, iTunes, dan AniList diterima `scripts/check-data.mjs` milik app blog.
- Browser di lebar 360 px dengan GitHub tiruan: hubungkan, terbit, perbarui, dan tarik.
- Belum diuji dengan GitHub sungguhan.
- Versi **1.1.0**. App blog harus tayang lebih dulu, karena versi lamanya mengabaikan folder `sampul/`.
