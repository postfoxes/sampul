# Langkah 6: Tayang di GitHub Pages

**Tujuan:** app bisa dibuka dan dipasang di HP lewat alamat publik.

- Alamat: <https://postfoxes.github.io/sampul/>. Repo: <https://github.com/postfoxes/sampul> (publik, dengan izin user).
- Setiap push ke `main` menjalankan tes, cek keamanan, dan cek versi, lalu menayangkan folder `app/`. Bila satu gagal, versi lama tetap tayang.
- Setiap perubahan di `app/` wajib menaikkan nomor versi, supaya app yang sudah terpasang mendapat pembaruan.
- Rilis pertama memakai versi 1.0.0.
- Catatan tidak pernah ikut terunggah. Catatan di `localhost` dipindahkan ke alamat publik lewat backup.
- Versi 1.0.1 menghapus bingkai fokus di sekeliling isi halaman, yang baru terlihat saat diuji di alamat publik.
- Versi 1.0.2 menyejajarkan sampul album dengan judul di kartu Story dan slide pembuka.
