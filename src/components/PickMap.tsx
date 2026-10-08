import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const icon = L.divIcon({
  className: "",
  html: `<div class="map-pin" data-active="true"><span>✂</span></div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
});

export default function PickMap({
  value,
  onPick,
}: {
  value: [number, number] | null;
  onPick: (p: [number, number]) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current).setView(value ?? [42.6977, 23.3219], value ? 16 : 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map.current);
    map.current.on("click", (e) => pick.current([e.latlng.lat, e.latlng.lng]));
    return () => { map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!value) { marker.current?.remove(); marker.current = null; return; }
    if (marker.current) marker.current.setLatLng(value);
    else marker.current = L.marker(value, { icon }).addTo(m);
  }, [value]);

  return <div ref={el} className="h-full w-full" />;
}
