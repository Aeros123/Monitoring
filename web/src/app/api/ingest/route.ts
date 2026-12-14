import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { evaluateWaterQuality, WATER_STANDARD } from "@/lib/water-quality";

interface IngestBody {
  device_id?: string;
  recorded_at?: string;
  ph: number;
  tds_ppm: number;
  turbidity_ntu: number;
  temperature_c?: number | null;
  water_level: number;
  ph_voltage?: number;
  tds_voltage?: number;
  turbidity_voltage?: number;
  wifi_rssi?: number;
}

export async function POST(request: NextRequest) {
  const expectedKey = process.env.DEVICE_API_KEY;
  if (expectedKey) {
    const providedKey = request.headers.get("x-device-key");
    if (providedKey !== expectedKey) {
      return NextResponse.json({ error: "Unauthorized device key" }, { status: 401 });
    }
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase belum dikonfigurasi pada environment variables." },
      { status: 503 }
    );
  }

  let body: IngestBody;
  try {
    body = (await request.json()) as IngestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (
    typeof body.ph !== "number" ||
    typeof body.tds_ppm !== "number" ||
    typeof body.turbidity_ntu !== "number" ||
    (body.water_level !== 0 && body.water_level !== 1)
  ) {
    return NextResponse.json(
      { error: "Field wajib tidak lengkap (ph, tds_ppm, turbidity_ntu, water_level)." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const deviceId = (body.device_id || process.env.DEFAULT_DEVICE_ID || "kolam-node-01").trim();

  const recordedAt =
    body.recorded_at && !Number.isNaN(Date.parse(body.recorded_at))
      ? new Date(body.recorded_at).toISOString()
      : new Date().toISOString();

  const tempVal =
    typeof body.temperature_c === "number" && Number.isFinite(body.temperature_c)
      ? Number(body.temperature_c.toFixed(2))
      : null;

  const { wqi, status } = evaluateWaterQuality(
    {
      ph: body.ph,
      tds_ppm: body.tds_ppm,
      turbidity_ntu: body.turbidity_ntu,
      temperature_c: tempVal,
      water_level: body.water_level as 0 | 1,
    },
    WATER_STANDARD
  );

  const row = {
    device_id: deviceId,
    recorded_at: recordedAt,
    ph: Number(body.ph.toFixed(2)),
    tds_ppm: Number(body.tds_ppm.toFixed(2)),
    turbidity_ntu: Number(body.turbidity_ntu.toFixed(2)),
    temperature_c: tempVal,
    water_level: body.water_level,
    ph_voltage: typeof body.ph_voltage === "number" ? Number(body.ph_voltage.toFixed(4)) : null,
    tds_voltage: typeof body.tds_voltage === "number" ? Number(body.tds_voltage.toFixed(4)) : null,
    turbidity_voltage:
      typeof body.turbidity_voltage === "number" ? Number(body.turbidity_voltage.toFixed(4)) : null,
    wifi_rssi: typeof body.wifi_rssi === "number" ? Math.round(body.wifi_rssi) : null,
    wqi_score: wqi,
    status,
  };

  const { error } = await supabase
    .from("readings")
    .upsert(row, { onConflict: "device_id,recorded_at" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, wqi_score: wqi, status, recorded_at: recordedAt }, { status: 201 });
}
