"""
Engine Analisis Kualitas Air & Prediksi Time-Series (Kolam Ikan)
---------------------------------------------------------------
Mengambil data historis interval 1 jam dari Supabase (atau data CSV/simulasi),
melakukan:
1. Pembersihan & resampling grid 1 jam yang rapi
2. Analisis statistik, deteksi anomali (Z-score), dan korelasi antar parameter
3. Prediksi (Forecasting) 24 - 72 jam ke depan menggunakan:
   - Holt-Winters Triple Exponential Smoothing (musiman 24 jam) jika data >= 48 jam
   - Holt Linear Trend / Regresi jika data 6 - 47 jam
4. Menyimpan hasil prediksi ke tabel `forecasts` di Supabase.
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd
from dotenv import load_dotenv
from statsmodels.tsa.holtwinters import ExponentialSmoothing, Holt

load_dotenv()

TARGET_PARAMETERS = ("ph", "tds_ppm", "turbidity_ntu", "temperature_c")
WIB = timezone(timedelta(hours=7))


def fetch_readings_from_supabase(device_id: str, days: int = 30) -> pd.DataFrame:
    """Ambil data historis dari Supabase untuk device tertentu."""
    from supabase import create_client

    url = os.environ["SUPABASE_URL"]
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    client = create_client(url, key)

    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    resp = (
        client.table("readings")
        .select("recorded_at,ph,tds_ppm,turbidity_ntu,temperature_c,water_level,wqi_score,status")
        .eq("device_id", device_id)
        .gte("recorded_at", since)
        .order("recorded_at", desc=False)
        .limit(2000)
        .execute()
    )
    rows = resp.data or []
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows)
    df["recorded_at"] = pd.to_datetime(df["recorded_at"], utc=True)
    return df


def generate_synthetic_pond_data(hours: int = 720) -> pd.DataFrame:
    """Bangkitkan data simulasi realistis 30 hari (720 jam) untuk uji lokal."""
    rng = np.random.default_rng(42)
    now = datetime.now(WIB).replace(minute=0, second=0, microsecond=0)
    timestamps = [now - timedelta(hours=hours - 1 - i) for i in range(hours)]
    t = np.arange(hours, dtype=float)

    # Pola diurnal 24 jam (suhu naik siang hari, pH sedikit naik saat fotosintesis alga)
    diurnal = np.sin(2 * np.pi * (t - 8) / 24.0)
    temp = 27.2 + 1.4 * diurnal + 0.3 * np.sin(2 * np.pi * t / (24 * 7)) + rng.normal(0, 0.18, hours)
    ph = 7.25 + 0.22 * diurnal - 0.0003 * t + rng.normal(0, 0.06, hours)
    # TDS naik bertahap akibat akumulasi pakan lalu turun saat ganti air di hari ke-15 & ke-25
    tds = 240.0 + 0.32 * t + 6.0 * diurnal + rng.normal(0, 4.5, hours)
    tds[360:] -= 85.0  # Ganti air ke-1
    tds[600:] -= 70.0  # Ganti air ke-2
    turb = 14.0 + 0.015 * t + 1.2 * diurnal + rng.normal(0, 1.1, hours)
    turb[360:] -= 5.5
    turb[600:] -= 4.0

    return pd.DataFrame(
        {
            "recorded_at": pd.to_datetime(timestamps, utc=True),
            "ph": np.clip(np.round(ph, 2), 4.0, 10.0),
            "tds_ppm": np.clip(np.round(tds, 2), 50.0, 1500.0),
            "turbidity_ntu": np.clip(np.round(turb, 2), 0.5, 200.0),
            "temperature_c": np.clip(np.round(temp, 2), 18.0, 38.0),
            "water_level": np.ones(hours, dtype=int),
        }
    )


def prepare_hourly_series(df: pd.DataFrame, param: str) -> pd.Series:
    """Resample ke grid per 1 jam yang seragam dan interpolasi celah pendek."""
    s = df.set_index("recorded_at")[param].astype(float).sort_index()
    s = s.resample("1h").mean().interpolate(method="time", limit=6).dropna()
    return s


def forecast_parameter(series: pd.Series, horizon_hours: int = 48) -> tuple[list[dict[str, Any]], str]:
    """Jalankan prediksi time-series dengan Holt-Winters atau fallback Holt Linear."""
    n = len(series)
    values = series.to_numpy(dtype=float)
    last_ts = series.index[-1]

    if n < 6:
        # Data sangat minim: rata-rata konstan sederhana
        mean_val = float(np.mean(values)) if n > 0 else 0.0
        std_val = float(np.std(values)) if n > 1 else 0.5
        preds = np.full(horizon_hours, mean_val)
        model_name = "moving-baseline"
    elif n < 48:
        # Data < 2 hari: Holt Linear Trend (tanpa musiman 24 jam)
        try:
            fit = Holt(values, damped_trend=True).fit(optimized=True)
            preds = fit.forecast(horizon_hours)
            std_val = float(np.std(values - fit.fittedvalues))
            model_name = "holt-damped"
        except Exception:
            preds = np.full(horizon_hours, float(np.mean(values[-6:])))
            std_val = float(np.std(values))
            model_name = "moving-baseline"
    else:
        # Data >= 48 jam: Holt-Winters Musiman 24 jam (menangkap siklus siang/malam kolam)
        try:
            fit = ExponentialSmoothing(
                values,
                trend="add",
                damped_trend=True,
                seasonal="add",
                seasonal_periods=24,
            ).fit(optimized=True)
            preds = fit.forecast(horizon_hours)
            std_val = float(np.std(values - fit.fittedvalues))
            model_name = "holt-winters-24h"
        except Exception:
            fit = Holt(values, damped_trend=True).fit(optimized=True)
            preds = fit.forecast(horizon_hours)
            std_val = float(np.std(values - fit.fittedvalues))
            model_name = "holt-damped"

    std_val = max(std_val, 0.05)
    rows: list[dict[str, Any]] = []
    for h in range(1, horizon_hours + 1):
        target_ts = (last_ts + timedelta(hours=h)).astimezone(timezone.utc)
        margin = 1.96 * std_val * np.sqrt(1 + h / 24.0)
        val = float(preds[h - 1])
        rows.append(
            {
                "horizon_hours": h,
                "target_at": target_ts.isoformat(),
                "predicted_value": round(val, 2),
                "lower_bound": round(val - margin, 2),
                "upper_bound": round(val + margin, 2),
            }
        )
    return rows, model_name


def compute_summary_analytics(df: pd.DataFrame) -> dict[str, Any]:
    """Hitung statistik deskriptif, anomali (Z-score > 2.5), dan korelasi."""
    stats: dict[str, Any] = {}
    anomalies: list[dict[str, Any]] = []

    for param in TARGET_PARAMETERS:
        if param not in df.columns or df[param].dropna().empty:
            continue
        col = df[param].dropna().astype(float)
        mean_v = float(col.mean())
        std_v = float(col.std(ddof=0))
        stats[param] = {
            "min": round(float(col.min()), 2),
            "max": round(float(col.max()), 2),
            "mean": round(mean_v, 2),
            "std": round(std_v, 2),
            "latest": round(float(col.iloc[-1]), 2),
        }
        if std_v > 1e-6:
            z = (col - mean_v).abs() / std_v
            outliers = df.loc[z[z > 2.5].index]
            for _, row in outliers.tail(5).iterrows():
                anomalies.append(
                    {
                        "recorded_at": row["recorded_at"].isoformat(),
                        "parameter": param,
                        "value": round(float(row[param]), 2),
                        "z_score": round(float(abs(row[param] - mean_v) / std_v), 2),
                    }
                )

    corr_matrix: dict[str, dict[str, float]] = {}
    valid_cols = [c for c in TARGET_PARAMETERS if c in df.columns]
    if len(valid_cols) >= 2 and len(df) >= 5:
        corr = df[valid_cols].corr().fillna(0).round(3)
        corr_matrix = corr.to_dict()

    return {
        "total_samples": int(len(df)),
        "stats": stats,
        "anomalies": anomalies,
        "correlations": corr_matrix,
    }


def save_forecasts_to_supabase(device_id: str, forecast_rows: list[dict[str, Any]]) -> None:
    """Simpan hasil prediksi terbaru ke tabel `forecasts` di Supabase."""
    from supabase import create_client

    url = os.environ["SUPABASE_URL"]
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    client = create_client(url, key)

    # Hapus forecast lama milik device agar tabel tetap ramping
    client.table("forecasts").delete().eq("device_id", device_id).execute()

    batch_size = 200
    for i in range(0, len(forecast_rows), batch_size):
        client.table("forecasts").insert(forecast_rows[i : i + batch_size]).execute()


def main() -> None:
    parser = argparse.ArgumentParser(description="Analisis & Prediksi Kualitas Air Kolam Ikan")
    parser.add_argument("--device-id", default=os.getenv("DEVICE_ID", "kolam-node-01"))
    parser.add_argument("--horizon", type=int, default=48, help="Jam prediksi ke depan (default: 48)")
    parser.add_argument("--demo", action="store_true", help="Jalankan dengan data simulasi 30 hari")
    args = parser.parse_args()

    if args.demo:
        df = generate_synthetic_pond_data(hours=720)
    else:
        df = fetch_readings_from_supabase(args.device_id, days=30)
        if df.empty:
            print(f"[Info] Belum ada data di Supabase untuk device '{args.device_id}'.")
            return

    generated_at = datetime.now(timezone.utc).isoformat()
    analytics = compute_summary_analytics(df)

    all_forecasts: list[dict[str, Any]] = []
    model_summary: dict[str, str] = {}

    for param in TARGET_PARAMETERS:
        if param not in df.columns or df[param].dropna().empty:
            continue
        series = prepare_hourly_series(df, param)
        rows, model_name = forecast_parameter(series, horizon_hours=args.horizon)
        model_summary[param] = model_name
        for r in rows:
            # Batasi rentang fisik wajar per parameter
            pred_val = r["predicted_value"]
            low_val = r["lower_bound"]
            up_val = r["upper_bound"]
            if param == "ph":
                pred_val = float(np.clip(pred_val, 0.0, 14.0))
                low_val = float(np.clip(low_val, 0.0, 14.0))
                up_val = float(np.clip(up_val, 0.0, 14.0))
            elif param in ("tds_ppm", "turbidity_ntu"):
                pred_val = max(0.0, pred_val)
                low_val = max(0.0, low_val)
                up_val = max(0.0, up_val)

            all_forecasts.append(
                {
                    "device_id": args.device_id,
                    "generated_at": generated_at,
                    "target_at": r["target_at"],
                    "horizon_hours": r["horizon_hours"],
                    "parameter": param,
                    "predicted_value": pred_val,
                    "lower_bound": low_val,
                    "upper_bound": up_val,
                    "model_name": model_name,
                }
            )

    if args.demo:
        output = {
            "mode": "demo",
            "generated_at": generated_at,
            "models": model_summary,
            "analytics": analytics,
            "sample_forecasts_head": all_forecasts[:6],
        }
        print(json.dumps(output, indent=2))
    else:
        save_forecasts_to_supabase(args.device_id, all_forecasts)
        print(
            f"[Sukses] {len(all_forecasts)} titik prediksi disimpan untuk '{args.device_id}'. "
            f"Model: {model_summary}"
        )


if __name__ == "__main__":
    main()
