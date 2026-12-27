# Langkah 1: Fondasi

**Tujuan:** app bisa dibuka dan dipakai mencatat keempat jenis lewat isi manual.

## Cakupan

- Kerangka dari Cinescope 2.5.0: DOM, router, penyimpanan, catatan, log error, server lokal, dan tes.
- Database `sampul` skema 1 dan kunci judul untuk semua sumber.
- Layar Diary, Tambah, isi manual, catatan, detail, dan halaman judul.
- Manual: seri atau volume untuk manga dan comic; daftar lagu untuk album; gambar sampul sendiri.
- Tema obi, terang dan gelap.

## Belum ada

- Pencarian ke internet (Langkah 2) dan rating lagu (Langkah 3).
- Backup (Langkah 5). Sampai saat itu, catatan hanya ada di browser yang dipakai.
- Service worker, jadi app belum bisa dibuka tanpa server (Langkah 5).

## Mencoba

```powershell
npm run dev
```

Buka <http://localhost:5174/>.
