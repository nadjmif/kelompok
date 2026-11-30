# Peta OpenLayers dengan Supabase

## Konfigurasi Supabase

1. Salin `.env.example` menjadi `.env.local`.
2. Isi `VITE_SUPABASE_URL` dengan Project URL Supabase dan `VITE_SUPABASE_ANON_KEY` dengan publishable key (atau anon key lama).
3. Jika nama kolom geometri bukan `geom`, ubah variabel geometri untuk tabel terkait.
4. Jalankan `npm start`. Setelah mengubah file env, mulai ulang server Vite.

Frontend mengambil kolom berikut dari tabel Supabase:

- `spatial_point`: `nama`, `jenis_fasilitas`, `kapasitas_pelayanan`, `jam_operasional`, `foto`
- `spatial_polyline`: `nama_jalan`, `kelas_jalan`, `kondisi`, `aksesibilitas`
- `spatial_polygon`: `nama`, `zona`, `rentang_jarak`, `luas_ha_survei`, `jumlah_fasilitas_survei`

Setiap tabel juga harus memiliki kolom geometri GeoJSON (default: `geom`) dalam koordinat EPSG:4326. Jika PostGIS mengembalikan geometri sebagai WKB, buat view atau RPC yang menyajikan geometri sebagai GeoJSON terlebih dahulu. Status pemuatan/error tiap tabel ditampilkan di atas peta.

Gunakan checkbox di kiri atas peta untuk menampilkan atau menyembunyikan layer point, polyline, dan polygon secara terpisah. Titik fasilitas memakai ikon rumah sakit dari `icon/hospital.png`; checkbox Point juga mengendalikan ikon tersebut.

## Catatan implementasi

| Komponen | Status | Catatan |
| --- | --- | --- |
| Supabase REST API (PostgREST) untuk membaca data | Digunakan dan sudah diuji | Frontend membaca `spatial_point`, `spatial_polyline`, dan `spatial_polygon` lewat `/rest/v1/` dengan publishable/anon key. Pengujian browser berhasil memuat 38 point, 10 polyline, dan 5 polygon. Geometri diharapkan sebagai GeoJSON (objek atau string JSON) berkoordinat EPSG:4326 dari kolom `geom` secara default; jika format/namanya berbeda di deployment, sesuaikan kolom atau sajikan GeoJSON melalui view/RPC. |
| OpenLayers: basemap, tiga layer, simbolisasi | Diimplementasikan | Menggunakan basemap OpenStreetMap dan tiga layer Supabase. Point memakai ikon rumah sakit, polyline garis oranye, dan polygon isi hijau transparan; fitur dapat diklik untuk melihat atributnya. |
| Filter layer berdasarkan kategori atau atribut | Sebagian diimplementasikan | Checkbox menampilkan/menyembunyikan layer berdasarkan tipe geometri (point, polyline, polygon). Filter berdasarkan nilai atribut di dalam layer, misalnya `jenis_fasilitas` atau `zona`, belum dibuat. |

Jangan masukkan `service_role` / secret key ke `.env.local` untuk aplikasi frontend. Variabel `VITE_*` masuk ke bundle browser dan dapat dibaca pengguna. Gunakan publishable/anon key bersama Row Level Security (RLS) dan kebijakan SELECT yang sesuai. Jika akses memang memerlukan service key, akseskan melalui backend/server tepercaya, bukan browser.

## Menjalankan aplikasi

```sh
npm install
npm start
```

Build untuk deployment:

```sh
npm run build
npm run serve
```
