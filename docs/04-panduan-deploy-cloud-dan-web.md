# Tahap 4: Panduan Setup Cloud, Web Dashboard & Engine Prediksi (100% Gratis)

Dokumen ini menjelaskan cara menghubungkan seluruh komponen perangkat lunak yang telah dibuat:
1. **Database Cloud:** Supabase PostgreSQL (`supabase/schema.sql`)
2. **Web Dashboard & API Ingest:** Next.js (`web/`) di-deploy ke Vercel
3. **Engine Analisis & Prediksi Time-Series:** Python (`analytics/forecast_and_analyze.py`) otomatis per jam via GitHub Actions

---

## 1. Setup Database di Supabase (Gratis)
1. Buat akun & proyek baru di [Supabase](https://supabase.com) (Free Tier).
2. Buka menu **SQL Editor** $\rightarrow$ **New Query**.
3. Salin seluruh isi file `supabase/schema.sql`, lalu klik **Run** untuk membuat tabel `fish_profiles`, `readings`, `forecasts`, dan `maintenance_logs`.
4. Masuk ke **Project Settings** $\rightarrow$ **API**, lalu catat:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`) — *jangan bagikan kunci ini ke kode Wemos atau publik!*

---

## 2. Deploy Web Dashboard & API ke Vercel (Gratis)
1. Push repositori proyek ini ke GitHub Anda.
2. Buka [Vercel](https://vercel.com), import repositori GitHub, dan atur **Root Directory** ke `web`.
3. Tambahkan **Environment Variables** berikut di Vercel (lihat template `web/.env.local.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `DEVICE_API_KEY` *(buat kata sandi panjang acak, misalnya `kolam-rahasia-2026-xyz`)*
   - `DEFAULT_DEVICE_ID` = `kolam-node-01`
4. Klik **Deploy**. Setelah selesai, Anda akan mendapatkan domain HTTPS (misal `https://aquasense-kolam.vercel.app`).

---

## 3. Hubungkan Wemos D1 Mini ke Server
1. Salin `firmware/water_monitor_wemos/config.h.example` menjadi `config.h`.
2. Isi `API_INGEST_URL` dengan `https://domain-vercel-anda.vercel.app/api/ingest`.
3. Isi `DEVICE_API_KEY` persis sama dengan yang dimasukkan di Vercel.
4. Lakukan kalibrasi (`CALIBRATION_MODE true`), lalu ubah ke `false` untuk mulai mencatat data tiap **1 jam** selama **30 hari**.

---

## 4. Aktifkan Prediksi Python Otomatis (GitHub Actions)
Workflow di `.github/workflows/forecast.yml` otomatis menjalankan `analytics/forecast_and_analyze.py` setiap jam untuk memperbarui tabel `forecasts` menggunakan *Holt-Winters Seasonal 24-Hour Exponential Smoothing* (`statsmodels`).

1. Di repositori GitHub Anda, buka **Settings** $\rightarrow$ **Secrets and variables** $\rightarrow$ **Actions**.
2. Tambahkan **Repository Secrets**:
   - `SUPABASE_URL` (sama dengan `NEXT_PUBLIC_SUPABASE_URL`)
   - `SUPABASE_SERVICE_ROLE_KEY`
3. Buka tab **Actions** di GitHub dan pastikan workflow **Hourly Water Quality Forecast** aktif.
4. *(Catatan)* Apabila workflow Python belum diaktifkan atau data masih baru (< 1 hari), Web Dashboard tetap menampilkan prediksi otomatis lewat engine fallback bawaan server.

---

## 5. Menjalankan Preview UI/UX Secara Lokal
```powershell
cd web
npm install
npm run dev
```
Tanpa mengisi `.env.local`, web otomatis berjalan dalam **Mode Preview 30 Hari** menggunakan dataset simulasi 720 titik data/jam sehingga seluruh grafik, WQI, deteksi anomali, profil ikan, dan export CSV dapat langsung diuji.
