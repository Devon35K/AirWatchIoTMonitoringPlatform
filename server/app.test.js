import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "./app.js";

const inserted = [];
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
    assert.equal(table, "airwatch_readings");
    return {
      select(columns) {
        assert.equal(columns.includes("user_id"), false);
        return {
          order() {
            return {
              limit: async () => ({ data: readings, error: null }),
            };
          },
        };
      },
      insert(row) {
        inserted.push(row);
        return Promise.resolve({ error: null });
      },
    };
  },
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
