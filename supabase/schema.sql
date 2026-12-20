-- ============================================================================
-- Skema Database PostgreSQL (Supabase)
-- Proyek: AquaSense — Monitoring, Analisis & Prediksi Kualitas Air
-- Interval Sampling: 1 Jam selama 30 Hari (~720 baris/bulan)
-- ============================================================================

-- 1. Tabel Data Sensor per 1 Jam
create table if not exists public.readings (
  id bigserial primary key,
  device_id text not null default 'kolam-node-01',
  recorded_at timestamptz not null,
  ph numeric(5,2) not null,
  tds_ppm numeric(8,2) not null,
  turbidity_ntu numeric(8,2) not null,
  temperature_c numeric(5,2),
  water_level smallint not null check (water_level in (0, 1)),
  ph_voltage numeric(6,4),
  tds_voltage numeric(6,4),
  turbidity_voltage numeric(6,4),
  wifi_rssi integer,
  wqi_score numeric(5,2),
  status text not null default 'normal' check (status in ('normal', 'warning', 'danger')),
  created_at timestamptz not null default now(),
  constraint uq_device_recorded_at unique (device_id, recorded_at)
);

create index if not exists idx_readings_device_time
  on public.readings (device_id, recorded_at desc);

-- 2. Tabel Hasil Prediksi (Forecasting)
create table if not exists public.forecasts (
  id bigserial primary key,
  device_id text not null default 'kolam-node-01',
  generated_at timestamptz not null default now(),
  target_at timestamptz not null,
  horizon_hours integer not null,
  parameter text not null check (parameter in ('ph', 'tds_ppm', 'turbidity_ntu', 'temperature_c')),
  predicted_value numeric(8,2) not null,
  lower_bound numeric(8,2),
  upper_bound numeric(8,2),
  model_name text not null default 'holt-winters',
  created_at timestamptz not null default now()
);

create index if not exists idx_forecasts_lookup
  on public.forecasts (device_id, parameter, generated_at desc, target_at asc);

-- 3. Tabel Log Pemeliharaan (Selama 1 Bulan)
create table if not exists public.maintenance_logs (
  id bigserial primary key,
  device_id text not null default 'kolam-node-01',
  logged_at timestamptz not null default now(),
  category text not null check (category in ('sensor_clean', 'calibration', 'water_change', 'other')),
  note text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_maintenance_time
  on public.maintenance_logs (device_id, logged_at desc);

-- 4. Row Level Security (RLS)
alter table public.readings enable row level security;
alter table public.forecasts enable row level security;
alter table public.maintenance_logs enable row level security;

drop policy if exists "Public read readings" on public.readings;
create policy "Public read readings" on public.readings for select using (true);

drop policy if exists "Public read forecasts" on public.forecasts;
create policy "Public read forecasts" on public.forecasts for select using (true);

drop policy if exists "Public read maintenance_logs" on public.maintenance_logs;
create policy "Public read maintenance_logs" on public.maintenance_logs for select using (true);

grant usage on schema public to anon, authenticated, service_role;
grant select on public.readings, public.forecasts, public.maintenance_logs to anon, authenticated;
grant all on public.readings, public.forecasts, public.maintenance_logs to service_role;
grant usage, select on all sequences in schema public to service_role;
