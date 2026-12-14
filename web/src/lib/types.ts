export type QualityStatus = "normal" | "warning" | "danger";

export type ParameterKey = "ph" | "tds_ppm" | "turbidity_ntu" | "temperature_c";

export interface WaterStandard {
  ph_min: number;
  ph_max: number;
  tds_max: number;
  turbidity_max: number;
  temp_min: number;
  temp_max: number;
}

export interface WaterReading {
  id?: number;
  device_id: string;
  recorded_at: string;
  ph: number;
  tds_ppm: number;
  turbidity_ntu: number;
  temperature_c: number | null;
  water_level: 0 | 1;
  ph_voltage?: number | null;
  tds_voltage?: number | null;
  turbidity_voltage?: number | null;
  wifi_rssi?: number | null;
  wqi_score: number;
  status: QualityStatus;
}

export interface ForecastPoint {
  device_id: string;
  generated_at: string;
  target_at: string;
  horizon_hours: number;
  parameter: ParameterKey;
  predicted_value: number;
  lower_bound: number;
  upper_bound: number;
  model_name: string;
}

export interface MaintenanceLog {
  id: number;
  device_id: string;
  logged_at: string;
  category: "sensor_clean" | "calibration" | "water_change" | "other";
  note: string;
}

export interface ParameterStats {
  parameter: ParameterKey;
  label: string;
  unit: string;
  latest: number;
  min: number;
  max: number;
  mean: number;
  std: number;
  trendPer24h: number;
}

export interface AnomalyItem {
  recorded_at: string;
  parameter: ParameterKey;
  label: string;
  value: number;
  unit: string;
  z_score: number;
}

export interface ThresholdWarning {
  parameter: ParameterKey;
  label: string;
  severity: "warning" | "danger";
  message: string;
  hoursAhead?: number;
}

export interface DashboardPayload {
  mode: "live" | "demo";
  deviceId: string;
  range: "24h" | "7d" | "30d";
  standard: WaterStandard;
  latestReading: WaterReading | null;
  readings: WaterReading[];
  forecasts: Record<ParameterKey, ForecastPoint[]>;
  forecastModel: string;
  stats: ParameterStats[];
  anomalies: AnomalyItem[];
  warnings: ThresholdWarning[];
  recommendations: string[];
  maintenanceLogs: MaintenanceLog[];
  totalSamplesInWindow: number;
}
