# Tahap 5: Checklist Setup Cloud, Kalibrasi Hardware & Pengujian 30 Hari

Gunakan panduan bertahap ini untuk menghubungkan seluruh bagian proyek (Supabase $\leftrightarrow$ Vercel Web $\leftrightarrow$ Wemos D1 Mini $\leftrightarrow$ GitHub Actions) dan memastikannya siap beroperasi 1 bulan penuh.

---

## Langkah 1 — Setup Database Supabase (Gratis)
1. Buka proyek baru Anda di [Supabase](https://supabase.com) $\rightarrow$ **SQL Editor** $\rightarrow$ **New Query**.
2. Jalankan seluruh isi file [schema.sql](file:///c:/Users/sulta/Documents/Kuliah/semester%205/instrumentasi/UAS%20PJBL%20PIL/supabase/schema.sql).
3. Pastikan 4 tabel terbentuk di **Table Editor**: `fish_profiles` (terisi 5 preset ikan), `readings`, `forecasts`, dan `maintenance_logs`.
4. Ambil 3 kunci dari **Project Settings $\rightarrow$ API**:
   - `Project URL` $\rightarrow$ `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` $\rightarrow$ `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` $\rightarrow$ `SUPABASE_SERVICE_ROLE_KEY`

---

## Langkah 2 — Deploy Web & Verifikasi `/api/health`
1. **Keamanan Git:** File `.gitignore` sudah disiapkan agar `web/.env.local` dan `firmware/water_monitor_wemos/config.h` **tidak ikut terunggah ke GitHub**.
2. Push repositori ke GitHub, lalu import di [Vercel](https://vercel.com) dengan **Root Directory = `web`**.
3. Isi **Environment Variables** di Vercel (sesuai `web/.env.local.example`), termasuk `DEVICE_API_KEY` (buat sandi acak sendiri).
4. Setelah deploy selesai, buka `https://domain-anda.vercel.app/api/health` di browser. Pastikan hasilnya:
   ```json
   { "status": "ok", "supabaseConnected": true, "fishProfilesCount": 5 }
   ```

---

## Langkah 3 — Uji Jalur Cloud Sebelum Merakit Sensor Fisik
Jalankan simulator Wemos dari terminal laptop untuk memastikan endpoint `/api/ingest` berhasil menyimpan data ke Supabase dan muncul di dashboard:
```powershell
node scripts/simulate_wemos_ingest.mjs --url https://domain-anda.vercel.app/api/ingest --key DEVICE_API_KEY_ANDA --hours 6
```
Buka dashboard web Anda; status di header harus berubah dari *Mode Preview* menjadi **Live Supabase IoT** dengan 6 titik data terbaru.

---

## Langkah 4 — Pemeriksaan Keamanan Hardware (Sebelum Colok Wemos)
1. Setelah menyolder PCB / merakit breadboard sesuai [03-wiring-dan-kalibrasi.md](file:///c:/Users/sulta/Documents/Kuliah/semester%205/instrumentasi/UAS%20PJBL%20PIL/docs/03-wiring-dan-kalibrasi.md) dan [05-blueprint-pcb-autocad.md](file:///c:/Users/sulta/Documents/Kuliah/semester%205/instrumentasi/UAS%20PJBL%20PIL/docs/05-blueprint-pcb-autocad.md):
   - **Lepas sementara** Wemos D1 Mini dan ADS1115 dari soket header.
   - Nyalakan hanya suplai `5V DC` pada `J1`.
   - Ukur dengan multimeter:
     - Tegangan titik tengah divider **pH (`ADS A0`)** $\le 2.7\text{V}$.
     - Tegangan titik tengah divider **Turbidity (`ADS A2`)** $\le 2.5\text{V}$.
     - Tegangan pin **`VDD` ADS1115** (saat Wemos terpasang tanpa ADS1115) = `3.3V`.
2. Jika semua tegangan aman, matikan daya lalu pasang Wemos D1 Mini dan ADS1115.

---

## Langkah 5 — Kalibrasi Sensor (`CALIBRATION_MODE true`)
1. Salin `firmware/water_monitor_wemos/config.h.example` menjadi `config.h`.
2. Atur `#define CALIBRATION_MODE true`, lalu upload ke Wemos D1 Mini dan buka Serial Monitor (`115200 baud`).
3. Verifikasi 4 hal di Serial Monitor:
   - `[ADS1115] Terdeteksi di 0x48.`
   - `[DS18B20] Terdeteksi di pin D6.` (suhu air terbaca wajar, bukan fallback `27.0°C`).
   - `XKC-Y25-NPN`: tempelkan ke dinding gelas/wadah berisi air $\rightarrow$ status berubah `1 (OK)` saat ada air dan `0 (SURUT)` saat diangkat.
   - Catat nilai kalibrasi berikut lalu masukkan ke `config.h`:
     - **`PH_V_NEUTRAL`** (pada buffer pH 6.86 / 7.00) dan **`PH_V_ACID`** (pada buffer pH 4.01).
     - **`TDS_K_FACTOR`** (bandingkan dengan larutan standar 1413 µS/cm $\approx$ 707 ppm atau TDS meter referensi).
     - **`TURB_V_CLEAR`** (air minum kemasan jernih pada wadah gelap/teduh).

---

## Langkah 6 — Uji Stabilitas 24 Jam & Uji Antrean Offline (`LittleFS`)
1. Ubah `#define CALIBRATION_MODE false` di `config.h`, isi `WIFI_SSID`, `WIFI_PASSWORD`, `API_INGEST_URL`, dan `DEVICE_API_KEY`, lalu upload ulang ke Wemos.
2. **Uji Offline Buffer:** Matikan Wi-Fi / hotspot selama 1–2 siklus (atau tes dengan `SAMPLE_INTERVAL_MS` sementara `60000UL` selama 5 menit saat uji meja), pastikan Serial Monitor mencetak `[Queue] Data disimpan ke LittleFS`, lalu nyalakan Wi-Fi kembali dan pastikan muncul `[Queue] Selesai flush`.
3. Kembalikan `SAMPLE_INTERVAL_MS` ke **`3600000UL` (1 jam)**.
4. Aktifkan **GitHub Actions** (`SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` di Repository Secrets) agar `analytics/forecast_and_analyze.py` otomatis memperbarui prediksi *Holt-Winters* tiap jam.
5. Pasang perangkat di kolam ikan (probe Turbidity di tempat teduh/ruang filter, probe pH di bawah garis sensor XKC-Y25, box IP65 tertutup rapat dengan silica gel) untuk memulai **pengambilan data 30 hari penuh**.
