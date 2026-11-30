# AirWatch Bluetooth contract

## Transport

The ESP32 communicates with the Android APK over Bluetooth Low Energy (BLE) and can join a provisioned 2.4 GHz Wi-Fi network. When `firmware/cloud_secrets.h` contains the Render API URL and device token, the ESP32 uploads readings directly over HTTPS; the APK also keeps its BLE relay and detailed-history sync as a fallback. The service and characteristic UUIDs must match between the sketch and `android/app/src/main/java/com/devon35k/airwatch/AirWatchBluetoothPlugin.java`.

| Purpose | UUID | Properties |
|---|---|---|
| AirWatch service | `4fafc201-1fb5-459e-8fcc-c5c9c331914b` | Advertise |
| Status | `beb5483e-36e1-4688-b7f5-ea07361b26a8` | Read + notify |
| Control | `e6d2c0aa-0a6f-4f42-9f6d-4a3b7b4a1002` | Write |

The device advertises as `AirWatch-XXXX`. The APK scans for that name/service, connects, requests an increased ATT MTU, enables status notifications, and publishes each received JSON object to the React app. Notifications use indexed BLE fragments that the Android plugin reassembles, so status transfer also works when a phone keeps the default ATT MTU. Status notifications are sent every two seconds; sensor measurements are sampled every two seconds.

Each notification fragment is `A:` + a two-digit hex sequence number + a two-digit hex zero-based fragment index + a two-digit hex fragment count + `:` + up to 11 bytes of JSON. The app combines fragments in order and publishes the JSON only after the complete message arrives.

## Status message

The status characteristic contains one complete UTF-8 JSON object with the fields below:

| Field | Type | Meaning |
|---|---|---|
| `setupRequired` | boolean | Currently `false`; Wi-Fi can be provisioned optionally through the control characteristic |
| `valid` | boolean | Whether the SCD41 reading is usable |
| `co2`, `temperature`, `humidity` | finite number | Latest values; display only when `valid` is true |
| `quality` | string | Project indicator band, not medical/regulatory advice |
| `displayTheme` | `light` or `dark` | Current TFT theme |
| `fanOn`, `muted`, `alarmActive`, `systemOn` | boolean | Output and device state |
| `alarmThreshold` | integer ppm | CO₂ buzzer start threshold, from 400 to 5000 ppm |
| `fanMode` | `auto`, `on`, or `off` | Requested fan mode |
| `uptimeSeconds`, `lastReadingUptime`, `lastReadingEpoch` | finite number | Uptime in seconds, sample uptime in milliseconds, and UTC epoch of the latest sample (zero until phone or NTP sync) |
| `wifi` | object | Wi-Fi station status; `connected`, configured `ssid`, and `ip`; `apSSID` and `apIP` are empty |

When no usable reading is available, `valid` is false, numeric readings are zero placeholders, and `quality` is `WAITING`. The frontend must not show those placeholders as measurements. Firmware's in-memory samples are not durable across restarts. The APK keeps its own persistent local history and syncs that history to the cloud when configured.

## Control writes

Write a UTF-8 JSON object to the control characteristic:

```json
{"fanMode":"auto"}
```

```json
{"muted":true}
```

```json
{"displayTheme":"dark"}
```

```json
{"alarmThreshold":2000}
```

```json
{"unixTime":1795363200}
```

Configure Wi-Fi from **APK Settings → ESP32 Wi-Fi connection**:

```json
{"wifiSSID":"AirWatchLab","wifiPassword":"your-network-password"}
```

SSID length is 1–32 UTF-8 bytes. Password may be empty for an open network, 8–63 printable ASCII characters, or a 64-character hexadecimal PSK. The APK fragments larger BLE control writes for phones using the default ATT MTU. The ESP32 stores the network name/password in Preferences and retries joining after disconnects/restarts. Use a 2.4 GHz network; 5 GHz-only networks are not supported.

The APK sends the phone's UTC epoch seconds after connecting. The firmware uses it to set the clock and displays Philippine Standard Time (UTC+8); when Wi-Fi is connected, NTP can set the clock without a phone. Supported values are `fanMode: auto|on|off`, `muted: true|false`, `displayTheme: light|dark`, `alarmThreshold: 400..5000` ppm, `unixTime` from 2023 through 2100, and the paired Wi-Fi fields above. The default alarm threshold is 2000 ppm; the buzzer clears 200 ppm below the selected threshold. The threshold is saved in NVS and included in status. Invalid or empty commands are rejected by firmware. After a successful write, the device notifies the updated status. Theme selection is saved in NVS; fan mode and mute state return to their defaults after reboot.

BLE access is not paired, encrypted, or authenticated in this prototype. A nearby BLE client may read device status, send controls, or capture provisioned Wi-Fi credentials. Credentials are stored in device flash. Use only a trusted test network until BLE security and credential protection are implemented. The cloud token is embedded in firmware and can be extracted from the hardware; use a unique token and rotate it if the device or firmware is shared.
