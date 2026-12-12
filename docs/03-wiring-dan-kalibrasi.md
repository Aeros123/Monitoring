# Tahap 3A: Skematik Wiring Final (Opsi A) & Panduan Kalibrasi

Dokumen ini adalah panduan perakitan fisik dan kalibrasi untuk konfigurasi final **Opsi A**:
- **Mikrokontroler:** Wemos D1 Mini (ESP8266)
- **ADC Eksternal:** ADS1115 (16-bit, 4 Channel I2C, suplai `3.3V`)
- **Sensor:** pH-4502C, TDS DFRobot SEN0244, Turbidity AB147, Non-Contact Water Level XKC-Y25-NPN, Suhu Air DS18B20 Waterproof
- **Komponen Pasif:** 5 buah Resistor $10\text{k}\Omega$ ($\frac{1}{4}\text{W}$) + 1 buah Resistor $4.7\text{k}\Omega$ *(untuk pull-up DS18B20 jika versi kabel polos)*

---

## 1. Diagram Koneksi Sistem (Opsi A + DS18B20)

```text
                       +--------------------------+
                       |   ADAPTOR 5V 2A (Stabil) |
                       +-------------+------------+
                                     |
              +----------------------+----------------------+
              | 5V (MicroUSB / Pin 5V)                      | GND (Common Ground)
              v                                             v
+---------------------------+                   +-----------------------+
|      WEMOS D1 MINI        |                   |    MODUL ADS1115      |
|                           |                   | (Alamat I2C: 0x48)    |
|  3V3 ---------------------+-----------------> | VDD                   |
|  GND ---------------------+-----------------> | GND & ADDR            |
|  D1 (GPIO5 / SCL) <-------+-----------------> | SCL                   |
|  D2 (GPIO4 / SDA) <-------+-----------------> | SDA                   |
|                           |                   |                       |
|  D5 (GPIO14) ---+         |    +------------> | A0  (pH-4502C / 2)    |
|  D6 (GPIO12) <--+-+       |    |   +--------> | A1  (TDS SEN0244)     |
|  D7 (GPIO13) <--+---+     |    |   |   +----> | A2  (Turbidity / 2)   |
+-----------------+---+-----+    |   |   |      +-----------------------+
                  | | |          |   |   |
  +---------------+ | |          |   |   +---[10k]---+---[10k]--- GND
  |                 | |          |   |               |
  | (VCC 3.3V)      | |          |   |           [AB147 Pin AO]
  v                 | |          |   |          (VCC=5V, GND=GND)
+---------------+   | |          |   |
|  TDS SEN0244  |   | |          |   +-----------[10k]---+---[10k]--- GND
|  A (0-2.3V) --+---+-+----------+                       |
+---------------+   | |                            [pH-4502C Pin Po]
                    | |                            (V+=5V, G=GND)
                    | +----[10k]---- 3V3 (Pull-up)
                    | |
                    | +--- [XKC-Y25-NPN OUT] (VCC=5V, GND=GND)
                    |
                    +----[4.7k]---- 3V3 (Pull-up DS18B20)
                    |
             [DS18B20 DATA] (VCC=3V3, GND=GND)
```

---

## 2. Tabel Wiring Lengkap (Pin ke Pin)

### A. Modul ADC `ADS1115` $\leftrightarrow$ Wemos D1 Mini
| Pin ADS1115 | Terhubung Ke | Keterangan |
| :--- | :--- | :--- |
| **VDD** | **3V3** Wemos | Wajib **3.3V** agar jalur I2C aman langsung ke Wemos tanpa *Logic Level Shifter*. |
| **GND** | **GND** | Common Ground. |
| **SCL** | **D1** (GPIO5) | I2C Clock. |
| **SDA** | **D2** (GPIO4) | I2C Data. |
| **ADDR** | **GND** | Mengunci alamat I2C ke `0x48`. |
| **A0** | Titik tengah divider **pH-4502C** | Tegangan terbagi 2 ($0–2.5\text{V}$). |
| **A1** | Pin `A` (Signal) **TDS SEN0244** | Langsung tanpa divider ($0–2.3\text{V}$). |
| **A2** | Titik tengah divider **Turbidity AB147** | Tegangan terbagi 2 ($0–2.25\text{V}$). |
| **A3** | *(Kosong / Tidak dipakai)* | Boleh dihubungkan ke `GND` melalui resistor atau dibiarkan tak terhubung. |

### B. Pembagi Tegangan (*Voltage Divider* 1:1) dengan 4 Resistor $10\text{k}\Omega$
Karena `ADS1115` disuplai `3.3V`, tegangan input di `A0–A3` **tidak boleh melebihi $3.3\text{V}$**.

1. **Untuk `pH-4502C` (Pin `Po`, maks 5V):**
   ```text
   Pin Po (pH-4502C) ----[ R1 = 10kΩ ]----+----[ R2 = 10kΩ ]---- GND
                                          |
                                     ADS1115 A0
   ```
   - Tegangan di `A0` = $\frac{1}{2} \times V_{Po}$ (maks $\approx 2.5\text{V}$, sangat aman).
   - Firmware otomatis mengalikan nilai pembacaan `A0` dengan `2.0` untuk mendapatkan nilai asli `Po`.

2. **Untuk `Turbidity AB147` (Pin `AO`, maks 4.5V):**
   ```text
   Pin AO (AB147) -------[ R3 = 10kΩ ]----+----[ R4 = 10kΩ ]---- GND
                                          |
                                     ADS1115 A2
   ```
   - Tegangan di `A2` = $\frac{1}{2} \times V_{AO}$ (maks $\approx 2.25\text{V}$, sangat aman).
   - Firmware otomatis mengalikan nilai pembacaan `A2` dengan `2.0` untuk mendapatkan nilai asli `AO`.

### C. Koneksi Tiap Sensor
| Sensor | Pin Sensor | Terhubung Ke | Catatan |
| :--- | :--- | :--- | :--- |
| **pH-4502C** | `V+` | **5V** (Rail 5V) | Butuh suplai 5V stabil. |
| | `G` (kedua pin GND) | **GND** | Sambungkan GND daya dan GND sinyal ke Common Ground. |
| | `Po` | Masuk ke $R_1$ divider $\rightarrow$ `ADS1115 A0` | Jangan sambungkan ke `Do` atau `To`. |
| **TDS SEN0244** | `+` (VCC) | **D5** (GPIO14) Wemos | Suplai $3.3\text{V}$ ($3–6\text{ mA}$). Wemos mematikan TDS saat membaca pH agar tidak interferensi! |
| | `-` (GND) | **GND** | Common Ground. |
| | `A` (Signal) | **ADS1115 A1** | Output maks $2.3\text{V}$, aman langsung masuk `ADS1115`. |
| **Turbidity AB147** | `VCC` | **5V** (Rail 5V) | Arus $30–40\text{ mA}$, ambil dari rail 5V, **jangan** dari pin GPIO. |
| | `GND` | **GND** | Common Ground. |
| | `AO` | Masuk ke $R_3$ divider $\rightarrow$ `ADS1115 A2` | Pastikan pakai pin `AO` (Analog), bukan `DO`. |
| **XKC-Y25-NPN** | VCC *(umumnya Cokelat)* | **5V** (Rail 5V) | **Cek stiker/manual warna kabel unit Anda** sebelum menyalakan daya! |
| | GND *(umumnya Biru)* | **GND** | Common Ground. |
| | OUT *(umumnya Hitam)* | **D7** (GPIO13) Wemos + `[R5 10kΩ]` ke **3V3** | Logika NPN: `LOW` = ada air, `HIGH` = air habis/surut. |
| | Mode *(umumnya Kuning)* | *(Biarkan kosong)* | Mode sensitivitas standar (High level output = air terdeteksi sebagai aktif NPN). |
| **DS18B20 Waterproof** | VCC *(umumnya Merah)* | **3V3** Wemos | Suplai $3.3\text{V}$ agar sinyal OneWire aman untuk Wemos. |
| | GND *(umumnya Hitam)* | **GND** | Common Ground. |
| | DATA *(umumnya Kuning/Putih)* | **D6** (GPIO12) Wemos + `[R6 4.7kΩ]` ke **3V3** | Resistor $4.7\text{k}\Omega$ wajib jika kabel polos; lewati jika sudah pakai modul adaptor ber-resistor. |

---

## 3. Pengecekan Keamanan Sebelum Dinyalakan (Wajib!)

1. **Cek Tegangan dengan Multimeter Sebelum Memasang Kabel ke `ADS1115`:**
   - Nyalakan hanya jalur `5V` + sensor `pH-4502C` & `AB147` (cabut dulu kabel ke `A0` dan `A2` ADS1115).
   - Ukur tegangan di titik tengah kedua *voltage divider* terhadap `GND`. Pastikan keduanya **$\le 3.0\text{V}$** (sekitar $1.2\text{V}–2.5\text{V}$). Jika terbaca $> 3.3\text{V}$, cek ulang sambungan resistor ke `GND`.
2. **Cek Polaritas Kabel `XKC-Y25-NPN`:**
   - Beberapa pabrik memakai kombinasi Cokelat/Biru/Hitam/Kuning, ada pula Merah/Hitam/Kuning/Biru. Selalu cocokan dengan diagram pada kemasan unit Anda.

---

## 4. Panduan Kalibrasi Sensor

Sebelum menjalankan pengambilan data selama 1 bulan, lakukan kalibrasi berikut (kode firmware menyediakan mode serial monitor untuk melihat tegangan mentah `V_raw`):

### A. Kalibrasi Sensor `pH-4502C` (2 Tahap)
1. **Setel Titik Tengah (`Po` $\approx 2.50\text{V}$):**
   - Lepas probe BNC dari modul `pH-4502C`, lalu **hubung-singkatkan** (*short*) pin tengah BNC dengan ring luar BNC (atau pakai tutup short BNC jika ada).
   - Buka Serial Monitor, lihat pembacaan `ph_voltage`. Putar **potensiometer yang paling dekat dengan konektor BNC** perlahan hingga `ph_voltage` terbaca mendekati **`2.50 V`**.
   - Lepas *short* dan pasang kembali probe pH.
2. **Kalibrasi 2 Titik (Larutan Buffer pH 4.01 & pH 6.86/7.00):**
   - Bilas probe dengan air akuades/mineral dan keringkan perlahan dengan tisu (jangan digosok).
   - Celupkan probe ke larutan **pH 6.86** (atau 7.00), tunggu 1–2 menit hingga stabil, catat nilai `ph_voltage` sebagai **`PH_V_NEUTRAL`** (misal `2.52 V`).
   - Bilas probe, celupkan ke larutan **pH 4.01**, tunggu stabil, catat nilai `ph_voltage` sebagai **`PH_V_ACID`** (misal `3.05 V`).
   - Masukkan kedua nilai tersebut ke `config.h` pada firmware. Rumus garis lurus otomatis menghitung *slope* dan *offset* secara akurat!

### B. Kalibrasi Sensor `TDS SEN0244`
1. Siapkan air dengan nilai TDS yang diketahui (misalnya larutan kalibrasi **1413 µS/cm $\approx$ 707 ppm**, atau bandingkan dengan TDS meter genggam di air keran/kolam).
2. Celupkan probe `SEN0244` dan probe suhu `DS18B20` ke wadah yang sama, lihat nilai `tds_ppm` dan `Suhu` di Serial Monitor (firmware otomatis melakukan kompensasi suhu real-time dari `DS18B20`!).
3. Hitung faktor kalibrasi:
   $$K = \frac{\text{Nilai TDS Referensi (ppm)}}{\text{Nilai TDS Terbaca Sebelum Kalibrasi}}$$
4. Masukkan nilai $K$ (default `1.0`) ke `TDS_K_FACTOR` di `config.h`.

### C. Verifikasi Sensor Suhu `DS18B20`
1. Bandingkan pembacaan `Suhu` di Serial Monitor dengan termometer air referensi (jika tersedia).
2. Bila ada selisih tetap (misal terbaca $0.5^\circ\text{C}$ lebih tinggi/rendah), atur nilai koreksi `TEMP_OFFSET_C` di `config.h`.

### D. Kalibrasi Sensor `Turbidity AB147`
1. **Air Jernih (`0 NTU` / Air Minum Kemasan):**
   - Celupkan bagian ujung optik sensor (jangan sampai menenggelamkan papan sambungan kabel di bagian atas probe!) ke air jernih di wadah gelap/teduh.
   - Catat nilai `turbidity_voltage` sebagai **`TURB_V_CLEAR`** (biasanya `4.00 V – 4.30 V`).
2. **Air Keruh Referensi:**
   - Karena kurva kekeruhan pada modul AB147/TS-300B bersifat kuadratik terhadap tegangan, siapkan 1 sampel air kolam keruh (atau estimasi perbandingan air kopi/tanah liat encer) untuk memastikan selisih tegangan terlihat jelas.
   - *Catatan:* Di firmware dan dashboard, kita tetap menyimpan **`turbidity_voltage`** mentah sehingga bila nanti Anda melakukan kalibrasi dengan turbidimeter lab, seluruh data 1 bulan tetap bisa dikalkulasi ulang.

### E. Pengujian `XKC-Y25-NPN`
1. Tempelkan sensor di sisi luar dinding kolam/ember plastik (bersihkan permukaan dinding agar menempel rata).
2. Saat air berada di ketinggian sensor, LED indikator di belakang sensor `XKC-Y25` menyala dan Serial Monitor menampilkan `Water Level: OK (1)`.
3. Jika tidak terdeteksi pada dinding yang agak tebal, buka penutup belakang kecil di `XKC-Y25` dan putar trimpot sensitivitasnya perlahan dengan obeng kecil.
