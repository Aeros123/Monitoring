import { NextRequest, NextResponse } from "next/server";
import { generateDemoReadings } from "@/lib/demo-data";
import { getSupabasePublic, isSupabaseConfigured } from "@/lib/supabase";
import type { WaterReading } from "@/lib/types";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const deviceId = searchParams.get("deviceId") || process.env.DEFAULT_DEVICE_ID || "kolam-node-01";
  const forceDemo = searchParams.get("demo") === "1";

  let rows: WaterReading[] = [];

  if (!forceDemo && isSupabaseConfigured()) {
    const supabase = getSupabasePublic();
    const since = new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString();
    const { data } = await supabase
      .from("readings")
      .select("*")
      .eq("device_id", deviceId)
      .gte("recorded_at", since)
      .order("recorded_at", { ascending: true })
      .limit(1000);
    rows = (data ?? []) as WaterReading[];
  } else {
    rows = generateDemoReadings(deviceId, 720);
  }

  const header = [
    "device_id",
    "recorded_at",
    "ph",
    "tds_ppm",
    "turbidity_ntu",
    "temperature_c",
    "water_level",
    "wqi_score",
    "status",
    "ph_voltage",
    "tds_voltage",
    "turbidity_voltage",
    "wifi_rssi",
  ].join(",");

  const lines = rows.map((r) =>
    [
      r.device_id,
      r.recorded_at,
      r.ph,
      r.tds_ppm,
      r.turbidity_ntu,
      r.temperature_c ?? "",
      r.water_level,
      r.wqi_score ?? "",
      r.status,
      r.ph_voltage ?? "",
      r.tds_voltage ?? "",
      r.turbidity_voltage ?? "",
      r.wifi_rssi ?? "",
    ].join(",")
  );

  const csv = [header, ...lines].join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kualitas-air-${deviceId}-30hari.csv"`,
    },
  });
}
