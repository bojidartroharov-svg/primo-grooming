import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Tenant } from "@/lib/supabase";

type Props = {
  shops: Tenant[];
  selectedId?: string | undefined;
  user?: [number, number] | null | undefined;
  onOpen: (slug: string) => void;
};

const pin = (active: boolean) =>
  L.divIcon({
    className: "",
    html: `<div class="map-pin" data-active="${active}"><span><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="currentColor"/></svg></span></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 44],
  });

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function tooltipHtml(s: Tenant) {
  const n = Number(s.rating ?? 0);
  const r = Number.isFinite(n) && n > 0 ? n.toFixed(1) : null;
  const img = s.image_url?.trim() && /^https:\/\//.test(s.image_url) ? s.image_url : null;
  const ph = `<div class="map-tip-ph"${img ? ' style="display:none"' : ""}>${esc((s.name.replace(/^Primo Демо · /, "")[0] ?? "P").toUpperCase())}</div>`;
  return `<div class="map-tip">${
    img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">` : ""
  }${ph}<div class="map-tip-body"><strong>${esc(s.name)}</strong>${
    r ? `<span class="map-tip-rating">⭐ ${r}</span>` : `<span class="map-tip-new">Нов салон</span>`
  }${s.address ? `<span class="map-tip-addr">${esc(s.address)}</span>` : ""}${
    s.phone ? `<a class="map-tip-phone" href="tel:${esc(s.phone)}">📞 ${esc(s.phone)}</a>` : ""}</div></div>`;
}

export default function ShopMap({ shops, selectedId, user, onOpen }: Props) {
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
        .bindTooltip(tooltipHtml(s), { direction: "top", offset: [0, -40], className: "map-tip-wrap", opacity: 1 })
        .on("click", () => onOpen(s.slug))
        .addTo(g);
    });
    if (user) L.circleMarker(user, { radius: 8, color: "#fff", weight: 3, fillColor: "#38bdf8", fillOpacity: 1 }).addTo(g);
    const sel = shops.find((s) => s.id === selectedId);
    if (sel && user) m.fitBounds(L.latLngBounds([user, [sel.latitude!, sel.longitude!]]), { padding: [60, 60], maxZoom: 16 });
    else if (sel) m.setView([sel.latitude!, sel.longitude!], 15);
    else if (shops.length) {
      // Show every salon (and you) at once.
      const pts: L.LatLngExpression[] = shops.map((s) => [s.latitude!, s.longitude!]);
      if (user) pts.push(user);
      m.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 15 });
    }
  }, [shops, selectedId, user, onOpen]);

  return <div ref={el} className="h-full w-full" />;
}
