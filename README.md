# AirWatch — Wireless Indoor Air Monitoring

AirWatch is an IoT indoor air-quality monitoring project built around an ESP32-S3 and a Sensirion SCD41 sensor. It reports carbon dioxide (CO₂), temperature, and relative humidity through a TFT interface, Bluetooth Low Energy, an Android app, and an optional cloud dashboard.

The project is a university prototype for *Wireless Air Tracking & CO₂ Handling — An IoT-Based Indoor Air Quality and Safety Monitoring Device*. It is not a certified medical or safety device.

## What the system does

- Measures CO₂, temperature, and relative humidity with an SCD41 sensor.
- Displays live readings and status on a local ILI9341 TFT.
- Controls an automatic or manual fan, mute state, display theme, and local alarms.
- Connects an Android device to the ESP32-S3 over BLE.
- Stores recent readings and device activity on the phone.
- Optionally uploads readings directly from the ESP32 or through the Android app to Render and Supabase.
- Provides a public web dashboard and APK download.

CO₂ readings are ventilation indicators. This system does not measure PM2.5, VOCs, carbon monoxide, smoke, or all indoor pollutants, and its threshold bands must not be treated as universal exposure or medical limits.

## Project status

The web app, Android wrapper, BLE contract, API, cloud ingestion, and firmware source are implemented. Some hardware and integration work remains unverified:

| Area | Status |
|---|---|
| React/Vite and TypeScript dashboard | Implemented |
| Android/Capacitor BLE app | Implemented; needs final device testing |
| BLE discovery and notification code | Phone scan/notification behavior observed; full controls require hardware verification |
| SCD41, TFT, touch, fan, buzzer, and NeoPixel | Firmware code present; physical testing required |
| ESP32 Wi-Fi provisioning and direct HTTPS upload | Implemented; compile and network tests required |
| Render API and Supabase storage | Implemented; deployment credentials and end-to-end testing required |

See [Docs/TEST_PLAN.md](Docs/TEST_PLAN.md) for the verification matrix and [firmware/README.md](firmware/README.md) for the current firmware limitations.

## System architecture

```mermaid
flowchart LR
    S[SCD41 sensor] -->|I2C| E[ESP32-S3 firmware]
    E -->|SPI| D[ILI9341 TFT]
    E --> B[Fan, buzzer, LED, buttons]
    E -->|BLE status and controls| A[Android app]
    A -->|Local history| L[(Phone storage)]
    E -->|Optional direct HTTPS| R[Render API]
    A -->|Fallback history sync| R
    R --> DB[(Supabase)]
    DB --> W[Web dashboard]
```

The Android app is the primary nearby BLE client. If cloud sync is configured, the phone saves readings, Bluetooth sessions, and power events locally and uploads batches. The ESP32 can instead upload valid readings directly over Wi-Fi.

## Features

### Dashboard

- Overview cards for CO₂, temperature, humidity, and device status.
- Live monitoring charts and cloud/live reading states.
- Historical readings, peak values, Bluetooth sessions, and power events.
- Fan mode and buzzer mute controls.
- Light and dark interface themes.
- BLE connection and Wi-Fi provisioning pages.
- Public deployment guide and downloadable Android APK.

### Firmware

- SCD41 periodic measurements.
- 320×240 ILI9341 display with XPT2046 touch.
- CO₂ and temperature alarm indicators.
- Automatic fan mode:
  - Fan on at 30°C or higher.
  - Fan off at 28°C or lower.
- CO₂ alarm hysteresis:
  - Alarm on at 2000 ppm or higher.
  - Alarm clears at 1800 ppm or lower.
- BLE status notifications every two seconds.
- Wi-Fi station mode on 2.4 GHz networks.
- Direct cloud uploads approximately every 30 seconds when configured.

These thresholds are project defaults and are not medical safety limits.

## Repository layout

```text
src/                  React and TypeScript dashboard
android/              Capacitor Android project
firmware/             ESP32-S3 Arduino firmware
server/               Express ingestion and public API
supabase/             Database and migration SQL
public/               Static assets and published APK location
scripts/              LittleFS preparation utilities
Docs/                 API, wiring, deployment, and test documentation
render.yaml           Render web and static-site deployment
capacitor.config.ts   Android wrapper configuration
```

## Technology

- React 19 and TypeScript
- Vite 8 and Tailwind CSS 4
- Capacitor 8 for Android
- ESP32 Arduino framework
- Sensirion SCD41
- Bluetooth Low Energy
- Express 5 API
- Supabase/PostgreSQL
- Render hosting

## Run the web dashboard

Requirements:

- Node.js compatible with the project dependencies
- pnpm
- A repository checkout

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Vite prints the local preview address. Browser mode can use the public cloud endpoint when configured; it does not provide BLE access.

For a production build:

```powershell
pnpm build
pnpm preview
```

## Build the Android APK

Install Android Studio and an Android SDK, then run:

```powershell
pnpm install --frozen-lockfile
pnpm run build:apk
```

The debug APK is written to:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

For distribution:

```powershell
New-Item -ItemType Directory -Force public\downloads
Copy-Item android\app\build\outputs\apk\debug\app-debug.apk public\downloads\airwatch.apk -Force
```

The generated file is a debug APK for testing. A signed release build is required for Play Store distribution.

## ESP32 firmware

Open [firmware/AirWatch.ino](firmware/AirWatch.ino) in the Arduino IDE or a compatible VS Code workflow. Target an ESP32-S3 board and verify flash, PSRAM, partition, USB, and serial settings for the exact module.

Before compile:

1. Read [firmware/README.md](firmware/README.md).
2. Verify wiring in [Docs/SCHEMATIC.md](Docs/SCHEMATIC.md).
3. Install dependencies listed in [firmware/libraries.txt](firmware/libraries.txt).
4. Copy [firmware/cloud_secrets.example.h](firmware/cloud_secrets.example.h) to `firmware/cloud_secrets.h` only if direct cloud uploads are required.
5. Compile and inspect the result before flashing.

The private `firmware/cloud_secrets.h` file is ignored by Git. Serial output normally uses 115200 baud.

## BLE protocol

| Item | UUID |
|---|---|
| Service | `4fafc201-1fb5-459e-8fcc-c5c9c331914b` |
| Status characteristic | `beb5483e-36e1-4688-b7f5-ea07361b26a8` |
| Control characteristic | `e6d2c0aa-0a6f-4f42-9f6d-4a3b7b4a1002` |

The ESP32 advertises as `AirWatch-XXXX`. Status uses read/notify JSON fragments; control writes accept fan mode, mute, theme, phone time, and Wi-Fi settings.

See [Docs/API.md](Docs/API.md) for fields and commands.

## Configure Wi-Fi

In the Android app:

1. Enable Bluetooth and grant Android Bluetooth permissions.
2. Connect to an `AirWatch-XXXX` device.
3. Open **Settings**.
4. Enter a 2.4 GHz network SSID and password.
5. Send the settings to the ESP32.

The ESP32 stores the credentials in flash and retries Wi-Fi connections. BLE provisioning is currently not authenticated or encrypted; use only trusted test networks.

## Configure cloud sync

1. Create a Supabase project.
2. Run [supabase/schema.sql](supabase/schema.sql) in the SQL editor.
3. Run [supabase/public-dashboard-migration.sql](supabase/public-dashboard-migration.sql) if needed.
4. Run [supabase/cloud-history-migration.sql](supabase/cloud-history-migration.sql) for readings, sessions, and power events.
5. Deploy [render.yaml](render.yaml) to Render.
6. Set the Supabase URL, service-role key, device upload token, and allowed dashboard origin on the API service.
7. Set the public cloud variables on the dashboard and Android builds.

Use [.env.example](.env.example) as the Android/build variable template:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
VITE_AIRWATCH_CLOUD_ENABLED=true
VITE_AIRWATCH_CLOUD_API_URL=https://YOUR_RENDER_API_URL
VITE_AIRWATCH_DEVICE_TOKEN=SET_THE_SAME_RANDOM_TOKEN_AS_RENDER
```

Keep `SUPABASE_SERVICE_ROLE_KEY` only on Render. Never commit Supabase service keys, the `.env` file, or `firmware/cloud_secrets.h`. The upload token is a shared prototype secret and should be rotated if distributed firmware or APK builds are shared.

The complete deployment process is documented in [Docs/DEPLOYMENT_GUIDE.md](Docs/DEPLOYMENT_GUIDE.md).

## API

The public API is provided by [server/app.js](server/app.js).

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/healthz` | Server health |
| `GET` | `/api/readings` | Latest public cloud readings |
| `GET` | `/api/activity` | Public device sessions and power events |
| `POST` | `/api/history/sync` | Authenticated APK or firmware history upload |
| `POST` | `/api/readings` | Direct ESP32 reading upload |

Upload endpoints require `X-AirWatch-Device-Token`. The server validates request payloads and uses timing-safe token comparison.

## Tests

Run contract and API tests with:

```powershell
pnpm test:contracts
```

This uses Node's built-in test runner and covers contract parsing plus server API behavior. A passing build or test does not replace the hardware verification in [Docs/TEST_PLAN.md](Docs/TEST_PLAN.md).

## Hardware safety

This repository describes a proposal and prototype, not an electrically certified device. Before powering hardware:

- Identify the exact ESP32-S3, display, touch, sensor, charger, boost converter, fan, buzzer, and LED modules.
- Confirm that a TP4056 module has real battery protection; the charging IC alone is not protection.
- Verify Li-ion polarity, charge current, fuse/protection, power-path behavior, and 18650 capacity.
- Adjust and measure the MT3608 output before connecting loads.
- Never connect 5V power directly to ESP32 GPIO or 3.3V pins.
- Use a suitable transistor driver and flyback diode for the fan.
- Verify TFT, touch, LED, and breakout-board voltage levels.
- Test with USB or a current-limited supply before battery operation.
- Disconnect and inspect all loads if rebooting, overheating, smoke, or brownouts occur.

The detailed checklist is in [Docs/SCHEMATIC.md](Docs/SCHEMATIC.md).

## Documentation

- [BLE and API contract](Docs/API.md)
- [Hardware schematic and wiring guide](Docs/SCHEMATIC.md)
- [Deployment guide](Docs/DEPLOYMENT_GUIDE.md)
- [Test and verification plan](Docs/TEST_PLAN.md)
- [Firmware guide](firmware/README.md)

## Limits and known risks

- Prototype BLE is unauthenticated and unencrypted.
- Wi-Fi credentials and the firmware upload token can be exposed or extracted from a distributed device or firmware build.
- Cloud readings are public to anyone with dashboard access.
- Local GPIO assignments may not match another ESP32 or TFT revision.
- The project is not an accurate replacement for professional indoor-air monitoring equipment.
- Complete physical sensor, electrical, battery, alarm, and cloud testing remains required.

## Repository

https://github.com/Devon35K/AirWatchIoTMonitoringPlatform
