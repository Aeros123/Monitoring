import type { MaintenanceLog, WaterReading } from "./types";
import { evaluateWaterQuality, WATER_STANDARD } from "./water-quality";

let demoLogs: MaintenanceLog[] = [
  {
    id: 1,
    device_id: "kolam-node-01",
    logged_at: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString(),
    category: "water_change",
    note: "Penggantian air 30% + pembersihan endapan dasar",
  },
  {
    id: 2,
    device_id: "kolam-node-01",
    logged_at: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString(),
    category: "sensor_clean",
    note: "Pembersihan biofilm pada lensa Turbidity AB147 & probe pH",
  },
  {
    id: 3,
    device_id: "kolam-node-01",
    logged_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    category: "water_change",
    note: "Penambahan air bersih 25% setelah penguapan",
  },
];

export function getDemoMaintenanceLogs(): MaintenanceLog[] {
  return demoLogs;
}

export function addDemoMaintenanceLog(
  category: MaintenanceLog["category"],
  note: string,
  deviceId = "kolam-node-01"
): MaintenanceLog {
  const next: MaintenanceLog = {
    id: demoLogs.length + 1,
    device_id: deviceId,
    logged_at: new Date().toISOString(),
    category,
    note,
  };
  demoLogs = [next, ...demoLogs];
  return next;
}

export function generateDemoReadings(deviceId = "kolam-node-01", hours = 720): WaterReading[] {
  const nowAligned = new Date();
  nowAligned.setMinutes(0, 0, 0);
  const endMs = nowAligned.getTime();
  const rows: WaterReading[] = [];

  for (let i = 0; i < hours; i++) {
    const tsMs = endMs - (hours - 1 - i) * 3600 * 1000;
    const hourOfDay = new Date(tsMs).getHours();
    const diurnal = Math.sin((2 * Math.PI * (hourOfDay - 8)) / 24);
    const pseudoNoise = Math.sin(i * 1.73) * 0.5 + Math.cos(i * 0.91) * 0.5;

    const temperature_c = Number(
      (27.2 + 1.45 * diurnal + 0.35 * Math.sin(i / 48) + pseudoNoise * 0.22).toFixed(2)
    );
    const ph = Number(
      (7.28 + 0.21 * diurnal - 0.00025 * i + pseudoNoise * 0.07).toFixed(2)
    );

    let tdsBase = 245 + 0.31 * i + 5.5 * diurnal + pseudoNoise * 6.5;
    if (i >= 360) tdsBase -= 85;
    if (i >= 600) tdsBase -= 72;
    if (i === hours - 19) tdsBase += 78;
    const tds_ppm = Number(Math.max(80, tdsBase).toFixed(1));

    let turbBase = 13.5 + 0.016 * i + 1.1 * diurnal + pseudoNoise * 1.4;
    if (i >= 360) turbBase -= 5.2;
    if (i >= 600) turbBase -= 4.1;
    if (i === hours - 19) turbBase += 14.5;
    const turbidity_ntu = Number(Math.max(1.5, turbBase).toFixed(1));

    const water_level: 0 | 1 = i >= 596 && i <= 599 ? 0 : 1;

    const { wqi, status } = evaluateWaterQuality(
      { ph, tds_ppm, turbidity_ntu, temperature_c, water_level },
      WATER_STANDARD
    );

    rows.push({
      id: i + 1,
      device_id: deviceId,
      recorded_at: new Date(tsMs).toISOString(),
      ph,
      tds_ppm,
      turbidity_ntu,
      temperature_c,
      water_level,
      ph_voltage: Number((2.5 - (ph - 6.86) * 0.18).toFixed(4)),
      tds_voltage: Number((tds_ppm / 360).toFixed(4)),
      turbidity_voltage: Number((4.15 - Math.min(turbidity_ntu, 200) * 0.006).toFixed(4)),
      wifi_rssi: -61 + Math.round(pseudoNoise * 4),
      wqi_score: wqi,
      status,
    });
  }

  return rows;
}
