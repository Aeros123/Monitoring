#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>
#include <WiFiClient.h>
#include <Wire.h>
#include <Adafruit_ADS1X15.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <LittleFS.h>
#include <time.h>

#if __has_include("config.h")
#include "config.h"
#endif

#ifndef WIFI_SSID
#define WIFI_SSID "NAMA_WIFI_ANDA"
#endif
#ifndef WIFI_PASSWORD
#define WIFI_PASSWORD "PASSWORD_WIFI_ANDA"
#endif
#ifndef API_INGEST_URL
#define API_INGEST_URL "https://proyek-anda.vercel.app/api/ingest"
#endif
#ifndef DEVICE_ID
#define DEVICE_ID "kolam-node-01"
#endif
#ifndef DEVICE_API_KEY
#define DEVICE_API_KEY "aquasense-kolam-2026-secret"
#endif
#ifndef CALIBRATION_MODE
#define CALIBRATION_MODE false
#endif
#ifndef SAMPLE_INTERVAL_MS
#define SAMPLE_INTERVAL_MS 10800000UL
#endif
#ifndef PH_DIVIDER_RATIO
#define PH_DIVIDER_RATIO 2.0f
#endif
#ifndef TURB_DIVIDER_RATIO
#define TURB_DIVIDER_RATIO 2.0f
#endif
#ifndef PH_V_NEUTRAL
#define PH_V_NEUTRAL 2.50f
#endif
#ifndef PH_V_ACID
#define PH_V_ACID 3.03f
#endif
#ifndef PH_REF_NEUTRAL
#define PH_REF_NEUTRAL 6.86f
#endif
#ifndef PH_REF_ACID
#define PH_REF_ACID 4.01f
#endif
#ifndef FALLBACK_WATER_TEMP_C
#define FALLBACK_WATER_TEMP_C 27.0f
#endif
#ifndef TEMP_OFFSET_C
#define TEMP_OFFSET_C 0.0f
#endif
#ifndef TDS_K_FACTOR
#define TDS_K_FACTOR 1.00f
#endif
#ifndef TURB_V_CLEAR
#define TURB_V_CLEAR 4.15f
#endif

static const uint8_t PIN_TDS_POWER   = D5;
static const uint8_t PIN_DS18B20     = D6;
static const uint8_t PIN_WATER_LEVEL = D7;

static const uint8_t CH_PH        = 0;
static const uint8_t CH_TDS       = 1;
static const uint8_t CH_TURBIDITY = 2;
static const float   ADS_LSB_V    = 0.000125f;
static const uint8_t SAMPLE_COUNT = 25;

static const char* QUEUE_FILE        = "/queue.jsonl";
static const char* QUEUE_TMP_FILE    = "/queue.tmp";
static const uint16_t MAX_QUEUE_LINES = 750;

Adafruit_ADS1115 ads;
OneWire oneWire(PIN_DS18B20);
DallasTemperature tempSensors(&oneWire);
bool adsReady = false;
unsigned long lastSampleMillis = 0;
bool firstRunDone = false;

void sortFloatArray(float* arr, uint8_t len) {
  for (uint8_t i = 0; i < len - 1; i++) {
    for (uint8_t j = 0; j < len - i - 1; j++) {
      if (arr[j] > arr[j + 1]) {
        float tmp = arr[j];
        arr[j] = arr[j + 1];
        arr[j + 1] = tmp;
      }
    }
  }
}

float readAdsVoltageFiltered(uint8_t channel, float multiplier) {
  if (!adsReady) return 0.0f;

  float samples[SAMPLE_COUNT];
  for (uint8_t i = 0; i < SAMPLE_COUNT; i++) {
    int16_t raw = ads.readADC_SingleEnded(channel);
    if (raw < 0) raw = 0;
    samples[i] = (raw * ADS_LSB_V) * multiplier;
    delay(25);
    ESP.wdtFeed();
  }

  sortFloatArray(samples, SAMPLE_COUNT);

  float sum = 0.0f;
  for (uint8_t i = 8; i <= 16; i++) {
    sum += samples[i];
  }
  return sum / 9.0f;
}

float convertVoltageToPh(float vPh) {
  float denom = (PH_V_NEUTRAL - PH_V_ACID);
  if (fabsf(denom) < 0.001f) return 7.0f;
  float slope = (PH_REF_NEUTRAL - PH_REF_ACID) / denom;
  float ph = PH_REF_NEUTRAL + slope * (vPh - PH_V_NEUTRAL);
  if (ph < 0.0f) ph = 0.0f;
  if (ph > 14.0f) ph = 14.0f;
  return ph;
}

float readWaterTemperatureC(bool* isValid) {
  tempSensors.requestTemperatures();
  ESP.wdtFeed();
  float t = tempSensors.getTempCByIndex(0);
  if (fabsf(t - 85.0f) < 0.01f) {
    delay(200);
    tempSensors.requestTemperatures();
    t = tempSensors.getTempCByIndex(0);
  }
  if (t == DEVICE_DISCONNECTED_C || t < -10.0f || t > 80.0f) {
    *isValid = false;
    return FALLBACK_WATER_TEMP_C;
  }
  *isValid = true;
  return t + TEMP_OFFSET_C;
}

float convertVoltageToTds(float vTds, float tempC) {
  float compCoeff = 1.0f + 0.02f * (tempC - 25.0f);
  float compVolt = vTds / compCoeff;
  float tds = (133.42f * compVolt * compVolt * compVolt
             - 255.86f * compVolt * compVolt
             + 857.39f * compVolt) * 0.5f * TDS_K_FACTOR;
  return (tds < 0.0f) ? 0.0f : tds;
}

float convertVoltageToTurbidityNtu(float vTurb) {
  float vAdj = vTurb + (4.20f - TURB_V_CLEAR);
  if (vAdj >= 4.20f) return 0.0f;
  if (vAdj < 2.50f) return 3000.0f;
  float ntu = -1120.4f * vAdj * vAdj + 5742.3f * vAdj - 4352.9f;
  return (ntu < 0.0f) ? 0.0f : ntu;
}

bool getIsoTimestamp(char* outBuf, size_t bufLen) {
  time_t now = time(nullptr);
  if (now < 1704067200) {
    snprintf(outBuf, bufLen, "");
    return false;
  }
  struct tm timeinfo;
  localtime_r(&now, &timeinfo);
  snprintf(
    outBuf,
    bufLen,
    "%04d-%02d-%02dT%02d:%02d:00+07:00",
    timeinfo.tm_year + 1900,
    timeinfo.tm_mon + 1,
    timeinfo.tm_mday,
    timeinfo.tm_hour,
    timeinfo.tm_min
  );
  return true;
}

bool ensureWifiConnected(uint16_t timeoutMs = 15000) {
  if (WiFi.status() == WL_CONNECTED) return true;

  Serial.print(F("[WiFi] Menghubungkan ke "));
  Serial.println(WIFI_SSID);
  WiFi.persistent(false);
  WiFi.setAutoReconnect(true);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < timeoutMs) {
    delay(250);
    ESP.wdtFeed();
    Serial.print('.');
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("[WiFi] Terhubung! IP: "));
    Serial.println(WiFi.localIP());
    return true;
  }
  Serial.println(F("[WiFi] Gagal terhubung (akan pakai buffer offline)."));
  return false;
}

template <typename ClientT>
int sendPostWithClient(ClientT& client, const char* jsonPayload) {
  HTTPClient http;
  client.setTimeout(12000);
  if (!http.begin(client, API_INGEST_URL)) {
    return -1;
  }
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_API_KEY);
  int code = http.POST((uint8_t*)jsonPayload, strlen(jsonPayload));
  http.end();
  return code;
}

bool postJsonPayload(const char* jsonPayload) {
  if (!ensureWifiConnected(10000)) return false;

  int httpCode = -1;
  if (strncmp(API_INGEST_URL, "https://", 8) == 0) {
    WiFiClientSecure client;
    client.setInsecure();
    httpCode = sendPostWithClient(client, jsonPayload);
  } else {
    WiFiClient client;
    httpCode = sendPostWithClient(client, jsonPayload);
  }

  Serial.printf("[HTTP] Status kode: %d\n", httpCode);
  return (httpCode >= 200 && httpCode < 300);
}

void appendToOfflineQueue(const char* jsonLine) {
  uint16_t count = 0;
  if (LittleFS.exists(QUEUE_FILE)) {
    File r = LittleFS.open(QUEUE_FILE, "r");
    if (r) {
      while (r.available()) {
        if (r.read() == '\n') count++;
      }
      r.close();
    }
  }
  if (count >= MAX_QUEUE_LINES) {
    Serial.println(F("[Queue] Antrean penuh."));
    return;
  }

  File f = LittleFS.open(QUEUE_FILE, "a");
  if (!f) {
    Serial.println(F("[Queue] Gagal membuka file antrean."));
    return;
  }
  f.println(jsonLine);
  f.close();
  Serial.println(F("[Queue] Disimpan ke LittleFS."));
}

void flushOfflineQueue() {
  if (!LittleFS.exists(QUEUE_FILE)) return;
  if (!ensureWifiConnected(8000)) return;

  File src = LittleFS.open(QUEUE_FILE, "r");
  if (!src) return;

  File tmp = LittleFS.open(QUEUE_TMP_FILE, "w");
  if (!tmp) {
    src.close();
    return;
  }

  bool stillOnline = true;
  uint16_t sentCount = 0;
  uint16_t remainCount = 0;

  while (src.available()) {
    ESP.wdtFeed();
    String line = src.readStringUntil('\n');
    line.trim();
    if (line.length() == 0) continue;

    if (stillOnline && postJsonPayload(line.c_str())) {
      sentCount++;
      delay(150);
    } else {
      stillOnline = false;
      tmp.println(line);
      remainCount++;
    }
  }

  src.close();
  tmp.close();

  LittleFS.remove(QUEUE_FILE);
  if (remainCount > 0) {
    LittleFS.rename(QUEUE_TMP_FILE, QUEUE_FILE);
  } else {
    LittleFS.remove(QUEUE_TMP_FILE);
  }

  Serial.printf("[Queue] Flush selesai. Terkirim: %u, Tersisa: %u\n", sentCount, remainCount);
}

void performMeasurementCycle(bool sendToServer) {
  bool tempValid = false;
  float tempC = readWaterTemperatureC(&tempValid);

  // Matikan TDS saat baca pH untuk mencegah interferensi listrik di air kolam
  digitalWrite(PIN_TDS_POWER, LOW);
  delay(1500);
  ESP.wdtFeed();
  float vPh = readAdsVoltageFiltered(CH_PH, PH_DIVIDER_RATIO);
  float phVal = convertVoltageToPh(vPh);

  digitalWrite(PIN_TDS_POWER, HIGH);
  delay(1500);
  ESP.wdtFeed();
  float vTds = readAdsVoltageFiltered(CH_TDS, 1.0f);
  float tdsVal = convertVoltageToTds(vTds, tempC);
  digitalWrite(PIN_TDS_POWER, LOW);

  float vTurb = readAdsVoltageFiltered(CH_TURBIDITY, TURB_DIVIDER_RATIO);
  float turbNtu = convertVoltageToTurbidityNtu(vTurb);

  uint8_t waterLevel = (digitalRead(PIN_WATER_LEVEL) == LOW) ? 1 : 0;
  int rssi = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : 0;

  char ts[32];
  bool hasTime = getIsoTimestamp(ts, sizeof(ts));

  Serial.println(F("--------------------------------------------------"));
  Serial.printf("Waktu      : %s\n", hasTime ? ts : "(NTP belum sinkron)");
  Serial.printf("Suhu Air   : %.2f C %s\n", tempC, tempValid ? "" : "(FALLBACK)");
  Serial.printf("pH         : %.2f  (V_Po = %.4f V)\n", phVal, vPh);
  Serial.printf("TDS        : %.2f ppm (V_A = %.4f V)\n", tdsVal, vTds);
  Serial.printf("Turbidity  : %.2f NTU (V_AO = %.4f V)\n", turbNtu, vTurb);
  Serial.printf("Level Air  : %u (%s)\n", waterLevel, waterLevel ? "OK" : "SURUT");
  Serial.printf("WiFi RSSI  : %d dBm\n", rssi);

  if (!sendToServer) return;

  char payload[420];
  if (hasTime) {
    snprintf(
      payload,
      sizeof(payload),
      "{\"device_id\":\"%s\",\"recorded_at\":\"%s\",\"ph\":%.2f,\"tds_ppm\":%.2f,"
      "\"turbidity_ntu\":%.2f,\"temperature_c\":%.2f,\"water_level\":%u,"
      "\"ph_voltage\":%.4f,\"tds_voltage\":%.4f,\"turbidity_voltage\":%.4f,\"wifi_rssi\":%d}",
      DEVICE_ID, ts, phVal, tdsVal, turbNtu, tempC, waterLevel, vPh, vTds, vTurb, rssi
    );
  } else {
    snprintf(
      payload,
      sizeof(payload),
      "{\"device_id\":\"%s\",\"ph\":%.2f,\"tds_ppm\":%.2f,"
      "\"turbidity_ntu\":%.2f,\"temperature_c\":%.2f,\"water_level\":%u,"
      "\"ph_voltage\":%.4f,\"tds_voltage\":%.4f,\"turbidity_voltage\":%.4f,\"wifi_rssi\":%d}",
      DEVICE_ID, phVal, tdsVal, turbNtu, tempC, waterLevel, vPh, vTds, vTurb, rssi
    );
  }

  if (postJsonPayload(payload)) {
    Serial.println(F("[Upload] Berhasil dikirim."));
    flushOfflineQueue();
  } else {
    Serial.println(F("[Upload] Gagal, masuk antrean."));
    appendToOfflineQueue(payload);
  }
}

void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println(F("\n=== Wemos D1 Mini Water Quality Monitor ==="));

  pinMode(PIN_TDS_POWER, OUTPUT);
  digitalWrite(PIN_TDS_POWER, LOW);
  pinMode(PIN_WATER_LEVEL, INPUT_PULLUP);

  if (!LittleFS.begin()) {
    LittleFS.format();
    LittleFS.begin();
  }

  Wire.begin(D2, D1);
  if (ads.begin(0x48)) {
    ads.setGain(GAIN_ONE);
    adsReady = true;
    Serial.println(F("[ADS1115] OK (0x48)"));
  } else {
    adsReady = false;
    Serial.println(F("[ADS1115] ERROR: tidak terdeteksi di 0x48"));
  }

  tempSensors.begin();
  if (tempSensors.getDeviceCount() > 0) {
    tempSensors.setResolution(12);
    tempSensors.requestTemperatures();
    Serial.println(F("[DS18B20] OK (D6)"));
  } else {
    Serial.println(F("[DS18B20] Tidak terdeteksi (pakai fallback)"));
  }

  if (!CALIBRATION_MODE) {
    if (ensureWifiConnected(15000)) {
      configTime(7 * 3600, 0, "pool.ntp.org", "id.pool.ntp.org", "time.nist.gov");
      for (uint8_t i = 0; i < 20; i++) {
        if (time(nullptr) >= 1704067200) break;
        delay(500);
        ESP.wdtFeed();
      }
      flushOfflineQueue();
    }
  } else {
    Serial.println(F("[MODE] CALIBRATION_MODE AKTIF"));
  }
}

void loop() {
  ESP.wdtFeed();
  unsigned long nowMs = millis();

  if (CALIBRATION_MODE) {
    if (!firstRunDone || (nowMs - lastSampleMillis >= 3000UL)) {
      lastSampleMillis = nowMs;
      firstRunDone = true;
      performMeasurementCycle(false);
    }
    delay(100);
    return;
  }

  if (!firstRunDone || (nowMs - lastSampleMillis >= SAMPLE_INTERVAL_MS)) {
    lastSampleMillis = nowMs;
    firstRunDone = true;
    performMeasurementCycle(true);
  }

  delay(250);
}
