export const DB_NAME = "nutrition-tracker";
export const DB_VERSION = 1;
export const STORES = ["foods", "entries", "weights", "meta"];

export function numberOrNull(value) {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function estimateEnergy({ protein, fat, carbs }) {
  // A missing macro is unknown, not zero. Do not produce a misleading
  // energy estimate unless all three macro values are available.
  const values = [protein, fat, carbs];
  if (values.some(v => v === null || v === undefined || !Number.isFinite(v))) return null;
  return 4 * protein + 9 * fat + 4 * carbs;
}

export function checkEnergy(food, toleranceKcal = 10) {
  const estimate = estimateEnergy(food);
  if (estimate === null || food.energy === null || food.energy === undefined) {
    return { status: "insufficient-data", estimate, difference: null };
  }
  const difference = food.energy - estimate;
  return {
    status: Math.abs(difference) <= toleranceKcal ? "consistent" : "review",
    estimate,
    difference
  };
}

export function scaleNutrients(food, amountGrams) {
  const factor = amountGrams / 100;
  return {
    protein: food.protein == null ? null : food.protein * factor,
    fat: food.fat == null ? null : food.fat * factor,
    carbs: food.carbs == null ? null : food.carbs * factor,
    energy: food.energy == null ? null : food.energy * factor
  };
}

export function sumKnown(items, key) {
  const known = items.map(item => item[key]).filter(v => v !== null && v !== undefined && Number.isFinite(v));
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

export function dateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: "id" });
          if (name === "entries" || name === "weights") store.createIndex("date", "date", { unique: false });
          if (name === "foods") store.createIndex("name", "name", { unique: false });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function storeRequest(db, storeName, mode, action, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = action === "all" ? store.getAll() : action === "delete" ? store.delete(value) : action === "clear" ? store.clear() : store.put(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
  });
}

export async function readAll(db) {
  const result = {};
  for (const name of STORES) result[name] = await storeRequest(db, name, "readonly", "all");
  return result;
}

export async function checksum(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}

export async function makeBackup(db) {
  const data = await readAll(db);
  const payload = { format: "nutrition-tracker-backup", schemaVersion: DB_VERSION, exportedAt: new Date().toISOString(), data };
  const canonical = JSON.stringify(payload);
  return JSON.stringify({ payload, sha256: await checksum(canonical) }, null, 2);
}

export async function restoreBackup(db, raw) {
  const wrapper = JSON.parse(raw);
  if (!wrapper?.payload || typeof wrapper.sha256 !== "string") throw new Error("Invalid backup structure");
  if (await checksum(JSON.stringify(wrapper.payload)) !== wrapper.sha256) throw new Error("Backup checksum mismatch");
  const { payload } = wrapper;
  if (payload.format !== "nutrition-tracker-backup" || payload.schemaVersion !== DB_VERSION) throw new Error("Unsupported backup version");
  for (const name of STORES) {
    if (!Array.isArray(payload.data?.[name])) throw new Error("Backup is missing data: " + name);
  }
  const tx = db.transaction(STORES, "readwrite");
  for (const name of STORES) {
    const store = tx.objectStore(name);
    store.clear();
    for (const item of payload.data[name]) store.put(item);
  }
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Restore aborted"));
  });
}
