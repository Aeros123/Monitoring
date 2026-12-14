import DashboardClient from "@/components/DashboardClient";
import { generateDemoReadings, getDemoMaintenanceLogs } from "@/lib/demo-data";
import type { DashboardPayload } from "@/lib/types";
import {
  buildWarningsAndRecommendations,
  computeFallbackForecasts,
  computeStatistics,
  detectAnomalies,
  evaluateWaterQuality,
  WATER_STANDARD,
} from "@/lib/water-quality";

export const dynamic = "force-dynamic";

async function loadInitialDashboard(): Promise<DashboardPayload> {
  const { getSupabasePublic, isSupabaseConfigured } = await import("@/lib/supabase");
  const deviceId = process.env.DEFAULT_DEVICE_ID || "kolam-node-01";

  if (isSupabaseConfigured()) {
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

      const readings = (readingsRes.data ?? []).map((r) => {
        const base = {
          ph: Number(r.ph),
          tds_ppm: Number(r.tds_ppm),
          turbidity_ntu: Number(r.turbidity_ntu),
          temperature_c: r.temperature_c !== null ? Number(r.temperature_c) : null,
          water_level: (Number(r.water_level) === 1 ? 1 : 0) as 0 | 1,
        };
        const ev = evaluateWaterQuality(base, WATER_STANDARD);
        return {
          ...base,
          id: r.id,
          device_id: r.device_id,
          recorded_at: r.recorded_at,
          ph_voltage: r.ph_voltage !== null ? Number(r.ph_voltage) : null,
          tds_voltage: r.tds_voltage !== null ? Number(r.tds_voltage) : null,
          turbidity_voltage: r.turbidity_voltage !== null ? Number(r.turbidity_voltage) : null,
          wifi_rssi: r.wifi_rssi,
          wqi_score: ev.wqi,
          status: ev.status,
        };
      });

      const forecasts: DashboardPayload["forecasts"] = {
        ph: [],
        tds_ppm: [],
        turbidity_ntu: [],
        temperature_c: [],
      };
      let forecastModel = "";
      if (forecastsRes.data && forecastsRes.data.length > 0) {
        forecastModel = forecastsRes.data[0].model_name || "holt-winters-24h";
        for (const f of forecastsRes.data) {
          const k = f.parameter as keyof typeof forecasts;
          if (forecasts[k]) {
            forecasts[k].push({
              device_id: f.device_id,
              generated_at: f.generated_at,
              target_at: f.target_at,
              horizon_hours: Number(f.horizon_hours),
              parameter: k,
              predicted_value: Number(f.predicted_value),
              lower_bound: Number(f.lower_bound),
              upper_bound: Number(f.upper_bound),
              model_name: f.model_name,
            });
          }
        }
      } else if (readings.length > 0) {
        const fb = computeFallbackForecasts(readings, deviceId, 48);
        forecasts.ph = fb.forecasts.ph;
        forecasts.tds_ppm = fb.forecasts.tds_ppm;
        forecasts.turbidity_ntu = fb.forecasts.turbidity_ntu;
        forecasts.temperature_c = fb.forecasts.temperature_c;
        forecastModel = fb.modelName;
      }

      const latest = readings.length > 0 ? readings[readings.length - 1] : null;
      const stats = computeStatistics(readings);
      const anomalies = detectAnomalies(readings);
      const { warnings, recommendations } = buildWarningsAndRecommendations(
        latest,
        forecasts,
        WATER_STANDARD
      );

      return {
        mode: "live",
        deviceId,
        range: "30d",
        standard: WATER_STANDARD,
        latestReading: latest,
        readings,
        forecasts,
        forecastModel,
        stats,
        anomalies,
        warnings,
        recommendations,
        maintenanceLogs: (logsRes.data ?? []) as DashboardPayload["maintenanceLogs"],
        totalSamplesInWindow: readings.length,
      };
    } catch {
      // Fallback ke demo jika Supabase belum siap
    }
  }

  const readings = generateDemoReadings(deviceId, 720);
  const { forecasts, modelName } = computeFallbackForecasts(readings, deviceId, 48);
  const latestReading = readings[readings.length - 1] ?? null;
  const stats = computeStatistics(readings);
  const anomalies = detectAnomalies(readings);
  const { warnings, recommendations } = buildWarningsAndRecommendations(
    latestReading,
    forecasts,
    WATER_STANDARD
  );

  return {
    mode: "demo",
    deviceId,
    range: "30d",
    standard: WATER_STANDARD,
    latestReading,
    readings,
    forecasts,
    forecastModel: modelName,
    stats,
    anomalies,
    warnings,
    recommendations,
    maintenanceLogs: getDemoMaintenanceLogs(),
    totalSamplesInWindow: readings.length,
  };
}

export default async function HomePage() {
  const initialData = await loadInitialDashboard();
  return <DashboardClient initialData={initialData} />;
}
