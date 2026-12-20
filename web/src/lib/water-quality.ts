import type {
  AnomalyItem,
  ForecastPoint,
  ParameterKey,
  ParameterStats,
  QualityStatus,
  ThresholdWarning,
  WaterReading,
  WaterStandard,
} from "./types";

/**
 * Standar baku mutu tunggal untuk pemantauan kualitas air.
 */
export const WATER_STANDARD: WaterStandard = {
  ph_min: 6.5,
  ph_max: 8.5,
  tds_max: 500,
  turbidity_max: 30,
  temp_min: 25,
  temp_max: 30,
};

export const PARAMETER_META: Record<
  ParameterKey,
  { label: string; unit: string; minBound: number; maxBound: number }
> = {
  ph: { label: "pH Air", unit: "pH", minBound: 0, maxBound: 14 },
  tds_ppm: { label: "TDS", unit: "ppm", minBound: 0, maxBound: 2000 },
  turbidity_ntu: { label: "Kekeruhan", unit: "NTU", minBound: 0, maxBound: 3000 },
  temperature_c: { label: "Suhu Air", unit: "°C", minBound: 0, maxBound: 60 },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function evaluateWaterQuality(
  reading: Pick<WaterReading, "ph" | "tds_ppm" | "turbidity_ntu" | "temperature_c" | "water_level">,
  std: WaterStandard = WATER_STANDARD
): { wqi: number; status: QualityStatus } {
  const phMid = (std.ph_min + std.ph_max) / 2;
  const phHalfSpan = Math.max((std.ph_max - std.ph_min) / 2, 0.5);
  const phScore = clamp(100 - (Math.abs(reading.ph - phMid) / (phHalfSpan * 1.6)) * 100, 0, 100);

  const tdsRatio = reading.tds_ppm / Math.max(std.tds_max, 1);
  const tdsScore = tdsRatio <= 0.7 ? 100 : clamp(100 - ((tdsRatio - 0.7) / 0.6) * 100, 0, 100);

  const turbRatio = reading.turbidity_ntu / Math.max(std.turbidity_max, 1);
  const turbScore = turbRatio <= 0.65 ? 100 : clamp(100 - ((turbRatio - 0.65) / 0.75) * 100, 0, 100);

  const tempVal = reading.temperature_c ?? (std.temp_min + std.temp_max) / 2;
  const tempMid = (std.temp_min + std.temp_max) / 2;
  const tempHalfSpan = Math.max((std.temp_max - std.temp_min) / 2, 1.5);
  const tempScore = clamp(100 - (Math.abs(tempVal - tempMid) / (tempHalfSpan * 1.8)) * 100, 0, 100);

  const levelScore = reading.water_level === 1 ? 100 : 10;

  const wqi = Number(
    (phScore * 0.3 + tdsScore * 0.25 + turbScore * 0.2 + tempScore * 0.15 + levelScore * 0.1).toFixed(1)
  );

  let status: QualityStatus = "normal";
  const isDanger =
    reading.water_level === 0 ||
    reading.ph < std.ph_min - 0.5 ||
    reading.ph > std.ph_max + 0.5 ||
    reading.tds_ppm > std.tds_max * 1.2 ||
    reading.turbidity_ntu > std.turbidity_max * 1.4 ||
    tempVal < std.temp_min - 2.5 ||
    tempVal > std.temp_max + 2.5;

  const isWarning =
    reading.ph < std.ph_min ||
    reading.ph > std.ph_max ||
    reading.tds_ppm > std.tds_max * 0.85 ||
    reading.turbidity_ntu > std.turbidity_max * 0.85 ||
    tempVal < std.temp_min ||
    tempVal > std.temp_max;

  if (isDanger || wqi < 55) {
    status = "danger";
  } else if (isWarning || wqi < 78) {
    status = "warning";
  }

  return { wqi, status };
}

export function computeStatistics(readings: WaterReading[]): ParameterStats[] {
  const keys: ParameterKey[] = ["ph", "tds_ppm", "turbidity_ntu", "temperature_c"];
  return keys.map((param) => {
    const meta = PARAMETER_META[param];
    const series = readings
      .map((r) => ({ ts: new Date(r.recorded_at).getTime(), val: r[param] }))
      .filter((item): item is { ts: number; val: number } => item.val !== null && Number.isFinite(item.val));

    if (series.length === 0) {
      return {
        parameter: param,
        label: meta.label,
        unit: meta.unit,
        latest: 0,
        min: 0,
        max: 0,
        mean: 0,
        std: 0,
        trendPer24h: 0,
      };
    }

    const vals = series.map((s) => s.val);
    const n = vals.length;
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
    const std = Math.sqrt(variance);

    let trendPer24h = 0;
    if (n >= 4) {
      const t0 = series[0].ts;
      const xs = series.map((s) => (s.ts - t0) / 3600000);
      const meanX = xs.reduce((a, b) => a + b, 0) / n;
      let num = 0;
      let den = 0;
      for (let i = 0; i < n; i++) {
        num += (xs[i] - meanX) * (vals[i] - mean);
        den += (xs[i] - meanX) ** 2;
      }
      if (den > 1e-6) {
        trendPer24h = (num / den) * 24;
      }
    }

    return {
      parameter: param,
      label: meta.label,
      unit: meta.unit,
      latest: Number(vals[n - 1].toFixed(2)),
      min: Number(Math.min(...vals).toFixed(2)),
      max: Number(Math.max(...vals).toFixed(2)),
      mean: Number(mean.toFixed(2)),
      std: Number(std.toFixed(2)),
      trendPer24h: Number(trendPer24h.toFixed(2)),
    };
  });
}

export function detectAnomalies(readings: WaterReading[]): AnomalyItem[] {
  const keys: ParameterKey[] = ["ph", "tds_ppm", "turbidity_ntu", "temperature_c"];
  const found: AnomalyItem[] = [];

  for (const param of keys) {
    const meta = PARAMETER_META[param];
    const items = readings
      .map((r) => ({ recorded_at: r.recorded_at, val: r[param] }))
      .filter((x): x is { recorded_at: string; val: number } => x.val !== null && Number.isFinite(x.val));

    if (items.length < 12) continue;
    const mean = items.reduce((s, x) => s + x.val, 0) / items.length;
    const std = Math.sqrt(items.reduce((s, x) => s + (x.val - mean) ** 2, 0) / items.length);
    if (std < 1e-4) continue;

    for (const item of items) {
      const z = Math.abs(item.val - mean) / std;
      if (z >= 2.4) {
        found.push({
          recorded_at: item.recorded_at,
          parameter: param,
          label: meta.label,
          value: Number(item.val.toFixed(2)),
          unit: meta.unit,
          z_score: Number(z.toFixed(2)),
        });
      }
    }
  }

  return found.sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()).slice(0, 8);
}

export function computeFallbackForecasts(
  readings: WaterReading[],
  deviceId: string,
  horizonHours = 48
): { forecasts: Record<ParameterKey, ForecastPoint[]>; modelName: string } {
  const keys: ParameterKey[] = ["ph", "tds_ppm", "turbidity_ntu", "temperature_c"];
  const result: Record<ParameterKey, ForecastPoint[]> = {
    ph: [],
    tds_ppm: [],
    turbidity_ntu: [],
    temperature_c: [],
  };

  if (readings.length === 0) {
    return { forecasts: result, modelName: "no-data" };
  }

  const generatedAt = new Date().toISOString();
  const lastTs = new Date(readings[readings.length - 1].recorded_at).getTime();
  const hasSeasonal = readings.length >= 16;
  const modelName = hasSeasonal ? "ts-seasonal-diurnal-24h" : "ts-damped-trend";

  for (const param of keys) {
    const meta = PARAMETER_META[param];
    const series = readings
      .map((r) => ({ ts: new Date(r.recorded_at).getTime(), val: r[param] }))
      .filter((x): x is { ts: number; val: number } => x.val !== null && Number.isFinite(x.val));

    if (series.length === 0) continue;

    const recent = series.slice(-Math.min(series.length, 168));
    const n = recent.length;
    const mean = recent.reduce((a, b) => a + b.val, 0) / n;

    const hourBuckets: number[][] = Array.from({ length: 24 }, () => []);
    for (const pt of recent) {
      const hour = new Date(pt.ts).getHours();
      hourBuckets[hour].push(pt.val - mean);
    }
    const rawOffsets = hourBuckets.map((b) =>
      b.length > 0 ? b.reduce((s, v) => s + v, 0) / b.length : null
    );
    const seasonalOffset = rawOffsets.map((val, idx) => {
      if (val !== null) return val;
      for (let d = 1; d <= 12; d++) {
        const prev = rawOffsets[(idx - d + 24) % 24];
        const next = rawOffsets[(idx + d) % 24];
        if (prev !== null && next !== null) return (prev + next) / 2;
        if (prev !== null) return prev;
        if (next !== null) return next;
      }
      return 0;
    });

    const tail = recent.slice(-Math.min(n, 48));
    let slopePerHour = 0;
    if (tail.length >= 4) {
      const t0 = tail[0].ts;
      const xs = tail.map((p) => (p.ts - t0) / 3600000);
      const ys = tail.map((p) => {
        const h = new Date(p.ts).getHours();
        return hasSeasonal ? p.val - seasonalOffset[h] : p.val;
      });
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const my = ys.reduce((a, b) => a + b, 0) / ys.length;
      let num = 0;
      let den = 0;
      for (let i = 0; i < xs.length; i++) {
        num += (xs[i] - mx) * (ys[i] - my);
        den += (xs[i] - mx) ** 2;
      }
      if (den > 1e-6) slopePerHour = num / den;
    }

    const lastVal = series[series.length - 1].val;
    const lastHour = new Date(lastTs).getHours();
    const deseasonalLast = hasSeasonal ? lastVal - seasonalOffset[lastHour] : lastVal;

    const residuals = tail.map((p) => {
      const h = new Date(p.ts).getHours();
      const baseline = hasSeasonal ? mean + seasonalOffset[h] : mean;
      return p.val - baseline;
    });
    const residStd = Math.max(
      Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / Math.max(residuals.length, 1)),
      param === "ph" ? 0.08 : param === "temperature_c" ? 0.25 : 2.5
    );

    const points: ForecastPoint[] = [];
    for (let h = 1; h <= horizonHours; h++) {
      const targetTs = lastTs + h * 3600000;
      const targetHour = new Date(targetTs).getHours();
      const dampedStep = (1 - Math.pow(0.96, h)) / (1 - 0.96);
      const rawPred =
        deseasonalLast +
        slopePerHour * dampedStep +
        (hasSeasonal ? seasonalOffset[targetHour] : 0);

      const predicted = Number(clamp(rawPred, meta.minBound, meta.maxBound).toFixed(2));
      const margin = 1.96 * residStd * Math.sqrt(1 + h / 36);
      points.push({
        device_id: deviceId,
        generated_at: generatedAt,
        target_at: new Date(targetTs).toISOString(),
        horizon_hours: h,
        parameter: param,
        predicted_value: predicted,
        lower_bound: Number(clamp(predicted - margin, meta.minBound, meta.maxBound).toFixed(2)),
        upper_bound: Number(clamp(predicted + margin, meta.minBound, meta.maxBound).toFixed(2)),
        model_name: modelName,
      });
    }
    result[param] = points;
  }

  return { forecasts: result, modelName };
}

export function buildWarningsAndRecommendations(
  latest: WaterReading | null,
  forecasts: Record<ParameterKey, ForecastPoint[]>,
  std: WaterStandard = WATER_STANDARD
): { warnings: ThresholdWarning[]; recommendations: string[] } {
  const warnings: ThresholdWarning[] = [];
  const recommendations: string[] = [];

  if (!latest) {
    return {
      warnings: [
        {
          parameter: "ph",
          label: "Perangkat",
          severity: "warning",
          message: "Belum ada data masuk dari Wemos D1 Mini.",
        },
      ],
      recommendations: ["Nyalakan Wemos D1 Mini dan pastikan konfigurasi API_INGEST_URL sudah benar."],
    };
  }

  if (latest.water_level === 0) {
    warnings.push({
      parameter: "ph",
      label: "Level Air (XKC-Y25)",
      severity: "danger",
      message: "Ketinggian air berada di bawah batas sensor XKC-Y25! Segera tambah air agar probe pH tidak mengering.",
    });
    recommendations.push("Tambahkan air bersih hingga sensor XKC-Y25 kembali terdeteksi (status Cukup).");
  }

  if (latest.ph < std.ph_min || latest.ph > std.ph_max) {
    const isAcid = latest.ph < std.ph_min;
    warnings.push({
      parameter: "ph",
      label: "pH Air",
      severity: latest.ph < std.ph_min - 0.5 || latest.ph > std.ph_max + 0.5 ? "danger" : "warning",
      message: `pH saat ini (${latest.ph}) berada di luar rentang ideal (${std.ph_min}–${std.ph_max}).`,
    });
    recommendations.push(
      isAcid
        ? "pH terlalu asam: lakukan penetralan bertahap atau penggantian air parsial 20%."
        : "pH terlalu basa: lakukan aerasi dan penggantian air parsial."
    );
  }

  if (latest.tds_ppm > std.tds_max) {
    warnings.push({
      parameter: "tds_ppm",
      label: "TDS",
      severity: latest.tds_ppm > std.tds_max * 1.2 ? "danger" : "warning",
      message: `TDS (${latest.tds_ppm} ppm) melebihi ambang aman ${std.tds_max} ppm.`,
    });
    recommendations.push("Lakukan pengurasan parsial 20–30% untuk menurunkan zat padat terlarut.");
  }

  if (latest.turbidity_ntu > std.turbidity_max) {
    warnings.push({
      parameter: "turbidity_ntu",
      label: "Kekeruhan",
      severity: latest.turbidity_ntu > std.turbidity_max * 1.4 ? "danger" : "warning",
      message: `Kekeruhan (${latest.turbidity_ntu} NTU) melewati batas optimal ${std.turbidity_max} NTU.`,
    });
    recommendations.push("Periksa media filter mekanis dan bersihkan lensa probe AB147 dari kotoran/lumut.");
  }

  if (latest.temperature_c !== null && (latest.temperature_c < std.temp_min || latest.temperature_c > std.temp_max)) {
    warnings.push({
      parameter: "temperature_c",
      label: "Suhu Air",
      severity: "warning",
      message: `Suhu air (${latest.temperature_c}°C) di luar rentang normal ${std.temp_min}–${std.temp_max}°C.`,
    });
    recommendations.push("Periksa sirkulasi air atau tambahkan peneduh jika suhu terlalu tinggi di siang hari.");
  }

  const tdsBreach = forecasts.tds_ppm.find((p) => p.predicted_value > std.tds_max);
  if (tdsBreach && latest.tds_ppm <= std.tds_max) {
    warnings.push({
      parameter: "tds_ppm",
      label: "Prediksi TDS",
      severity: "warning",
      hoursAhead: tdsBreach.horizon_hours,
      message: `Berdasarkan tren historis, TDS diprediksi melewati ${std.tds_max} ppm dalam ~${tdsBreach.horizon_hours} jam ke depan.`,
    });
    recommendations.push(`Jadwalkan penggantian air parsial dalam ${Math.max(1, Math.floor(tdsBreach.horizon_hours / 24))} hari ke depan.`);
  }

  const phBreach = forecasts.ph.find(
    (p) => p.predicted_value < std.ph_min || p.predicted_value > std.ph_max
  );
  if (phBreach && latest.ph >= std.ph_min && latest.ph <= std.ph_max) {
    warnings.push({
      parameter: "ph",
      label: "Prediksi pH",
      severity: "warning",
      hoursAhead: phBreach.horizon_hours,
      message: `pH diprediksi keluar dari rentang aman (${phBreach.predicted_value}) dalam ~${phBreach.horizon_hours} jam ke depan.`,
    });
  }

  if (recommendations.length === 0) {
    recommendations.push("Seluruh parameter kualitas air berada dalam kondisi optimal. Pertahankan jadwal pembersihan probe seminggu sekali.");
  }

  return { warnings, recommendations };
}
