# Blueprint PCB untuk AutoCAD (`water_monitor_pcb.dxf`)

Blueprint PCB telah dibuat dalam format standar **AutoCAD ASCII DXF (R12 / AC1009, satuan Milimeter)** agar dapat langsung dibuka di semua versi AutoCAD, AutoCAD Web, LibreCAD, QCAD, maupun diimpor ke software PCB (EasyEDA/KiCad).

---

## 1. File yang Tersedia
* **File CAD Utama (AutoCAD):** [water_monitor_pcb.dxf](file:///c:/Users/sulta/Documents/Kuliah/semester%205/instrumentasi/UAS%20PJBL%20PIL/cad/water_monitor_pcb.dxf)
* **Preview Visual (Bisa dibuka langsung di Browser):** [water_monitor_pcb_preview.svg](file:///c:/Users/sulta/Documents/Kuliah/semester%205/instrumentasi/UAS%20PJBL%20PIL/cad/water_monitor_pcb_preview.svg)
* **Skrip Generator + DRC (Design Rule Check):** [generate_pcb_dxf.py](file:///c:/Users/sulta/Documents/Kuliah/semester%205/instrumentasi/UAS%20PJBL%20PIL/cad/generate_pcb_dxf.py)

---

## 2. Spesifikasi Dimensi PCB
* **Ukuran Board:** `90.00 mm × 70.00 mm` (muat ke dalam *junction box* waterproof IP65 ukuran `100×100 mm` atau `115×90 mm`).
* **Lubang Baut Mounting:** 4 titik **M3 ($\varnothing\,3.2\text{ mm}$)** pada jarak antar lubang `82.00 mm × 62.00 mm` (jarak `4.0 mm` dari tepi board).
* **Grid & Pitch Header:** Standar **`2.54 mm` (`0.1 inch`)** agar sesuai dengan header Wemos D1 Mini, ADS1115, dan konektor sensor (serta mudah dicoba di PCB lubang/dot-matrix bila ingin merakit manual).
* **Pitch Terminal Daya `J1`:** `5.08 mm` (terminal blok sekrup 2-pin `5V` dan `GND`).
* **Pitch Resistor $\frac{1}{4}\text{W}$ (`R1–R6`):** `10.16 mm` (`4 × 2.54 mm`).

---

## 3. Struktur Layer di AutoCAD

Saat membuka `water_monitor_pcb.dxf` di AutoCAD (tekan `Z` $\rightarrow$ `Enter` $\rightarrow$ `E` $\rightarrow$ `Enter` untuk *Zoom Extents*), seluruh elemen dipisahkan ke dalam 7 layer rapi:

| Nama Layer | Warna AutoCAD | Isi Layer |
| :--- | :--- | :--- |
| **`BOARD_OUTLINE`** | Kuning (`2`) | Garis potong tepi PCB (`90 × 70 mm`) |
| **`SILKSCREEN`** | Putih (`7`) | Garis batas komponen, label `U1`, `U2`, `J1–J6`, `R1–R6`, dan nama setiap pin |
| **`PADS_COPPER`** | Hijau (`3`) | Pad tembaga seluruh pin komponen ($\varnothing\,1.75–2.4\text{ mm}$) & Via ($\varnothing\,1.4\text{ mm}$) |
| **`DRILL_HOLES`** | Cyan (`4`) | Titik bor lubang komponen ($\varnothing\,0.9–1.3\text{ mm}$), Via ($\varnothing\,0.7\text{ mm}$), dan M3 ($\varnothing\,3.2\text{ mm}$) |
| **`TRACE_BOTTOM`** | Merah (`1`) | Jalur tembaga lapisan bawah (`0.6 – 0.8 mm`) |
| **`TRACE_TOP`** | Biru (`5`) | Jalur tembaga lapisan atas / jalur kawat *jumper* bila merakit 1-layer (`0.6 – 0.8 mm`) |
| **`DIMENSIONS`** | Magenta (`6`) | Garis dimensi panjang dan lebar board (`90.00 mm × 70.00 mm`) |

> **Tips Bila Membuat PCB 1-Layer (Etching Mandiri / Sablon):** Matikan semua layer kecuali `BOARD_OUTLINE`, `PADS_COPPER`, `DRILL_HOLES`, dan `TRACE_BOTTOM` (lalu *mirror* saat cetak transfer ke sisi tembaga). Jalur biru (`TRACE_TOP`) tinggal disambung menggunakan kawat *jumper* di sisi atas komponen melalui lubang `VIA`.

---

## 4. Daftar Komponen pada Blueprint PCB

| Ref | Komponen | Koneksi pada Blueprint |
| :--- | :--- | :--- |
| **`U1`** | Wemos D1 Mini (Header $2\times 8$, jarak baris $22.86\text{ mm}$) | `D1` (SCL), `D2` (SDA), `D5` (TDS VCC), `D6` (DS18B20), `D7` (XKC-Y25), `3V3`, `5V`, `G` |
| **`U2`** | Modul ADS1115 (Header $1\times 10$) | `VDD` (`3V3`), `GND`, `SCL`, `SDA`, `ADDR` (`GND`), `A0` (pH), `A1` (TDS), `A2` (Turbidity) |
| **`J1`** | Terminal Blok `5V DC` ($5.08\text{ mm}$) | Input adaptor `5V` stabil dan `GND` |
| **`J2`** | Header `pH-4502C` (3-pin) | `5V`, `GND`, `Po` (lewat divider `R1/R2` ke `A0`) |
| **`J3`** | Header `TDS SEN0244` (3-pin) | `VCC` (dari `D5`), `GND`, `A` (langsung ke `A1`) |
| **`J4`** | Header `Turbidity AB147` (3-pin) | `5V`, `GND`, `AO` (lewat divider `R3/R4` ke `A2`) |
| **`J5`** | Header `XKC-Y25-NPN` (3-pin) | `5V`, `GND`, `OUT` (ke `D7` + pull-up `R5`) |
| **`J6`** | Header `DS18B20` (3-pin) | `3V3`, `DAT` (ke `D6` + pull-up `R6`), `GND` |
| **`R1–R4`** | 4× Resistor $10\text{k}\Omega$ ($\frac{1}{4}\text{W}$) | Pembagi tegangan 1:1 (`pH-4502C` & `AB147`) |
| **`R5`** | 1× Resistor $10\text{k}\Omega$ ($\frac{1}{4}\text{W}$) | Pull-up `XKC-Y25-NPN` ke `3V3` |
| **`R6`** | 1× Resistor $4.7\text{k}\Omega$ ($\frac{1}{4}\text{W}$) | Pull-up `DS18B20` ke `3V3` |
