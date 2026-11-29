import type { DeviceStatus, HistorySample } from "./airwatchApi";

export interface StoredReading extends HistorySample {
  id: string;
  recordedAt: number;
  deviceId: string;
  sessionId: string | null;
  cloudSynced: boolean;
  quality: string;
  displayTheme: "light" | "dark";
  fanOn: boolean;
  fanMode: "auto" | "on" | "off";
  muted: boolean;
  alarmActive: boolean;
  systemOn: boolean;
  lastReadingUptime: number;
  lastReadingEpoch: number;
}

export interface DeviceSession {
  id: string;
  deviceName: string;
  cloudSynced: boolean;
  openedAt: number;
  closedAt: number | null;
  peakCo2: number | null;
  peakAt: number | null;
}

export interface DevicePowerEvent {
  id: string;
  deviceId: string;
  cloudSynced: boolean;
  at: number;
  systemOn: boolean;
  kind: "observed" | "transition";
}

export interface LocalAirWatchHistory {
  readings: StoredReading[];
  sessions: DeviceSession[];
  powerEvents: DevicePowerEvent[];
}

const databaseName = "airwatch-local-history";
const databaseVersion = 1;
const readingStore = "readings";
const sessionStore = "sessions";
const powerEventStore = "power-events";
const stateStore = "state";
let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Persistent reading history is not available on this device"));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(readingStore)) {
        database.createObjectStore(readingStore, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(sessionStore)) {
        database.createObjectStore(sessionStore, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(powerEventStore)) {
        database.createObjectStore(powerEventStore, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(stateStore)) {
        database.createObjectStore(stateStore, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local reading history"));
    request.onblocked = () => reject(new Error("Local reading history is blocked by another app window"));
  });
  return databasePromise;
}

function transactionError(transaction: IDBTransaction) {
  return transaction.error ?? new Error("Could not update local reading history");
}

export async function loadLocalAirWatchHistory(): Promise<LocalAirWatchHistory> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      [readingStore, sessionStore, powerEventStore],
      "readonly",
    );
    const readingsRequest = transaction.objectStore(readingStore).getAll() as IDBRequest<StoredReading[]>;
    const sessionsRequest = transaction.objectStore(sessionStore).getAll() as IDBRequest<DeviceSession[]>;
    const powerEventsRequest = transaction.objectStore(powerEventStore).getAll() as IDBRequest<DevicePowerEvent[]>;
    let readings: StoredReading[] = [];
    let sessions: DeviceSession[] = [];
    let powerEvents: DevicePowerEvent[] = [];
    readingsRequest.onsuccess = () => { readings = readingsRequest.result; };
    sessionsRequest.onsuccess = () => { sessions = sessionsRequest.result; };
    powerEventsRequest.onsuccess = () => { powerEvents = powerEventsRequest.result; };
    transaction.oncomplete = () => resolve({
      readings: readings.sort((a, b) => a.epoch - b.epoch),
      sessions: sessions.sort((a, b) => a.openedAt - b.openedAt),
      powerEvents: powerEvents.sort((a, b) => a.at - b.at),
    });
    transaction.onerror = () => reject(transactionError(transaction));
    transaction.onabort = () => reject(transactionError(transaction));
  });
}

export async function saveLocalReading(
  deviceId: string,
  sourceUptime: number,
  sample: HistorySample,
  status: DeviceStatus,
): Promise<{ reading: StoredReading | null; session: DeviceSession | null }> {
  const database = await openDatabase();
  const id = JSON.stringify([deviceId, sample.epoch, sourceUptime]);

  return new Promise((resolve, reject) => {
    const transaction = database.transaction([readingStore, sessionStore], "readwrite");
    const readings = transaction.objectStore(readingStore);
    const sessions = transaction.objectStore(sessionStore);
    let savedReading: StoredReading | null = null;
    let updatedSession: DeviceSession | null = null;
    const existingRequest = readings.get(id);
    existingRequest.onsuccess = () => {
      if (existingRequest.result) return;
      const sessionsRequest = sessions.getAll() as IDBRequest<DeviceSession[]>;
      sessionsRequest.onsuccess = () => {
        const current = sessionsRequest.result.find((item) => item.closedAt === null);
        const reading: StoredReading = {
          ...sample,
          id,
          recordedAt: Date.now(),
          deviceId,
          sessionId: current?.id ?? null,
          cloudSynced: false,
          quality: status.quality,
          displayTheme: status.displayTheme,
          fanOn: status.fanOn,
          fanMode: status.fanMode,
          muted: status.muted,
          alarmActive: status.alarmActive,
          systemOn: status.systemOn,
          lastReadingUptime: status.lastReadingUptime,
          lastReadingEpoch: status.lastReadingEpoch,
        };
        readings.add(reading);
        savedReading = reading;
        if (current) {
          updatedSession = current;
          if (current.peakCo2 === null || sample.co2 > current.peakCo2) {
            updatedSession = { ...current, peakCo2: sample.co2, peakAt: sample.epoch, cloudSynced: false };
            sessions.put(updatedSession);
          }
        }
      };
    };
    transaction.oncomplete = () => resolve({ reading: savedReading, session: updatedSession });
    transaction.onerror = () => reject(transactionError(transaction));
    transaction.onabort = () => reject(transactionError(transaction));
  });
}

export async function openBluetoothSession(
  deviceName: string,
  openedAt = Date.now(),
): Promise<DeviceSession> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(sessionStore, "readwrite");
    const sessions = transaction.objectStore(sessionStore);
    let result: DeviceSession | null = null;
    const request = sessions.getAll() as IDBRequest<DeviceSession[]>;
    request.onsuccess = () => {
      result = request.result.find((item) => item.closedAt === null) ?? null;
      if (!result) {
        result = {
          id: globalThis.crypto.randomUUID(),
          deviceName,
          cloudSynced: false,
          openedAt,
          closedAt: null,
          peakCo2: null,
          peakAt: null,
        };
        sessions.add(result);
      }
    };
    transaction.oncomplete = () => {
      if (result) resolve(result);
      else reject(new Error("Could not create a Bluetooth session record"));
    };
    transaction.onerror = () => reject(transactionError(transaction));
    transaction.onabort = () => reject(transactionError(transaction));
  });
}

export async function closeBluetoothSession(closedAt = Date.now()): Promise<DeviceSession | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(sessionStore, "readwrite");
    const sessions = transaction.objectStore(sessionStore);
    let result: DeviceSession | null = null;
    const request = sessions.getAll() as IDBRequest<DeviceSession[]>;
    request.onsuccess = () => {
      const current = request.result
        .filter((item) => item.closedAt === null)
        .sort((a, b) => b.openedAt - a.openedAt)[0];
      if (!current) return;
      result = { ...current, closedAt, cloudSynced: false };
      sessions.put(result);
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transactionError(transaction));
    transaction.onabort = () => reject(transactionError(transaction));
  });
}

export async function recordDevicePowerState(
  systemOn: boolean,
  deviceId: string,
  at = Date.now(),
): Promise<DevicePowerEvent | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([stateStore, powerEventStore], "readwrite");
    const state = transaction.objectStore(stateStore);
    const events = transaction.objectStore(powerEventStore);
    let result: DevicePowerEvent | null = null;
    const request = state.get("systemOn") as IDBRequest<{ key: string; value: boolean } | undefined>;
    request.onsuccess = () => {
      const previous = request.result;
      if (previous && previous.value === systemOn) return;
      result = {
        id: globalThis.crypto.randomUUID(),
        deviceId,
        cloudSynced: false,
        at,
        systemOn,
        kind: previous ? "transition" : "observed",
      };
      state.put({ key: "systemOn", value: systemOn });
      events.add(result);
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transactionError(transaction));
    transaction.onabort = () => reject(transactionError(transaction));
  });
}

export async function getPendingLocalHistory(limit = 100): Promise<LocalAirWatchHistory> {
  const history = await loadLocalAirWatchHistory();
  return {
    readings: history.readings
      .filter((item) => !item.cloudSynced && typeof item.deviceId === "string" && typeof item.quality === "string")
      .slice(0, limit),
    sessions: history.sessions.filter((item) => !item.cloudSynced).slice(0, limit),
    powerEvents: history.powerEvents
      .filter((item) => !item.cloudSynced && typeof item.deviceId === "string")
      .slice(0, limit),
  };
}

export async function markLocalHistorySynced(history: LocalAirWatchHistory): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      [readingStore, sessionStore, powerEventStore],
      "readwrite",
    );
    const markItems = <T extends { id: string; cloudSynced: boolean }>(
      storeName: string,
      items: T[],
    ) => {
      const store = transaction.objectStore(storeName);
      items.forEach((item) => {
        const request = store.get(item.id);
        request.onsuccess = () => {
          if (!request.result) return;
          const unchanged = Object.entries(item).every(
            ([key, value]) => key === "cloudSynced" || request.result[key] === value,
          );
          if (unchanged) store.put({ ...request.result, cloudSynced: true });
        };
      });
    };
    markItems(readingStore, history.readings);
    markItems(sessionStore, history.sessions);
    markItems(powerEventStore, history.powerEvents);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transactionError(transaction));
    transaction.onabort = () => reject(transactionError(transaction));
  });
}
