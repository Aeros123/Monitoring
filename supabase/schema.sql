-- ============================================================================
-- Skema Database PostgreSQL (Supabase)
-- Proyek: Sistem Monitoring, Analisis, dan Prediksi Kualitas Air Kolam Ikan
-- Interval Sampling: 1 Jam selama 30 Hari (~720 baris/bulan)
-- ============================================================================

-- 1. Tabel Profil Baku Mutu Kolam Ikan
create table if not exists public.fish_profiles (
  id text primary key,
  name text not null,
  description text not null,
  ph_min numeric(4,2) not null,
  ph_max numeric(4,2) not null,
  tds_max numeric(8,2) not null,
  turbidity_max numeric(8,2) not null,
  temp_min numeric(4,2) not null default 24.00,
  temp_max numeric(4,2) not null default 30.00,
  is_active boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Seed profil ikan air tawar umum di Indonesia
insert into public.fish_profiles (id, name, description, ph_min, ph_max, tds_max, turbidity_max, temp_min, temp_max, is_active)
values
  ('umum', 'Air Tawar Umum', 'Standar baku mutu umum budidaya ikan air tawar', 6.50, 8.50, 500.00, 30.00, 25.00, 30.00, true),
  ('nila', 'Ikan Nila', 'Toleran sedang, optimal air tenang dan jernih-sedang', 6.50, 8.50, 500.00, 35.00, 25.00, 30.00, false),
  ('lele', 'Ikan Lele', 'Toleransi kekeruhan lebih tinggi (termasuk semi-bioflok)', 6.50, 8.00, 800.00, 80.00, 24.00, 32.00, false),
  ('koi', 'Ikan Koi', 'Membutuhkan air sangat jernih dan parameter stabil', 6.80, 7.80, 350.00, 15.00, 20.00, 26.00, false),
  ('gurame', 'Ikan Gurame', 'Optimal di pH netral hingga sedikit basa dengan kekeruhan rendah', 6.50, 8.00, 450.00, 25.00, 25.00, 30.00, false)
on conflict (id) do nothing;

-- 2. Tabel Data Sensor per 1 Jam
create table if not exists public.readings (
  id bigserial primary key,
  device_id text not null default 'kolam-node-01',
  recorded_at timestamptz not null,
  ph numeric(5,2) not null,
  tds_ppm numeric(8,2) not null,
  turbidity_ntu numeric(8,2) not null,
  temperature_c numeric(5,2),
  water_level smallint not null check (water_level in (0, 1)),
  -- Nilai tegangan mentah disimpan agar re-kalibrasi historis tetap memungkinkan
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

-- 3. Tabel Hasil Prediksi (Forecasting)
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

-- 4. Tabel Log Pemeliharaan Kolam & Sensor (Selama 1 Bulan)
create table if not exists public.maintenance_logs (
  id bigserial primary key,
  device_id text not null default 'kolam-node-01',
  logged_at timestamptz not null default now(),
  category text not null check (category in ('sensor_clean', 'calibration', 'water_change', 'feeding', 'other')),
  note text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_maintenance_time
  on public.maintenance_logs (device_id, logged_at desc);

-- 5. Row Level Security (RLS)
alter table public.fish_profiles enable row level security;
alter table public.readings enable row level security;
alter table public.forecasts enable row level security;
alter table public.maintenance_logs enable row level security;

-- Dashboard hanya perlu baca (anon key boleh SELECT, semua write lewat Next.js Server API dengan service_role key)
drop policy if exists "Public read fish_profiles" on public.fish_profiles;
create policy "Public read fish_profiles" on public.fish_profiles for select using (true);

drop policy if exists "Public read readings" on public.readings;
create policy "Public read readings" on public.readings for select using (true);

drop policy if exists "Public read forecasts" on public.forecasts;
create policy "Public read forecasts" on public.forecasts for select using (true);

drop policy if exists "Public read maintenance_logs" on public.maintenance_logs;
create policy "Public read maintenance_logs" on public.maintenance_logs for select using (true);
