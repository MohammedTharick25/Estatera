import L from "leaflet";

// A pin drawn in code and coloured by the active palette (no image files, no default-icon bundler fix needed).
export const pinIcon = L.divIcon({
  className: "estatera-pin",
  html: `<svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M17 1C8.7 1 2 7.6 2 15.8 2 27 17 43 17 43s15-16 15-27.2C32 7.6 25.3 1 17 1z" fill="var(--brand-600)" stroke="#fff" stroke-width="2"/>
    <circle cx="17" cy="16" r="5.5" fill="#fff"/>
  </svg>`,
  iconSize: [34, 44],
  iconAnchor: [17, 42],
  popupAnchor: [0, -38],
});
