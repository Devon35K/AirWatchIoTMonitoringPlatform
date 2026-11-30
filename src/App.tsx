import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import QRCode from "qrcode";
import { useAirWatch } from "./hooks/useAirWatch";
import { useCloudAccount } from "./hooks/useCloudAccount";
import { setBuzzerMuted, setDisplayTheme, setFanMode, type HistorySample } from "./services/airwatchApi";
import { bluetooth, type BluetoothDeviceInfo } from "./services/airwatchBluetooth";
import { uploadAirWatchMedia } from "./services/airwatchMedia";
import { airwatchCloudConfigured } from "./services/airwatchCloud";
import CloudAccountScreen from "./components/CloudAccountScreen";
import DeploymentGuidePage from "./components/DeploymentGuidePage";

type IconName =
  | "air"
  | "grid"
  | "pulse"
  | "history"
  | "sliders"
  | "wifi"
  | "settings"
  | "info"
  | "sun"
  | "moon"
  | "bell"
  | "menu"
  | "x"
  | "chevron"
  | "thermo"
  | "drop"
  | "fan"
  | "volume"
  | "light"
  | "download"
  | "search"
  | "refresh"
  | "phone"
  | "monitor"
  | "cpu"
  | "check"
  | "alert"
  | "clock"
  | "shield"
  | "arrow"
  | "power"
  | "qr"
  | "signal"
  | "bluetooth";

function Icon({
  name,
  size = 20,
  strokeWidth = 1.8,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
}) {
  const paths: Record<IconName, ReactNode> = {
    air: (
      <>
        <path d="M4 8.5h9.5a2.5 2.5 0 1 0-2.2-3.7" />
        <path d="M3 12h15.5a2.5 2.5 0 1 1-2.2 3.7" />
        <path d="M4 15.5h7" />
      </>
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </>
    ),
    pulse: (
      <>
        <path d="M3 12h4l2.3-6 4.2 12 2.2-6H21" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    sliders: (
      <>
        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="8" cy="17" r="2" />
      </>
    ),
    wifi: (
      <>
        <path d="M4.5 9.5a11 11 0 0 1 15 0M7.5 13a6.7 6.7 0 0 1 9 0M10.5 16.5a2.3 2.3 0 0 1 3 0" />
        <circle cx="12" cy="19" r=".5" fill="currentColor" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7.5v.2" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
    moon: <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" />,
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    menu: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </>
    ),
    x: (
      <>
        <path d="m6 6 12 12M18 6 6 18" />
      </>
    ),
    chevron: <path d="m9 18 6-6-6-6" />,
    thermo: (
      <>
        <path d="M10 5a2 2 0 1 1 4 0v8.2a4 4 0 1 1-4 0Z" />
        <path d="M12 7v8" />
      </>
    ),
    drop: <path d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11Z" />,
    fan: (
      <>
        <circle cx="12" cy="12" r="1.5" />
        <path d="M12 10.5c-1-5 1-7.5 3.2-6.5 2.3 1 .8 4.7-3.2 6.5ZM10.7 12.8c-3.8 3.4-6.8 2.9-7-.3-.1-2.5 3.8-2.8 7-.8M13.2 12.8c4.9 1.5 5.9 4.3 3.4 5.8-2.2 1.3-4.6-1.9-4.5-5.8" />
      </>
    ),
    volume: (
      <>
        <path d="M5 10v4h3l4 3V7L8 10Z" />
        <path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a8 8 0 0 1 0 11" />
      </>
    ),
    light: (
      <>
        <path d="M9 18h6M10 22h4" />
        <path d="M8.5 15.5a6 6 0 1 1 7 0c-.7.5-.5 1.5-.5 2.5H9c0-1 .2-2-.5-2.5Z" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12M7 10l5 5 5-5" />
        <path d="M4 21h16" />
      </>
    ),
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M18 12a6 6 0 0 0-10.5-4M6 12a6 6 0 0 0 10.5 4" />
      </>
    ),
    phone: (
      <>
        <rect x="6.5" y="2" width="11" height="20" rx="3" />
        <path d="M10 5h4M11 19h2" />
      </>
    ),
    monitor: (
      <>
        <rect x="2.5" y="3.5" width="19" height="14" rx="2" />
        <path d="M8 21h8M12 17.5V21" />
      </>
    ),
    cpu: (
      <>
        <rect x="7" y="7" width="10" height="10" rx="2" />
        <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    alert: (
      <>
        <path d="M12 3 2.7 20h18.6Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 4.5 6v5.5c0 4.7 3.2 8 7.5 9.5 4.3-1.5 7.5-4.8 7.5-9.5V6Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14M14 7l5 5-5 5" />
      </>
    ),
    power: (
      <>
        <path d="M12 2v10" />
        <path d="M6.3 5.7a8 8 0 1 0 11.4 0" />
      </>
    ),
    qr: (
      <>
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
        <path d="M15 14h2v2h-2zM19 14h2v4h-2zM14 19h4v2h-4zM20 20h1v1" />
      </>
    ),
    signal: (
      <>
        <path d="M5 20v-3M10 20v-7M15 20V9M20 20V4" />
      </>
    ),
    bluetooth: (
      <>
        <path d="m7 7 10 10-5 4V3l5 4L7 17" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

const navItems = [
  ["Overview", "grid"],
  ["Live Monitoring", "pulse"],
  ["Historical Data", "history"],
  ["Device Controls", "sliders"],
  ["Bluetooth Connection", "bluetooth"],
  ["Website QR", "qr"],
  ["Media", "monitor"],
  ["Settings", "settings"],
  ["About AirWatch", "info"],
] as const;

const AIRWATCH_WEBSITE_URL = "https://airwatchiotmonitoringplatform.onrender.com";
const CO2_THRESHOLD_MIN_PPM = 400;
const CO2_THRESHOLD_MAX_PPM = 5000;
const CO2_THRESHOLD_STORAGE_KEY = "airwatch-co2-warning-threshold-v1";
const CO2_ALERTS_STORAGE_KEY = "airwatch-co2-alerts-enabled-v1";
const DEFAULT_CO2_THRESHOLD_PPM = 2000;

function Sparkline({
  points,
  color = "#38bdf8",
  fill = false,
}: {
  points: number[];
  color?: string;
  fill?: boolean;
}) {
  const min = Math.min(...points);
  const span = Math.max(1, Math.max(...points) - min);
  const plotted = points.map((value, i) => ({ value, x: (i / Math.max(1, points.length - 1)) * 100, y: 95 - ((value - min) / span) * 85 }));
  const coords = plotted.map(({ x, y }) => `${x},${y}`).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="sparkline" role="img" aria-label="Sensor measurement history">
      {fill && <polygon points={`0,100 ${coords} 100,100`} fill={color} opacity=".09" />}
      <polyline
        points={coords}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        vectorEffect="non-scaling-stroke"
      />
      {plotted.map(({ value, x, y }, i) => <circle key={i} cx={x} cy={y} r="1.7" fill={color}><title>{value}</title></circle>)}
    </svg>
  );
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="logo-wrap">
      <div className="logo-mark">
        <img src="/favicon.png" alt={compact ? "AirWatch" : ""} />
      </div>
      {!compact && (
        <div>
          <div className="logo-name">AirWatch</div>
          <div className="logo-sub">Wireless Air Tracking</div>
        </div>
      )}
    </div>
  );
}

function LandingPage({ onOpenDashboard }: { onOpenDashboard: () => void }) {
  const features: { icon: IconName; title: string; description: string }[] = [
    {
      icon: "air",
      title: "Three useful readings",
      description: "Track carbon dioxide, temperature, and relative humidity with the device's SCD41 sensor.",
    },
    {
      icon: "monitor",
      title: "See it on the device",
      description: "The ESP32-S3 sends readings to its local TFT display and supports on-device alerts and controls.",
    },
    {
      icon: "bluetooth",
      title: "Connect with your phone",
      description: "The Android app receives readings over Bluetooth Low Energy. Optional private website history uses Supabase.",
    },
  ];

  return (
    <div className="landing-page">
      <section className="landing-hero">
        <div className="landing-copy">
          <div className="landing-eyebrow">
            <span />
            ESP32-S3 INDOOR AIR MONITOR
          </div>
          <h1>Know the air <span>around you.</span></h1>
          <p>
            AirWatch brings CO₂, temperature, and humidity readings together in one local monitor,
            with a phone app for viewing your device over Bluetooth.
          </p>
          <div className="landing-actions">
            <a className="landing-download" href="/downloads/airwatch.apk" download>
              <Icon name="download" size={18} />
              Download Android APK
            </a>
            <button className="landing-dashboard" onClick={onOpenDashboard}>
              Open Dashboard
              <Icon name="arrow" size={17} />
            </button>
          </div>
          <div className="landing-connection-note">
            <Icon name="bluetooth" size={17} />
            Phone connects directly to the device over Bluetooth Low Energy.
          </div>
        </div>
        <div className="landing-visual" aria-label="Illustration of the AirWatch indoor air monitor">
          <div className="landing-orbit landing-orbit-one" />
          <div className="landing-orbit landing-orbit-two" />
          <div className="landing-device-card">
            <div className="landing-device-heading">
              <span className="landing-device-mark"><Icon name="air" size={20} /></span>
              <span><b>AIRWATCH</b><small>INDOOR AIR MONITOR</small></span>
              <i />
            </div>
            <div className="landing-device-screen">
              <span className="landing-screen-label">SENSOR MEASUREMENTS</span>
              <div className="landing-screen-wave">
                <svg viewBox="0 0 260 70" role="presentation">
                  <path d="M0 47 C24 46 22 22 45 24 S65 55 88 47 106 18 130 23 153 53 176 44 198 18 220 23 240 43 260 32" />
                </svg>
              </div>
              <div className="landing-reading-labels">
                <span>CO₂</span><span>TEMPERATURE</span><span>HUMIDITY</span>
              </div>
              <div className="landing-screen-foot"><i /> Live readings appear when connected</div>
            </div>
            <div className="landing-device-foot">
              <span>ESP32-S3</span><span>SCD41 SENSOR</span><span>TFT DISPLAY</span>
            </div>
          </div>
          <span className="landing-visual-caption">LOCAL MONITORING · PHONE APP · OPTIONAL PRIVATE HISTORY</span>
        </div>
      </section>

      <section className="landing-features">
        <div className="landing-section-heading">
          <div>
            <span className="landing-section-kicker">AIRWATCH AT A GLANCE</span>
            <h2>Simple readings. Clear connections.</h2>
          </div>
          <p>The ESP32 device communicates with the Android app nearby. Cloud history is optional.</p>
        </div>
        <div className="landing-feature-grid">
          {features.map(({ icon, title, description }) => (
            <article className="landing-feature-card" key={title}>
              <span className="landing-feature-icon"><Icon name={icon} size={21} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-download-panel">
        <div>
          <span className="landing-section-kicker">GET STARTED</span>
          <h2>Bring AirWatch to your Android phone.</h2>
          <p>Install the APK, enable Bluetooth, and connect to your AirWatch device.</p>
        </div>
        <a className="landing-download" href="/downloads/airwatch.apk" download>
          <Icon name="download" size={18} />
          Download the APK
        </a>
      </section>

      <p className="landing-disclaimer">
        AirWatch reports CO₂, temperature, and relative humidity. It is not a full air-pollution or medical safety detector.
      </p>
    </div>
  );
}

function StartupGuide({
  onClose,
  onOpenPage,
}: {
  onClose: () => void;
  onOpenPage: (page: string) => void;
}) {
  const [step, setStep] = useState(0);
  const slides = [
    {
      icon: "pulse" as IconName,
      eyebrow: "Welcome to AirWatch",
      title: "Know the air around you",
      text: "See live CO₂, temperature, humidity, and air-quality status from your ESP32-S3 device.",
      target: "Overview",
      targetLabel: "Open overview",
    },
    {
      icon: "bluetooth" as IconName,
      eyebrow: "Connect your device",
      title: "AirWatch connects automatically",
      text: "The Android app scans for the AirWatch device, connects over Bluetooth, and receives live readings automatically. No router or internet connection is needed.",
      target: "Bluetooth Connection",
      targetLabel: "Open connection setup",
    },
    {
      icon: "monitor" as IconName,
      eyebrow: "Monitor in real time",
      title: "Watch live sensor readings",
      text: "Use Overview for a quick summary and Live Monitoring for charts and recent device samples.",
      target: "Live Monitoring",
      targetLabel: "Open live monitoring",
    },
    {
      icon: "sliders" as IconName,
      eyebrow: "Control safely",
      title: "Manage device features",
      text: "Use Device Controls for the fan, buzzer, display theme, and alerts. Your changes are sent only after device confirmation.",
      target: "Device Controls",
      targetLabel: "Open device controls",
    },
  ];
  const current = slides[step];
  return (
    <div className="startup-overlay" role="dialog" aria-modal="true" aria-label="AirWatch startup guide">
      <div className="startup-card">
        <button className="startup-close" onClick={onClose} aria-label="Skip startup guide">
          <Icon name="x" size={18} />
        </button>
        <div className="startup-art">
          <span className="startup-orbit orbit-one" />
          <span className="startup-orbit orbit-two" />
          <div className="startup-icon">
            <Icon name={current.icon} size={42} strokeWidth={1.6} />
          </div>
        </div>
        <div className="startup-copy">
          <span className="eyebrow">{current.eyebrow}</span>
          <h2>{current.title}</h2>
          <p>{current.text}</p>
        </div>
        <div className="startup-footer">
          <div className="startup-dots" aria-label={`Guide step ${step + 1} of ${slides.length}`}>
            {slides.map((_, index) => (
              <button
                key={index}
                className={index === step ? "active" : ""}
                onClick={() => setStep(index)}
                aria-label={`Go to guide step ${index + 1}`}
              />
            ))}
          </div>
          <div className="startup-actions">
            {step > 0 && (
              <button className="startup-secondary" onClick={() => setStep((value) => value - 1)}>
                Back
              </button>
            )}
            {step > 0 && (
              <button
                className="startup-secondary"
                onClick={() => {
                  window.localStorage.setItem("airwatch-startup-guide-v1", "done");
                  onOpenPage(current.target);
                }}
              >
                {current.targetLabel}
              </button>
            )}
            <button
              className="startup-primary"
              onClick={() => (step === slides.length - 1 ? onClose() : setStep((value) => value + 1))}
            >
              {step === slides.length - 1 ? "Start using AirWatch" : "Next"}
              <Icon name="arrow" size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusDot({ online = true, label }: { online?: boolean; label?: string }) {
  return (
    <span className={`status-pill ${online ? "online" : "offline"}`}>
      <i />
      {label ?? (online ? "Connected" : "Disconnected")}
    </span>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      className={`toggle ${checked ? "on" : ""}`}
      onClick={onChange}
      aria-label={label}
      aria-pressed={checked}
    >
      <span />
    </button>
  );
}

function MetricCard({
  type,
  title,
  value,
  unit,
  note,
  color,
  icon,
  points,
  quality,
  updated,
}: {
  type: "co2" | "temp" | "humidity";
  title: string;
  value: string;
  unit: string;
  note: string;
  color: string;
  icon: IconName;
  points: number[];
  quality: string;
  updated: string;
}) {
  return (
    <article className={`metric-card ${type}`}>
      <div className="metric-head">
        <span className="metric-label">
          <span className="metric-icon" style={{ color }}>
            <Icon name={icon} size={18} />
          </span>
          {title}
        </span>
        <button className="more-btn">•••</button>
      </div>
      {type === "co2" ? (
        <div className="co2-body">
          <div
            className="gauge"
            style={{ "--progress": "67%", "--gauge": color } as React.CSSProperties}
          >
            <div>
              <strong>{value}</strong>
              <span>{unit}</span>
            </div>
          </div>
          <div className="quality-copy">
            <span className="quality-tag">
              <i style={{ background: color }} />
              {quality}
            </span>
            <p>ESP32 sensor classification</p>
            <small>
              <Icon name="clock" size={13} /> {updated}
            </small>
          </div>
        </div>
      ) : (
        <div className="standard-metric">
          <div>
            <div className="metric-value">
              {value}
              <span>{unit}</span>
            </div>
            <span className="trend-up">Live device samples</span>
          </div>
          <div className="mini-chart">
            {points.length > 1 && <Sparkline points={points} color={color} fill />}
          </div>
        </div>
      )}
      {type !== "co2" && (
        <div className="metric-foot">
          <span>{note}</span>
          <span>
            {type === "temp" ? (
              <>
                <Icon name="fan" size={14} /> Fan off
              </>
            ) : (
              "Ideal: 40–60%"
            )}
          </span>
        </div>
      )}
    </article>
  );
}

function MonitorChart({ compact = false }: { compact?: boolean }) {
  const { samples, status } = useAirWatch();
  const [metric, setMetric] = useState<"co2" | "temp" | "hum">("co2");
  const [range, setRange] = useState("15 min");
  const rangeSeconds: Record<string, number> = { "5 min": 300, "15 min": 900, "30 min": 1800, "1 hr": 3600 };
  const recent = samples.slice(-20);
  const newest = recent[recent.length - 1];
  const chartSamples = newest ? recent.filter((sample) => newest.epoch && sample.epoch ? newest.epoch - sample.epoch <= rangeSeconds[range] : newest.uptime - sample.uptime <= rangeSeconds[range]) : [];
  const co2Values = chartSamples.map((s) => s.co2);
  const tempValues = chartSamples.map((s) => s.temp);
  const humidityValues = chartSamples.map((s) => s.hum);
  const selectedValues = metric === "co2" ? co2Values : metric === "temp" ? tempValues : humidityValues;
  const selectedColor = metric === "co2" ? "#06b6d4" : metric === "temp" ? "#f59e0b" : "#3b82f6";
  const selectedMin = selectedValues.length ? Math.min(...selectedValues) : 0;
  const selectedMax = selectedValues.length ? Math.max(...selectedValues) : 0;
  const unit = metric === "co2" ? "ppm" : metric === "temp" ? "°C" : "%";
  return (
    <section className={`panel chart-panel ${compact ? "compact-chart" : ""}`}>
      <div className="panel-title-row">
        <div>
          <h2>{compact ? "CO₂ trend" : "Real-time monitoring"}</h2>
          <p>{compact ? "Device sample history" : status?.valid ? "Live sensor readings from the ESP32" : "Waiting for live ESP32 readings"}</p>
        </div>
        {!compact && (
          <div className="range-select">
            {["5 min", "15 min", "30 min", "1 hr"].map((r) => (
              <button key={r} className={range === r ? "active" : ""} onClick={() => setRange(r)}>
                {r}
              </button>
            ))}
          </div>
        )}
      </div>
      {!compact && (
        <div className="chart-legend">
          <button
            onClick={() => setMetric("co2")}
            className={metric !== "co2" ? "muted" : ""}
          >
            <i className="cyan" />
            CO₂ <b>{status?.valid ? `${status.co2} ppm` : "-- ppm"}</b>
          </button>
          <button
            onClick={() => setMetric("temp")}
            className={metric !== "temp" ? "muted" : ""}
          >
            <i className="amber" />
            Temperature <b>{status?.valid ? `${status.temperature.toFixed(1)}°C` : "-- °C"}</b>
          </button>
          <button
            onClick={() => setMetric("hum")}
            className={metric !== "hum" ? "muted" : ""}
          >
            <i className="blue" />
            Humidity <b>{status?.valid ? `${status.humidity.toFixed(1)}%` : "-- %"}</b>
          </button>
        </div>
      )}
      <div className="chart-area">
        <div className="y-labels">
          {[1, 0.75, 0.5, 0.25, 0].map((fraction) => <span key={fraction}>{(selectedMin + (selectedMax - selectedMin) * fraction).toFixed(metric === "co2" ? 0 : 1)} {unit}</span>)}
        </div>
        <div className="chart-grid">
          {selectedValues.length > 1 && <Sparkline points={selectedValues} color={selectedColor} fill />}
          <div className="chart-hover">
            <span>{chartSamples.length ? chartSamples[chartSamples.length - 1].epoch ? new Date(chartSamples[chartSamples.length - 1].epoch * 1000).toLocaleTimeString() : `Uptime ${chartSamples[chartSamples.length - 1].uptime}s` : "No samples"}</span>
            <b>{status?.valid ? `${metric === "co2" ? status.co2 : metric === "temp" ? status.temperature.toFixed(1) : status.humidity.toFixed(1)} ${unit}` : "Sensor unavailable"}</b>
          </div>
        </div>
      </div>
      <div className="x-labels">
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const sample = chartSamples[Math.min(chartSamples.length - 1, Math.floor((chartSamples.length - 1) * fraction))];
          return <span key={fraction}>{sample ? sample.epoch ? new Date(sample.epoch * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : `${Math.floor(sample.uptime / 60)}m` : "--"}</span>;
        })}
        <span>Now</span>
      </div>
    </section>
  );
}

function Overview({
  onConnectionClick,
  co2Threshold,
  alertsEnabled,
}: {
  onConnectionClick: () => void;
  co2Threshold: number;
  alertsEnabled: boolean;
}) {
  const { status, error, samples } = useAirWatch();
  const nativePlatform = Capacitor.isNativePlatform();
  const warningActive = alertsEnabled && !!status?.valid && status.co2 >= co2Threshold;
  const offlineLabel = nativePlatform
    ? "Device offline"
    : airwatchCloudConfigured
      ? "Waiting for cloud readings"
      : "Cloud sync not configured";
  const updated = status?.valid ? `${Math.max(0, status.uptimeSeconds - Math.floor(status.lastReadingUptime / 1000))} sec ago` : "No sensor reading";
  return (
    <>
      <div className="demo-banner">
        <Icon name="info" size={17} />
        <div>
            <b>{status ? (nativePlatform ? "Live device" : "Cloud readings available") : offlineLabel}</b>
          <span>
            {error || (status?.valid ? "Showing sensor readings received from the ESP32." : "Waiting for a valid SCD41 reading.")}
          </span>
        </div>
        <button onClick={onConnectionClick}>Open connection settings</button>
      </div>
      <div className="section-intro">
        <div>
          <span className="eyebrow">Environment overview</span>
          <h1>
            Your indoor air is <em>{status?.valid ? status.quality.toLowerCase() : "waiting"}</em>
          </h1>
          <p>{status?.valid ? `Current classification: ${status.quality}.` : "No valid sensor readings are available."}</p>
        </div>
        <div className="air-score">
          <span>Air score</span>
          <strong>{status?.valid ? status.quality : "--"}</strong>
          <small>sensor quality</small>
        </div>
      </div>
      <div className={`co2-warning ${warningActive ? "active" : ""}`} role={warningActive ? "alert" : "status"}>
        <Icon name="alert" size={18} />
        <div>
          <b>{warningActive ? "CO₂ warning active" : "CO₂ warning inactive"}</b>
          <span>
            {status?.valid
              ? `${status.co2} ppm now · warning at ${co2Threshold} ppm${alertsEnabled ? "" : " · alerts disabled"}`
              : `Warning threshold: ${co2Threshold} ppm · waiting for a sensor reading`}
          </span>
        </div>
      </div>
      <div className="metric-grid">
        <MetricCard
          type="co2"
          title="CO₂ concentration"
          value={status?.valid ? String(status.co2) : "--"}
          unit="ppm"
          note=""
          color="#22c55e"
          icon="air"
          points={samples.slice(-20).map((sample) => sample.co2)}
          quality={status?.valid ? status.quality : "Waiting"}
          updated={updated}
        />
        <MetricCard
          type="temp"
          title="Temperature"
          value={status?.valid ? status.temperature.toFixed(1) : "--"}
          unit="°C"
          note="Comfortable"
          color="#f59e0b"
          icon="thermo"
          points={samples.slice(-20).map((sample) => sample.temp)}
          quality={status?.valid ? status.quality : "Waiting"}
          updated={updated}
        />
        <MetricCard
          type="humidity"
          title="Relative humidity"
          value={status?.valid ? status.humidity.toFixed(1) : "--"}
          unit="%"
          note="Optimal range"
          color="#3b82f6"
          icon="drop"
          points={samples.slice(-20).map((sample) => sample.hum)}
          quality={status?.valid ? status.quality : "Waiting"}
          updated={updated}
        />
      </div>
      <div className="overview-lower">
        <MonitorChart />
        <aside className="panel health-panel">
          <div className="panel-title-row">
            <div>
              <h2>System health</h2>
              <p>ESP32-S3 · {status ? "Online" : "Offline"}</p>
            </div>
            <span className="health-check">
              <Icon name="check" size={18} />
            </span>
          </div>
          <div className="health-list">
            <div>
              <span className="health-icon">
                <Icon name="cpu" />
              </span>
              <p>
                <b>SCD41 sensor</b>
                <small>{status?.valid ? "Reading normally" : "No sensor reading"}</small>
              </p>
              <StatusDot online={!!status?.valid} label={status?.valid ? "Active" : "Unavailable"} />
            </div>
            <div>
              <span className="health-icon">
                <Icon name="fan" />
              </span>
              <p>
                <b>Cooling fan</b>
                <small>{status ? `Mode · ${status.fanMode}` : "State unavailable"}</small>
              </p>
              <span className="neutral-tag">{status ? status.fanOn ? "On" : "Off" : "Unknown"}</span>
            </div>
            <div>
              <span className="health-icon">
                <Icon name="volume" />
              </span>
              <p>
                <b>Alert buzzer</b>
                <small>{status?.alarmActive ? "Alarm active" : "No active alarm"}</small>
              </p>
              <span className="neutral-tag">{status ? status.muted ? "Muted" : "Enabled" : "Unknown"}</span>
            </div>
            <div>
              <span className="health-icon">
                <Icon name="light" />
              </span>
              <p>
                <b>Status light</b>
                <small>{status?.valid ? `Showing ${status.quality.toLowerCase()}` : "Waiting for sensor"}</small>
              </p>
              <i className="led-dot" />
            </div>
          </div>
          <button className="full-link">
            Open device controls <Icon name="arrow" size={16} />
          </button>
        </aside>
      </div>
      <section className="classification">
        <div>
          <span className="eyebrow">Project thresholds</span>
          <h2>CO₂ air-quality guide</h2>
          <p>
            Ventilation indicators configured for this AirWatch project. These are not official
            medical exposure limits.
          </p>
        </div>
        <div className="scale">
          <div className="scale-bar">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="scale-labels">
            <span>
              <b>Excellent</b>&lt; 800 ppm
            </span>
            <span>
              <b>Good</b>800–1,199
            </span>
            <span>
              <b>Poor</b>1,200–1,999
            </span>
            <span>
              <b>Unhealthy</b>2,000+
            </span>
          </div>
        </div>
      </section>
    </>
  );
}

function HistoryPage() {
  const {
    samples,
    localReadings,
    deviceSessions,
    powerEvents,
    historyError,
    cloudSessions,
    cloudPowerEvents,
    cloudHistoryError,
  } = useAirWatch();
  const isNative = Capacitor.isNativePlatform();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"table" | "chart">("table");
  const readings = isNative ? localReadings : samples;
  const sessions = isNative ? deviceSessions : cloudSessions;
  const powerHistory = isNative ? powerEvents : cloudPowerEvents;
  const visibleHistoryError = isNative ? historyError : cloudHistoryError;
  const rows = readings.slice().reverse().map((sample, index) => ({
    key: "id" in sample && typeof sample.id === "string" ? sample.id : `${sample.epoch}-${index}`,
    sample,
    timestamp: sample.epoch ? new Date(sample.epoch * 1000) : null,
    classification: sample.co2 < 800 ? "Excellent" : sample.co2 < 1200 ? "Good" : sample.co2 < 2000 ? "Poor" : "Unhealthy",
  }));
  const filtered = rows.filter((row) =>
    `${row.timestamp?.toLocaleString() ?? `Uptime ${Math.floor(row.sample.uptime / 60)}m`} ${row.sample.co2} ${row.sample.temp} ${row.sample.hum} ${row.classification}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const allTimePeak = readings.reduce<HistorySample | null>(
    (peak, sample) => !peak || sample.co2 > peak.co2 ? sample : peak,
    null,
  );
  const formatDateTime = (time: number | null) => time === null ? "Still connected" : new Date(time).toLocaleString();
  const download = () => {
    const csv = [
      "Measurement timestamp,CO2 ppm,Temperature C,Humidity %,Classification",
      ...rows.map(({ sample, timestamp, classification }) => [
        timestamp?.toLocaleString() ?? `Uptime ${sample.uptime}`,
        sample.co2,
        sample.temp,
        sample.hum,
        classification,
      ].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")),
      "",
      "Bluetooth sessions",
      "Device,Opened,Closed,Peak CO2 ppm,Peak timestamp",
      ...sessions.slice().reverse().map((session) => [
        session.deviceName,
        formatDateTime(session.openedAt),
        session.closedAt === null ? "Still connected" : formatDateTime(session.closedAt),
        session.peakCo2 ?? "",
        session.peakAt === null ? "" : formatDateTime(session.peakAt * 1000),
      ].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")),
      "",
      "Device power events",
      "Event,Timestamp",
      ...powerHistory.slice().reverse().map((event) => [
        event.kind === "observed" ? `First observed ${event.systemOn ? "ON" : "OFF"}` : `Turned ${event.systemOn ? "ON" : "OFF"}`,
        formatDateTime(event.at),
      ].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "airwatch-session.csv";
    a.click();
  };
  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Session records"
        title="Historical measurements"
        description="Review and export saved readings, Bluetooth sessions, and device activity."
      />
      <div className="session-note">
        <Icon name="clock" />
        <div>
          <b>{isNative ? "Saved on this phone" : "Cloud reading history"}</b>
          <span>
            {isNative
              ? "Sensor records, Bluetooth open/close times, and session peak CO₂ are saved on this phone."
              : "APK readings, Bluetooth sessions, peak CO₂, and device power events are synced to the AirWatch cloud."}
          </span>
        </div>
      </div>
      {visibleHistoryError && <p className="history-error" role="alert">{visibleHistoryError}</p>}
      <div className="history-summary">
        <div><span>{isNative ? "Saved readings" : "Cloud readings loaded"}</span><b>{readings.length}</b></div>
        <div>
          <span>Highest CO₂ in loaded history</span>
          <b>{allTimePeak ? `${allTimePeak.co2} ppm` : "No readings yet"}</b>
          {allTimePeak?.epoch ? <small>{new Date(allTimePeak.epoch * 1000).toLocaleString()}</small> : null}
        </div>
      </div>
      <section className="panel activity-panel">
        <div className="panel-title-row"><div><h2>Bluetooth sessions</h2><p>Connection open/close times and each session's peak CO₂.</p></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Device</th><th>Opened</th><th>Closed</th><th>Peak CO₂</th></tr></thead>
            <tbody>
              {sessions.slice().reverse().map((session) => (
                <tr key={session.id}>
                  <td>{session.deviceName}</td>
                  <td>{formatDateTime(session.openedAt)}</td>
                  <td>{session.closedAt === null ? "Connected" : formatDateTime(session.closedAt)}</td>
                  <td>{session.peakCo2 === null ? "Waiting for reading" : <>{session.peakCo2} ppm<span>{session.peakAt === null ? "" : formatDateTime(session.peakAt * 1000)}</span></>}</td>
                </tr>
              ))}
              {!sessions.length && <tr><td colSpan={4}>No Bluetooth sessions recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel activity-panel">
        <div className="panel-title-row"><div><h2>Device power history</h2><p>Power changes are timestamped when the APK receives the updated device state.</p></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Device state</th><th>Date and time</th></tr></thead>
            <tbody>
              {powerHistory.slice().reverse().map((event) => (
                <tr key={event.id}>
                  <td>{event.kind === "observed" ? `First observed ${event.systemOn ? "ON" : "OFF"}` : `Turned ${event.systemOn ? "ON" : "OFF"}`}</td>
                  <td>{formatDateTime(event.at)}</td>
                </tr>
              ))}
              {!powerHistory.length && <tr><td colSpan={2}>No device power changes recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel table-panel">
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search measurements"
            />
          </label>
          <div className="view-toggle">
            <button onClick={() => setView("table")} className={view === "table" ? "active" : ""}>
              Table
            </button>
            <button onClick={() => setView("chart")} className={view === "chart" ? "active" : ""}>
              Chart
            </button>
          </div>
          <button className="secondary-btn" onClick={download}>
            <Icon name="download" size={17} />
            Export CSV
          </button>
        </div>
        {view === "chart" ? (
          <div className="history-chart">
            <MonitorChart />
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Date and time</th>
                  <th>CO₂</th>
                  <th>Temperature</th>
                  <th>Humidity</th>
                  <th>Classification</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ key, sample, timestamp, classification }) => (
                  <tr key={key}>
                    <td>
                      {timestamp ? timestamp.toLocaleDateString() : "Device uptime"}
                      <span>{timestamp ? timestamp.toLocaleTimeString() : `${Math.floor(sample.uptime / 60)}m ${sample.uptime % 60}s`}</span>
                    </td>
                    <td>
                      {sample.co2} <small>ppm</small>
                    </td>
                    <td>
                      {sample.temp} <small>°C</small>
                    </td>
                    <td>
                      {sample.hum} <small>%RH</small>
                    </td>
                    <td>
                      <span className={`quality-cell ${classification.toLowerCase()}`}>
                        <i />
                        {classification}
                      </span>
                    </td>
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan={5}>No saved readings match this search.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-footer">
          <span>
            Showing {filtered.length} of {rows.length} readings
          </span>
          <span>{isNative ? "Stored on this phone" : "Loaded from cloud"}</span>
        </div>
      </section>
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function SettingRow({
  icon,
  title,
  description,
  control,
}: {
  icon: IconName;
  title: string;
  description: string;
  control: ReactNode;
}) {
  return (
    <div className="setting-row">
      <span className="setting-icon">
        <Icon name={icon} />
      </span>
      <div>
        <b>{title}</b>
        <span>{description}</span>
      </div>
      <div className="setting-control">{control}</div>
    </div>
  );
}

function ControlsPage({ toast }: { toast: (text: string) => void }) {
  const { status, refresh, error, accessKey: deviceKey, setAccessKey: setDeviceKey } = useAirWatch();
  const [controlError, setControlError] = useState("");
  const [pending, setPending] = useState(false);
  const command = async (action: "auto" | "on" | "off" | "mute" | "unmute") => {
    if (!Capacitor.isNativePlatform() && !deviceKey.trim()) { setControlError("Enter the device access key shown on TFT Page 3."); return; }
    setPending(true); setControlError("");
    try {
      if (action === "mute" || action === "unmute") {
        const muted = action === "mute";
        if (Capacitor.isNativePlatform()) await bluetooth.setControl({ muted });
        else await setBuzzerMuted(muted, deviceKey.trim());
      } else if (Capacitor.isNativePlatform()) {
        await bluetooth.setControl({ fanMode: action });
      } else {
        await setFanMode(action, deviceKey.trim());
      }
      await refresh(); toast("AirWatch confirmed the command");
    } catch (e) { setControlError(e instanceof Error ? e.message : "Command failed"); if (e instanceof Error && (e.message.includes("403") || e.message.includes("Incorrect device access key"))) setDeviceKey(""); }
    finally { setPending(false); }
  };
  return <div className="page-stack">
    <PageHeading eyebrow="Remote management" title="Device controls" description="Fan and buzzer commands require confirmation from the connected ESP32." action={<StatusDot online={!!status} label={status ? "Device online" : "Device offline"} />} />
    <section className="panel settings-card">
      {!Capacitor.isNativePlatform() && <label>Device access key (shown on TFT Page 3)<input type="password" autoComplete="off" value={deviceKey} onChange={(e) => setDeviceKey(e.target.value)} /></label>}
      {Capacitor.isNativePlatform() && <p>Commands are sent directly to the connected device over Bluetooth.</p>}
      {(error || controlError) && <p role="alert">{controlError || error}</p>}
    </section>
    <div className="control-grid">
      <section className="panel control-card"><div className="control-card-head"><span className="control-main-icon"><Icon name="power" /></span><div><h2>Monitoring system</h2><p>System power state reported by device</p></div></div><div className="control-status"><StatusDot online={!!status?.systemOn} label={status?.systemOn ? "System operational" : "Unavailable or off"} /><span>{status ? `Uptime ${Math.floor(status.uptimeSeconds / 3600)}h ${Math.floor(status.uptimeSeconds % 3600 / 60)}m` : "Uptime unavailable"}</span></div></section>
      <section className="panel control-card"><div className="control-card-head"><span className="control-main-icon amber-bg"><Icon name="fan" /></span><div><h2>Cooling fan</h2><p>Current status: <b>{status ? status.fanOn ? "On" : "Off" : "Unavailable"}</b></p></div><span className="neutral-tag">{status?.valid ? `${status.temperature.toFixed(1)} C` : "--"}</span></div><div className="segmented">{([["Automatic", "auto"], ["Manual on", "on"], ["Manual off", "off"]] as const).map(([label, mode]) => <button key={mode} disabled={pending || !status} onClick={() => void command(mode)} className={status?.fanMode === mode ? "active" : ""}>{label}</button>)}</div><p>Fan mode: {status?.fanMode ?? "unknown"}</p></section>
      <section className="panel control-card"><div className="control-card-head"><span className="control-main-icon red-bg"><Icon name="volume" /></span><div><h2>Audible warning</h2><p>{status?.alarmActive ? "Alarm active" : "CO2 threshold alarm"}</p></div><Toggle checked={!!status && !status.muted} onChange={() => void command(status?.muted ? "unmute" : "mute")} label="Toggle buzzer" /></div><p>{status ? status.muted ? "Buzzer muted" : "Buzzer enabled" : "Buzzer state unavailable"}</p></section>
      <section className="panel control-card"><div className="control-card-head"><span className="control-main-icon green-bg"><Icon name="light" /></span><div><h2>NeoPixel indicator</h2><p>Air-quality status light</p></div></div><div className="color-preview"><span className="big-led" /><div><b>{status?.valid ? status.quality : "Waiting for sensor"}</b><span>Indicator behavior is automatic</span></div></div></section>
    </div>
  </div>;
}
function BluetoothPage() {
  const { status, error, bluetoothConnected } = useAirWatch();
  const nativePlatform = Capacitor.isNativePlatform();
  const [bluetoothDevices, setBluetoothDevices] = useState<BluetoothDeviceInfo[]>([]);
  const [bluetoothScanning, setBluetoothScanning] = useState(false);
  const [bluetoothMessage, setBluetoothMessage] = useState("");
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    const listeners: Array<{ remove(): Promise<void> }> = [];
    void bluetooth.onDeviceFound((device) => {
      if (!active) return;
      setBluetoothDevices((current) =>
        current.some((item) => item.address === device.address)
          ? current
          : [...current, device],
      );
    }).then((listener) => listeners.push(listener));
    void bluetooth.onScanFinished(() => {
      if (active) setBluetoothScanning(false);
    }).then((listener) => listeners.push(listener));
    return () => {
      active = false;
      listeners.forEach((listener) => void listener.remove());
    };
  }, []);
  const scanBluetooth = async () => {
    setBluetoothDevices([]);
    setBluetoothMessage("");
    setBluetoothScanning(true);
    try {
      await bluetooth.scan();
    } catch (error) {
      setBluetoothScanning(false);
      setBluetoothMessage(error instanceof Error ? error.message : "Bluetooth scan failed");
    }
  };
  return <div className="page-stack">
    <PageHeading eyebrow="Device connection" title="Bluetooth connection" description="The AirWatch APK connects directly to the ESP32 and receives live sensor updates over Bluetooth Low Energy." />
    <div className="wifi-layout"><div className="wifi-main">
        <section className="panel bluetooth-card">
          <div className="bluetooth-head">
            <span className="control-main-icon"><Icon name="bluetooth" /></span>
            <div>
              <span className="eyebrow">Phone to device</span>
              <h2>Bluetooth setup</h2>
            </div>
            <StatusDot
              online={nativePlatform && bluetoothConnected}
              label={!nativePlatform ? "APK required" : bluetoothConnected ? "Bluetooth connected" : "Not connected"}
            />
          </div>
          <p>Keep Bluetooth enabled. The APK automatically connects to an AirWatch device and streams its sensor status.</p>
          {Capacitor.isNativePlatform()
            ? <div className="bluetooth-actions"><button className="secondary-btn" onClick={() => void scanBluetooth()} disabled={bluetoothScanning}><Icon name="refresh" size={16} />{bluetoothScanning ? "Scanning…" : "Scan for AirWatch"}</button></div>
            : <p>Install and open the Android APK to connect to the device over Bluetooth.</p>}
          {bluetoothDevices.length > 0 && (
            <div className="bluetooth-results">
              {bluetoothDevices.map((device) => (
                <div key={device.address} className="bluetooth-result">
                  <span className="device-avatar"><Icon name="bluetooth" /></span>
                  <span><b>{device.name || "AirWatch device"}</b><small>{device.address}</small></span>
                </div>
              ))}
            </div>
          )}
          {bluetoothMessage && <p className="bluetooth-message" role="status">{bluetoothMessage}</p>}
        </section>
      {Capacitor.isNativePlatform() && error && <p className="bluetooth-message" role="status">{error}</p>}
      <section className="panel network-hero"><div className="signal-orb"><Icon name="bluetooth" size={32} /></div><div><span className="eyebrow">Connection status</span><h2>{!nativePlatform ? "Connect with the APK" : bluetoothConnected ? "Connected over Bluetooth" : "Looking for AirWatch"}</h2><p>{!nativePlatform ? "The website cannot connect to Bluetooth directly. Use the APK to connect; cloud readings will appear on the dashboard." : status?.valid ? `Live reading: ${status.co2} ppm CO₂` : "Sensor data appears here when the phone receives the next update."}</p></div><StatusDot online={nativePlatform && bluetoothConnected} label={!nativePlatform ? "APK required" : bluetoothConnected ? "BLE connected" : "Waiting"} /></section>
    </div></div>
  </div>;
}

function WebsiteQrPage() {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(AIRWATCH_WEBSITE_URL, {
      errorCorrectionLevel: "M",
      margin: 4,
      width: 280,
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch((error: unknown) => {
        if (active) {
          setQrError(error instanceof Error ? error.message : "Could not generate the website QR code");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <PageHeading
        eyebrow="AirWatch website"
        title="Open AirWatch online"
        description="Scan this code with another device, or open the website directly."
      />
      <section className="panel mx-auto flex w-full max-w-lg flex-col items-center gap-5 p-6 text-center">
        {qrError ? (
          <p role="alert" className="text-sm text-red-600">QR code unavailable: {qrError}</p>
        ) : qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`QR code linking to ${AIRWATCH_WEBSITE_URL}`}
            className="block h-auto w-64 max-w-full rounded-xl bg-white p-2 shadow-md"
          />
        ) : (
          <p role="status" className="text-sm text-slate-500">Generating QR code…</p>
        )}
        <a
          className="secondary-btn inline-flex items-center gap-2"
          href={AIRWATCH_WEBSITE_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="arrow" size={16} />
          Open AirWatch website
        </a>
        <p className="break-all text-sm text-slate-500">{AIRWATCH_WEBSITE_URL}</p>
      </section>
    </>
  );
}

const MEDIA_MAX_BYTES = 5 * 1024 * 1024;const MEDIA_SOURCE_MAX_BYTES = 50 * 1024 * 1024;
const VIDEO_FPS = 4;
const VIDEO_MAX_SECONDS = 10;

function MediaPage() {
  const { status, bluetoothConnected } = useAirWatch();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const uploadSelectedMedia = async (file: File) => {
    setMessage("");
    setError("");
    if (!Capacitor.isNativePlatform()) {
      setError("Media transfer is available in the Android APK.");
      return;
    }
    if (!bluetoothConnected || !status) {
      setError("Connect the APK to AirWatch over Bluetooth first.");
      return;
    }
    if (!status.wifi.connected || !status.wifi.ip) {
      setError("Connect AirWatch and this phone to the same Wi-Fi network. Configure Wi-Fi in Settings first.");
      return;
    }
    if (!status.mediaToken) {
      setError("The ESP32 firmware does not include media-transfer support. Update the device firmware first.");
      return;
    }

    setBusy(true);
    try {
      if (file.size === 0 || file.size > MEDIA_SOURCE_MAX_BYTES) {
        throw new Error("Choose a non-empty image or a video smaller than 50 MB.");
      }
      let mediaBlob: Blob;
      let filename: string;
      const lowerName = file.name.toLowerCase();
      const isImage = file.type.startsWith("image/") || /\.(jpe?g|png|gif|webp|bmp)$/.test(lowerName);
      const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/.test(lowerName);
      if (isImage) {
        setProgress("Preparing 320 × 240 image…");
        mediaBlob = await imageToJpeg(file);
        filename = `airwatch_${Date.now()}.jpg`;
      } else if (isVideo) {
        setProgress("Converting video to AirWatch frames…");
        mediaBlob = await videoToAirWatch(file, setProgress);
        filename = `airwatch_${Date.now()}.awv`;
      } else {
        throw new Error("Choose an image or a video supported by Android.");
      }

      if (mediaBlob.size > MEDIA_MAX_BYTES) {
        throw new Error("The converted media is larger than 5 MB.");
      }
      setProgress("Uploading media to the ESP32 over Wi-Fi…");
      await uploadAirWatchMedia({
        host: status.wifi.ip,
        filename,
        token: status.mediaToken,
        base64: await blobToBase64(mediaBlob),
      });
      setMessage(`${file.name} uploaded. AirWatch is displaying it on the TFT.`);
      setProgress("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Media transfer failed.");
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeading
        eyebrow="ESP32-S3 display"
        title="Send a photo or video"
        description="Choose media on your phone. The APK converts it for the TFT and transfers it to the ESP32 over local Wi-Fi."
      />
      <section className="panel settings-card">
        <h2>Transfer to device</h2>
        <p>
          Connect the APK to AirWatch over Bluetooth, and connect both the phone and ESP32 to the same Wi-Fi network.
          Photos are resized to 320 × 240. Videos are converted to 4 fps and are limited to 10 seconds.
        </p>
        {Capacitor.isNativePlatform() && status && (
          <p role="status">
            Wi-Fi: {status.wifi.connected ? `connected at ${status.wifi.ip}` : "not connected"}
          </p>
        )}
        <label className="secondary-btn inline-flex w-fit cursor-pointer items-center gap-2">
          <Icon name="download" size={16} />
          {busy ? "Preparing media…" : "Choose image or video"}
          <input
            type="file"
            accept="image/*,video/*"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void uploadSelectedMedia(file);
            }}
          />
        </label>
        {progress && <p role="status">{progress}</p>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="text-red-600">{error}</p>}
        <p className="text-sm text-slate-500">
          Supported input: phone-readable images and videos. Video transfer uses a short, low-frame-rate format for the ESP32 display.
        </p>
      </section>
    </>
  );
}

function drawCover(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
) {
  const scale = Math.max(320 / sourceWidth, 240 / sourceHeight);
  const cropWidth = 320 / scale;
  const cropHeight = 240 / scale;
  const cropX = (sourceWidth - cropWidth) / 2;
  const cropY = (sourceHeight - cropHeight) / 2;
  context.fillStyle = "#000";
  context.fillRect(0, 0, 320, 240);
  context.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, 320, 240);
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("Could not encode media as JPEG.")),
      "image/jpeg",
      quality,
    );
  });
}

async function imageToJpeg(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the image canvas.");
    drawCover(context, image, image.naturalWidth, image.naturalHeight);
    return await canvasToJpeg(canvas, 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function waitForVideoEvent(video: HTMLVideoElement, eventName: "loadedmetadata" | "loadeddata" | "seeked") {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener(eventName, onReady);
      video.removeEventListener("error", onError);
    };
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Android could not decode this video. Try an MP4 or WebM file."));
    };
    video.addEventListener(eventName, onReady, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

async function videoToAirWatch(file: File, reportProgress: (progress: string) => void): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  try {
    const metadataReady = waitForVideoEvent(video, "loadedmetadata");
    video.src = objectUrl;
    await metadataReady;
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > VIDEO_MAX_SECONDS) {
      throw new Error(`Video must be between 0 and ${VIDEO_MAX_SECONDS} seconds long.`);
    }
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await waitForVideoEvent(video, "loadeddata");
    }

    const frameCount = Math.max(1, Math.ceil(video.duration * VIDEO_FPS));
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the video canvas.");

    const frames: Uint8Array[] = [];
    let totalBytes = 12;
    for (let index = 0; index < frameCount; index++) {
      if (index > 0) {
        const seeked = waitForVideoEvent(video, "seeked");
        video.currentTime = Math.min(index / VIDEO_FPS, Math.max(0, video.duration - 0.01));
        await seeked;
      }
      drawCover(context, video, video.videoWidth, video.videoHeight);
      const frame = await canvasToJpeg(canvas, 0.58);
      if (frame.size > 48 * 1024) {
        throw new Error("A video frame is too large to play reliably on the ESP32.");
      }
      totalBytes += 4 + frame.size;
      if (totalBytes > MEDIA_MAX_BYTES) {
        throw new Error("The converted video is larger than 5 MB. Use a shorter or simpler clip.");
      }
      frames.push(new Uint8Array(await frame.arrayBuffer()));
      reportProgress(`Converting video frame ${index + 1} of ${frameCount}…`);
    }

    const output = new Uint8Array(totalBytes);
    output.set([0x41, 0x57, 0x56, 0x31], 0);
    const header = new DataView(output.buffer);
    header.setUint16(4, 320, true);
    header.setUint16(6, 240, true);
    header.setUint16(8, VIDEO_FPS, true);
    header.setUint16(10, frameCount, true);
    let offset = 12;
    for (const frame of frames) {
      header.setUint32(offset, frame.length, true);
      offset += 4;
      output.set(frame, offset);
      offset += frame.length;
    }
    return new Blob([output], { type: "application/octet-stream" });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function SettingsPage({
  co2Threshold,
  alertsEnabled,
  onAlertsEnabledChange,
  onThresholdSaved,
}: {
  co2Threshold: number;
  alertsEnabled: boolean;
  onAlertsEnabledChange: (enabled: boolean) => void;
  onThresholdSaved: (threshold: number) => void;
}) {
  const [darkAuto, setDarkAuto] = useState(false),
    [sounds, setSounds] = useState(true);
  const { status, bluetoothConnected } = useAirWatch();
  const [thresholdDraft, setThresholdDraft] = useState(String(co2Threshold));
  const [thresholdPending, setThresholdPending] = useState(false);
  const [thresholdMessage, setThresholdMessage] = useState("");
  const [thresholdError, setThresholdError] = useState("");
  const [wifiSSID, setWifiSSID] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [wifiPending, setWifiPending] = useState(false);
  const [wifiMessage, setWifiMessage] = useState("");
  const [wifiError, setWifiError] = useState("");
  useEffect(() => setThresholdDraft(String(co2Threshold)), [co2Threshold]);
  const saveThreshold = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setThresholdMessage("");
    setThresholdError("");
    const threshold = Number(thresholdDraft);
    if (!Number.isInteger(threshold) || threshold < CO2_THRESHOLD_MIN_PPM || threshold > CO2_THRESHOLD_MAX_PPM) {
      setThresholdError(`Enter a whole number from ${CO2_THRESHOLD_MIN_PPM} to ${CO2_THRESHOLD_MAX_PPM} ppm.`);
      return;
    }
    setThresholdPending(true);
    try {
      if (Capacitor.isNativePlatform()) {
        if (!bluetoothConnected) throw new Error("Connect to the AirWatch device over Bluetooth before saving the threshold.");
        await bluetooth.setControl({ alarmThreshold: threshold });
      }
      onThresholdSaved(threshold);
      setThresholdMessage(
        Capacitor.isNativePlatform()
          ? `Saved ${threshold} ppm to the ESP32 alarm.`
          : `In-app warning threshold saved as ${threshold} ppm. Use the APK to update the ESP32 alarm.`,
      );
    } catch (error) {
      setThresholdError(error instanceof Error ? error.message : "Could not save the CO₂ threshold.");
    } finally {
      setThresholdPending(false);
    }
  };
  const submitWifi = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setWifiMessage("");
    setWifiError("");
    if (!Capacitor.isNativePlatform()) {
      setWifiError("Wi-Fi setup is available in the Android APK.");
      return;
    }
    if (!bluetoothConnected) {
      setWifiError("Connect to the AirWatch device over Bluetooth first.");
      return;
    }
    const ssidLength = new TextEncoder().encode(wifiSSID).length;
    const passwordBytes = new TextEncoder().encode(wifiPassword);
    const passwordIsHexKey = /^[0-9a-fA-F]{64}$/.test(wifiPassword);
    const passwordIsPassphrase =
      passwordBytes.length >= 8 &&
      passwordBytes.length <= 63 &&
      passwordBytes.every((byte) => byte >= 0x20 && byte <= 0x7e);
    if (ssidLength < 1 || ssidLength > 32) {
      setWifiError("The Wi-Fi name must be between 1 and 32 UTF-8 bytes.");
      return;
    }
    if (wifiPassword.length > 0 && !passwordIsPassphrase && !passwordIsHexKey) {
      setWifiError("Use a blank password for an open network, an 8–63 character printable password, or a 64-character hexadecimal key.");
      return;
    }
    setWifiPending(true);
    try {
      await bluetooth.setControl({ wifiSSID, wifiPassword });
      setWifiPassword("");
      setWifiMessage("Wi-Fi settings sent. Check the connection status below in a few seconds.");
    } catch (error) {
      setWifiError(error instanceof Error ? error.message : "Could not send Wi-Fi settings to the ESP32.");
    } finally {
      setWifiPending(false);
    }
  };
  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Preferences"
        title="Settings"
        description="Configure the device network and personalize display preferences."
      />
      <section className="panel settings-card">
        <h2>ESP32 Wi-Fi connection</h2>
        <p>Enter a 2.4 GHz router or phone-hotspot network. The ESP32 remembers these settings and reconnects after restart.</p>
        <div className="wifi-provision-status">
          <StatusDot
            online={!!status?.wifi.connected}
            label={status?.wifi.connected ? "ESP32 Wi-Fi connected" : "ESP32 Wi-Fi not connected"}
          />
          {status?.wifi.ssid && (
            <span>{status.wifi.ssid}{status.wifi.connected && status.wifi.ip ? ` · ${status.wifi.ip}` : ""}</span>
          )}
        </div>
        <form className="wifi-form" onSubmit={(event) => void submitWifi(event)}>
          <label>
            Network name (SSID)
            <input
              autoComplete="off"
              maxLength={32}
              required
              value={wifiSSID}
              onChange={(event) => setWifiSSID(event.target.value)}
              disabled={wifiPending}
            />
          </label>
          <label>
            Password (leave blank for an open network)
            <input
              type="password"
              autoComplete="new-password"
              maxLength={64}
              value={wifiPassword}
              onChange={(event) => setWifiPassword(event.target.value)}
              disabled={wifiPending}
            />
          </label>
          <button
            className="secondary-btn"
            type="submit"
            disabled={wifiPending || !Capacitor.isNativePlatform() || !bluetoothConnected}
          >
            {wifiPending ? "Sending…" : "Send Wi-Fi settings to ESP32"}
          </button>
          {!Capacitor.isNativePlatform() && <p role="status">Open this page in the Android APK to configure device Wi-Fi.</p>}
          {Capacitor.isNativePlatform() && !bluetoothConnected && <p role="status">Connect to AirWatch over Bluetooth before setting Wi-Fi.</p>}
          {wifiMessage && <p role="status">{wifiMessage}</p>}
          {wifiError && <p className="wifi-form-error" role="alert">{wifiError}</p>}
        </form>
        <p className="wifi-security-warning">
          Wi-Fi credentials are sent over unencrypted Bluetooth and stored on the ESP32. Use only a trusted test network. Direct uploads also require cloud settings in the firmware; the APK relay remains available.
        </p>
      </section>
      <section className="panel settings-card">
        <h2>General preferences</h2>
        <SettingRow
          icon="monitor"
          title="Device name"
          description="Friendly name shown across AirWatch interfaces"
          control={<input className="small-input" defaultValue="AirWatch Lab" />}
        />
        <SettingRow
          icon="moon"
          title="Follow system appearance"
          description="Automatically match your device theme"
          control={
            <Toggle
              checked={darkAuto}
              onChange={() => setDarkAuto(!darkAuto)}
              label="System theme"
            />
          }
        />
        <SettingRow
          icon="volume"
          title="Interface sounds"
          description="Play subtle confirmation sounds for controls"
          control={<Toggle checked={sounds} onChange={() => setSounds(!sounds)} label="Sounds" />}
        />
      </section>
      <section className="panel settings-card">
        <h2>CO₂ warnings</h2>
        <SettingRow
          icon="bell"
          title="CO₂ warning indicator"
          description="Show an in-app warning when readings reach the threshold"
          control={<Toggle checked={alertsEnabled} onChange={() => onAlertsEnabledChange(!alertsEnabled)} label="CO₂ warnings" />}
        />
        <SettingRow
          icon="alert"
          title="Warning threshold"
          description={`Alarm starts at this level. Choose ${CO2_THRESHOLD_MIN_PPM}–${CO2_THRESHOLD_MAX_PPM} ppm.`}
          control={
            <form className="threshold-form" onSubmit={(event) => void saveThreshold(event)}>
              <label className="number-input">
                <input
                  type="number"
                  min={CO2_THRESHOLD_MIN_PPM}
                  max={CO2_THRESHOLD_MAX_PPM}
                  step="1"
                  value={thresholdDraft}
                  onChange={(event) => setThresholdDraft(event.target.value)}
                  aria-label="CO₂ warning threshold in parts per million"
                  disabled={thresholdPending}
                />
                <span>ppm</span>
              </label>
              <button className="secondary-btn" type="submit" disabled={thresholdPending}>
                {thresholdPending ? "Saving…" : "Save"}
              </button>
            </form>
          }
        />
        {(thresholdMessage || thresholdError) && (
          <p className={thresholdError ? "wifi-form-error" : "threshold-message"} role={thresholdError ? "alert" : "status"}>
            {thresholdError || thresholdMessage}
          </p>
        )}
      </section>
    </div>
  );
}

function AboutPage() {
  return (
    <div className="about-page">
      <div className="about-mark">
        <Icon name="air" size={42} />
      </div>
      <span className="eyebrow">University capstone project</span>
      <h1>AirWatch</h1>
      <h2>Wireless Air Tracking & CO₂ Handling</h2>
      <p>
        An indoor environmental monitoring platform powered by ESP32-S3 and Sensirion SCD41.
        Designed to make air quality visible, understandable, and actionable without cloud
        connectivity.
      </p>
      <div className="architecture">
        <span>SCD41 sensor</span>
        <Icon name="arrow" />
        <span>ESP32-S3</span>
        <Icon name="arrow" />
        <span>Bluetooth LE</span>
        <Icon name="arrow" />
        <span>Web & mobile</span>
      </div>
      <div className="tech-cards">
        <div>
          <Icon name="cpu" />
          <b>ESP32-S3-N16R8</b>
          <span>Local processing and BLE service</span>
        </div>
        <div>
          <Icon name="air" />
          <b>SCD41</b>
          <span>CO₂, temperature and humidity</span>
        </div>
        <div>
          <Icon name="shield" />
          <b>Local-first</b>
          <span>No cloud connection required</span>
        </div>
      </div>
    </div>
  );
}

function MobileApp({ onExit }: { onExit: () => void }) {
  const { status, accessKey, setAccessKey, refresh } = useAirWatch();
  const [tab, setTab] = useState("Home");
  const [controlError, setControlError] = useState("");
  const setFan = async (mode: "auto" | "on" | "off") => {
    let key = accessKey;
    if (!Capacitor.isNativePlatform() && !key) { key = window.prompt("Enter the AirWatch access key shown on TFT Page 3") || ""; if (!key) return; setAccessKey(key); }
    try {
      if (Capacitor.isNativePlatform()) await bluetooth.setControl({ fanMode: mode });
      else await setFanMode(mode, key);
      await refresh(); setControlError("");
    }
    catch (e) { setControlError(e instanceof Error ? e.message : "Fan command failed"); }
  };
  const setMute = async (muted: boolean) => {
    let key = accessKey;
    if (!Capacitor.isNativePlatform() && !key) { key = window.prompt("Enter the AirWatch access key shown on TFT Page 3") || ""; if (!key) return; setAccessKey(key); }
    try {
      if (Capacitor.isNativePlatform()) await bluetooth.setControl({ muted });
      else await setBuzzerMuted(muted, key);
      await refresh(); setControlError("");
    }
    catch (e) { setControlError(e instanceof Error ? e.message : "Buzzer command failed"); }
  };
  return (
    <div className="showcase-screen">
      <div className="showcase-top">
        <div>
          <span className="eyebrow">Companion experience</span>
          <h1>AirWatch Mobile</h1>
          <p>Native-feeling access to your local monitoring device.</p>
        </div>
        <button className="secondary-btn" onClick={onExit}>
          <Icon name="monitor" size={17} />
          Return to web console
        </button>
      </div>
      <div className="phone-wrap">
        <div className="phone-frame">
          <div className="phone-status">
            <span>9:41</span>
            <span>● ◒ ▰</span>
          </div>
          <div className="phone-content">
            <div className="mobile-head">
              <Logo compact />
              <div>
                <b>AirWatch Device</b>
                <StatusDot online={!!status} label={status ? "Connected" : "Offline"} />
              </div>
              <button>
                <Icon name="bell" size={20} />
              </button>
            </div>
            {tab === "Home" && (
              <div className="mobile-scroll">
                <div className="mobile-greeting">
                  <span>Good morning</span>
                  <h2>{status?.valid ? `Your air looks ${status.quality.toLowerCase()}.` : "Waiting for sensor readings."}</h2>
                </div>
                <div className="mobile-co2">
                  <div className="mobile-score-ring">
                    <span>
                      <b>{status?.valid ? status.co2 : "--"}</b>ppm
                    </span>
                  </div>
                  <div>
                    <span className="quality-tag">
                      <i />
                      {status?.valid ? status.quality : "Waiting"}
                    </span>
                    <p>CO₂ concentration</p>
                    <small>{status?.valid ? "Live device reading" : "No sensor reading"}</small>
                  </div>
                </div>
                <div className="mobile-minis">
                  <div>
                    <span>
                      <Icon name="thermo" />
                      Temperature
                    </span>
                    <b>
                      {status?.valid ? status.temperature.toFixed(1) : "--"}<small>°C</small>
                    </b>
                    <em>{status?.valid ? "Live reading" : "Unavailable"}</em>
                  </div>
                  <div>
                    <span>
                      <Icon name="drop" />
                      Humidity
                    </span>
                    <b>
                      {status?.valid ? status.humidity.toFixed(1) : "--"}<small>%</small>
                    </b>
                    <em>{status?.valid ? "Live reading" : "Unavailable"}</em>
                  </div>
                </div>
                <MonitorChart compact />
                <div className="mobile-device-status">
                  <h3>Device status</h3>
                  <div>
                    <span>
                      <Icon name="fan" />
                      Cooling fan
                    </span>
                    <b>{status?.fanMode || "Unknown"}</b>
                  </div>
                  <div>
                    <span>
                      <Icon name="volume" />
                      Air alarm
                    </span>
                    <b>{status ? status.muted ? "Muted" : "Enabled" : "Unknown"}</b>
                  </div>
                </div>
              </div>
            )}
            {tab === "Analytics" && (
              <div className="mobile-scroll mobile-subpage">
                <span className="eyebrow">Live sensor data</span>
                <h2>Analytics</h2>
                <p>Measurement trends from this session.</p>
                <MonitorChart />
                <div className="period-cards">
                  <button className="active">15m</button>
                  <button>30m</button>
                  <button>1h</button>
                  <button>Session</button>
                </div>
              </div>
            )}
            {tab === "Controls" && (
              <div className="mobile-scroll mobile-subpage">
                <span className="eyebrow">Remote management</span>
                <h2>Device controls</h2>
                <p>Changes require ESP32 confirmation.</p>
                <div className="mobile-control-card">
                  <span>
                    <Icon name="fan" />
                  </span>
                  <div>
                    <b>Cooling fan</b>
                    <small>{status ? status.fanOn ? "Currently on" : "Currently off" : "State unavailable"}</small>
                  </div>
                </div>
                <div className="segmented">
                  {["Auto", "On", "Off"].map((x) => {
                    const mode = x === "Auto" ? "auto" : x.toLowerCase() as "on" | "off";
                    return <button key={x} disabled={!status} onClick={() => void setFan(mode)} className={status?.fanMode === mode ? "active" : ""}>{x}</button>;
                  })}
                </div>
                {controlError && <p role="alert">{controlError}</p>}
                <div className="mobile-control-card">
                  <span>
                    <Icon name="volume" />
                  </span>
                  <div>
                    <b>Audible alerts</b>
                    <small>Alarm threshold: 2,000 ppm</small>
                  </div>
                  <Toggle checked={!!status && !status.muted} onChange={() => void setMute(!!status && !status.muted)} label="Alerts" />
                </div>
                <div className="mobile-control-card">
                  <span>
                    <Icon name="light" />
                  </span>
                  <div>
                    <b>Status indicator</b>
                    <small>{status?.valid ? `Showing ${status.quality.toLowerCase()}` : "Waiting for sensor"}</small>
                  </div>
                </div>
              </div>
            )}
            {tab === "Alerts" && (
              <div className="mobile-scroll mobile-subpage">
                <span className="eyebrow">Activity</span>
                <h2>Alerts</h2>
                <p>Recent environmental and system events.</p>
                <div className="alert-empty">
                  <span>
                    <Icon name="shield" size={28} />
                  </span>
                  <b>{status?.alarmActive ? "Alarm active" : status ? "No active alarm" : "Device offline"}</b>
                  <p>{status?.alarmActive ? "The device reports an active CO2 alarm." : "Alarm state is clear or unavailable."}</p>
                </div>
                <small className="push-note">Event history and background push notifications are not exposed by the ESP32 API.</small>
              </div>
            )}
          </div>
          <nav className="mobile-nav">
            {[
              ["Home", "grid"],
              ["Analytics", "pulse"],
              ["Controls", "sliders"],
              ["Alerts", "bell"],
            ].map(([t, i]) => (
              <button key={t} onClick={() => setTab(t)} className={tab === t ? "active" : ""}>
                <Icon name={i as IconName} />
                <span>{t}</span>
              </button>
            ))}
          </nav>
          <div className="home-indicator" />
        </div>
        <div className="mobile-notes">
          <span className="eyebrow">Included flows</span>
          <h2>Everything important, close at hand.</h2>
          <p>
            The mobile companion shares AirWatch’s core visual language while prioritizing
            glanceable readings and one-handed controls.
          </p>
          <ul>
            <li>
              <Icon name="check" />
              Primary CO₂ monitoring
            </li>
            <li>
              <Icon name="check" />
              Live session analytics
            </li>
            <li>
              <Icon name="check" />
              Confirmed remote commands
            </li>
            <li>
              <Icon name="check" />
              Environmental event history
            </li>
          </ul>
          <div className="prototype-note">
            <Icon name="info" />
            <span>
              <b>Live companion view</b>Measurements and supported hardware commands use the connected AirWatch device.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function DeviceUI({ onExit }: { onExit: () => void }) {
  const { status } = useAirWatch();
  const [page, setPage] = useState(2);
  const uptime = status?.uptimeSeconds ?? 0;
  const deviceEpoch = status?.lastReadingEpoch && status.lastReadingUptime
    ? status.lastReadingEpoch + Math.max(0, status.uptimeSeconds - status.lastReadingUptime / 1000)
    : 0;
  const deviceTime = deviceEpoch ? new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(deviceEpoch * 1000)) : "Syncing time";
  const deviceDate = deviceEpoch ? new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "long", month: "short", day: "numeric", year: "numeric" }).format(new Date(deviceEpoch * 1000)) : "Clock not synchronized";
  return (
    <div className="showcase-screen device-showcase">
      <div className="showcase-top">
        <div>
          <span className="eyebrow">Physical interface</span>
          <h1>ILI9341 Touchscreen</h1>
          <p>240 x 320 portrait layout with vertical swipe navigation.</p>
        </div>
        <button className="secondary-btn" onClick={onExit}>
          <Icon name="monitor" size={17} />
          Return to web console
        </button>
      </div>
      <div className="device-stage">
        <div className="device-shell">
          <div className="device-screen">
            {page === 0 && (
              <div className="device-page device-live">
                <header>
                  <Logo compact />
                  <b>AIRWATCH</b>
                  <StatusDot online={!!status} label={status ? "LIVE" : "OFFLINE"} />
                </header>
                <div className="device-main-reading">
                  <span>CO₂</span>
                  <b>{status?.valid ? status.co2 : "--"}</b>
                  <small>PPM</small>
                  <em>{status?.valid ? status.quality : "WAITING"}</em>
                </div>
                <footer>
                  <div>
                    <Icon name="thermo" />
                    <span>
                      <b>{status?.valid ? `${status.temperature.toFixed(1)}°` : "--"}</b>TEMP
                    </span>
                  </div>
                  <div>
                    <Icon name="drop" />
                    <span>
                      <b>{status?.valid ? `${status.humidity.toFixed(1)}%` : "--"}</b>HUMIDITY
                    </span>
                  </div>
                </footer>
              </div>
            )}
            {page === 1 && (
              <div className="device-page device-uptime">
                <header>
                  <Logo compact />
                  <b>DEVICE UPTIME</b>
                </header>
                <div className="uptime-clock">
                  <span>{String(Math.floor(uptime / 3600)).padStart(2, "0")}</span>
                  <i>:</i>
                  <span>{String(Math.floor((uptime % 3600) / 60)).padStart(2, "0")}</span>
                  <i>:</i>
                  <span>{String(uptime % 60).padStart(2, "0")}</span>
                </div>
                <div className="uptime-labels">
                  <span>HOURS</span>
                  <span>MINUTES</span>
                  <span>SECONDS</span>
                </div>
                <p>{status?.systemOn ? "System operating normally" : "Device state unavailable"}</p>
                <StatusDot online={!!status?.systemOn} label={status?.systemOn ? "SYSTEM ACTIVE" : "SYSTEM OFFLINE"} />
              </div>
            )}
            {page === 2 && (
              <div className="device-page device-qr">
                <header>
                  <span>
                    <Icon name="bluetooth" size={16} /> BLUETOOTH
                  </span>
                  <b>AIRWATCH DEVICE</b>
                </header>
                <div className="device-qr-body">
                  <div className="device-qr-box">
                    <Icon name="bluetooth" size={52} />
                  </div>
                  <div>
                    <span>OPEN THE APK</span>
                    <b>SCAN &amp; CONNECT</b>
                    <p>{status ? "Live status received" : "Waiting for phone connection"}</p>
                    <small>BLE status and controls</small>
                  </div>
                </div>
              </div>
            )}
            {page === 3 && (
              <div className="device-page device-time">
                <header><Logo compact /><b>TIME &amp; DATE</b></header>
                <div className="device-time-face">
                  <span>PHILIPPINE TIME</span>
                  <strong>{deviceTime}</strong>
                  <b>{deviceDate}</b>
                  <small>Asia/Manila · UTC+8</small>
                </div>
              </div>
            )}
            <button className="screen-arrow left" onClick={() => setPage((page + 3) % 4)}>
              ‹
            </button>
            <button className="screen-arrow right" onClick={() => setPage((page + 1) % 4)}>
              ›
            </button>
            <div className="screen-dots">
              {[0, 1, 2, 3].map((x) => (
                <i key={x} className={page === x ? "active" : ""} />
              ))}
            </div>
          </div>
        </div>
        <div className="device-copy">
          <span className="eyebrow">Page {page + 1} of 4</span>
          <h2>{["Live air quality", "Device uptime", "Bluetooth connection", "Time & date"][page]}</h2>
          <p>Use the on-screen arrows to preview the swipe-left and swipe-right interaction.</p>
          <div className="dimension-chip">240 px x 320 px · portrait</div>
        </div>
      </div>
    </div>
  );
}

function ApiPage() {
  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Live data"
        title="Monitoring & API readiness"
        description="Live SCD41 measurements and sample history received from the ESP32."
      />
      <MonitorChart />
      <section className="panel api-panel">
        <div>
          <span className="eyebrow">Firmware contract</span>
          <h2>Bluetooth Low Energy</h2>
            <p>The APK reads live status notifications and sends control commands over the AirWatch BLE service.</p>
        </div>
        <div className="endpoint-list">
          <code>
            <b>Service</b> 4fafc201-1fb5-459e-8fcc-c5c9c331914b
            <span>Advertised as AirWatch-XXXX over Bluetooth Low Energy</span>
          </code>
          <code><b>Notify</b> beb5483e-36e1-4688-b7f5-ea07361b26a8 <span>JSON sensor readings and device status</span></code>
          <code><b>Write</b> e6d2c0aa-0a6f-4f42-9f6d-4a3b7b4a1002 <span>Fan, mute, and display-theme controls</span></code>
        </div>
        <div className="api-note">
          <Icon name="bluetooth" />
          <p>
            <b>Local Bluetooth connection</b>
            <span>
              Wi-Fi, HTTP, and cloud connectivity are not used by the firmware. Connect only to your AirWatch device.
            </span>
          </p>
        </div>
      </section>
    </div>
  );
}

export default function App() {
  const { status, lastSuccess, accessKey, setAccessKey, refresh, bluetoothConnected, cloudSyncError } = useAirWatch();
  const cloudAccount = useCloudAccount();
  const [active, setActive] = useState(Capacitor.isNativePlatform() ? "Overview" : "Home");
  const [co2Threshold, setCo2Threshold] = useState(() => {
    const stored = Number(window.localStorage.getItem(CO2_THRESHOLD_STORAGE_KEY));
    return Number.isInteger(stored) && stored >= CO2_THRESHOLD_MIN_PPM && stored <= CO2_THRESHOLD_MAX_PPM
      ? stored
      : DEFAULT_CO2_THRESHOLD_PPM;
  });
  const [alertsEnabled, setAlertsEnabled] = useState(
    () => window.localStorage.getItem(CO2_ALERTS_STORAGE_KEY) !== "false",
  );
  const [dark, setDark] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showStartupGuide, setShowStartupGuide] = useState(
    () => Capacitor.isNativePlatform() && window.localStorage.getItem("airwatch-startup-guide-v1") !== "done",
  );
  const [showcase, setShowcase] = useState<"web" | "mobile" | "device">("web");
  const [toast, setToast] = useState("");
  const [themePending, setThemePending] = useState(false);
  const now = useMemo(
    () =>
      new Intl.DateTimeFormat("en", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date()),
    [],
  );
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    if (status?.displayTheme) setDark(status.displayTheme === "dark");
  }, [status?.displayTheme]);
  useEffect(() => {
    if (status?.alarmThreshold !== undefined) {
      setCo2Threshold(status.alarmThreshold);
      window.localStorage.setItem(CO2_THRESHOLD_STORAGE_KEY, String(status.alarmThreshold));
    }
  }, [status?.alarmThreshold]);
  const updateCo2Threshold = (threshold: number) => {
    setCo2Threshold(threshold);
    window.localStorage.setItem(CO2_THRESHOLD_STORAGE_KEY, String(threshold));
  };
  const updateAlertsEnabled = (enabled: boolean) => {
    setAlertsEnabled(enabled);
    window.localStorage.setItem(CO2_ALERTS_STORAGE_KEY, String(enabled));
  };
  const notify = (text: string) => {
    setToast(text);
    setTimeout(() => setToast(""), 2400);
  };
  const toggleTheme = async () => {
    const nextTheme = dark ? "light" : "dark";
    setDark(nextTheme === "dark");
    let key = accessKey.trim();
    if (!Capacitor.isNativePlatform() && !key) {
      key = window.prompt("Enter the AirWatch control key shown on the TFT Network page")?.trim() ?? "";
      if (!key) {
        notify(`Website changed to ${nextTheme}; enter the device key to sync the TFT`);
        return;
      }
      setAccessKey(key);
    }
    setThemePending(true);
    try {
      if (Capacitor.isNativePlatform()) await bluetooth.setControl({ displayTheme: nextTheme });
      else await setDisplayTheme(nextTheme, key);
      await refresh();
      notify(`Website and TFT switched to ${nextTheme} mode`);
    } catch (error) {
      if (!Capacitor.isNativePlatform() && error instanceof Error && error.message.toLowerCase().includes("unauthorized")) setAccessKey("");
      notify(`Website changed to ${nextTheme}, but TFT sync failed: ${error instanceof Error ? error.message : "device unavailable"}`);
    } finally {
      setThemePending(false);
    }
  };
  if (!Capacitor.isNativePlatform() && showcase === "mobile") return <MobileApp onExit={() => setShowcase("web")} />;
  if (!Capacitor.isNativePlatform() && showcase === "device") return <DeviceUI onExit={() => setShowcase("web")} />;
  if (!Capacitor.isNativePlatform() && active === "Cloud Account") {
    return (
      <CloudAccountScreen
        onBack={() => setActive("Overview")}
        onAuthenticated={() => setActive("Overview")}
      />
    );
  }
  const go = (name: string) => {
    setActive(name);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <div className="app-shell">
      {showStartupGuide && (
        <StartupGuide
          onClose={() => {
            window.localStorage.setItem("airwatch-startup-guide-v1", "done");
            setShowStartupGuide(false);
          }}
          onOpenPage={(page) => {
            setActive(page);
            setMenuOpen(false);
            setShowStartupGuide(false);
          }}
        />
      )}
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="sidebar-top">
          <Logo />
          <button className="mobile-close" onClick={() => setMenuOpen(false)}>
            <Icon name="x" />
          </button>
        </div>
        <nav className="main-nav">
          {!Capacitor.isNativePlatform() && (
            <>
              <span className="nav-label">Site</span>
              <button onClick={() => go("Home")} className={active === "Home" ? "active" : ""}>
                <Icon name="air" />
                <span>Home</span>
              </button>
            </>
          )}
          <span className="nav-label">Monitoring</span>
          {navItems.slice(0, 3).map(([name, icon]) => (
            <button key={name} onClick={() => go(name)} className={active === name ? "active" : ""}>
              <Icon name={icon} />
              <span>{name === "Overview" ? "Dashboard" : name}</span>
              {name === "Overview" && <i className="nav-live" />}
            </button>
          ))}
          <span className="nav-label">Management</span>
          {navItems.slice(3).map(([name, icon]) => (
            <button key={name} onClick={() => go(name)} className={active === name ? "active" : ""}>
              <Icon name={icon} />
              <span>{name}</span>
            </button>
          ))}
          {!Capacitor.isNativePlatform() && (
            <button onClick={() => go("Deployment Guide")} className={active === "Deployment Guide" ? "active" : ""}>
              <Icon name="shield" />
              <span>Deployment Guide</span>
            </button>
          )}
        </nav>
        {!Capacitor.isNativePlatform() && (
          <div className="experience-switch">
            <span className="nav-label">Interface previews</span>
            <button onClick={() => setShowcase("mobile")}>
              <Icon name="phone" />
              <span>Mobile app</span>
              <Icon name="chevron" size={15} />
            </button>
            <button onClick={() => setShowcase("device")}>
              <Icon name="cpu" />
              <span>Device screen</span>
              <Icon name="chevron" size={15} />
            </button>
          </div>
        )}
        {!Capacitor.isNativePlatform() && (
          <a className="apk-download-link" href="/downloads/airwatch.apk" download>
            <Icon name="download" size={17} />
            <span>Download Android APK</span>
          </a>
        )}
        <div className="sidebar-device">
          <div>
            <span className="device-avatar">
              <Icon name="cpu" />
            </span>
            <p>
              <b>AirWatch Device</b>
              <small>
                <i /> {Capacitor.isNativePlatform()
                  ? bluetoothConnected ? "Bluetooth connected" : "Disconnected"
                  : status ? "Cloud data available" : airwatchCloudConfigured ? "Waiting for cloud data" : "Cloud not configured"}
              </small>
            </p>
            <button>•••</button>
          </div>
          <span>ESP32-S3 · {Capacitor.isNativePlatform()
            ? bluetoothConnected ? "BLE link active" : "Bluetooth unavailable"
            : status ? "Cloud readings loaded" : airwatchCloudConfigured ? "No cloud readings yet" : "Cloud sync not configured"}</span>
          {!Capacitor.isNativePlatform() && cloudAccount.configured && (
            <button
              className="sidebar-account-button"
              onClick={() => {
                if (cloudAccount.user) void cloudAccount.signOut();
                else go("Cloud Account");
              }}
            >
              {cloudAccount.user ? "Sign out" : "AirWatch account"}
            </button>
          )}
        </div>
      </aside>
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-button" onClick={() => setMenuOpen(true)}>
              <Icon name="menu" />
            </button>
            <div>
              <span className="breadcrumb">AirWatch /</span>
              <b>{active === "Overview" ? "Dashboard" : active}</b>
            </div>
          </div>
          <div className="topbar-right">
            {active === "Home" ? (
              <a className="topbar-home-download" href="/downloads/airwatch.apk" download>
                <Icon name="download" size={16} />
                Get the APK
              </a>
            ) : (
              <>
                <div className="top-time">
                  <Icon name="clock" size={17} />
                  <span>{now}</span>
                </div>
                <div className="last-sync"><i />{status ? <>{Capacitor.isNativePlatform() ? "Last response" : "Cloud checked"} <b>{lastSuccess ? new Date(lastSuccess).toLocaleTimeString() : "just now"}</b></> : <b>{Capacitor.isNativePlatform() ? "Device offline" : airwatchCloudConfigured ? "Waiting for cloud data" : "Cloud not configured"}</b>}</div>
                <button className="icon-button" onClick={() => notify("No new alerts")}>
                  <Icon name="bell" />
                  <i />
                </button>
                <button className="theme-button" onClick={() => void toggleTheme()} disabled={themePending}>
                  <Icon name={dark ? "sun" : "moon"} />
                  <span>{dark ? "Light" : "Dark"} mode</span>
                </button>
              </>
            )}
          </div>
        </header>
        <main className="content">
          {active === "Home" && !Capacitor.isNativePlatform() && (
            <LandingPage onOpenDashboard={() => go("Overview")} />
          )}
          {active !== "Home" && active !== "Deployment Guide" && !Capacitor.isNativePlatform() && !airwatchCloudConfigured && (
            <div className="cloud-setup-notice" role="status">
              Public cloud readings are not configured yet. Set up the Render API and enable cloud sync in the build environment.
            </div>
          )}
          {active !== "Home" && active !== "Deployment Guide" && cloudSyncError && <div className="cloud-sync-error" role="alert">Cloud sync failed: {cloudSyncError}</div>}
          {active === "Deployment Guide" && <DeploymentGuidePage onOpenHome={() => go("Home")} />}
          {active === "Overview" && <Overview
            onConnectionClick={() => go("Bluetooth Connection")}
            co2Threshold={co2Threshold}
            alertsEnabled={alertsEnabled}
          />}
          {active === "Live Monitoring" && <ApiPage />}
          {active === "Historical Data" && <HistoryPage />}
          {active === "Device Controls" && <ControlsPage toast={notify} />}
          {active === "Bluetooth Connection" && <BluetoothPage />}
          {active === "Website QR" && <WebsiteQrPage />}
          {active === "Media" && <MediaPage />}
          {active === "Settings" && <SettingsPage
            co2Threshold={co2Threshold}
            alertsEnabled={alertsEnabled}
            onAlertsEnabledChange={updateAlertsEnabled}
            onThresholdSaved={updateCo2Threshold}
          />}
          {active === "About AirWatch" && <AboutPage />}
        </main>
        <footer className="site-footer">
          <span>AirWatch · Wireless Air Tracking & CO₂ Handling</span>
          <span>{active === "Home" ? "BLE-connected monitoring · Public cloud history optional" : "Live data when connected"}</span>
        </footer>
      </div>
      {toast && (
        <div className="toast">
          <span>
            <Icon
              name={
                toast.includes("Sending") || toast.includes("Reconnecting") ? "refresh" : "check"
              }
              size={17}
            />
          </span>
          {toast}
        </div>
      )}
    </div>
  );
}
