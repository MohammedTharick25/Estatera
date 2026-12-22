// Runtime theme controls. The CSS lives in styles/*.css; this only flips attributes.
export const PALETTES = [
  { id: "mercury", label: "Midnight Indigo", swatch: ["#5266eb", "#171721"] },
  { id: "emerald", label: "Emerald & Gold", swatch: ["#173d32", "#b88a45"] },
  { id: "ocean", label: "Ocean & Coral", swatch: ["#185d65", "#ee6a37"] },
];
export const DEFAULT_PALETTE = "mercury";

const read = (key) => { try { return localStorage.getItem(key); } catch (_) { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch (_) { /* private mode */ } };

export const getStoredPalette = () => {
  const saved = read("palette");
  return PALETTES.some((p) => p.id === saved) ? saved : DEFAULT_PALETTE;
};
export const getInitialDark = () => {
  const saved = read("theme");
  if (saved) return saved === "dark";
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
};

// Briefly enable cross-fade transitions so a palette / mode change glides instead of snapping.
const glide = () => {
  const root = document.documentElement;
  root.classList.add("theme-changing");
  window.setTimeout(() => root.classList.remove("theme-changing"), 450);
};
const syncThemeColor = () => {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const night = getComputedStyle(document.documentElement).getPropertyValue("--night").trim();
  if (night) meta.setAttribute("content", night);
};

export const applyPalette = (id, { animate = true } = {}) => {
  const palette = PALETTES.some((p) => p.id === id) ? id : DEFAULT_PALETTE;
  if (animate) glide();
  document.documentElement.setAttribute("data-palette", palette);
  write("palette", palette);
  requestAnimationFrame(syncThemeColor);
  return palette;
};
export const applyMode = (dark, { animate = true } = {}) => {
  if (animate) glide();
  document.documentElement.classList.toggle("dark", dark);
  write("theme", dark ? "dark" : "light");
  requestAnimationFrame(syncThemeColor);
};
