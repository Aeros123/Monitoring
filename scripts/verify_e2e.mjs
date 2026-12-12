const baseUrl = process.argv[2] || "http://127.0.0.1:3100";

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function main() {
  console.log(`=== Memulai Uji E2E pada ${baseUrl} ===`);

  const homeRes = await fetch(`${baseUrl}/`);
  assert(homeRes.status === 200, `GET / harus 200, dapat ${homeRes.status}`);
  const homeHtml = await homeRes.text();
  assert(homeHtml.includes("AquaSense"), "HTML harus memuat AquaSense");
  console.log("[PASS] GET / (SSR HTML OK)");

  const manRes = await fetch(`${baseUrl}/manifest.webmanifest`);
  assert(manRes.status === 200, `GET /manifest.webmanifest harus 200, dapat ${manRes.status}`);
  const manJson = await manRes.json();
  assert(manJson.orientation === "portrait", "Manifest orientation harus portrait");
  console.log("[PASS] GET /manifest.webmanifest (orientation=portrait OK)");

  const healthRes = await fetch(`${baseUrl}/api/health`);
  const healthJson = await healthRes.json();
  assert(
    healthRes.status === 200 || (healthRes.status === 500 && healthJson.status === "db-error"),
    `GET /api/health status tidak terduga: ${healthRes.status}`
  );
  assert("envStatus" in healthJson, "/api/health harus menyertakan envStatus");
  console.log(`[PASS] GET /api/health (http=${healthRes.status}, status=${healthJson.status})`);

  for (const range of ["30d", "7d", "24h"]) {
    const dashRes = await fetch(`${baseUrl}/api/dashboard?range=${range}&demo=1`);
    assert(dashRes.status === 200, `GET /api/dashboard?range=${range} harus 200`);
    const dash = await dashRes.json();
    assert(dash.readings.length > 0, `Readings untuk ${range} tidak boleh kosong`);
    assert(dash.forecasts.ph.length === 48, `Forecast pH harus 48 jam, dapat ${dash.forecasts.ph.length}`);
    assert(dash.forecasts.tds_ppm.length === 48, "Forecast TDS harus 48 jam");
    assert(dash.forecasts.turbidity_ntu.length === 48, "Forecast Turbidity harus 48 jam");
    assert(dash.forecasts.temperature_c.length === 48, "Forecast Suhu harus 48 jam");
    assert(dash.latestReading.wqi_score >= 0 && dash.latestReading.wqi_score <= 100, "WQI harus 0..100");
    console.log(`[PASS] GET /api/dashboard?range=${range} (${dash.readings.length} sampel, WQI=${dash.latestReading.wqi_score})`);
  }

  const logRes = await fetch(`${baseUrl}/api/maintenance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      deviceId: "kolam-node-01",
      category: "calibration",
      note: "Uji verifikasi E2E kalibrasi",
      demo: true,
    }),
  });
  assert(logRes.status === 201, `POST /api/maintenance harus 201, dapat ${logRes.status}`);
  console.log("[PASS] POST /api/maintenance (201 Created OK)");

  const csvRes = await fetch(`${baseUrl}/api/export?demo=1`);
  assert(csvRes.status === 200, "GET /api/export harus 200");
  const csvText = await csvRes.text();
  const csvLines = csvText.trim().split("\n");
  assert(csvLines.length === 721, `CSV 30 hari harus 721 baris, dapat ${csvLines.length}`);
  assert(csvLines[0].includes("temperature_c"), "Header CSV harus memuat temperature_c");
  console.log(`[PASS] GET /api/export (${csvLines.length} baris CSV OK)`);

  const badIngest = await fetch(`${baseUrl}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ph: 7.0 }),
  });
  assert(
    badIngest.status === 400 || badIngest.status === 401 || badIngest.status === 503,
    `POST /api/ingest invalid harus ditolak (400/401/503), dapat ${badIngest.status}`
  );
  console.log(`[PASS] POST /api/ingest guard check (status=${badIngest.status})`);

  console.log("=== SELURUH UJI E2E LULUS ===");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
