import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useNavigate } from "react-router-dom";
import { t } from "@lingui/macro";
import FreeTileLayer from "./map/FreeTileLayer";
import { pinIcon } from "./map/mapIcon";
import { DEFAULT_CENTER, isValidCoordinate } from "./map/mapConfig";

// Zooms to fit every listed property instead of a fixed Chennai view.
function FitToProperties({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) { map.setView(points[0], 14); return; }
    map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 14 });
  }, [points, map]);
  return null;
}

export default function MapSearch({ properties = [] }) {
  const navigate = useNavigate();
  // Listings without real coordinates used to be pinned at 0,0 (the Atlantic). Skip them.
  const located = useMemo(() => properties.filter((p) => isValidCoordinate(p.latitude, p.longitude)), [properties]);
  const points = useMemo(() => located.map((p) => [Number(p.latitude), Number(p.longitude)]), [located]);

  return (
    <div className="leaflet-safe-layer h-[min(500px,62dvh)] w-full overflow-hidden rounded-3xl border-4 border-surface shadow-soft sm:h-[500px]">
      <MapContainer center={DEFAULT_CENTER} zoom={11} scrollWheelZoom={false} className="h-full w-full">
        <FreeTileLayer />
        <FitToProperties points={points} />
        {located.map((item) => (
          <Marker key={item._id} position={[Number(item.latitude), Number(item.longitude)]} icon={pinIcon}>
            <Popup className="custom-popup">
              <div className="w-48 p-1">
                {item.images?.[0] && <img src={item.images[0]} className="mb-2 h-24 w-full rounded-lg object-cover" alt={item.title} />}
                <h4 className="line-clamp-1 text-sm font-bold">{item.title}</h4>
                <p className="text-sm font-black text-brand-600 dark:text-brand-300">₹{Number(item.price || 0).toLocaleString("en-IN")}</p>
                <button onClick={() => navigate(`/property/${item._id}`)} className="luxury-button mt-2 w-full rounded-md py-1.5 text-xs font-bold">{t`View All`}</button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
