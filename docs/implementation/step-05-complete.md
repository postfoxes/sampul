# Langkah 5: Statistik, backup, Pengaturan, dan mode offline

**Tujuan:** melengkapi app sebelum tayang, terutama supaya data tidak mudah hilang.

## Cakupan

- **Statistik**: jumlah catatan dan judul, rata-rata, distribusi rating, per tahun atau bulan, genre, dan status. Bisa disaring menurut jenis dan tahun.
- **Backup**: satu file JSON berisi judul, catatan, rating lagu, ulasan panjang, List, dan sampul yang dipilih sendiri.
- **Pulihkan**: isi file diperiksa dan ditampilkan dulu, lalu digabungkan atau mengganti semua data.
- **Pengingat backup** di Diary: 30 hari setelah catatan pertama atau backup terakhir, bila ada perubahan.
- **Pengaturan**: nama di kartu, pemasangan app, versi, pemakaian ruang, dan laporan error.
- **Mode offline**: app dan sampul yang pernah tampil bisa dibuka tanpa internet. Mencari judul tetap butuh internet.

## Keputusan

- **Pengaturan ada di ikon kanan atas**, supaya empat tab tetap muat dengan tulisannya di layar 360 px.
- **Menggabungkan tidak pernah menimpa** catatan, ulasan panjang, atau List yang sudah ada. Data judul diganti bila yang di file lebih baru; rating lagu yang tidak ada lagi di albumnya ikut hilang.
- **File Cinescope ditolak** dengan pesan yang menyebut asalnya.
- **Data dari file dianggap tidak tepercaya**: hanya kolom yang dikenal yang disalin, dan data yang rusak dilewati lalu dilaporkan.
- **Versi baru tidak memuat ulang app sendiri**, karena user mungkin sedang menulis. Muncul pemberitahuan dengan tombol Muat ulang.
- **Mode offline mati di server lokal**, supaya perubahan kode langsung terlihat. `?sw=1` menyalakannya untuk diuji.
- **Pengingat tidak menghitung perubahan List dan ulasan panjang**, hanya catatan.
