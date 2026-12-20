"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  Droplets,
  Gauge,
  RefreshCw,
  Thermometer,
  TrendingDown,
  TrendingUp,
  Waves,
  Wifi,
} from "lucide-react";
import WaterChart from "./WaterChart";
import type { DashboardPayload, MaintenanceLog, ParameterKey } from "@/lib/types";
import { PARAMETER_META } from "@/lib/water-quality";

interface DashboardClientProps {
  initialData: DashboardPayload;
}

const STATUS_BADGE = {
  normal: {
    label: "Optimal",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  warning: {
    label: "Waspada",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
  },
  danger: {
    label: "Kritis",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-500",
  },
};

const CATEGORY_LABELS: Record<MaintenanceLog["category"], string> = {
  sensor_clean: "Pembersihan Probe",
  calibration: "Kalibrasi Sensor",
  water_change: "Ganti Air",
  other: "Lainnya",
};

export default function DashboardClient({ initialData }: DashboardClientProps) {
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [range, setRange] = useState<"24h" | "7d" | "30d">(initialData.range);
  const [selectedParam, setSelectedParam] = useState<ParameterKey>("ph");
  const [showForecast, setShowForecast] = useState(true);
  const [loading, setLoading] = useState(false);

  const [logCategory, setLogCategory] = useState<MaintenanceLog["category"]>("sensor_clean");
  const [logNote, setLogNote] = useState("");
  const [savingLog, setSavingLog] = useState(false);

  const fetchDashboard = useCallback(
    async (targetRange: "24h" | "7d" | "30d", forceDemo?: boolean) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ range: targetRange });
        if (forceDemo) qs.set("demo", "1");
        const res = await fetch(`/api/dashboard?${qs.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as DashboardPayload;
          setData(json);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setInterval(() => {
      void fetchDashboard(range, data.mode === "demo");
    }, 60000);
    return () => clearInterval(timer);
  }, [fetchDashboard, range, data.mode]);

  const handleRangeChange = (nextRange: "24h" | "7d" | "30d") => {
    setRange(nextRange);
    void fetchDashboard(nextRange, data.mode === "demo");
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logNote.trim()) return;
    setSavingLog(true);
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: data.deviceId,
          category: logCategory,
          note: logNote.trim(),
          demo: data.mode === "demo",
        }),
      });
      if (res.ok) {
        setLogNote("");
        await fetchDashboard(range, data.mode === "demo");
      }
    } finally {
      setSavingLog(false);
    }
  };

  const latest = data.latestReading;
  const std = data.standard;
  const badge = STATUS_BADGE[latest?.status ?? "warning"];
  const activeForecasts = data.forecasts[selectedParam] ?? [];
  const next24hForecast =
    activeForecasts.find((f) => f.horizon_hours === 24) ?? activeForecasts[activeForecasts.length - 1];

  const getMetricTone = (param: ParameterKey, val: number | null | undefined) => {
    if (val === null || val === undefined) return "text-slate-400";
    if (param === "ph") {
      return val >= std.ph_min && val <= std.ph_max ? "text-emerald-600" : "text-rose-600";
    }
    if (param === "tds_ppm") {
      return val <= std.tds_max ? "text-emerald-600" : "text-rose-600";
    }
    if (param === "turbidity_ntu") {
      return val <= std.turbidity_max ? "text-emerald-600" : "text-rose-600";
    }
    return val >= std.temp_min && val <= std.temp_max ? "text-emerald-600" : "text-amber-600";
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-100 pb-12">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <Waves className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  AquaSense — Monitoring Kualitas Air
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    data.mode === "live"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-indigo-200 bg-indigo-50 text-indigo-700"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      data.mode === "live" ? "bg-emerald-500" : "bg-indigo-500"
                    }`}
                  />
                  {data.mode === "live" ? "Live Supabase IoT" : "Mode Preview 30 Hari"}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Node <span className="font-mono font-medium text-slate-700">{data.deviceId}</span> • Sampling tiap 3 jam
                {latest && (
                  <>
                    {" "}
                    • Update:{" "}
                    <span className="font-medium text-slate-700">
                      {new Date(latest.recorded_at).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => void fetchDashboard(range, data.mode === "demo")}
              className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:flex-none"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-teal-600" : ""}`} />
              Refresh
            </button>

            <a
              href={`/api/export?deviceId=${encodeURIComponent(data.deviceId)}${
                data.mode === "demo" ? "&demo=1" : ""
              }`}
              className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 sm:flex-none"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto mt-4 max-w-7xl space-y-4 px-3 sm:mt-6 sm:space-y-6 sm:px-6">
        {data.mode === "demo" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2.5 text-xs text-indigo-900 sm:px-4">
            <p>
              <strong>Preview Simulasi 30 Hari (720 Data / Jam):</strong> Menampilkan dataset simulasi. Setelah kredensial
              Supabase aktif di <code className="font-mono">.env.local</code>, dashboard otomatis beralih ke data riil
              Wemos D1 Mini.
            </p>
            <span className="font-mono text-[11px] font-semibold text-indigo-700">
              {data.totalSamplesInWindow} sampel dimuat
            </span>
          </div>
        )}

        {/* Row 1: WQI + 5 Kartu Sensor */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-6">
          <div className="col-span-2 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Indeks WQI
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                {badge.label}
              </span>
            </div>
            <div className="my-2 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-slate-900">
                {latest ? latest.wqi_score : "--"}
              </span>
              <span className="text-xs font-medium text-slate-400">/ 100</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Standar Baku Mutu</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Wifi className="h-3 w-3 text-teal-600" />
                {latest?.wifi_rssi ?? "--"} dBm
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">pH Air</span>
              <Droplets className="h-4 w-4 text-teal-600" />
            </div>
            <p className={`mt-2 text-2xl font-bold ${getMetricTone("ph", latest?.ph)}`}>
              {latest ? latest.ph.toFixed(2) : "--"}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Ideal: {std.ph_min} – {std.ph_max}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">
              pH-4502C • {latest?.ph_voltage?.toFixed(2) ?? "--"}V
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">TDS Terlarut</span>
              <Activity className="h-4 w-4 text-sky-600" />
            </div>
            <p className={`mt-2 text-2xl font-bold ${getMetricTone("tds_ppm", latest?.tds_ppm)}`}>
              {latest ? latest.tds_ppm.toFixed(0) : "--"}{" "}
              <span className="text-xs font-medium text-slate-400">ppm</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Maks aman: {std.tds_max} ppm</p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">
              SEN0244 • {latest?.tds_voltage?.toFixed(2) ?? "--"}V
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">Kekeruhan</span>
              <Gauge className="h-4 w-4 text-amber-600" />
            </div>
            <p className={`mt-2 text-2xl font-bold ${getMetricTone("turbidity_ntu", latest?.turbidity_ntu)}`}>
              {latest ? latest.turbidity_ntu.toFixed(1) : "--"}{" "}
              <span className="text-xs font-medium text-slate-400">NTU</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Maks aman: {std.turbidity_max} NTU</p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">
              AB147 • {latest?.turbidity_voltage?.toFixed(2) ?? "--"}V
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">Suhu Air</span>
              <Thermometer className="h-4 w-4 text-orange-500" />
            </div>
            <p className={`mt-2 text-2xl font-bold ${getMetricTone("temperature_c", latest?.temperature_c)}`}>
              {latest?.temperature_c !== null && latest?.temperature_c !== undefined
                ? latest.temperature_c.toFixed(1)
                : "--"}{" "}
              <span className="text-xs font-medium text-slate-400">°C</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Normal: {std.temp_min} – {std.temp_max}°C
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">DS18B20 • ATC aktif</p>
          </div>

          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">Level Air</span>
              <Waves className="h-4 w-4 text-cyan-600" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              {latest?.water_level === 1 ? (
                <>
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                  <span className="text-lg font-bold text-emerald-700">Cukup</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-6 w-6 text-rose-600" />
                  <span className="text-lg font-bold text-rose-700">Surut!</span>
                </>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {latest?.water_level === 1 ? "Probe pH terendam aman" : "Segera isi ulang air"}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">XKC-Y25-NPN • Non-contact</p>
          </div>
        </section>

        {/* Row 2: Grafik Tren Historis + Prediksi 48 Jam */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Grafik Historis & Prediksi 48 Jam Ke Depan
              </h2>
              <p className="text-xs text-slate-500">
                Model prediksi: <span className="font-mono font-medium text-indigo-700">{data.forecastModel}</span>
                {next24hForecast && (
                  <>
                    {" "}
                    • Estimasi +24 jam:{" "}
                    <strong className="text-slate-800">
                      {next24hForecast.predicted_value} {PARAMETER_META[selectedParam].unit}
                    </strong>{" "}
                    <span className="text-slate-400">
                      ({next24hForecast.lower_bound} – {next24hForecast.upper_bound})
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
              <div className="grid w-full grid-cols-4 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] sm:inline-flex sm:w-auto sm:text-xs">
                {(["ph", "tds_ppm", "turbidity_ntu", "temperature_c"] as ParameterKey[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSelectedParam(p)}
                    className={`rounded-md px-2 py-1.5 font-medium transition sm:px-2.5 sm:py-1 ${
                      selectedParam === p
                        ? "bg-white text-teal-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {PARAMETER_META[p].label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    { id: "24h", label: "24 Jam" },
                    { id: "7d", label: "7 Hari" },
                    { id: "30d", label: "30 Hari" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleRangeChange(item.id)}
                    className={`rounded-md px-2.5 py-1.5 font-medium transition sm:py-1 ${
                      range === item.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800">
                <input
                  type="checkbox"
                  checked={showForecast}
                  onChange={(e) => setShowForecast(e.target.checked)}
                  className="accent-indigo-600"
                />
                Prediksi
              </label>
            </div>
          </div>

          <WaterChart
            readings={data.readings}
            forecasts={activeForecasts}
            parameter={selectedParam}
            standard={std}
            showForecast={showForecast}
            range={range}
          />

          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-teal-700" /> Data Sensor Aktual (3 jam)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-indigo-600" /> Prediksi 48 Jam
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-4 rounded-xs bg-indigo-500/20" /> Interval Kepercayaan 95%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-500" /> Batas Baku Mutu
            </span>
          </div>
        </section>

        {/* Row 3: Analisis Statistik + Peringatan Dini & Anomali */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Ringkasan Analisis Statistik ({range === "24h" ? "24 Jam" : range === "7d" ? "7 Hari" : "30 Hari"})
              </h2>
              <span className="text-xs text-slate-500">{data.totalSamplesInWindow} sampel</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Parameter</th>
                    <th className="px-3 py-2 font-semibold">Terbaru</th>
                    <th className="px-3 py-2 font-semibold">Minimum</th>
                    <th className="px-3 py-2 font-semibold">Rata-rata</th>
                    <th className="px-3 py-2 font-semibold">Maksimum</th>
                    <th className="px-3 py-2 font-semibold">Std Dev</th>
                    <th className="pl-3 py-2 font-semibold">Tren / 24 Jam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.stats.map((st) => {
                    const up = st.trendPer24h > 0.01;
                    const down = st.trendPer24h < -0.01;
                    return (
                      <tr key={st.parameter} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3 font-semibold text-slate-800">
                          {st.label} <span className="font-normal text-slate-400">({st.unit})</span>
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{st.latest}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{st.min}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-700">{st.mean}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{st.max}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-500">±{st.std}</td>
                        <td className="pl-3 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 font-mono font-medium ${
                              up ? "text-amber-700" : down ? "text-sky-700" : "text-slate-500"
                            }`}
                          >
                            {up && <TrendingUp className="h-3.5 w-3.5" />}
                            {down && <TrendingDown className="h-3.5 w-3.5" />}
                            {st.trendPer24h > 0 ? `+${st.trendPer24h}` : st.trendPer24h}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Deteksi Anomali Statistik (Z-Score &ge; 2.4)
              </h3>
              {data.anomalies.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Tidak ada lonjakan anomali signifikan pada periode ini.
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {data.anomalies.slice(0, 4).map((a, idx) => (
                    <div
                      key={`${a.recorded_at}-${a.parameter}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-amber-900">
                          {a.label}: {a.value} {a.unit}
                        </p>
                        <p className="text-[11px] text-amber-700">
                          {new Date(a.recorded_at).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                        z={a.z_score}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Peringatan & Rekomendasi</h2>
            <p className="text-xs text-slate-500">Evaluasi otomatis terhadap standar baku mutu air.</p>

            <div className="mt-3 space-y-2">
              {data.warnings.length === 0 ? (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Tidak ada pelanggaran ambang batas saat ini maupun dalam prediksi 48 jam ke depan.</span>
                </div>
              ) : (
                data.warnings.map((w, idx) => (
                  <div
                    key={`${w.label}-${idx}`}
                    className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                      w.severity === "danger"
                        ? "border-rose-200 bg-rose-50 text-rose-900"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">{w.label}</p>
                      <p className="mt-0.5 leading-relaxed">{w.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Saran Tindakan
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                {data.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Row 4: Log Pemeliharaan & Sampel Terbaru */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">Log Pemeliharaan</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Catat ganti air atau pembersihan probe selama 1 bulan.
            </p>

            <form onSubmit={handleAddLog} className="mt-3 space-y-2">
              <select
                aria-label="Kategori Pemeliharaan"
                value={logCategory}
                onChange={(e) => setLogCategory(e.target.value as MaintenanceLog["category"])}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={logNote}
                  onChange={(e) => setLogNote(e.target.value)}
                  placeholder="Contoh: Bersihkan lensa AB147..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingLog}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Simpan
                </button>
              </div>
            </form>

            <div className="mt-4 max-h-56 space-y-2 overflow-y-auto pr-1">
              {data.maintenanceLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-teal-800">
                      {CATEGORY_LABELS[log.category] ?? log.category}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(log.logged_at).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{log.note}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="text-base font-bold text-slate-900">10 Rekaman Data Terbaru (Interval 3 Jam)</h2>
            <p className="text-xs text-slate-500">
              Menyertakan nilai tegangan mentah ADS1115 untuk verifikasi kalibrasi instrumen.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Waktu (WIB)</th>
                    <th className="px-2 py-2 font-semibold">pH</th>
                    <th className="px-2 py-2 font-semibold">TDS</th>
                    <th className="px-2 py-2 font-semibold">Turbidity</th>
                    <th className="px-2 py-2 font-semibold">Suhu</th>
                    <th className="px-2 py-2 font-semibold">Level</th>
                    <th className="px-2 py-2 font-semibold">WQI</th>
                    <th className="pl-2 py-2 font-semibold">Raw Volt (pH / TDS / Turb)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.readings
                    .slice(-10)
                    .reverse()
                    .map((r, idx) => (
                      <tr key={`${r.recorded_at}-${idx}`} className="hover:bg-slate-50">
                        <td className="py-2 pr-3 whitespace-nowrap text-slate-700">
                          {new Date(r.recorded_at).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="px-2 py-2 font-mono font-medium text-slate-900">{r.ph.toFixed(2)}</td>
                        <td className="px-2 py-2 font-mono text-slate-800">{r.tds_ppm.toFixed(0)}</td>
                        <td className="px-2 py-2 font-mono text-slate-800">{r.turbidity_ntu.toFixed(1)}</td>
                        <td className="px-2 py-2 font-mono text-slate-800">
                          {r.temperature_c !== null ? `${r.temperature_c.toFixed(1)}°C` : "-"}
                        </td>
                        <td className="px-2 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              r.water_level === 1
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {r.water_level === 1 ? "OK" : "SURUT"}
                          </span>
                        </td>
                        <td className="px-2 py-2 font-mono font-semibold text-teal-700">{r.wqi_score}</td>
                        <td className="pl-2 py-2 font-mono text-[11px] text-slate-400">
                          {r.ph_voltage?.toFixed(2) ?? "-"}V / {r.tds_voltage?.toFixed(2) ?? "-"}V /{" "}
                          {r.turbidity_voltage?.toFixed(2) ?? "-"}V
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
