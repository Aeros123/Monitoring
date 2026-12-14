# Hosting Dashboard AquaSense di InfinityFree

InfinityFree hanya mendukung **PHP / HTML / CSS / JavaScript statis** (tidak mendukung server Node.js/Next.js). Oleh karena itu, folder ini berisi versi **siap unggah** (`index.php`, `index.html`, dan `manifest.json`) dengan **tema, tata letak, grafik prediksi, statistik, dan koneksi Supabase yang sama persis** dengan versi Next.js.

## Cara Upload ke InfinityFree
1. Login ke panel **InfinityFree** $\rightarrow$ buka **File Manager** (atau FTP).
2. Masuk ke folder website domain Anda (`monitoringkualitasairpiluper.infinityfree.io/htdocs/` atau langsung `htdocs/` jika akun Anda hanya memiliki 1 domain).
3. Unggah **3 file berikut** langsung ke dalam folder `htdocs/` (hapus file default `index2.html` jika ada):
   - `index.php`
   - `index.html`
   - `manifest.json`
4. Buka `https://monitoringkualitasairpiluper.infinityfree.io` di browser laptop atau HP (mode potrait sudah responsif!).

## Catatan Penting untuk Pengiriman Data dari Wemos D1 Mini
* InfinityFree memblokir request HTTP otomatis dari mikrokontroler (dengan halaman verifikasi JavaScript browser).
* **Jangan arahkan `API_INGEST_URL` di Wemos D1 Mini ke InfinityFree.**
* Tetap arahkan `API_INGEST_URL` Wemos D1 Mini ke **Vercel** (`https://domain-vercel-anda.vercel.app/api/ingest`) agar data tersimpan aman ke **Supabase**. Dashboard di InfinityFree ini otomatis membaca data terbaru langsung dari Supabase menggunakan *Publishable key* (read-only/aman).
* Bila tabel `readings` di Supabase masih kosong, dashboard otomatis menampilkan **Mode Preview 30 Hari** (720 data simulasi).
