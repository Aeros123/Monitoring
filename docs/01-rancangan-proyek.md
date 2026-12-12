# Rancangan Sistem Monitoring, Analisis, dan Prediksi Kualitas Air Berbasis IoT

Dokumen ini adalah rancangan awal (**Tahap 1**) untuk proyek UAS PJBL Instrumentasi. Rancangan disusun agar dapat ditinjau satu per satu sebelum memilih komponen final, membuat wiring diagram, dan menulis kode.

---

## 1. Ringkasan Kebutuhan Sistem

| Aspek | Spesifikasi |
| :--- | :--- |
| **Tujuan** | Memantau kualitas air secara kontinu, menyimpan data historis ke cloud, melakukan analisis kualitas air, dan memprediksi tren ke depan. |
| **Durasi Pengambilan Data** | Minimal **1 bulan (30 hari)** non-stop. |
| **Interval Sampling** | Setiap **1 jam** sekali (~24 sampel/hari, total **~720 sampel/bulan**). |
| **Mikrokontroler** | Keluarga **Wemos** (ESP8266 / ESP32 — *tipe pasti menunggu konfirmasi*). |
| **Sensor Utama** | 1. Sensor Turbidity (Kekeruhan)<br>2. Non-contact Water Level Sensor<br>3. Sensor pH<br>4. Sensor TDS |
| **Platform** | IoT Cloud Database + Web Dashboard (Visualisasi, Analisis, dan Prediksi). |

---

## 2. Roadmap Pengerjaan Bertahap

1. **Tahap 1 — Skema & Rancangan Sistem *(Saat Ini)***
   - Menentukan arsitektur end-to-end, struktur data, dan mengidentifikasi kendala teknis instrumentasi (pin ADC, level tegangan, interferensi sensor).
   - Memilih jenis/tipe pasti Wemos dan masing-masing sensor.
2. **Tahap 2 — Desain Rangkaian & Skematik Hardware**
   - Menentukan pinout pasti, pengkondisian sinyal (ADC eksternal/voltage divider/level shifter), serta manajemen daya sensor untuk operasi 30 hari.
3. **Tahap 3 — Perancangan Cloud, Database & API**
   - Menyiapkan database cloud, skema tabel time-series, dan endpoint penerimaan data dari Wemos.
4. **Tahap 4 — Pengembangan Firmware Wemos**
   - Pembacaan sensor, filtering noise (median/moving average), rumus kalibrasi, sinkronisasi waktu (NTP), buffer lokal jika WiFi putus, dan pengiriman tiap 1 jam.
5. **Tahap 5 — Web Dashboard, Modul Analisis & Prediksi**
   - Tampilan grafik real-time & historis, perhitungan Indeks Kualitas Air (WQI) / status ambang batas, serta pemodelan prediksi berbasis data 1 bulan.
6. **Tahap 6 — Kalibrasi, Pengujian & Running 1 Bulan**
   - Kalibrasi probe dengan larutan standar (buffer pH 4.01 / 6.86 / 9.18, larutan kalibrasi TDS, uji kekeruhan), uji stabilitas 24 jam, lalu deployment 30 hari.

---

## 3. Arsitektur Sistem (End-to-End)

```text
+-------------------------------------------------------------------+
|                     1. HARDWARE / NODE SENSOR                     |
|                                                                   |
|  [Sensor pH] --------+                                            |
|  [Sensor TDS] -------+--> [Kontrol Daya / Switching]*             |
|  [Sensor Turbidity] -+--> [ADC 16-bit ADS1115 / Pembagi Tegangan] |
|  [Non-Contact Level] ---> [Pin Digital + Level Shifter/Pull-up]   |
|                                   |                               |
|                                   v                               |
|                        [Mikrokontroler Wemos]                     |
|                    (NTP Sync + Filter + Buffer)                   |
+-------------------------------------------------------------------+
                                    |
                          Wi-Fi (HTTPS / MQTT)
                            Setiap 1 Jam
                                    v
+-------------------------------------------------------------------+
|                      2. CLOUD & STORAGE LAYER                     |
|                                                                   |
|  [API Ingest / Broker] ---> [Cloud Database (Time-Series/SQL)]    |
|                             (Simpan nilai terkalibrasi + raw ADC) |
+-------------------------------------------------------------------+
                                    |
                                    v
+-------------------------------------------------------------------+
|                 3. ANALYTICS & PREDICTION ENGINE                  |
|                                                                   |
|  - Statistik (Min, Max, Mean, Std Dev per hari/minggu/bulan)      |
|  - Evaluasi Baku Mutu & Indeks Kualitas Air (WQI)                 |
|  - Deteksi Anomali / Drift                                        |
|  - Time-Series Forecasting (Prediksi pH, TDS, Kekeruhan)          |
+-------------------------------------------------------------------+
                                    |
                                    v
+-------------------------------------------------------------------+
|                        4. WEB APPLICATION                         |
|                                                                   |
|  - Dashboard Monitoring (Live Status & Grafik 30 Hari)            |
|  - Panel Hasil Analisis & Rekomendasi Status Air                  |
|  - Grafik Hasil Prediksi & Peringatan Dini                        |
|  - Export Data (CSV / Excel) untuk Laporan PJBL                   |
+-------------------------------------------------------------------+
```

---

## 4. Analisis Teknis Instrumentasi & Poin Pengecekan Hardware

Bagian ini **penting dicek** saat Anda mencari tipe dan spesifikasi sensor serta board Wemos:

### A. Keterbatasan Pin Analog pada Wemos
- **Turbidity, pH, dan TDS** umumnya memiliki keluaran **sinyal analog** (membutuhkan **3 pin ADC**).
- Jika menggunakan **Wemos D1 Mini (ESP8266)**: Board ini **hanya memiliki 1 pin Analog (`A0`)**. Anda **wajib** menambahkan modul multiplexer/ADC eksternal seperti **ADS1115** (4 channel, 16-bit, komunikasi I2C hanya butuh 2 pin `D1/D2`). Penggunaan ADS1115 juga membuat pembacaan jauh lebih presisi dan stabil dibanding ADC bawaan mikrokontroler.
- Jika menggunakan **Wemos D1 R32 (ESP32)**: Memiliki banyak pin ADC, namun harus menggunakan pin **ADC1** (GPIO 32–39) karena pin ADC2 tidak bisa dipakai bersamaan dengan WiFi. Selain itu, ADC ESP32 kurang linear di batas atas/bawah sehingga ADS1115 tetap sangat disarankan.

### B. Tegangan Kerja & Proteksi Pin (5V vs 3.3V)
- Pin logika dan ADC pada Wemos (ESP8266/ESP32) bekerja di **3.3V**.
- Mayoritas modul sensor pH, Turbidity, dan Non-Contact Water Level membutuhkan suplai **5V**, dan tegangan outputnya bisa mencapai **4V–5V**.
- Menghubungkan output >3.3V langsung ke pin Wemos berisiko merusak mikrokontroler. Solusinya adalah menggunakan **pembagi tegangan (voltage divider)** atau **logic level shifter**, serta menyuplai sensor dan ADS1115 dengan **5V** + **I2C level shifter** (atau pembagi tegangan di input analog).

### C. Interferensi Listrik antara Sensor pH dan TDS
- Sensor **TDS** mengukur konduktivitas listrik air dengan menginjeksikan sinyal AC ke dalam air.
- Sensor **pH** membaca potensial elektrokimia sangat kecil (orde milivolt, impedansi sangat tinggi).
- Jika kedua probe dicelupkan ke wadah air yang sama dan menyala bersamaan, **TDS akan mengganggu pembacaan pH** (nilai pH bisa melonjak atau tidak stabil).
- **Solusi pada Rancangan**:
  1. Membaca sensor secara **bergantian (sequential power switching)** menggunakan MOSFET/transistor/relay kecil atau pin kontrol VCC sensor: nyalakan TDS -> stabilisasi -> baca -> **matikan TDS** -> tunggu 1–2 detik -> baca pH -> baca Turbidity.
  2. Atau menggunakan modul isolator sinyal (*ground/power isolator*) khusus untuk probe pH/TDS jika tersedia.

### D. Tipe Non-Contact Water Level Sensor
- Saat mencari sensor ini (misal seri **XKC-Y25**), perhatikan akhiran tipenya karena cara pembacaannya berbeda:
  - **XKC-Y25-NPN**: Output *open-collector*, sangat mudah dihubungkan ke Wemos 3.3V menggunakan resistor *pull-up* ke 3.3V.
  - **XKC-Y25-V**: Output tegangan High/Low (5V/0V), perlu pembagi tegangan sebelum masuk ke Wemos 3.3V.
  - **XKC-Y25-PNP**: Output positif saat aktif.
- Pertimbangkan juga apakah Anda hanya butuh **1 sensor** (misal mendeteksi air habis/cukup) atau **2–3 sensor** (misal level Rendah, Sedang, Penuh).

### E. Rekomendasi Tambahan untuk Akurasi & Durabilitas 1 Bulan
1. **Sensor Suhu Air (DS18B20 Waterproof)** *(Opsional tapi sangat direkomendasikan)*: Nilai **TDS** dan **pH** dipengaruhi suhu air. Dengan suhu terukur, firmware dapat melakukan **kompensasi suhu otomatis (ATC)** sehingga hasil analisis & prediksi jauh lebih valid secara ilmiah.
2. **Ketahanan Probe 30 Hari**:
   - Pastikan modul **TDS** yang dipilih menggunakan eksitasi **AC** (bukan DC terus-menerus) agar elektroda probe tidak cepat berkarat/terkorosi selama 1 bulan.
   - Probe **pH** standar memiliki cairan referensi di dalamnya; hindari probe mengering (gunakan non-contact level sensor sebagai pengingat bila air surut di bawah batas probe!).
3. **Reliabilitas Sistem Selama 1 Bulan**:
   - Gunakan **adaptor 5V (1A–2A)** yang stabil (hindari powerbank karena fitur *auto-shutoff* saat arus rendah).
   - Aktifkan **Watchdog Timer** di kode Wemos agar perangkat otomatis reset jika terjadi hang.
   - Simpan data cadangan sementara di memori internal Wemos (**LittleFS**) bila WiFi/internet terputus, lalu kirim otomatis saat WiFi tersambung kembali.

---

## 5. Rancangan Struktur Data (Sampling per 1 Jam)

Setiap 1 jam sekali, Wemos disarankan mengirim paket data JSON seperti berikut:

```json
{
  "device_id": "water-node-01",
  "recorded_at": "2026-12-08T19:00:00+07:00",
  "sensors": {
    "ph": 7.12,
    "tds_ppm": 245.5,
    "turbidity_ntu": 3.4,
    "water_level": 1,
    "temperature_c": 26.8
  },
  "raw": {
    "ph_voltage": 2.48,
    "tds_voltage": 1.12,
    "turbidity_voltage": 3.95
  },
  "meta": {
    "wifi_rssi": -62,
    "sample_count": 20
  }
}
```

> **Catatan Desain Penting**: Menyimpan nilai `raw` (tegangan/ADC) bersamaan dengan nilai terkalibrasi sangat berguna. Jika di tengah jalan atau di akhir bulan Anda menemukan faktor kalibrasi perlu diperbaiki, seluruh data historis 1 bulan tetap bisa dihitung ulang tanpa mengulang pengambilan data!

---

## 6. Rancangan Analisis & Prediksi Data

Dengan frekuensi **1 jam selama 30 hari (~720 data point)**, sistem dapat menjalankan dua lapisan kecerdasan:

### A. Modul Analisis Kualitas Air
1. **Analisis Statistik**: Tren per jam, rata-rata harian (*daily moving average*), nilai minimum/maksimum, dan varians mingguan.
2. **Evaluasi Baku Mutu & Indeks Kualitas Air (WQI)**: Membandingkan pH, TDS, dan Turbidity terhadap ambang batas standar sesuai objek air (misal standar air minum/bersih Permenkes atau standar budidaya ikan).
3. **Deteksi Anomali**: Mendeteksi lonjakan tiba-tiba (misal kekeruhan naik drastis atau pH turun di luar rentang normal) dan memberi tanda peringatan di web.

### B. Modul Prediksi (Forecasting)
Karena data memiliki pola harian (diurnal, misalnya perubahan suhu siang vs malam memengaruhi pH dan TDS) serta tren jangka panjang selama 30 hari, metode yang cocok:
1. **Fase Awal (Data < 7 hari)**: *Simple/Exponential Moving Average* & *Linear Trend* untuk estimasi jangka pendek (6–24 jam ke depan).
2. **Fase Penuh (Data 14–30 hari / 336–720 titik)**:
   - **Time-Series Forecasting**: *Holt-Winters (Triple Exponential Smoothing)*, *SARIMA*, atau *Prophet* untuk memprediksi nilai pH, TDS, dan Turbidity **24 jam hingga 7 hari ke depan**.
   - **Machine Learning Regresi** (misal *Random Forest / XGBoost / Linear Regression* dengan fitur lag waktu & jam) jika ingin melihat korelasi antar parameter (misal pengaruh perubahan suhu/level air terhadap TDS dan pH).
   - **Prediksi Batas Aman (*Time-to-Threshold*)**: Estimasi kapan kualitas air berpotensi melewati ambang batas tidak layak jika tren saat ini berlanjut.

---

## 7. Opsi Arsitektur Web & Cloud (Untuk Dipilih)

| Opsi | Komponen Cloud & Backend | Frontend Web | Kelebihan |
| :--- | :--- | :--- | :--- |
| **Opsi 1 (Rekomendasi Utama)** | **Supabase** (PostgreSQL + REST API) + **Python Service** (FastAPI / script analisis & prediksi) | **Next.js** / React + Charting (Recharts / Chart.js) | Gratis (free tier luas), database SQL sangat rapi untuk query time-series 1 jam, dan Python sangat kuat untuk analisis statistik & prediksi (statsmodels/scikit-learn/Prophet). |
| **Opsi 2 (Cepat & Real-time)** | **Firebase** (Firestore / Realtime DB) + Cloud Functions / Python Worker | React / Vue / HTML+JS | Sangat mudah dihubungkan ke Wemos, update dashboard instan tanpa refresh. |
| **Opsi 3 (Klasik / Mandiri)** | Backend **Python (FastAPI / Flask)** + PostgreSQL/SQLite | Next.js atau Dashboard Web terintegrasi | Kontrol penuh di satu server, cocok jika ingin di-deploy di VPS atau PaaS (Render/Railway/Vercel). |

---

## 8. Daftar Pertanyaan / Pengecekan untuk Tahap Berikutnya

Silakan cek dan tentukan beberapa hal berikut sembari mencari tipe sensor:
1. **Board Wemos apa yang dipakai?** (Wemos D1 Mini ESP8266, Wemos D1 R32 ESP32, atau lainnya?)
2. **Tipe & spesifikasi tiap sensor** setelah Anda menemukannya (terutama tipe output **Non-Contact Water Level** dan versi modul **pH / TDS / Turbidity**).
3. **Berapa titik sensor level air** yang ingin dipasang? (1 sensor saja atau 2–3 sensor untuk level Low/Mid/High?)
4. **Objek air apa yang dipantau?** (Air tandon/PDAM, air minum, kolam ikan/akuakultur, limbah, atau sampel khusus?) — *untuk menentukan standar baku mutu pada modul analisis.*
5. **Apakah ingin menambah sensor pendukung** seperti **ADS1115** (sangat disarankan jika pakai D1 Mini) dan **DS18B20** (suhu air)?
6. **Preferensi teknologi Web & Cloud** (dari 3 opsi di atas atau punya preferensi platform sendiri?).
