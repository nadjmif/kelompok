# WebGIS Fasilitas Kesehatan

## Konfigurasi Supabase

1. Salin `.env.example` menjadi `.env.local`.
2. Isi `VITE_SUPABASE_URL` dengan Project URL Supabase dan `VITE_SUPABASE_ANON_KEY` dengan publishable key (atau anon key lama).
3. Isi `VITE_SUPABASE_STORAGE_BUCKET` dengan nama bucket Storage publik yang disiapkan untuk foto fasilitas. Pengaturan ini hanya diperlukan untuk unggah foto.
4. Jika nama kolom geometri bukan `geom`, ubah variabel geometri untuk tabel terkait.
5. Jalankan `npm start`. Setelah mengubah file env, mulai ulang server Vite.

Frontend mengambil kolom berikut dari tabel Supabase:

- `spatial_point`: `gid`, `source_id`, `nama`, `jenis_fasilitas`, `kapasitas_pelayanan`, `jam_operasional`, `kelengkapan_layanan`, `jarak_jalan_utama`, `foto`, dan kolom geometri.
- `spatial_polyline`: key internal `id` pada project Supabase yang diuji (atau `gid` bila tabel sudah memakai nama tersebut), `source_id`, `nama`, `nama_jalan`, `kelas_jalan`, `kondisi`, `panjang_km_survei`, `aksesibilitas`, dan kolom geometri.
- `spatial_polygon`: `gid`, `source_id`, `nama`, `nama_area`, `zona`, `radius_m_survei`, `luas_ha_survei`, `rentang_jarak`, `jumlah_fasilitas_survei`, dan kolom geometri.

Setiap tabel harus memiliki kolom geometri PostGIS yang dapat dibaca sebagai GeoJSON (default: `geom`) dalam koordinat EPSG:4326. Jika API mengembalikan geometri dalam format lain, sajikan GeoJSON dari view/RPC yang sesuai. Status pemuatan/error tiap tabel ditampilkan pada halaman peta.

## Navigasi dan manajemen data

Header menyediakan halaman Beranda, Peta, Kelola Data, dan Tentang. Halaman Kelola Data menyediakan tab fasilitas (point), jalan (LineString), dan area/zona (Polygon), pencarian, pagination, tambah, edit, hapus dengan konfirmasi, serta **Peta** untuk memusatkan objek pada map. Form memilih/menggambar geometri pada peta yang sama; titik memakai klik, sedangkan garis dan polygon diselesaikan dengan klik ganda. Perubahan berhasil ditulis ke Supabase sebelum sumber layer peta dan tabel dimuat ulang. Key internal dibaca dari konfigurasi tabel (`gid`, atau `id` untuk `spatial_polyline` pada project yang diuji); `source_id` bukan key CRUD.

Geometri ditulis sebagai EWKT `SRID=4326;...` melalui PostgREST sehingga input PostGIS dapat mengonversi geometri secara eksplisit; aplikasi tidak mengirim objek GeoJSON mentah ke kolom geometry. Tidak ada perubahan skema atau fungsi SQL yang diperlukan selama kolom `geom` bertipe PostGIS dan menerima input EWKT.

Foto fasilitas diunggah sebagai file ke bucket Storage yang dikonfigurasi, lalu URL publiknya disimpan pada kolom `foto`. Foto lama dipertahankan ketika edit tanpa memilih file baru. Bucket perlu disiapkan sebagai public agar URL gambar yang disimpan dapat dibaca oleh peta.

## Izin dan keamanan Supabase

Aplikasi hanya memakai publishable/anon key di browser; jangan masukkan `service_role` atau password database ke file frontend. Supabase RLS harus mengizinkan operasi SELECT, INSERT, UPDATE, dan DELETE yang memang dibutuhkan pada tiga tabel. Operasi upload juga memerlukan kebijakan Storage yang sesuai pada bucket; kebijakan baca harus cocok dengan jenis bucket. Jangan membuka akses tulis ke `anon` secara luas hanya untuk membuat CRUD berjalan. Jika kebijakan RLS/Storage belum mengizinkan operasi, aplikasi menampilkan error dari Supabase—konfigurasikan izin terbatas atau tambahkan autentikasi sebelum dipakai oleh pengguna. Tidak ada kebijakan keamanan yang diubah otomatis oleh aplikasi.

## Catatan implementasi

| Komponen | Status | Catatan |
| --- | --- | --- |
| Header dan halaman | Diimplementasikan | Navigasi responsif Beranda, Peta, Kelola Data, dan Tentang. |
| Peta OpenLayers | Diimplementasikan | Basemap, point, polyline, polygon, filter fasilitas, popup, dan pemusatan objek dari tabel. |
| CRUD Supabase | Diimplementasikan | PostgREST menggunakan `gid` sebagai key; keberhasilan operasi bergantung pada skema, izin RLS, dan format output geometri di project Supabase. Belum diverifikasi terhadap project live. |
| Drawing geometri | Diimplementasikan | Point, LineString, dan Polygon ditulis sebagai EWKT ber-SRID 4326. |
| Foto fasilitas | Memerlukan konfigurasi project | Memerlukan nama bucket dan izin Storage yang sesuai; key service tidak digunakan. |

Jangan masukkan `service_role` / secret key ke `.env.local` untuk aplikasi frontend. Variabel `VITE_*` masuk ke bundle browser dan dapat dibaca pengguna. Jika akses yang diperlukan tidak aman diberikan ke browser, pindahkan operasi tersebut ke backend/server tepercaya.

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
