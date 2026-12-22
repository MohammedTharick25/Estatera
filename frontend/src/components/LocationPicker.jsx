import { MapContainer, Marker, useMap, useMapEvents } from "react-leaflet";
import { useEffect } from "react";
import "leaflet/dist/leaflet.css";
import FreeTileLayer from "./map/FreeTileLayer";
import { pinIcon } from "./map/mapIcon";

// Moves the map when the admin searches an address.
function RecenterMap({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (lat && lng) map.setView([lat, lng], 16);
  }, [lat, lng, map]);
  return null;
}

function ClickHandler({ onSelect }) {
  useMapEvents({ click: (e) => onSelect(e.latlng.lat, e.latlng.lng) });
  return null;
}

export default function LocationPicker({ selectedLocation, onLocationSelect }) {
  if (!selectedLocation || selectedLocation.lat === undefined || selectedLocation.lng === undefined) {
    return <div className="skeleton flex h-64 items-center justify-center rounded-2xl text-neutral-400">Waiting for valid coordinates...</div>;
  }
  return (
    <div className="leaflet-safe-layer h-60 w-full overflow-hidden rounded-2xl border-2 border-line sm:h-72">
      <MapContainer center={[selectedLocation.lat, selectedLocation.lng]} zoom={13} className="h-full w-full">
        <FreeTileLayer />
        <RecenterMap lat={selectedLocation.lat} lng={selectedLocation.lng} />
        <ClickHandler onSelect={onLocationSelect} />
        <Marker position={[selectedLocation.lat, selectedLocation.lng]} icon={pinIcon} />
      </MapContainer>
    </div>
  );
}
