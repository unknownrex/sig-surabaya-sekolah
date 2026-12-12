# Peta Sekolah Surabaya

Web GIS aksesibilitas sekolah negeri di Kota Surabaya, disusun untuk Tugas UAS
Sistem Informasi Geografis (NIM 3125600025).

**Peta daring:** <https://unknownrex.github.io/sig-surabaya-sekolah/>

## Isi peta

- Rasio daya tampung SMP negeri per 100 anak usia 13-15 per kelurahan, dan
  pilihan ukuran cakupan wilayah dalam radius 800 m.
- Titik 63 SMP negeri dan 283 SD negeri (Dapodik, semester gasal 2026/2027).
- Isochrone jaringan pejalan kaki 800 m dan 1.600 m untuk SMP negeri.
- Batas kecamatan, topeng kota, dan legenda yang dapat dibaca di ponsel.
- Klik kelurahan atau sekolah untuk melihat angka lengkapnya.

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

- Leaflet 1.9 (CDN), HTML/CSS/JavaScript tanpa build step.
- Data disajikan sebagai GeoJSON di `data/`.
- Peta dasar dirender sebagai ubin statis di dalam panel peta agar tampilan
  tetap ringan dan gelapnya menyatu dengan halaman.
- Uji coba lokal: jalankan server statis di folder ini, lalu buka `index.html`.

```
python -m http.server 8000
```

## Lisensi

Kode halaman: MIT. Data mengikuti lisensi masing-masing sumber di atas.
