// Free geocoding via OpenStreetMap Nominatim (no API key).
// Usage policy: <= 1 request/second, no autocomplete-style spamming, cache results.
// We therefore queue + throttle every call and cache by query. Fine for admin use and the listings search.
const BASE = "https://nominatim.openstreetmap.org";
const MIN_GAP_MS = 1100;
const TIMEOUT_MS = 10000;

const cache = new Map();
let lastCallAt = 0;
let queue = Promise.resolve();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const throttled = (task) => {
  const run = queue.then(async () => {
    const wait = Math.max(0, lastCallAt + MIN_GAP_MS - Date.now());
    if (wait) await sleep(wait);
    lastCallAt = Date.now();
    return task();
  });
  queue = run.catch(() => {});
  return run;
};

async function request(path, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const query = new URLSearchParams({ format: "jsonv2", "accept-language": "en", ...params });
    const response = await fetch(`${BASE}${path}?${query}`, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Geocoder responded ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** @returns {Promise<{lat:number,lng:number,label:string}|null>} */
export async function searchAddress(text) {
  const q = String(text || "").trim();
  if (q.length < 3) return null;
  const key = `s:${q.toLowerCase()}`;
  if (cache.has(key)) return cache.get(key);
  const results = await throttled(() => request("/search", { q, limit: "1" }));
  const hit = results?.[0] ? { lat: parseFloat(results[0].lat), lng: parseFloat(results[0].lon), label: results[0].display_name } : null;
  if (hit) cache.set(key, hit);
  return hit;
}

/** @returns {Promise<string|null>} a human-readable address for a coordinate */
export async function reverseGeocode(lat, lng) {
  const la = Number(lat);
  const ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null;
  const key = `r:${la.toFixed(5)},${ln.toFixed(5)}`;
  if (cache.has(key)) return cache.get(key);
  const result = await throttled(() => request("/reverse", { lat: String(la), lon: String(ln), zoom: "18" }));
  const label = result?.display_name || null;
  if (label) cache.set(key, label);
  return label;
}
