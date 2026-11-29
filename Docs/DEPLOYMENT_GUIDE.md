# AirWatch Deployment Guide

This guide deploys the AirWatch website and readings API to Render, configures public reading storage with Supabase, and publishes an Android APK download.

## What you need

- The AirWatch repository on GitHub, with the branch you intend to deploy (usually `main`).
- A Supabase project.
- A Render account connected to the GitHub repository.
- Android build tools installed locally if you need to build a cloud-enabled APK.

The ESP32 communicates with the Android app over Bluetooth Low Energy (BLE). The APK can also configure a 2.4 GHz router or phone-hotspot connection for the ESP32, but the firmware does not upload readings directly. The phone needs internet and an active BLE connection to relay readings through the Render API.

## 1. Create the Supabase table

1. Create a project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. In the project, open **SQL Editor → New query**.
3. Copy [`supabase/schema.sql`](../supabase/schema.sql) into the editor and run it once. If `airwatch_readings` already exists, also run [`supabase/public-dashboard-migration.sql`](../supabase/public-dashboard-migration.sql).
4. Open **Table Editor** and confirm `airwatch_readings` exists.

The table keeps row-level security enabled. The Render API accesses it using a server-only service-role key, and the website reads sensor fields through a public API endpoint.

## 2. Deploy the website on Render

1. Push the latest code to the GitHub branch you want Render to deploy.
2. In the [Render Dashboard](https://dashboard.render.com), select **New + → Blueprint**.
3. Connect the GitHub repository. Select the production branch (for example, `main`) and keep the Blueprint path as `render.yaml`.
4. Deploy the Blueprint. It creates an `airwatch-dashboard` static site and an `airwatch-api` Node web service described in [`render.yaml`](../render.yaml).
5. Wait for both services to show **Live**. Copy the dashboard URL and the API URL separately.

If a deployment fails, open the failed deployment and inspect the last lines of its build logs before retrying.

## 3. Add Supabase settings to Render

In Supabase, find the **Project URL** and **service_role** key under the project API settings. In Render, open **airwatch-api → Environment** and set:

| Key | Value |
| --- | --- |
| `SUPABASE_URL` | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase service-role key |
| `AIRWATCH_DEVICE_TOKEN` | A long, random token for APK uploads |
| `AIRWATCH_ALLOWED_ORIGINS` | Your dashboard URL (for example `https://your-site.onrender.com`) |

Keep `SUPABASE_SERVICE_ROLE_KEY` only in Render; never put it in website code or the APK. Then open **airwatch-dashboard → Environment**, set `VITE_AIRWATCH_CLOUD_ENABLED=true`, and set `VITE_AIRWATCH_CLOUD_API_URL` to the API service URL. Save and redeploy both services.

The APK upload token is included in the APK and can be extracted. Use a unique random token and rotate it if the APK is distributed widely.

Generate a token locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set the generated value in Render and in your local `.env`; do not commit it.

## 4. Build and publish the APK

To enable public cloud sync in the APK:

1. Copy `.env.example` to `.env`.
2. Set `VITE_AIRWATCH_CLOUD_ENABLED=true`, `VITE_AIRWATCH_CLOUD_API_URL` to the Render API service URL, and `VITE_AIRWATCH_DEVICE_TOKEN` to the same token configured in Render. Keep `.env` private; it is ignored by Git.
3. Run these commands in PowerShell from the repository root:

   ```powershell
   pnpm install --frozen-lockfile
   pnpm run build:apk
   New-Item -ItemType Directory -Force public\downloads
   Copy-Item android\app\build\outputs\apk\debug\app-debug.apk public\downloads\airwatch.apk -Force
   ```

4. Commit and push `public/downloads/airwatch.apk` to the branch Render deploys. Render will rebuild the site and include the APK at `/downloads/airwatch.apk`.

The generated APK is a debug build for testing. A separate signed release build is needed for Play Store distribution.

## 5. Verify the setup

1. Install the APK and connect to AirWatch over BLE.
2. Keep the phone online; valid readings upload about every 30 seconds.
3. Check `airwatch_readings` in Supabase and the public website dashboard.

Anyone who can reach the website can view the readings. The Render API limits and validates uploads; it does not expose the Supabase service-role key.

To configure device Wi-Fi, connect to AirWatch over BLE in the APK, open **Settings → ESP32 Wi-Fi connection**, and enter a 2.4 GHz router or phone-hotspot SSID/password. This only joins the ESP32 to Wi-Fi and updates its reported connection status; it does not replace the phone's cloud relay. BLE provisioning is currently unencrypted, so use a trusted test network only.

## Troubleshooting

- **Render reports `Cannot find native binding` for Rolldown:** make sure the latest `render.yaml` is deployed. Its build command uses `pnpm install --frozen-lockfile` and `pnpm-lock.yaml`, which includes the Linux binding; then trigger a new deploy.
- **`ERR_PNPM_OUTDATED_LOCKFILE`:** update and push `pnpm-lock.yaml` whenever `package.json` dependencies change. Render must receive both files.
- **APK download returns 404:** confirm `public/downloads/airwatch.apk` is committed to the deployed branch, then redeploy.
- **Website says cloud is not configured:** check `VITE_AIRWATCH_CLOUD_ENABLED` in Render and redeploy.
- **Uploads fail:** confirm the APK token matches `AIRWATCH_DEVICE_TOKEN` on Render, then check the Render service logs.
- **No readings appear:** confirm the APK uses the Render API URL, `SUPABASE_URL` points to the right project, and the phone has internet while connected to BLE.

