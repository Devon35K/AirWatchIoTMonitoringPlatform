# AirWatch Media Display and APK Transfer Guide

## What the current project supports

The current ESP32 firmware does **not** display files from the SD card or receive media from the APK:

- The TFT is a 320 x 240 ILI9341 display and the sketch uses five swipe pages, including the website QR page.
- The sketch defines SD chip-select as GPIO17 and shares SPI with the TFT and touch controller (SCK 12, MOSI 11, MISO 13). It configures the SD chip-select pin, but does not mount the card, open files, or read media.
- The existing BLE service carries small JSON status notifications and JSON control commands. Its control-fragment receiver is limited to 512 characters; it is not a binary file-transfer protocol.
- The APK currently has dashboard, history, controls, Bluetooth, and settings screens, but no media picker or upload feature.
- The schematic is explicitly marked as an unverified proposal. Confirm that the SD socket is physically connected to the listed SPI pins and check the exact display breakout before wiring or powering it.

The ESP32-S3 chip itself does not contain a microSD reader. The SD socket is normally on the TFT breakout board. The guide below assumes that socket is wired to the shared SPI bus and GPIO17 is its SD chip-select.

## Recommended design

Use the phone and ESP32 on the same trusted 2.4 GHz Wi-Fi network for file transfer. The APK selects a file, uploads it to a small HTTP media endpoint added to the ESP32 firmware, and the firmware saves it on the SD card. The TFT firmware then reads and decodes that file locally.

```text
Android APK file picker
        |
        | local Wi-Fi upload (not BLE)
        v
ESP32-S3 HTTP media endpoint
        |
        v
microSD card (/AirWatch/media)
        |
        v
TFT media page decodes and displays the file
```

The existing firmware already joins a configured Wi-Fi network in station mode and reports the connection and local IP in BLE status. Put the phone and AirWatch on the same router or phone hotspot. If using the phone's hotspot, enable it first and configure AirWatch to join that hotspot from the APK's existing Wi-Fi settings. No internet access is required for a local transfer.

### Why not send video over the current BLE control characteristic?

The current BLE write path is designed for short JSON settings and commands. Sending a video would require a new binary protocol, chunk numbering, retries, checksums, flow control, file-size management, and cancellation/resume behavior in both the Android plugin and firmware. BLE throughput is also poor for video. Keep BLE for small commands such as “play this file”; use Wi-Fi for the file itself.

## Choose compatible media formats

The TFT is 320 x 240 pixels. Keep files at or below that resolution and test actual playback speed on the hardware.

| Media | Recommended starting format | Notes |
|---|---|---|
| Still picture | JPEG, 320 x 240 | Add a JPEG decoder compatible with the ESP32 and draw decoded blocks to the ILI9341. Avoid loading a full decoded image into RAM. |
| Animated picture | GIF, 320 x 240 or smaller, modest frame rate | Add an ESP32-compatible GIF decoder and render each frame from the SD card. Start with a short, low-frame-rate GIF. |
| Video | MJPEG frames in an AVI container, 320 x 240, initially 5–10 fps | The firmware needs an AVI/MJPEG reader plus a JPEG decoder. Start with a short clip and tune frame rate/quality after measuring playback. |

Do not plan on ordinary MP4/H.264 playback. The ESP32-S3 and ILI9341 do not provide a general-purpose MP4/H.264 decoder. A small MJPEG clip is a more realistic first target, but smooth playback is not guaranteed until measured on the actual board, SD card, and SPI wiring.

## Implementation plan

### 1. Verify the SD hardware first

1. Identify the exact ESP32-S3 board and TFT breakout. Confirm that the microSD socket is actually present and that its pins connect to the shared SPI bus.
2. With power disconnected, verify the physical wiring against the module documentation. The proposal pin map is MOSI GPIO11, SCK GPIO12, MISO GPIO13, and SD_CS GPIO17.
3. Use a known-good microSD card formatted as FAT32. Begin with a modest card and simple filenames such as `PHOTO.JPG` or `CLIP.AVI`.
4. Confirm the card's logic-voltage requirements. Do not assume a breakout marked “5V” is safe for every signal pin.
5. Test the SD socket with a small standalone sketch or a temporary firmware diagnostic before adding the media player. Verify mount, directory listing, file write, file read, and a checksum. The current sketch does not perform these tests.

### 2. Add SD support to the firmware

1. Include the SD library provided by the selected Arduino-ESP32 core.
2. Reuse the existing `SPI` instance and GPIO17 chip-select; do not start a second SPI bus for the card.
3. Keep the TFT and touch chip-selects inactive while accessing the SD card. The sketch already has a helper that de-selects all three SPI devices; follow the same bus-sharing discipline around every SD operation.
4. Mount the card during setup and report a clear success/failure message over Serial. If mounting fails, keep the existing sensor and dashboard features usable and show an explicit “SD unavailable” state on the media page.
5. Create a media directory such as `/AirWatch/media`. Validate every opened path and handle missing, empty, corrupt, and partially uploaded files without crashing or blocking sensor updates.

### 3. Add a fifth firmware page

Add a media page to the existing swipe navigation. Update all page-count-dependent code together: the page enum, wraparound in `changePage`, navigation dots, page drawing, periodic display updates, and footer hints.

Suggested media-page behavior:

- Show SD status and a simple list of supported files.
- Support selecting a file, play/pause, stop, and return to the dashboard.
- Show an error instead of a blank screen when the SD card or decoder is unavailable.
- Keep media playback cooperative: read/decode only the next frame when due, then return to the main loop. Do not use long blocking delays or decode an entire video in one loop iteration; sensor polling, alarms, buttons, and BLE status must continue working.
- For GIF and video, throttle frame timing and allow playback to stop promptly when the user swipes away.

### 4. Add a separate Wi-Fi media-transfer API

Add a small HTTP server to the firmware, started only when the device is connected to Wi-Fi. Keep this separate from the existing cloud telemetry upload code; that code sends readings outward and is not an upload server.

Define a narrow API, for example:

| Operation | Purpose |
|---|---|
| `GET /media/list` | Return supported filenames and sizes |
| `POST /media/upload` | Stream one selected file to a temporary SD filename |
| `POST /media/play` | Select and start a media file |
| `DELETE /media/file` | Delete a selected file after confirmation |
| `GET /media/status` | Return upload/playback state and available SD space |

Implementation requirements:

- Stream request bytes directly to the SD card; do not buffer an entire video in RAM.
- Enforce maximum file size and free-space checks. Return a clear HTTP error on failure.
- Accept only a small allowlist of extensions and sanitize filenames; never use an incoming filename as an unrestricted SD path.
- Write uploads to a temporary name such as `UPLOAD.PART`. Rename to the final name only after the full upload succeeds and its size/checksum is verified. Delete or report incomplete uploads after interruption.
- Return progress/status to the APK and support cancellation. Do not report success until the file is closed and verified on the card.
- Keep the server local to the trusted Wi-Fi network. Do not port-forward it to the internet.

The current BLE and Wi-Fi provisioning flow is not authenticated or encrypted. Before exposing a media-upload endpoint, add an authorization mechanism suitable for the project (for example, a per-device pairing secret entered or confirmed in the APK) and protect it from accidental disclosure. Avoid reusing a cloud API token as a client-visible upload password. Android's local-network HTTP behavior and WebView mixed-content restrictions may require the APK to send uploads through a native Capacitor plugin rather than browser `fetch`.

### 5. Add a Media screen to the APK

The APK is built from the React source in `src/` and the Android BLE bridge in `android/app/src/main/java/com/devon35k/airwatch/AirWatchBluetoothPlugin.java`. Add:

1. A **Media** screen/navigation item in `src/App.tsx`.
2. A file picker that allows the user to select an image, GIF, or supported MJPEG/AVI video from Android storage.
3. A transfer service that sends the file over local Wi-Fi to the AirWatch IP reported in device status. Show progress, completion, cancellation, and explicit errors.
4. A list of media already on the SD card, with play and delete actions.
5. A control to send a small “play file” request after upload. Use a new validated control/API command; do not try to encode file bytes as JSON.
6. If Android's URI picker returns a `content://` URI, read it as a stream through a native Android plugin. Do not assume the web page can treat that URI as a normal filesystem path.

For the first version, keep the APK responsible for choosing/transferring files and the ESP32 responsible for decoding/displaying them. Do not attempt to mirror the APK screen onto the TFT.

## Build and test in small stages

1. **SD bring-up:** compile/upload a card mount/read diagnostic and verify Serial output and checksum.
2. **Photo:** add the firmware media page and display one known-good 320 x 240 JPEG from the card.
3. **GIF:** add GIF decoding and verify swipe navigation, sensor updates, and alarms remain responsive during animation.
4. **Video:** add MJPEG/AVI parsing only after still JPEG decoding works. Measure frame rate and memory on the device.
5. **Wi-Fi upload:** test one small image first; interrupt an upload and confirm that no partial file is presented as complete.
6. **APK UI:** test file selection, upload progress, retries, cancel, listing, play, and delete on the actual Android phone.
7. **Regression:** verify BLE sensor updates, fan/buzzer controls, Wi-Fi reconnect, and all old TFT pages while media is present or playing.

Build the APK from the repository root with:

```powershell
npm run build:apk
```

Compile and upload the firmware using the board profile and library versions in [`../firmware/README.md`](../firmware/README.md). Confirm the exact ESP32 Arduino core and decoder library APIs before copying example code; the project has not yet validated SD or media playback on hardware.

## Troubleshooting

- **SD mount fails:** recheck SD_CS, shared SPI pins, card format, breakout voltage, and whether TFT/touch chip-select lines remain inactive.
- **Photo is blank or colors are wrong:** confirm the JPEG decoder's output callback, TFT rotation, block coordinates, RGB/BGR setting, and SPI bus selection.
- **GIF/video stutters:** lower resolution, frame rate, or JPEG quality; use a faster card; avoid full-frame allocations and long blocking operations.
- **APK cannot reach the ESP32:** confirm both are on the same hotspot/router, read the current IP from device status, and check Android local-network/cleartext HTTP restrictions.
- **Upload says complete but file will not play:** compare reported and on-card file sizes/checksum, confirm extension/container support, and ensure the temporary upload was renamed only after verification.

## Related project files

- [Firmware sketch](../firmware/AirWatch.ino)
- [Firmware setup and BLE notes](../firmware/README.md)
- [Hardware schematic notes](./SCHEMATIC.md)
- [BLE API contract](./API.md)
- [APK React entry and navigation](../src/App.tsx)
- [Android BLE bridge](../android/app/src/main/java/com/devon35k/airwatch/AirWatchBluetoothPlugin.java)
