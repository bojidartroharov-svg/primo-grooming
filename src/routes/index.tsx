import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { LayoutDashboard, MapPin, Navigation, Scissors } from "lucide-react";
import { distanceMeters, fetchTenants, formatDistance } from "@/lib/supabase";

const ShopMap = lazy(() => import("@/components/ShopMap"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Намери бръснарница близо до теб" },
      { name: "description", content: "Карта на бръснарниците наоколо — виж най-близката и запиши час онлайн." },
      { property: "og:title", content: "Намери бръснарница близо до теб" },
      { property: "og:description", content: "Виж най-близката бръснарница и запиши час онлайн." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function Home() {
  const { data: tenants, error } = useQuery({ queryKey: ["tenants"], queryFn: fetchTenants });
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<[number, number] | null>(null);
  const [geo, setGeo] = useState<"pending" | "ok" | "denied">("pending");
  const [selected, setSelected] = useState<string>();

  useEffect(() => {
    setMounted(true);
    if (!navigator.geolocation) return setGeo("denied");
    navigator.geolocation.getCurrentPosition(
      (p) => { setUser([p.coords.latitude, p.coords.longitude]); setGeo("ok"); },
      () => setGeo("denied"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  const shops = useMemo(
    () =>
      (tenants ?? [])
        .filter((t) => t.latitude != null && t.longitude != null)
        .map((t) => ({ ...t, latitude: Number(t.latitude), longitude: Number(t.longitude),
          distance: user ? distanceMeters(user, [Number(t.latitude), Number(t.longitude)]) : null }))
        .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0)),
    [tenants, user],
  );
  const nearestId = user ? shops[0]?.id : undefined;
  const current = shops.find((s) => s.id === selected) ?? shops[0];
  const onSelect = useCallback((id: string) => setSelected(id), []);

  return (
    <div className="min-h-dvh pb-8">
      <header className="z-20 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <div className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Scissors className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Бръснарници</p>
            <p className="flex items-center gap-1 truncate font-display text-base font-bold">
              <Navigation className="size-4 text-primary" />
              {geo === "ok" ? "Около теб" : current?.city ?? "София"}
            </p>
          </div>
          <Link to="/admin" className="fab" aria-label="Админ табло"><LayoutDashboard className="size-5" /></Link>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-4 px-4 pt-4">
        <div className="relative z-0 h-[450px] w-full overflow-hidden rounded-xl border border-border bg-card">
        {mounted && (
          <Suspense fallback={null}>
            <ShopMap shops={shops} selectedId={current?.id} user={user} onSelect={onSelect} />
          </Suspense>
        )}
        </div>
        <div>
          <div className="rounded-3xl border border-border bg-card/95 p-5 shadow-2xl backdrop-blur-xl">
            {error && <p className="text-destructive">{(error as Error).message}</p>}
            {!error && tenants && shops.length === 0 && (
              <p className="text-sm text-muted-foreground">Няма бръснарници с координати. Добавете latitude и longitude в таблицата tenants.</p>
            )}
            {current && (
              <>
                {current.id === nearestId && <p className="eyebrow !text-primary">Най-близо до теб</p>}
                <h2 className="mt-1 font-display text-xl font-bold">{current.name}</h2>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0" />{current.address ?? current.city}
                </p>
                {current.distance != null && <p className="mt-2 font-semibold text-primary">{formatDistance(current.distance)}</p>}
                {geo === "denied" && <p className="mt-2 text-xs text-muted-foreground">Разреши достъп до местоположението, за да видиш разстоянието.</p>}
                <Link to="/book/$slug" params={{ slug: current.slug }} className="btn-primary mt-4 w-full">Запиши час</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
