# Sekolah Dekat

Peta akses sekolah negeri Surabaya: daya tampung SMP dan jangkauan jalan kaki
per kelurahan, disusun untuk Tugas UAS Sistem Informasi Geografis (NRP 3125600025).

**Peta daring:** <https://sekolah.reyx.web.id/> (GitHub Pages: <https://unknownrex.github.io/sig-surabaya-sekolah/>)

## Isi halaman

- **Peta.** Rasio daya tampung SMP negeri per 100 anak usia 13–15 dan cakupan
  wilayah 800 m per kelurahan, dengan lapisan 63 SMP negeri, 283 SD negeri,
  isochrone 800 m dan 1.600 m, serta batas kecamatan.
- **Temuan.** Rasio kota 35,9 kursi per 100 anak; 98 kelurahan tanpa satu pun
  SMP negeri, dihuni 90.485 anak usia 13–15.
- **Prioritas.** Sepuluh kelurahan teratas menurut jumlah anak usia 13–15 di
  kelurahan tanpa SMP negeri, dengan cakupan 800 m dan 1.600 m.
- **Metode.** Sumber data, jaringan pejalan kaki, dan skenario 800 m.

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

- Leaflet 1.9.4 (CDN) dan Tailwind CSS v4; gaya dikompilasi ke
  `assets/tailwind.css` dan ikut disimpan, jadi halaman tidak memerlukan build
  saat dibuka.
- Data disajikan sebagai GeoJSON di `data/` dan dimuat langsung oleh `app.js`;
  `data/ringkasan.json` menyimpan angka kunci yang dipakai teks halaman.
- Peta Leaflet memakai ubin Esri World Light Gray Canvas, sedangkan batas kota,
  topeng luar kota, dan garis kelurahan digambar sebagai vektor.
- Uji coba lokal: jalankan server statis di folder ini, lalu buka `index.html`.

```
python -m http.server 8000
```

## Lisensi

Kode halaman: MIT. Data mengikuti lisensi masing-masing sumber di atas.
