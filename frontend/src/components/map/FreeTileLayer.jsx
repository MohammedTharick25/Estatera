import { useRef, useState } from "react";
import { TileLayer } from "react-leaflet";
import { TILE_PROVIDERS } from "./mapConfig";

/** OpenStreetMap tiles (no API key). After a burst of failed tiles it switches to the next free provider. */
export default function FreeTileLayer() {
  const [index, setIndex] = useState(0);
  const failures = useRef(0);
  const provider = TILE_PROVIDERS[index];

  return (
    <TileLayer
      key={provider.id}
      url={provider.url}
      attribution={provider.attribution}
      subdomains={provider.subdomains}
      maxZoom={provider.maxZoom}
      eventHandlers={{
        tileload: () => { failures.current = 0; },
        tileerror: () => {
          failures.current += 1;
          if (failures.current >= 6 && index < TILE_PROVIDERS.length - 1) {
            failures.current = 0;
            setIndex(index + 1);
          }
        },
      }}
    />
  );
}
