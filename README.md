# Sekolah Dekat

Peta akses sekolah negeri Surabaya, disusun untuk Tugas UAS Sistem Informasi
Geografis (NIM 3125600025).

**Peta daring:** <https://unknownrex.github.io/sig-surabaya-sekolah/>

## Isi halaman

- **Beranda** — satu kalimat temuan, satu peta kota, dan angka kunci.
- **Peta** — peta interaktif Leaflet: rasio daya tampung SMP negeri per 100 anak
  usia 13–15, cakupan wilayah 800 m, lapisan SMP/SD negeri, isochrone 800 m dan
  1.600 m, serta batas kecamatan.
- **Temuan** — 98 kelurahan tanpa SMP negeri, sebaran rasio, sebaran cakupan,
  dan perbandingan cakupan 800 m dengan 1.600 m per kecamatan.
- **Prioritas** — 10 kelurahan teratas menurut jumlah anak usia 13–15 yang
  tinggal di kelurahan tanpa SMP negeri, dengan peta dan tabel.
- **Metode** — alur data, histogram cakupan, peta jangkauan jalan kaki, dan
  sumber data.

## Sumber data

| Data | Sumber | Lisensi |
| --- | --- | --- |
| Batas kelurahan dan kecamatan, penduduk | Satu Data Surabaya / Dukcapil | Data terbuka Pemerintah Kota Surabaya |
| Titik dan kapasitas sekolah negeri | Dapodik via API Sekolah Kita, Kemendikdasmen | Data terbuka pemerintah |
| Jaringan jalan dan jalur pejalan kaki | OpenStreetMap via Geofabrik (Java) | ODbL 1.0, (c) OpenStreetMap contributors |
| Peta dasar | Esri World Light Gray Canvas | Esri, HERE, Garmin, (c) OpenStreetMap contributors |

Angka kapasitas adalah kapasitas tampung yang tercatat pada Dapodik, bukan
jumlah pendaftar. Sekolah di bawah Kemenag (MI/MTs) tidak termasuk, sehingga
rasio yang ditampilkan adalah porsi anak yang dapat dilayani sekolah negeri
Dikdasmen.

## Teknis

- Leaflet 1.9 (CDN), HTML/JavaScript, gaya dikompilasi dari Tailwind CSS v4 ke
  `assets/tailwind.css`.
- Data disajikan sebagai GeoJSON di `data/` dan dimuat langsung oleh `app.js`.
- Grafik (sebaran rasio, cakupan, histogram, dumbbell, prioritas) digambar di
  peramban dari satu berkas data yang sama.
- Satu momen gerak (`counter-rolls`) dari kit taste-skill, dengan keadaan akhir
  statis saat `prefers-reduced-motion` aktif.
- Uji coba lokal: jalankan server statis di folder ini, lalu buka `index.html`.

```
python -m http.server 8000
```

## Lisensi

Kode halaman: MIT. Data mengikuti lisensi masing-masing sumber di atas.
