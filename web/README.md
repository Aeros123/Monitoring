# AquaSense Web Dashboard (Standalone)

Aplikasi web monitoring, analisis Indeks Kualitas Air (WQI), dan prediksi *time-series* 48 jam berbasis Next.js + Supabase. Folder `web/` ini berdiri sendiri dan terpisah dari folder `cad/` maupun `firmware/` sehingga dapat langsung di-push ke repositori terpisah atau di-deploy langsung ke Vercel.

## Menjalankan Secara Lokal
```powershell
npm install
npm run dev
```
Buka `http://localhost:3000`. Jika `.env.local` belum diisi, web otomatis berjalan dalam **Mode Preview 30 Hari** (720 data simulasi).

## Deploy ke Vercel
1. Salin `.env.local.example` menjadi `.env.local` (untuk lokal) atau masukkan ke **Environment Variables** di Vercel.
2. Jika deploy dari folder `web/` ini saja, biarkan **Root Directory** default (`.`). Jika deploy dari repo induk yang berisi `cad/` dan `firmware/`, atur **Root Directory = `web`**.
3. Cek `https://domain-anda.vercel.app/api/health` untuk memastikan koneksi Supabase aktif.
