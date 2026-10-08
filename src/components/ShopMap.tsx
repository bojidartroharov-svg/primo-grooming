import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Tenant } from "@/lib/supabase";

type Props = {
  shops: Tenant[];
  selectedId?: string | undefined;
  user?: [number, number] | null | undefined;
  onSelect: (id: string) => void;
};

const pin = (active: boolean) =>
  L.divIcon({
    className: "",
    html: `<div class="map-pin" data-active="${active}"><span>✂</span></div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
  });

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function popupHtml(s: Tenant) {
  const r = s.rating != null ? Number(s.rating) : null;
  const stars = r != null ? "★".repeat(Math.round(r)) + "☆".repeat(5 - Math.round(r)) : "";
  const url = s.google_reviews_url && /^https?:\/\//.test(s.google_reviews_url) ? s.google_reviews_url : null;
  return `<div class="map-popup"><strong>${esc(s.name)}</strong>${
    r != null ? `<div class="map-popup-rating">${stars} ${r.toFixed(1)}</div>` : ""
  }${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Google Отзиви ↗</a>` : ""}</div>`;
}

export default function ShopMap({ shops, selectedId, user, onSelect }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([42.6977, 23.3219], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    shops.forEach((s) => {
      L.marker([s.latitude!, s.longitude!], { icon: pin(s.id === selectedId) })
        .bindPopup(popupHtml(s))
        .on("click", () => onSelect(s.id))
        .addTo(g);
    });
    if (user) L.circleMarker(user, { radius: 8, color: "#fff", weight: 3, fillColor: "#3b82f6", fillOpacity: 1 }).addTo(g);
    const sel = shops.find((s) => s.id === selectedId);
    if (sel && user) m.fitBounds(L.latLngBounds([user, [sel.latitude!, sel.longitude!]]), { padding: [60, 60], maxZoom: 16 });
    else if (sel) m.setView([sel.latitude!, sel.longitude!], 15);
  }, [shops, selectedId, user, onSelect]);

  return <div ref={el} className="h-full w-full" />;
}
