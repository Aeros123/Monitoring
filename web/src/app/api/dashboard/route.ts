import { NextRequest, NextResponse } from "next/server";
import { generateDemoReadings, getDemoMaintenanceLogs } from "@/lib/demo-data";
import { getSupabasePublic, isSupabaseConfigured } from "@/lib/supabase";
import type {
  DashboardPayload,
  ForecastPoint,
  MaintenanceLog,
  ParameterKey,
  WaterReading,
} from "@/lib/types";
import {
  buildWarningsAndRecommendations,
  computeFallbackForecasts,
  computeStatistics,
  detectAnomalies,
  evaluateWaterQuality,
  WATER_STANDARD,
} from "@/lib/water-quality";

function filterByRange(readings: WaterReading[], range: "24h" | "7d" | "30d"): WaterReading[] {
  if (readings.length === 0) return [];
  const latestMs = new Date(readings[readings.length - 1].recorded_at).getTime();
  const hours = range === "24h" ? 24 : range === "7d" ? 24 * 7 : 24 * 30;
  const cutoff = latestMs - hours * 3600 * 1000;
  return readings.filter((r) => new Date(r.recorded_at).getTime() >= cutoff);
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rangeParam = searchParams.get("range");
  const range: "24h" | "7d" | "30d" =
    rangeParam === "24h" || rangeParam === "7d" ? rangeParam : "30d";
  const deviceId = searchParams.get("deviceId") || process.env.DEFAULT_DEVICE_ID || "kolam-node-01";
  const forceDemo = searchParams.get("demo") === "1";

  let mode: "live" | "demo" = "demo";
  let allReadings30d: WaterReading[] = [];
  let maintenanceLogs: MaintenanceLog[] = [];
  let forecasts: Record<ParameterKey, ForecastPoint[]> = {
    ph: [],
    tds_ppm: [],
    turbidity_ntu: [],
    temperature_c: [],
  };
  let forecastModel = "";

  if (!forceDemo && isSupabaseConfigured()) {
    try {
      const supabase = getSupabasePublic();
      const since30d = new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString();

      const [readingsRes, forecastsRes, logsRes] = await Promise.all([
        supabase
          .from("readings")
          .select("*")
          .eq("device_id", deviceId)
          .gte("recorded_at", since30d)
          .order("recorded_at", { ascending: true })
          .limit(1000),
        supabase
          .from("forecasts")
          .select("*")
          .eq("device_id", deviceId)
          .gte("target_at", new Date(Date.now() - 2 * 3600 * 1000).toISOString())
          .order("target_at", { ascending: true })
          .limit(300),
        supabase
          .from("maintenance_logs")
          .select("*")
          .eq("device_id", deviceId)
          .order("logged_at", { ascending: false })
          .limit(20),
      ]);

      mode = "live";
      allReadings30d = (readingsRes.data ?? []).map((r) => {
        const readingBase = {
          ph: Number(r.ph),
          tds_ppm: Number(r.tds_ppm),
          turbidity_ntu: Number(r.turbidity_ntu),
          temperature_c: r.temperature_c !== null ? Number(r.temperature_c) : null,
          water_level: (Number(r.water_level) === 1 ? 1 : 0) as 0 | 1,
        };
        const evalRes = evaluateWaterQuality(readingBase, WATER_STANDARD);
        return {
          ...readingBase,
          id: r.id,
          device_id: r.device_id,
          recorded_at: r.recorded_at,
          ph_voltage: r.ph_voltage !== null ? Number(r.ph_voltage) : null,
          tds_voltage: r.tds_voltage !== null ? Number(r.tds_voltage) : null,
          turbidity_voltage: r.turbidity_voltage !== null ? Number(r.turbidity_voltage) : null,
          wifi_rssi: r.wifi_rssi,
          wqi_score: evalRes.wqi,
          status: evalRes.status,
        };
      });

      maintenanceLogs = (logsRes.data ?? []) as MaintenanceLog[];

      if (forecastsRes.data && forecastsRes.data.length > 0) {
        forecastModel = forecastsRes.data[0].model_name || "holt-winters-24h";
        for (const f of forecastsRes.data) {
          const param = f.parameter as ParameterKey;
          if (forecasts[param]) {
            forecasts[param].push({
              device_id: f.device_id,
              generated_at: f.generated_at,
              target_at: f.target_at,
              horizon_hours: Number(f.horizon_hours),
              parameter: param,
              predicted_value: Number(f.predicted_value),
              lower_bound: Number(f.lower_bound),
              upper_bound: Number(f.upper_bound),
              model_name: f.model_name,
            });
          }
        }
      }
    } catch {
      mode = "demo";
    }
  }

  if (mode === "demo") {
    allReadings30d = generateDemoReadings(deviceId, 720);
    maintenanceLogs = getDemoMaintenanceLogs();
  }

  const hasAnyDbForecast = Object.values(forecasts).some((arr) => arr.length > 0);
  if (!hasAnyDbForecast && allReadings30d.length > 0) {
    const fallback = computeFallbackForecasts(allReadings30d, deviceId, 48);
    forecasts = fallback.forecasts;
    forecastModel = fallback.modelName;
  }

  const windowedReadings = filterByRange(allReadings30d, range);
  const latestReading =
    allReadings30d.length > 0 ? allReadings30d[allReadings30d.length - 1] : null;
  const stats = computeStatistics(windowedReadings);
  const anomalies = detectAnomalies(windowedReadings);
  const { warnings, recommendations } = buildWarningsAndRecommendations(
    latestReading,
    forecasts,
    WATER_STANDARD
  );

  const payload: DashboardPayload = {
    mode,
    deviceId,
    range,
    standard: WATER_STANDARD,
    latestReading,
    readings: windowedReadings,
    forecasts,
    forecastModel,
    stats,
    anomalies,
    warnings,
    recommendations,
    maintenanceLogs,
    totalSamplesInWindow: windowedReadings.length,
  };

  return NextResponse.json(payload, { status: 200 });
}
