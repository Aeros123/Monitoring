/**
 * Simulator Pengiriman Data Wemos D1 Mini -> POST /api/ingest
 * -----------------------------------------------------------
 * Digunakan pada Tahap 5 untuk menguji alur:
 *   Simulator (pengganti Wemos) -> Next.js /api/ingest -> Supabase -> Dashboard
 *
 * Cara pakai:
 *   node scripts/simulate_wemos_ingest.mjs --url http://localhost:3000/api/ingest --key SECRET_KEY --hours 6
 */

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(name);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const url = getArg("--url", "http://localhost:3000/api/ingest");
const apiKey = getArg("--key", process.env.DEVICE_API_KEY || "");
const deviceId = getArg("--device", "kolam-node-01");
const hours = Math.max(1, Math.min(720, Number(getArg("--hours", "3"))));

if (!apiKey) {
  console.error("[Error] Harap berikan --key <DEVICE_API_KEY> atau set env DEVICE_API_KEY.");
  process.exit(1);
}

async function run() {
  console.log(`Mengirim ${hours} sampel simulasi (interval 1 jam) ke ${url} ...`);
  const now = new Date();
  now.setMinutes(0, 0, 0);

  for (let i = hours - 1; i >= 0; i--) {
    const ts = new Date(now.getTime() - i * 3600 * 1000);
    const diurnal = Math.sin((2 * Math.PI * (ts.getHours() - 8)) / 24);
    const payload = {
      device_id: deviceId,
      recorded_at: ts.toISOString(),
      ph: Number((7.25 + 0.18 * diurnal).toFixed(2)),
      tds_ppm: Number((285 + (hours - i) * 1.4 + 4 * diurnal).toFixed(2)),
      turbidity_ntu: Number((14.2 + 1.1 * diurnal).toFixed(2)),
      temperature_c: Number((27.1 + 1.2 * diurnal).toFixed(2)),
      water_level: 1,
      ph_voltage: Number((2.43 - 0.03 * diurnal).toFixed(4)),
      tds_voltage: 0.81,
      turbidity_voltage: 4.06,
      wifi_rssi: -60,
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-device-key": apiKey,
      },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    console.log(`[${res.status}] ${payload.recorded_at} -> ${text}`);
    if (!res.ok) {
      process.exitCode = 1;
      break;
    }
  }
}

run().catch((err) => {
  console.error("[Fatal]", err);
  process.exit(1);
});
