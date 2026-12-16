"use client";

import { useEffect, useMemo } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { LatLngTuple } from "leaflet";

type MapPickerProps = {
  latitude: number | null;
  longitude: number | null;
  onPick: (latitude: number, longitude: number) => void;
};

function ClickToPick({ onPick }: { onPick: MapPickerProps["onPick"] }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function Recenter({ point }: { point: LatLngTuple | null }) {
  const map = useMap();
  useEffect(() => {
    if (point) map.setView(point, Math.max(map.getZoom(), 15));
  }, [map, point]);
  return null;
}

export default function MapPicker({ latitude, longitude, onPick }: MapPickerProps) {
  const point = useMemo<LatLngTuple | null>(() => latitude !== null && longitude !== null
    ? [latitude, longitude] : null, [latitude, longitude]);
  const center: LatLngTuple = point ?? [20, 78];

  return (
    <div className="h-64 overflow-hidden rounded-xl border border-stone-300">
      <MapContainer center={center} zoom={point ? 15 : 4} className="h-full w-full" scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickToPick onPick={onPick} />
        <Recenter point={point} />
        {point && <CircleMarker center={point} radius={9} pathOptions={{ color: "#047857", fillOpacity: 0.85 }} />}
      </MapContainer>
    </div>
  );
}
