# Tahap 2: Desain Hardware, Skematik Koneksi & Arsitektur Kolam Ikan

Dokumen ini memfinalisasi desain teknis berdasarkan komponen pilihan Anda:
- **Mikrokontroler:** Wemos D1 Mini (ESP8266)
- **Sensor:** Turbidity, pH-4502C, TDS (DFRobot SEN0244), Non-Contact Water Level (XKC-Y25)
- **Objek Monitoring:** Air Kolam Ikan
- **Platform Cloud & Web:** Stack 100% Gratis (Free Tier)

---

## 1. Evaluasi Teknis Komponen Terpilih

### A. Kebutuhan Pin Analog vs Wemos D1 Mini
Wemos D1 Mini hanya memiliki **1 pin analog (`A0`)** dengan batas tegangan **0 – 3.2V**, sedangkan kita memiliki **3 sensor analog**:

| Sensor | Suplai Daya | Rentang Output Analog | Catatan Teknis |
| :--- | :--- | :--- | :--- |
| **pH-4502C** | 5V | 0 – 5V (pH 7 $\approx$ 2.5V) | Output bisa melebihi 3.3V saat asam kuat. Memiliki trimpot kalibrasi offset & limit. |
| **Turbidity** *(umumnya TS-300B / SEN0189)* | 5V | 0 – 4.5V (jernih $\approx$ 4.1–4.5V) | Output > 3.3V di air jernih! Wajib diturunkan atau dibaca lewat ADC 5V. |
| **TDS (SEN0244)** | 3.3V – 5.5V | **0 – 2.3V** | Sudah menggunakan sinyal AC (*anti-korosi*), sangat cocok untuk operasi 1 bulan. |

**Solusi Wajib: Modul ADC Eksternal `ADS1115` (16-Bit, 4 Channel, I2C)**
- Memberikan **4 input analog presisi tinggi (16-bit)** hanya memakai 2 pin digital Wemos (`D1` SCL & `D2` SDA).
- Disuplai **5V** dengan pengaturan gain `GAIN_TWOTHIRDS` ($\pm 6.144\text{V}$), sehingga dapat membaca output `0–4.5V` (Turbidity) dan `0–5V` (pH-4502C) **secara aman tanpa perlu resistor pembagi tegangan** pada jalur sensor.
- **Proteksi I2C:** Karena `ADS1115` disuplai 5V sedangkan pin Wemos D1 Mini bekerja di 3.3V, pasang **I2C Bi-Directional Logic Level Shifter (4-Channel)** antara `D1/D2` Wemos dan `SCL/SDA` ADS1115.

### B. Mengatasi Interferensi pH-4502C dan TDS SEN0244 di Kolam Ikan
Saat kedua probe dicelupkan ke air kolam yang sama, arus eksitasi AC dari probe TDS **SEN0244** dapat mengganggu pembacaan tegangan milivolt pada probe **pH-4502C**.

**Solusi Rancangan (Sequential Power Switching):**
- Jangan menyalakan modul pH dan TDS secara bersamaan saat membaca data.
- Gunakan **2 buah Modul MOSFET Switching** (atau **Relay 5V 2-Channel** / transistor) yang dikendalikan pin digital Wemos untuk mengatur suplai daya sensor secara bergiliran setiap 1 jam:
  1. Nyalakan **TDS (SEN0244)** $\rightarrow$ tunggu stabil 2 detik $\rightarrow$ ambil 20 sampel $\rightarrow$ **matikan TDS**.
  2. Tunggu 2 detik agar air tenang secara elektrik.
  3. Nyalakan **pH-4502C** $\rightarrow$ tunggu stabil 3 detik $\rightarrow$ ambil 20 sampel $\rightarrow$ **matikan pH** (atau biarkan pH selalu off saat jeda 1 jam).
  4. Nyalakan **Turbidity** $\rightarrow$ tunggu stabil 1 detik $\rightarrow$ ambil 20 sampel $\rightarrow$ **matikan Turbidity** (mematikan LED optik turbidity saat jeda 1 jam juga memperpanjang umur LED sensor!).
  5. Baca **XKC-Y25** (digital).

### C. Penanganan Sensor Level Air `XKC-Y25`
Sensor `XKC-Y25` dipasang di **dinding luar kolam/pipa ukur berbahan non-logam** (plastik/ember/akrilik/PVC, ketebalan maks $\approx$ 10–13 mm) sehingga tidak perlu tercelup air.
Cek label akhiran pada unit yang Anda beli karena memengaruhi wiring ke Wemos:
- **`XKC-Y25-NPN`**: Output *open-collector*. Hubungkan kabel sinyal ke pin Wemos (`D7`) + resistor *pull-up* $10\text{k}\Omega$ ke `3.3V` (aman langsung ke Wemos).
- **`XKC-Y25-V`**: Output tegangan `5V` (HIGH) / `0V` (LOW). Wajib pasang **voltage divider** (misal $10\text{k}\Omega$ & $20\text{k}\Omega$) sebelum masuk ke pin `D7` Wemos agar tegangan turun menjadi $\approx 3.3\text{V}$.
- **`XKC-Y25-PNP`**: Output mengeluarkan tegangan suplai (`5V`) saat mendeteksi air, gunakan *voltage divider* seperti tipe `-V`.

---

## 2. Daftar Komponen Tambahan yang Direkomendasikan

Agar sistem stabil berjalan **1 bulan non-stop** di kolam ikan:

| Komponen | Status | Fungsi |
| :--- | :--- | :--- |
| **ADS1115 (16-bit I2C ADC)** | **Wajib** | Menambah 4 channel analog presisi tinggi untuk pH, TDS, dan Turbidity. |
| **Logic Level Shifter I2C (4-ch)** | **Disarankan** | Melindungi pin `D1/D2` Wemos (3.3V) dari jalur I2C 5V milik ADS1115. |
| **Modul MOSFET / Relay 2–3 Ch** | **Wajib** | Memutus/menyalakan power sensor pH & TDS bergantian agar tidak saling mengganggu. |
| **DS18B20 Waterproof + R 4.7k$\Omega$** | **Sangat Disarankan** | Mengukur suhu air kolam ikan. Diperlukan untuk **kompensasi suhu otomatis pada SEN0244** dan memantau kesehatan ikan. |
| **Adaptor 5V 2A + Kabel Micro-USB / Buck** | **Wajib** | Suplai daya stabil selama 30 hari (jangan pakai powerbank). |
| **Box Waterproof (IP65) + Silica Gel** | **Wajib** | Melindungi Wemos dan PCB dari cipratan air kolam & kelembapan tinggi. |

---

## 3. Pemetaan Pin (Pinout) Wemos D1 Mini

Pemetaan ini menghindari pin sensitif proses *booting* (`D3/GPIO0`, `D4/GPIO2`, `D8/GPIO15`) agar Wemos tidak gagal menyala setelah mati lampu atau *auto-reset*.

| Pin Wemos | GPIO | Terhubung Ke | Keterangan |
| :--- | :--- | :--- | :--- |
| **5V** | - | Rail VCC 5V (Adaptor 5V) | Menyuplai ADS1115, pH-4502C, Turbidity, XKC-Y25, Relay/MOSFET |
| **3V3** | - | LV Logic Level Shifter / Pull-up | Referensi tegangan logika 3.3V |
| **G (GND)** | - | Common Ground semua modul | Semua GND wajib tersambung jadi satu |
| **D1** | GPIO5 | `SCL` (via Level Shifter) $\rightarrow$ ADS1115 | Bus I2C Clock |
| **D2** | GPIO4 | `SDA` (via Level Shifter) $\rightarrow$ ADS1115 | Bus I2C Data |
| **D5** | GPIO14 | Kontrol Power Sensor **TDS (+ Turbidity)** | Output Digital (kontrol MOSFET/Relay) |
| **D6** | GPIO12 | Kontrol Power Sensor **pH-4502C** | Output Digital (kontrol MOSFET/Relay) |
| **D7** | GPIO13 | Output Sinyal **XKC-Y25** | Input Digital (dengan pull-up / divider sesuai varian) |
| **D0** | GPIO16 | *(Opsional)* Data **DS18B20** atau **Deep Sleep RST** | Jika pakai DS18B20, bisa ditaruh di `D3` (pull-up 4.7k$\Omega$ aman untuk boot) agar `D0` bebas jika butuh Deep Sleep |

### Pemetaan Channel ADS1115
| Channel ADS1115 | Sensor | Rentang Tegangan |
| :--- | :--- | :--- |
| **A0** | **pH-4502C** (Pin `Po`) | ~0.4V – 4.5V (pH 7 $\approx$ 2.5V) |
| **A1** | **TDS SEN0244** (Pin `A`) | 0.0V – 2.3V |
| **A2** | **Turbidity** (Pin `A0` / `OUT`) | 0.0V – 4.5V (mode Analog!) |
| **A3** | *(Cadangan)* | Bisa dipakai untuk *monitoring* tegangan baterai/suplai |

> **Perhatian pada Sensor Turbidity:** Banyak modul turbidity punya switch kecil **A (Analog) / D (Digital)** di papan driver-nya. Pastikan switch digeser ke posisi **A (Analog)** agar bisa membaca nilai kekeruhan secara kontinu, bukan sekadar 0/1!

---

## 4. Penyesuaian Khusus "Air Kolam Ikan" (Analisis & Prediksi)

Untuk modul analisis di Web Dashboard, parameter kolam ikan memiliki karakteristik khusus dibanding air minum:

### A. Standar Baku Mutu Kolam Ikan (Default + Profil Ikan)
Di Web Dashboard, kita dapat menyediakan **preset profil ikan** (misal: *Umum / Nila / Lele / Koi / Gurame*) yang bisa diubah user:

| Parameter | Rentang Optimal (Air Tawar Umum) | Peringatan (*Warning*) | Kritis (*Danger*) | Makna di Kolam Ikan |
| :--- | :--- | :--- | :--- | :--- |
| **pH** | **6.5 – 8.5** | 6.0 – 6.4 atau 8.6 – 9.0 | < 6.0 atau > 9.0 | pH ekstrem membuat ikan stres & meningkatkan toksisitas amonia. |
| **TDS (ppm)** | **100 – 400 ppm** | 401 – 600 ppm | > 600 ppm | Kenaikan TDS terus-menerus menandakan akumulasi sisa pakan & kotoran. |
| **Turbidity (NTU)** | **5 – 30 NTU** *(kolam jernih)* | 31 – 60 NTU | > 60 NTU | Air terlalu keruh mengganggu insang ikan *(catatan: kolam bioflok/lele punya toleransi lebih tinggi, bisa diatur di profil Web)*. |
| **Water Level (XKC-Y25)** | **1 (Terdeteksi)** | - | **0 (Air Surut)** | Peringatan kebocoran/penguapan + menjaga probe pH tidak kering. |
| **Suhu *(jika pakai DS18B20)*** | **25°C – 30°C** | 22–24°C atau 31–32°C | < 22°C atau > 32°C | Penurunan suhu drastis memicu penyakit ikan & mengubah laju metabolisme. |

### B. Tips Penempatan Probe di Kolam Ikan (Selama 1 Bulan)
1. **Lindungi Probe Turbidity dari Cahaya Matahari Langsung:** Sensor turbidity bekerja dengan cahaya inframerah/LED; sinar matahari langsung yang menembus air akan mengacaukan pembacaan. Pasang di area teduh atau dalam pipa/ruang penenang (*sampling chamber* berlubang).
2. **Jaga Probe pH Selalu Terendam:** Letakkan ujung kaca probe pH **di bawah posisi sensor XKC-Y25**. Jika air surut melewati XKC-Y25, sistem langsung memberi notifikasi sebelum probe pH mengering dan rusak.
3. **Jadwal Pembersihan Ringan:** Di kolam ikan, lumut (*biofilm*) bisa menempel di lensa turbidity dalam 1–2 minggu. Buat fitur catatan *maintenance* di web (misal tombol "Catat Pembersihan Sensor") agar tidak mengganggu interpretasi data tren!

---

## 5. Arsitektur Cloud & Web 100% Gratis

Berikut arsitektur gratis tanpa kartu kredit yang stabil untuk berjalan 1 bulan penuh (dan seterusnya):

```text
[Wemos D1 Mini]
      |
      | (Wi-Fi HTTPS POST tiap 1 jam)
      v
[Vercel API / Supabase REST API] ---> [Supabase PostgreSQL (Free: 500MB)]
                                             ^            |
                                             |            v
[GitHub Actions (Cron 1x/hari atau 1x/jam)] -+    [Next.js Web Dashboard]
(Python: pandas + statsmodels/scikit-learn)        (Hosting Gratis di Vercel)
  -> Hitung Analisis & Prediksi 7 Hari             -> Grafik 30 Hari, WQI,
  -> Simpan hasil ke tabel `forecasts`                Prediksi & Export CSV
```

**Mengapa arsitektur ini ideal untuk UAS PJBL?**
1. **100% Gratis & Tanpa *Sleep*:** Server free-tier seperti Render/Glitch sering mati (*sleep*) jika tidak diakses, membuat Wemos gagal kirim data. **Supabase + Vercel** selalu aktif (*always-on*).
2. **Prediksi Menggunakan Python Asli:** Dengan menjalankan skrip **Python** via **GitHub Actions** (terjadwal otomatis tiap jam/hari), kita bisa memakai library data science standar industri (`pandas`, `statsmodels` untuk Holt-Winters/SARIMA, `scikit-learn`) lalu menyimpan hasil prediksinya ke database Supabase untuk langsung ditampilkan di Web!
3. **Skalabilitas Ringan:** 720 baris data/bulan hanya memakan < 1% kapasitas gratis Supabase.

---

## 6. Cek Sebelum Lanjut ke Tahap 3 (Implementasi)

Sebelum kita mulai membuat **Skematik Wiring Lengkap**, **Database Supabase**, **Firmware Wemos**, dan **Web Dashboard**, silakan konfirmasi 3 hal berikut jika barangnya sudah Anda cek:
1. **Varian XKC-Y25:** Apakah yang dibeli tipenya `XKC-Y25-NPN`, `XKC-Y25-V`, atau `XKC-Y25-PNP`? (Dan apakah pakai **1 titik** atau **2 titik** level?)
2. **Tambahan Komponen:** Apakah Anda setuju menambahkan **ADS1115** (wajib untuk 3 sensor analog di Wemos D1 Mini), **Modul Switching (MOSFET/Relay)**, dan **DS18B20** (sensor suhu air)?
3. **Model Sensor Turbidity:** Apakah modul turbidity Anda menggunakan driver papan kecil dengan switch `A/D` (3 pin output `VCC, GND, OUT`)?
