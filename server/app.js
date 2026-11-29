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
  app.use(express.json({ limit: "4kb" }));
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
      .limit(360);
    if (error) {
      console.error("Could not read public AirWatch readings", error.message);
      response.status(502).json({ error: "Could not load cloud readings" });
      return;
    }
    response.json({ readings: data ?? [] });
  });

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
      const parsed = readingSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: "Reading payload is invalid" });
        return;
      }
      const { error } = await supabaseClient.from("airwatch_readings").insert(parsed.data);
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
