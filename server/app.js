import { timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { z } from "zod";

const readingColumns = [
  "device_id",
  "observed_at",
  "valid",
  "co2",
  "temperature",
  "humidity",
  "quality",
  "display_theme",
  "fan_on",
  "fan_mode",
  "muted",
  "alarm_active",
  "system_on",
  "uptime_seconds",
  "last_reading_uptime",
  "last_reading_epoch",
].join(",");

const readingSchema = z
  .object({
    device_id: z.string().trim().min(1).max(80),
    valid: z.literal(true),
    co2: z.number().int().min(0).max(50000),
    temperature: z.number().finite().min(-100).max(150),
    humidity: z.number().finite().min(0).max(100),
    quality: z.string().trim().min(1).max(40),
    display_theme: z.enum(["light", "dark"]),
    fan_on: z.boolean(),
    fan_mode: z.enum(["auto", "on", "off"]),
    muted: z.boolean(),
    alarm_active: z.boolean(),
    system_on: z.boolean(),
    uptime_seconds: z.number().int().min(0),
    last_reading_uptime: z.number().int().min(0),
    last_reading_epoch: z.number().int().min(0),
  })
  .strict();

const directReadingSchema = readingSchema.extend({
  client_record_id: z.string().min(1).max(200).optional(),
  session_id: z.string().max(80).nullable().optional(),
  observed_at: z.string().datetime().optional(),
});

const historyReadingSchema = readingSchema.extend({
  client_record_id: z.string().min(1).max(200),
  session_id: z.string().max(80).nullable(),
  observed_at: z.string().datetime(),
});

const historySessionSchema = z.object({
  session_id: z.string().min(1).max(80),
  device_id: z.string().trim().min(1).max(80),
  device_name: z.string().trim().min(1).max(80),
  opened_at: z.string().datetime(),
  closed_at: z.string().datetime().nullable(),
  peak_co2: z.number().int().min(0).max(50000).nullable(),
  peak_at: z.string().datetime().nullable(),
}).strict();

const powerEventSchema = z.object({
  event_id: z.string().min(1).max(80),
  device_id: z.string().trim().min(1).max(80),
  system_on: z.boolean(),
  event_kind: z.enum(["observed", "transition"]),
  observed_at: z.string().datetime(),
}).strict();

const historySyncSchema = z.object({
  readings: z.array(historyReadingSchema).max(100),
  sessions: z.array(historySessionSchema).max(100),
  power_events: z.array(powerEventSchema).max(100),
}).strict();

function matchesToken(supplied, expected) {
  if (typeof supplied !== "string" || !expected) return false;
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  return (
    suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes)
  );
}

export function createApp({
  supabaseClient,
  deviceToken = "",
  allowedOrigins = [],
  distPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist"),
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  const origins = new Set([
    "capacitor://localhost",
    "ionic://localhost",
    "http://localhost",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://localhost",
    ...allowedOrigins,
  ]);
  app.use(
    cors({
      origin(origin, callback) {
        callback(null, !origin || origins.has(origin));
      },
      allowedHeaders: ["Content-Type", "X-AirWatch-Device-Token"],
      methods: ["GET", "POST", "OPTIONS"],
    }),
  );
  app.use(express.json({ limit: "256kb" }));
  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 600,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );

  app.get("/healthz", (_request, response) => response.json({ ok: true }));

  app.get("/api/readings", async (_request, response) => {
    if (!supabaseClient) {
      response.status(503).json({ error: "Cloud storage is not configured on the server" });
      return;
    }
    const { data, error } = await supabaseClient
      .from("airwatch_readings")
      .select(readingColumns)
      .order("observed_at", { ascending: false })
      .limit(1000);
    if (error) {
      console.error("Could not read public AirWatch readings", error.message);
      response.status(502).json({ error: "Could not load cloud readings" });
      return;
    }
    response.json({ readings: data ?? [] });
  });

  app.get("/api/activity", async (_request, response) => {
    if (!supabaseClient) {
      response.status(503).json({ error: "Cloud storage is not configured on the server" });
      return;
    }
    const [sessionsResult, powerEventsResult] = await Promise.all([
      supabaseClient
        .from("airwatch_device_sessions")
        .select("session_id,device_id,device_name,opened_at,closed_at,peak_co2,peak_at")
        .order("opened_at", { ascending: false })
        .limit(500),
      supabaseClient
        .from("airwatch_device_power_events")
        .select("event_id,device_id,system_on,event_kind,observed_at")
        .order("observed_at", { ascending: false })
        .limit(500),
    ]);
    if (sessionsResult.error || powerEventsResult.error) {
      console.error(
        "Could not read AirWatch activity",
        sessionsResult.error?.message ?? powerEventsResult.error?.message,
      );
      response.status(502).json({ error: "Could not load cloud activity" });
      return;
    }
    response.json({
      sessions: sessionsResult.data ?? [],
      power_events: powerEventsResult.data ?? [],
    });
  });

  app.post(
    "/api/history/sync",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 60,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
    async (request, response) => {
      if (!supabaseClient || !deviceToken) {
        response.status(503).json({ error: "Cloud ingestion is not configured on the server" });
        return;
      }
      if (!matchesToken(request.get("X-AirWatch-Device-Token"), deviceToken)) {
        response.status(401).json({ error: "Invalid device upload token" });
        return;
      }
      const parsed = historySyncSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: "History sync payload is invalid" });
        return;
      }
      const { readings, sessions, power_events: powerEvents } = parsed.data;
      const readingsResult = readings.length
        ? await supabaseClient
            .from("airwatch_readings")
            .upsert(readings, { onConflict: "client_record_id", ignoreDuplicates: true })
        : { error: null };
      if (readingsResult.error) {
        console.error("Could not sync AirWatch reading history", readingsResult.error.message);
        response.status(502).json({ error: "Could not sync cloud readings" });
        return;
      }
      const sessionsResult = sessions.length
        ? await supabaseClient
            .from("airwatch_device_sessions")
            .upsert(sessions, { onConflict: "session_id" })
        : { error: null };
      if (sessionsResult.error) {
        console.error("Could not sync AirWatch sessions", sessionsResult.error.message);
        response.status(502).json({ error: "Could not sync device sessions" });
        return;
      }
      const powerEventsResult = powerEvents.length
        ? await supabaseClient
            .from("airwatch_device_power_events")
            .upsert(powerEvents, { onConflict: "event_id", ignoreDuplicates: true })
        : { error: null };
      if (powerEventsResult.error) {
        console.error("Could not sync AirWatch power history", powerEventsResult.error.message);
        response.status(502).json({ error: "Could not sync device power history" });
        return;
      }
      response.status(200).json({ ok: true });
    },
  );

  app.post(
    "/api/readings",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 60,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
    async (request, response) => {
      if (!supabaseClient || !deviceToken) {
        response.status(503).json({ error: "Cloud ingestion is not configured on the server" });
        return;
      }
      if (!matchesToken(request.get("X-AirWatch-Device-Token"), deviceToken)) {
        response.status(401).json({ error: "Invalid device upload token" });
        return;
      }
      const parsed = directReadingSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: "Reading payload is invalid" });
        return;
      }
      const { error } = parsed.data.client_record_id
        ? await supabaseClient
            .from("airwatch_readings")
            .upsert(parsed.data, { onConflict: "client_record_id", ignoreDuplicates: true })
        : await supabaseClient.from("airwatch_readings").insert(parsed.data);
      if (error) {
        console.error("Could not store AirWatch reading", error.message);
        response.status(502).json({ error: "Could not save cloud reading" });
        return;
      }
      response.status(201).json({ ok: true });
    },
  );

  if (existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((request, response, next) => {
      if (request.method === "GET" && request.accepts("html")) {
        response.sendFile(path.join(distPath, "index.html"));
        return;
      }
      next();
    });
  }

  app.use("/api", (_request, response) =>
    response.status(404).json({ error: "API endpoint not found" }),
  );
  app.use((error, _request, response, _next) => {
    console.error("AirWatch server request failed", error.message);
    response.status(500).json({ error: "AirWatch server request failed" });
  });
  return app;
}
