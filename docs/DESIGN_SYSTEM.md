# Estatera Design System

Why it looked inconsistent before: three colour systems at once (CSS tokens, ~1,000 raw Tailwind `slate/stone/emerald/blue/amber` classes, 30+ hard-coded hex values), three typefaces (Manrope body, Inter declared, Georgia display) and an **unlayered inline `<style>` in `index.html` that overrode the whole stylesheet** (`#f8fafc` background, Manrope). Motion was one-off and untokenised.

## Architecture — change the look by editing one file
```
src/styles/
  palettes.css    LAYER 1  raw 11-step ramps per palette (brand / accent / neutral / info) + font, radius, shadow
  semantic.css    LAYER 2  roles: canvas, surface, ink, line, action… ; light + .dark
  theme.css       LAYER 3  Tailwind v4 bridge (@theme inline) + easing + keyframes
  components.css           base styles, .luxury-button, .btn-soft, .card-lift, .skeleton, .glass, .stagger…
src/lib/theme.js           applyPalette / applyMode (cross-fades the change, syncs <meta theme-color>)
src/components/PaletteSwitcher.jsx   runtime picker (desktop popover + mobile drawer)
src/components/motion/Reveal.jsx     Reveal · Stagger · StaggerItem · WordReveal
```
**Legacy classes follow the palette automatically:** `emerald→brand`, `amber→accent`, `stone/slate/gray/zinc→neutral`, `blue→info`. `red`/`green` stay true status colours. New code should use `bg-brand-600`, `text-accent-700`, `bg-canvas`, `bg-surface`, `border-line`, `bg-night`, `.luxury-button`.

## Palettes (`<html data-palette="…">`, default `mercury`)
| id | Character | Primary action | Display type |
|---|---|---|---|
| `mercury` | Midnight Indigo — from your `DESIGN.md` (ink-violet night, one indigo action, translucent pills, light weights) | indigo `#5266eb` | Inter 480 |
| `emerald` | Emerald & Gold — your **original** brand, preserved | forest `#0d2c24` | Fraunces serif |
| `ocean`   | Ocean & Coral — coastal teal, fits Kalpakkam/ECR | teal `#185d65` | Inter 560 |

Add one: copy a block in `palettes.css`, rename the selector, add it to `PALETTES` in `lib/theme.js` and the inline script in `index.html`.

## Motion
Tokens: `--ease-out-expo`, `--ease-spring`, `--ease-smooth`. Utilities: `animate-fade-up | fade-in | scale-in | float | kenburns | shimmer | marquee`.
Applied: word-by-word hero headline, floating search card, Ken-Burns hero image, trust-bar marquee, scroll reveals + staggered card grids, shared-layout active nav pill, scroll-aware glass navbar, spring mobile drawer, page cross-fade between routes, card lift + image zoom, sheen on primary buttons, animated link underlines, shimmer skeletons, 450 ms palette/dark cross-fade.
All of it honours `prefers-reduced-motion` (content stays, travel is dropped).

## Accessibility
Focus ring uses the `info` token in both modes; selection, scrollbars and toasts are themed; contrast of the default pair (white on `#5266eb`) is 4.7:1 (AA).

## Preview
Open `docs/design-preview.html` — a self-contained page compiled from the real stylesheet, with palette and dark-mode switches.

## Not changed
Page layouts of Listings, PropertyDetails, Profile, Admin, Login, Signup and Contact were **not rewritten**; they inherit the new colours, fonts, focus and motion tokens through the remapped scales. Charts in the admin dashboard still use fixed hexes (`#3b82f6`, etc.) and Leaflet map tiles are unthemed — see "Next steps".

## Maps (all free, no API keys)
| Where | Before | Now |
|---|---|---|
| Browse Properties map, Admin location picker | CARTO `rastertiles/voyager` tiles (now demands a key / shows a watermark) | OpenStreetMap tiles via `components/map/FreeTileLayer.jsx`; auto-fails-over to OSM-HOT, then Esri Street after 6 failed tiles |
| Admin "sync location" + pin → address | LocationIQ (`VITE_LOCATIONIQ_ACCESS_TOKEN`) | OpenStreetMap Nominatim via `services/geocode.service.js` (throttled to 1 req/s, cached, 10 s timeout) |
| Listings "search near…" geocoding | Nominatim, **un-encoded query** | same shared service (encoded + cached) |
| Contact page | Google embed (unofficial `output=embed`) | unchanged — it works; swap to `FreeTileLayer` if you want it consistent |

Also: themed palette-coloured pin (`map/mapIcon.js`), dark-mode tinted tiles, themed popups/controls, and the browse map now **fits to the visible listings** and skips listings with no coordinates (they were being pinned at 0,0).
`VITE_LOCATIONIQ_ACCESS_TOKEN` is no longer used and was removed from `.env`/`.env.example`; you can delete it from Vercel/Render too and revoke the token.

**Usage-policy note:** public OSM tiles and Nominatim are free but meant for light use (attribution is shown on the map). If traffic grows, point `TILE_PROVIDERS[0]` at a self-hosted or commercial tile service, or MapTiler/Stadia's free tier — it is a one-line change in `components/map/mapConfig.js`.
