import { createClient } from "@supabase/supabase-js";
import { createApp } from "./app.js";

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const deviceToken = process.env.AIRWATCH_DEVICE_TOKEN;

if (!supabaseUrl || !serviceRoleKey || !deviceToken) {
  throw new Error(
    "Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and AIRWATCH_DEVICE_TOKEN before starting.",
  );
}

const supabaseClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const allowedOrigins = (process.env.AIRWATCH_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const app = createApp({ supabaseClient, deviceToken, allowedOrigins });
const port = Number(process.env.PORT ?? 10000);

app.listen(port, () => {
  console.log(`AirWatch server listening on port ${port}`);
});
