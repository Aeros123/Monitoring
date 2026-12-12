# Firmware Wemos D1 Mini — Water Quality Monitor

## Library yang Perlu Diinstal (Arduino IDE / PlatformIO)
1. **Board ESP8266** (`esp8266` by ESP8266 Community) — pilih board **LOLIN(WEMOS) D1 R2 & mini**.
2. **Adafruit ADS1X15** (`Adafruit ADS1X15` by Adafruit) — versi 2.x (beserta `Adafruit BusIO`).
3. **OneWire** (`OneWire` by Jim Studt / Paul Stoffregen).
4. **DallasTemperature** (`DallasTemperature` by Miles Burton).

## Langkah Penggunaan
1. Salin `firmware/water_monitor_wemos/config.h.example` menjadi `firmware/water_monitor_wemos/config.h`.
2. Untuk kalibrasi awal, set `#define CALIBRATION_MODE true` di `config.h`, lalu upload dan buka Serial Monitor (`115200 baud`).
3. Catat tegangan mentah (`V_Po`, `V_A`, `V_AO`) sesuai panduan di `docs/03-wiring-dan-kalibrasi.md` lalu masukkan konstanta kalibrasi ke `config.h`.
4. Isi `WIFI_SSID`, `WIFI_PASSWORD`, `API_INGEST_URL`, dan `DEVICE_API_KEY`, ubah `CALIBRATION_MODE` kembali ke `false`, lalu upload ulang ke Wemos D1 Mini.
