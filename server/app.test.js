import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "./app.js";

const inserted = [];
const upserted = [];
const readings = [
  {
    device_id: "AirWatch-Test",
    observed_at: "2026-01-01T00:00:00.000Z",
    valid: true,
    co2: 650,
    temperature: 22.5,
    humidity: 45,
    quality: "Good",
    display_theme: "dark",
    fan_on: false,
    fan_mode: "auto",
    muted: false,
    alarm_active: false,
    system_on: true,
    uptime_seconds: 10,
    last_reading_uptime: 10,
    last_reading_epoch: 1767225600,
  },
];
const uploadPayload = { ...readings[0] };
delete uploadPayload.observed_at;
const fakeSupabase = {
  from(table) {
    return {
      select(columns) {
        if (table === "airwatch_readings") assert.equal(columns.includes("user_id"), false);
        return {
          order() {
            return {
              limit: async () => ({ data: table === "airwatch_readings" ? readings : [], error: null }),
            };
          },
        };
      },
      insert(row) {
        assert.equal(table, "airwatch_readings");
        inserted.push(row);
        return Promise.resolve({ error: null });
      },
      upsert(rows, options) {
        upserted.push({ table, rows, options });
        return Promise.resolve({ error: null });
      },
    };
  },
};
const historyPayload = {
  readings: [{
    ...uploadPayload,
    client_record_id: "test-reading-1",
    session_id: "test-session-1",
    observed_at: readings[0].observed_at,
  }],
  sessions: [{
    session_id: "test-session-1",
    device_id: "AirWatch-Test",
    device_name: "AirWatch-Test",
    opened_at: "2026-01-01T00:00:00.000Z",
    closed_at: null,
    peak_co2: 650,
    peak_at: "2026-01-01T00:00:00.000Z",
  }],
  power_events: [{
    event_id: "test-event-1",
    device_id: "AirWatch-Test",
    system_on: true,
    event_kind: "observed",
    observed_at: "2026-01-01T00:00:00.000Z",
  }],
};

let server;
let baseUrl;
before(async () => {
  server = createApp({
    supabaseClient: fakeSupabase,
    deviceToken: "test-device-token",
    distPath: "server/test-no-static",
  }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

test("public readings endpoint returns the latest sensor rows", async () => {
  const response = await fetch(`${baseUrl}/api/readings`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { readings });
});

test("public activity endpoint returns sessions and device power history", async () => {
  const response = await fetch(`${baseUrl}/api/activity`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { sessions: [], power_events: [] });
});

test("reading ingestion requires the device token", async () => {
  const response = await fetch(`${baseUrl}/api/readings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(readings[0]),
  });
  assert.equal(response.status, 401);
  assert.equal(inserted.length, 0);
});

test("reading ingestion validates payloads before storing", async () => {
  const response = await fetch(`${baseUrl}/api/readings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AirWatch-Device-Token": "test-device-token",
    },
    body: JSON.stringify({ ...uploadPayload, humidity: 120 }),
  });
  assert.equal(response.status, 400);
  assert.equal(inserted.length, 0);
});

test("valid device readings are stored after token verification", async () => {
  const response = await fetch(`${baseUrl}/api/readings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AirWatch-Device-Token": "test-device-token",
    },
    body: JSON.stringify(uploadPayload),
  });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].device_id, readings[0].device_id);
});

test("direct device readings use a stable id to avoid APK relay duplicates", async () => {
  const response = await fetch(`${baseUrl}/api/readings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AirWatch-Device-Token": "test-device-token",
    },
    body: JSON.stringify({
      ...uploadPayload,
      client_record_id: "direct-device-reading-1",
      session_id: null,
      observed_at: readings[0].observed_at,
    }),
  });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(upserted.at(-1).table, "airwatch_readings");
  assert.equal(upserted.at(-1).options.onConflict, "client_record_id");
  assert.equal(upserted.at(-1).options.ignoreDuplicates, true);
});

test("history sync requires the device token", async () => {
  const response = await fetch(`${baseUrl}/api/history/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(historyPayload),
  });
  assert.equal(response.status, 401);
  assert.equal(upserted.length, 1);
});

test("history sync validates and idempotently upserts readings and activity", async () => {
  const response = await fetch(`${baseUrl}/api/history/sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AirWatch-Device-Token": "test-device-token",
    },
    body: JSON.stringify(historyPayload),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(upserted.slice(1).map((entry) => entry.table), [
    "airwatch_readings",
    "airwatch_device_sessions",
    "airwatch_device_power_events",
  ]);
  assert.equal(upserted[1].options.onConflict, "client_record_id");
  assert.equal(upserted[2].options.onConflict, "session_id");
  assert.equal(upserted[3].options.onConflict, "event_id");
});

test("history sync rejects invalid records before writing", async () => {
  const response = await fetch(`${baseUrl}/api/history/sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AirWatch-Device-Token": "test-device-token",
    },
    body: JSON.stringify({
      ...historyPayload,
      readings: [{ ...historyPayload.readings[0], humidity: 150 }],
    }),
  });
  assert.equal(response.status, 400);
  assert.equal(upserted.length, 4);
});
