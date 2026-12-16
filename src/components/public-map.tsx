"use client";
import Link from "next/link";
import { useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { categoryLabels, statusLabels, type PublicTicket } from "@/lib/display";

export default function PublicMap({ tickets }: { tickets: PublicTicket[] }) {
  const [tileError, setTileError] = useState(false);
  const center: [number, number] = tickets.length ? [tickets[0].latitude, tickets[0].longitude] : [20, 78];
  return <div>
    <div className="h-80 overflow-hidden rounded-2xl border border-stone-300 sm:h-96">
      <MapContainer center={center} zoom={tickets.length ? 13 : 4} className="h-full w-full">
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          eventHandlers={{ tileerror: () => setTileError(true) }} />
        {tickets.map((ticket) => <CircleMarker key={ticket.id} center={[ticket.latitude, ticket.longitude]} radius={10}
          pathOptions={{ color: ticket.possibleCritical ? "#b91c1c" : ticket.status === "resolved" ? "#047857" : "#1d4ed8", fillOpacity: 0.8 }}>
          <Popup><strong>{categoryLabels[ticket.category] ?? "Civic issue"}</strong><br />{statusLabels[ticket.status] ?? ticket.status}
            <br /><Link href={`/tickets/${ticket.id}`}>View ticket</Link></Popup>
        </CircleMarker>)}
      </MapContainer>
    </div>
    {tileError && <p role="status" className="mt-2 text-sm text-amber-900">Map tiles could not load. The accessible ticket list below remains available.</p>}
  </div>;
}
