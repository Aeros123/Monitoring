import { NextRequest, NextResponse } from "next/server";
import { addDemoMaintenanceLog } from "@/lib/demo-data";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { MaintenanceLog } from "@/lib/types";

const VALID_CATEGORIES = new Set<MaintenanceLog["category"]>([
  "sensor_clean",
  "calibration",
  "water_change",
  "other",
]);

export async function POST(request: NextRequest) {
  let body: {
    deviceId?: string;
    category?: MaintenanceLog["category"];
    note?: string;
    demo?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const category = body.category && VALID_CATEGORIES.has(body.category) ? body.category : "other";
  const note = body.note?.trim();
  const deviceId = body.deviceId || process.env.DEFAULT_DEVICE_ID || "kolam-node-01";

  if (!note) {
    return NextResponse.json({ error: "Catatan tidak boleh kosong" }, { status: 400 });
  }

  if (!body.demo && isSupabaseConfigured()) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("maintenance_logs")
      .insert({
        device_id: deviceId,
        category,
        note,
        logged_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, log: data }, { status: 201 });
  }

  const log = addDemoMaintenanceLog(category, note, deviceId);
  return NextResponse.json({ ok: true, log }, { status: 201 });
}
