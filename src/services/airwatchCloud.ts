import type { DeviceStatus, HistorySample } from "./airwatchApi";
import type {
  DevicePowerEvent,
  DeviceSession,
  LocalAirWatchHistory,
  StoredReading,
} from "./airwatchLocalHistory";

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
  const timer = window.setTimeout(() => controller.abort(), 15000);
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

export async function uploadAirWatchHistory(history: LocalAirWatchHistory) {
  if (!history.readings.length && !history.sessions.length && !history.powerEvents.length) return;
  if (!deviceToken) throw new Error("Cloud device token is not configured in this APK build");

  await cloudRequest("/api/history/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AirWatch-Device-Token": deviceToken,
    },
    body: JSON.stringify({
      readings: history.readings.map((reading: StoredReading) => ({
        client_record_id: reading.id,
        session_id: reading.sessionId,
        device_id: reading.deviceId,
        observed_at: new Date(reading.epoch * 1000).toISOString(),
        valid: true,
        co2: reading.co2,
        temperature: reading.temp,
        humidity: reading.hum,
        quality: reading.quality,
        display_theme: reading.displayTheme,
        fan_on: reading.fanOn,
        fan_mode: reading.fanMode,
        muted: reading.muted,
        alarm_active: reading.alarmActive,
        system_on: reading.systemOn,
        uptime_seconds: Math.floor(reading.uptime),
        last_reading_uptime: Math.floor(reading.lastReadingUptime),
        last_reading_epoch: Math.floor(reading.lastReadingEpoch),
      })),
      sessions: history.sessions.map((session: DeviceSession) => ({
        session_id: session.id,
        device_id: session.deviceName,
        device_name: session.deviceName,
        opened_at: new Date(session.openedAt).toISOString(),
        closed_at: session.closedAt === null ? null : new Date(session.closedAt).toISOString(),
        peak_co2: session.peakCo2,
        peak_at: session.peakAt === null ? null : new Date(session.peakAt * 1000).toISOString(),
      })),
      power_events: history.powerEvents.map((event: DevicePowerEvent) => ({
        event_id: event.id,
        device_id: event.deviceId,
        system_on: event.systemOn,
        event_kind: event.kind,
        observed_at: new Date(event.at).toISOString(),
      })),
    }),
  });
}

export async function getCloudActivity(): Promise<{
  sessions: DeviceSession[];
  powerEvents: DevicePowerEvent[];
}> {
  const activity = await cloudRequest<{
    sessions: Array<{
      session_id: string;
      device_id: string;
      device_name: string;
      opened_at: string;
      closed_at: string | null;
      peak_co2: number | null;
      peak_at: string | null;
    }>;
    power_events: Array<{
      event_id: string;
      device_id: string;
      system_on: boolean;
      event_kind: "observed" | "transition";
      observed_at: string;
    }>;
  }>("/api/activity", { cache: "no-store" });
  return {
    sessions: activity.sessions.map((session) => ({
      id: session.session_id,
      deviceName: session.device_name,
      cloudSynced: true,
      openedAt: Date.parse(session.opened_at),
      closedAt: session.closed_at ? Date.parse(session.closed_at) : null,
      peakCo2: session.peak_co2,
      peakAt: session.peak_at ? Math.floor(Date.parse(session.peak_at) / 1000) : null,
    })),
    powerEvents: activity.power_events.map((event) => ({
      id: event.event_id,
      deviceId: event.device_id,
      cloudSynced: true,
      at: Date.parse(event.observed_at),
      systemOn: event.system_on,
      kind: event.event_kind,
    })),
  };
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
