import type { DeviceStatus, HistorySample } from "./airwatchApi";

type CloudReading = {
  device_id: string;
  observed_at: string;
  valid: boolean;
  co2: number;
  temperature: number;
  humidity: number;
  quality: string;
  display_theme: "light" | "dark";
  fan_on: boolean;
  fan_mode: "auto" | "on" | "off";
  muted: boolean;
  alarm_active: boolean;
  system_on: boolean;
  uptime_seconds: number;
  last_reading_uptime: number;
  last_reading_epoch: number;
};

export const airwatchCloudConfigured = import.meta.env.VITE_AIRWATCH_CLOUD_ENABLED === "true";
const deviceToken = import.meta.env.VITE_AIRWATCH_DEVICE_TOKEN?.trim() ?? "";
const cloudApiBaseUrl = (import.meta.env.VITE_AIRWATCH_CLOUD_API_URL ?? "").replace(/\/+$/, "");

async function cloudRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${cloudApiBaseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { Accept: "application/json", ...init?.headers },
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        result && typeof result === "object" && "error" in result
          ? String(result.error)
          : `Cloud request failed (${response.status})`;
      throw new Error(message);
    }
    return result as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function uploadAirWatchReading(deviceId: string, status: DeviceStatus) {
  if (!status.valid) return;
  if (!deviceToken) throw new Error("Cloud device token is not configured in this APK build");

  await cloudRequest("/api/readings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AirWatch-Device-Token": deviceToken,
    },
    body: JSON.stringify({
      device_id: deviceId,
      valid: status.valid,
      co2: status.co2,
      temperature: status.temperature,
      humidity: status.humidity,
      quality: status.quality,
      display_theme: status.displayTheme,
      fan_on: status.fanOn,
      fan_mode: status.fanMode,
      muted: status.muted,
      alarm_active: status.alarmActive,
      system_on: status.systemOn,
      uptime_seconds: status.uptimeSeconds,
      last_reading_uptime: status.lastReadingUptime,
      last_reading_epoch: status.lastReadingEpoch,
    }),
  });
}

export async function getCloudSnapshot(): Promise<{
  status: DeviceStatus | null;
  samples: HistorySample[];
}> {
  const { readings } = await cloudRequest<{ readings: CloudReading[] }>("/api/readings", {
    cache: "no-store",
  });
  const rows = readings ?? [];
  const toEpoch = (row: CloudReading) =>
    row.last_reading_epoch || Math.floor(Date.parse(row.observed_at) / 1000);
  const samples = rows
    .slice()
    .reverse()
    .map((row): HistorySample => ({
      uptime: row.uptime_seconds,
      epoch: toEpoch(row),
      co2: row.co2,
      temp: row.temperature,
      hum: row.humidity,
    }));
  const latest = rows[0];
  if (!latest) return { status: null, samples };

  return {
    status: {
      setupRequired: false,
      valid: latest.valid,
      co2: latest.co2,
      temperature: latest.temperature,
      humidity: latest.humidity,
      quality: latest.quality,
      displayTheme: latest.display_theme,
      fanOn: latest.fan_on,
      fanMode: latest.fan_mode,
      muted: latest.muted,
      alarmActive: latest.alarm_active,
      systemOn: latest.system_on,
      uptimeSeconds: latest.uptime_seconds,
      lastReadingUptime: latest.last_reading_uptime,
      lastReadingEpoch: toEpoch(latest),
      wifi: { connected: false, ssid: "", ip: "", apSSID: "", apIP: "" },
    },
    samples,
  };
}
