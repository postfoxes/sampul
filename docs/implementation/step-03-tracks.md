# Langkah 3: Rating dan favorit per lagu

**Tujuan:** menilai lagu satu per satu di catatan album, tanpa kewajiban mengisi semuanya.

## Cakupan

- Halaman catatan album: tiap lagu punya tombol favorit dan rating 1,0–10,0. Perubahan langsung tersimpan.
- Tombol **Lagu berikutnya** membuka rating lagu di bawahnya.
- Ringkasan: jumlah lagu yang dinilai, rata-ratanya, dan jumlah favorit.
- Halaman judul menggabungkan semua catatan album: rating lagu dirata-rata, dan favorit di salah satu catatan ikut tampil.

## Keputusan

- Rating lagu disimpan di catatan (`trackRatings`), jadi dengar ulang punya rating lagu sendiri.
- Rating album tetap diisi user. Rata-rata lagu hanya informasi.
- Daftar lagu album yang sudah tersimpan tidak diperbarui dari iTunes, karena rating merujuk ke id lagunya.
- Album manual: lagu yang namanya diperbaiki tetap membawa ratingnya selama jumlah lagu sama. Rating lagu yang dihapus dari daftar ikut terhapus.
