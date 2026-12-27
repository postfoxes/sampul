# Langkah 2: Pencarian, volume, dan halaman judul

**Tujuan:** mencari judul nyata lalu langsung mencatatnya.

## Cakupan

- `app/js/sources/`: klien AniList, Open Library, dan iTunes. `app/js/sources.js` menyatukannya.
- Layar Cari menggantikan layar Tambah. Isi manual dibuka dari sini, dan judul yang sudah diketik ikut terbawa.
- Buku dan comic: judul, pengarang, atau ISBN. Angka ISBN yang salah ketik langsung diberi tahu.
- Manga dengan ISBN: Open Library memberi nama buku dan nomor volume, lalu AniList memberi serinya.
- Pilihan seri atau volume ada di form catatan. Halaman seri menampilkan semua volume yang dicatat dan rata-ratanya.

## Keputusan

- **Comic** dicari dulu di antara judul bersubjek comic. Bila kosong, dicari di semua buku.
- **Subjudul** Open Library digabung ke judul, sehingga "Batman" menjadi "Batman: Year One".
- **Judul Open Library bisa diperbaiki** dan tidak diperbarui otomatis lagi setelah disimpan, supaya perbaikannya tidak hilang. Data AniList, dan album tanpa daftar lagu, diperbarui bila berumur lebih dari 30 hari saat dicatat lagi.
- **Manhwa dan manhua** memakai judul Inggris bila ada.
- **Light novel** tidak muncul di Manga; carinya di Buku.
- **iTunes** dicari di toko Indonesia dulu, lalu Amerika.
- CSP mengizinkan `archive.org`, karena sampul Open Library dialihkan ke sana.
