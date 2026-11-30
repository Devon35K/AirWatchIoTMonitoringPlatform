# AirWatch ESP32-S3 firmware

The firmware uses Bluetooth Low Energy (BLE) for phone communication and can join a 2.4 GHz Wi-Fi network. When a private `cloud_secrets.h` is configured, the ESP32 also uploads a valid reading directly to the Render API over verified HTTPS every 30 seconds; the APK relay remains available as a fallback and deduplicates matching sensor samples. The firmware uses NTP when Wi-Fi is available to timestamp direct uploads. Firmware compilation and physical Wi-Fi/cloud behavior have not yet been verified on hardware.

## BLE protocol

| Purpose | UUID | Properties |
|---|---|---|
| AirWatch service | `4fafc201-1fb5-459e-8fcc-c5c9c331914b` | Advertised |
| Status | `beb5483e-36e1-4688-b7f5-ea07361b26a8` | Read, notify |
| Control | `e6d2c0aa-0a6f-4f42-9f6d-4a3b7b4a1002` | Write |

The status characteristic sends the app's documented JSON status shape every two seconds, with new readings sampled every two seconds. Notifications use short indexed fragments so the full JSON transfers even when the phone negotiates the default BLE MTU. The Android plugin reassembles the fragments before passing JSON to the app. The APK stores its own history locally and syncs it to the cloud when online. Control writes accept `{"fanMode":"auto"}`, `{"muted":true}`, `{"displayTheme":"dark"}`, `{"alarmThreshold":2000}`, and `{"unixTime":<UTC epoch seconds>}` (plus supported values). The APK syncs the phone time after connecting; the TFT displays Philippine Standard Time (UTC+8). Theme and alarm threshold persist in NVS. Bluetooth commands do not use an access key or pairing; keep the device in a trusted, nearby environment.

The `wifi` status reports whether the ESP32 is connected as a Wi-Fi station, its configured SSID, and its local IP address. `apSSID` and `apIP` remain empty. Wi-Fi is optional; BLE continues to provide sensor data and controls. `lastReadingEpoch` is zero until the phone sets the device clock over BLE or NTP succeeds over Wi-Fi.

## Wi-Fi setup from the APK

In the Android APK, open **Settings → ESP32 Wi-Fi connection**, enter the SSID and password of a 2.4 GHz router or phone hotspot, and tap **Send Wi-Fi settings to ESP32**. The ESP32 stores the values in Preferences and retries the connection after restarts or disconnects. With cloud credentials configured in firmware, it uploads readings without requiring the phone to stay connected. The app fragments long control writes so setup works with phones that retain the default BLE MTU. Leave the password blank only for an open network.

The current BLE implementation is not paired, encrypted, or authenticated. Wi-Fi credentials can be observed by a nearby BLE client and are stored in device flash. Use a trusted test network only until BLE security and credential protection are added. The Render device token is also compiled into firmware and can be extracted from the device; use a unique token and rotate it if the device or firmware is shared.

The supplied JPEG logo is embedded in the sketch as a compact 64×64 monochrome bitmap and drawn on the TFT header and startup screen. No JPEG decoder or filesystem asset is required.

The TFT has five swipe pages. The final **Website** page displays a QR code that opens `https://airwatchiotmonitoringplatform.onrender.com`; swipe left from the Philippines time page to reach it. The QR matrix is embedded in firmware and does not require Wi-Fi or an SD card to display, though the phone needs internet access to load the website.

## Hardware profile gate

The sketch maps SCD41 SDA/SCL 4/5; fan/buzzer 6/7; TFT CS/DC/RST 10/14/21; SPI MOSI/SCK/MISO 11/12/13; touch/SD CS 16/17; NeoPixel 18; buttons 1/2. Verify actual wiring against the specific board and modules before power-up. Verify battery protection, ESP32 input voltage, driver current ratings, flyback diode, and display/touch logic levels.

## Compile and upload

Target **ESP32S3 Dev Module** (verify the exact board), 16 MB flash, OPI PSRAM for N16R8, and USB CDC settings matching the upload method. No LittleFS partition is required. Serial monitor: 115200 baud.

Before compiling for direct uploads, copy `firmware/cloud_secrets.example.h` to `firmware/cloud_secrets.h` and replace the token placeholder with the same `AIRWATCH_DEVICE_TOKEN` configured on Render. The private header is ignored by Git. Direct HTTPS upload requires the ESP-IDF root-certificate bundle in the selected ESP32 core; if it is unavailable, the firmware logs that uploads are skipped rather than disabling certificate validation.

The environment had no Arduino CLI, so this source has not been compiled here. Dependency targets are listed in [`libraries.txt`](libraries.txt). Install the ESP32 core and libraries, then compile/upload (adjust `COMx`):

```powershell
arduino-cli core install esp32:esp32@3.3.2
arduino-cli lib install "Adafruit GFX Library@1.13.0"
arduino-cli lib install "Adafruit BusIO@1.17.4"
arduino-cli lib install "Adafruit ILI9341@1.7.0"
arduino-cli lib install "XPT2046_Touchscreen@1.4"
arduino-cli lib install "Adafruit NeoPixel@1.15.5"
arduino-cli lib install "Sensirion Core@0.7.3"
arduino-cli lib install "Sensirion I2C SCD4x@1.1.0"
arduino-cli compile --fqbn "esp32:esp32:esp32s3:FlashSize=16M,PSRAM=opi" firmware
arduino-cli upload -p COMx --fqbn "esp32:esp32:esp32s3:FlashSize=16M,PSRAM=opi" firmware
arduino-cli monitor -p COMx -c baudrate=115200
```

Confirm the installed ESP32 core offers the specified board-menu options. This is a dependency target, not a verified compile matrix.

The local control indicators retain their defaults: automatic fan on at 30°C and off at 28°C; CO₂ buzzer starts at 2000 ppm and clears 200 ppm below its configured threshold. In APK **Settings → CO₂ warnings**, choose a threshold from 400 to 5000 ppm. The APK updates its on-screen warning immediately and sends the threshold to the connected ESP32; the buzzer follows it when this updated firmware is installed. These are project ventilation indicators, not universal exposure or medical limits. Muting silences the buzzer but leaves visible CO₂ and LED indicators active.

Build the Android APK from the project root using `npm run build:apk`; install it on a BLE-capable Android phone, grant requested Bluetooth permissions, enable Bluetooth, and open the app. Use the TFT Bluetooth page for scan/connect guidance. Wi-Fi setup is optional and is configured from the APK's Settings page. The firmware does not host an HTTP API or use a LittleFS dashboard.

For the complete BLE contract and hardware verification steps, see [`../Docs/API.md`](../Docs/API.md) and [`../Docs/TEST_PLAN.md`](../Docs/TEST_PLAN.md).
