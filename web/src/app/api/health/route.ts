import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const envStatus = {
    NEXT_PUBLIC_SUPABASE_URL: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("your-project-id")
    ),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
        !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY.includes("your-supabase")
    ),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
        !process.env.SUPABASE_SERVICE_ROLE_KEY.includes("your-supabase")
    ),
    DEVICE_API_KEY: Boolean(
      process.env.DEVICE_API_KEY &&
        !process.env.DEVICE_API_KEY.includes("ganti-dengan-secret")
    ),
  };

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        status: "demo-mode",
        supabaseConnected: false,
        envStatus,
        message: "Supabase belum dikonfigurasi; dashboard berjalan pada Mode Preview 30 Hari.",
      },
      { status: 200 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const [readingsCountRes, latestRes] = await Promise.all([
      supabase.from("readings").select("id", { count: "exact", head: true }),
      supabase
        .from("readings")
        .select("device_id,recorded_at,wqi_score,status")
        .order("recorded_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const dbError = readingsCountRes.error || latestRes.error;
    if (dbError) {
      return NextResponse.json(
        {
          status: "db-error",
          supabaseConnected: false,
          envStatus,
          error: dbError.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        status: "ok",
        supabaseConnected: true,
        envStatus,
        totalReadings: readingsCountRes.count ?? 0,
        latestReading: latestRes.data ?? null,
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        supabaseConnected: false,
        envStatus,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
