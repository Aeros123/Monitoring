"use client";

import React, { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ForecastPoint, ParameterKey, WaterReading, WaterStandard } from "@/lib/types";
import { PARAMETER_META } from "@/lib/water-quality";

interface WaterChartProps {
  readings: WaterReading[];
  forecasts: ForecastPoint[];
  parameter: ParameterKey;
  standard: WaterStandard;
  showForecast: boolean;
  range: "24h" | "7d" | "30d";
}

interface ChartPoint {
  ts: number;
  label: string;
  fullTime: string;
  actual?: number | null;
  predicted?: number | null;
  band?: [number, number] | null;
  lower?: number | null;
  upper?: number | null;
}

function formatAxisLabel(iso: string, range: "24h" | "7d" | "30d"): string {
  const d = new Date(iso);
  if (range === "24h") {
    return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function formatFullTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function WaterChart({
  readings,
  forecasts,
  parameter,
  standard,
  showForecast,
  range,
}: WaterChartProps) {
  const meta = PARAMETER_META[parameter];

  const chartData = useMemo<ChartPoint[]>(() => {
    const step = range === "30d" && readings.length > 300 ? 3 : 1;
    const sampled = readings.filter((_, idx) => idx % step === 0 || idx === readings.length - 1);

    const points: ChartPoint[] = sampled.map((r) => ({
      ts: new Date(r.recorded_at).getTime(),
      label: formatAxisLabel(r.recorded_at, range),
      fullTime: formatFullTime(r.recorded_at),
      actual: r[parameter],
      predicted: null,
      lower: null,
      upper: null,
    }));

    if (showForecast && forecasts.length > 0) {
      if (points.length > 0) {
        const last = points[points.length - 1];
        last.predicted = last.actual ?? null;
      }
      for (const f of forecasts) {
        points.push({
          ts: new Date(f.target_at).getTime(),
          label: formatAxisLabel(f.target_at, range === "24h" ? "24h" : "7d"),
          fullTime: `${formatFullTime(f.target_at)} (Prediksi +${f.horizon_hours}j)`,
          actual: null,
          predicted: f.predicted_value,
          lower: f.lower_bound,
          upper: f.upper_bound,
          band: [f.lower_bound, f.upper_bound],
        });
      }
    }

    return points;
  }, [readings, forecasts, parameter, showForecast, range]);

  const thresholds = useMemo(() => {
    if (parameter === "ph") {
      return [
        { y: standard.ph_min, label: `Min ${standard.ph_min}`, color: "#f59e0b" },
        { y: standard.ph_max, label: `Maks ${standard.ph_max}`, color: "#f59e0b" },
      ];
    }
    if (parameter === "tds_ppm") {
      return [{ y: standard.tds_max, label: `Batas Aman ${standard.tds_max} ppm`, color: "#ef4444" }];
    }
    if (parameter === "turbidity_ntu") {
      return [{ y: standard.turbidity_max, label: `Batas Aman ${standard.turbidity_max} NTU`, color: "#ef4444" }];
    }
    return [
      { y: standard.temp_min, label: `Min ${standard.temp_min}°C`, color: "#0284c7" },
      { y: standard.temp_max, label: `Maks ${standard.temp_max}°C`, color: "#ef4444" },
    ];
  }, [parameter, standard]);

  const yDomain = useMemo<[number, number]>(() => {
    const values: number[] = [];
    for (const pt of chartData) {
      if (typeof pt.actual === "number") values.push(pt.actual);
      if (typeof pt.predicted === "number") values.push(pt.predicted);
      if (typeof pt.lower === "number") values.push(pt.lower);
      if (typeof pt.upper === "number") values.push(pt.upper);
    }
    for (const t of thresholds) {
      values.push(t.y);
    }
    if (values.length === 0) return [0, 100];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(max - min, parameter === "ph" ? 1 : 5);
    const pad = span * 0.08;
    const low = parameter === "ph" ? Math.max(0, Number((min - pad).toFixed(2))) : Math.max(0, Math.floor(min - pad));
    const high = parameter === "ph" ? Math.min(14, Number((max + pad).toFixed(2))) : Math.ceil(max + pad);
    return [low, high];
  }, [chartData, thresholds, parameter]);

  if (chartData.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500 sm:h-80">
        Belum ada data untuk ditampilkan pada rentang waktu ini.
      </div>
    );
  }

  return (
    <div className="h-64 w-full sm:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 16, right: 12, left: -8, bottom: 4 }}>
          <defs>
            <linearGradient id="actualFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0f766e" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#0f766e" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(tsVal: number) => formatAxisLabel(new Date(tsVal).toISOString(), range)}
            tick={{ fontSize: 10, fill: "#64748b" }}
            tickLine={false}
            axisLine={{ stroke: "#cbd5e1" }}
            minTickGap={42}
          />
          <YAxis
            tick={{ fontSize: 10, fill: "#64748b" }}
            tickLine={false}
            axisLine={false}
            width={42}
            domain={yDomain}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#ffffff",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
              fontSize: "12px",
            }}
            labelFormatter={(_, payload) => {
              const p = payload?.[0]?.payload as ChartPoint | undefined;
              return p?.fullTime ?? "";
            }}
            formatter={(value, name) => {
              if (name === "band") return [null, null];
              if (value === null || value === undefined) return ["-", String(name)];
              const labelName =
                name === "actual" ? `${meta.label} (Aktual)` : `${meta.label} (Prediksi)`;
              return [`${value} ${meta.unit}`, labelName];
            }}
          />

          {thresholds.map((t) => (
            <ReferenceLine
              key={t.label}
              y={t.y}
              stroke={t.color}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: t.label,
                position: "insideTopRight",
                fill: t.color,
                fontSize: 11,
                fontWeight: 600,
              }}
            />
          ))}

          {showForecast && (
            <Area
              type="monotone"
              dataKey="band"
              stroke="none"
              fill="#6366f1"
              fillOpacity={0.14}
              connectNulls={false}
              isAnimationActive={false}
            />
          )}

          <Area
            type="monotone"
            dataKey="actual"
            stroke="#0f766e"
            strokeWidth={2.2}
            fill="url(#actualFill)"
            dot={false}
            activeDot={{ r: 4 }}
            connectNulls={false}
            isAnimationActive={false}
          />

          {showForecast && (
            <Line
              type="monotone"
              dataKey="predicted"
              stroke="#4f46e5"
              strokeWidth={2.2}
              strokeDasharray="6 4"
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
