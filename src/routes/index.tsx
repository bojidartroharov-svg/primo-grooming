import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { LayoutDashboard, MapPin, Navigation, Scissors, Search, Store, Phone } from "lucide-react";
import { distanceMeters, fetchTenants, formatDistance } from "@/lib/supabase";
import { Rating } from "@/components/Rating";

const ShopMap = lazy(() => import("@/components/ShopMap"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Намери бръснарница близо до теб" },
      { name: "description", content: "Карта и търсене на бръснарници — виж оценки, най-близката и запиши час онлайн." },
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
  const [q, setQ] = useState("");

  useEffect(() => {
    setMounted(true);
    if (!navigator.geolocation) return setGeo("denied");
    navigator.geolocation.getCurrentPosition(
      (p) => { setUser([p.coords.latitude, p.coords.longitude]); setGeo("ok"); },
      () => setGeo("denied"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  const all = useMemo(
    () =>
      (tenants ?? [])
        .filter((t) => t.latitude != null && t.longitude != null)
        .map((t) => ({ ...t, latitude: Number(t.latitude), longitude: Number(t.longitude),
          distance: user ? distanceMeters(user, [Number(t.latitude), Number(t.longitude)]) : null }))
        .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0)),
    [tenants, user],
  );
  const shops = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return all;
    return all.filter((s) => s.name.toLowerCase().includes(term) || (s.city ?? "").toLowerCase().includes(term));
  }, [all, q]);

  const nearestId = user ? all[0]?.id : undefined;
  const current = shops.find((s) => s.id === selected) ?? shops[0];
  const others = shops.filter((s) => s.id !== current?.id);
  const navigate = useNavigate();
  const onOpen = useCallback((slug: string) => navigate({ to: "/book/$slug", params: { slug } }), [navigate]);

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
          <Link to="/register-shop" className="hidden rounded-full border border-border px-3 py-2 text-xs font-semibold hover:border-primary sm:inline-flex">Регистрирай салон</Link>
          <Link to="/register-shop" className="grid size-11 place-items-center rounded-full border border-border sm:hidden" aria-label="Регистрирай салон"><Store className="size-5" /></Link>
          <Link to="/admin" className="fab" aria-label="Админ табло"><LayoutDashboard className="size-5" /></Link>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-4 px-4 pt-4">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <input className="field !h-14 !pl-12 text-lg" type="search" placeholder="Търси по име или град…"
            value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} />
        </label>

        <div className="relative z-0 h-[480px] w-full overflow-hidden rounded-xl border border-border bg-card">
          {mounted && (
            <Suspense fallback={null}>
              <ShopMap shops={shops} selectedId={current?.id} user={user} onOpen={onOpen} />
            </Suspense>
          )}
        </div>

        {error && <p className="text-destructive">{(error as Error).message}</p>}
        {!error && tenants && shops.length === 0 && (
          <p className="rounded-2xl bg-card p-5 text-center text-sm text-muted-foreground">
            {q ? `Няма резултати за „${q}“.` : "Няма бръснарници с координати."}
          </p>
        )}

        {current && (
          <div className="rounded-3xl border-2 border-primary/60 bg-card p-5 shadow-2xl">
            {current.id === nearestId && <p className="eyebrow !text-primary">Най-близо до теб</p>}
            <h2 className="mt-1 font-display text-xl font-bold">{current.name}</h2>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" />{current.address ?? current.city}
            </p>
            {current.phone && (
              <a href={`tel:${current.phone}`} className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-primary">
                <Phone className="size-4" />{current.phone}
              </a>
            )}
            {current.distance != null && <p className="mt-2 font-semibold text-primary">{formatDistance(current.distance)}</p>}
            <Rating rating={current.rating} url={current.google_reviews_url} />
            {geo === "denied" && <p className="mt-2 text-xs text-muted-foreground">Разреши достъп до местоположението, за да видиш разстоянието.</p>}
            <Link to="/book/$slug" params={{ slug: current.slug }} className="btn-primary mt-4 w-full">Запиши час</Link>
          </div>
        )}

        {others.map((s) => (
          <div key={s.id} className="rounded-2xl border border-border bg-card p-4">
            <button className="w-full text-left" onClick={() => setSelected(s.id)}>
              <h3 className="font-display font-bold">{s.name}</h3>
              <p className="text-sm text-muted-foreground">
                {s.address ?? s.city}{s.distance != null && ` · ${formatDistance(s.distance)}`}
              </p>
            </button>
            {s.phone && <a href={`tel:${s.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm text-primary"><Phone className="size-3.5" />{s.phone}</a>}
            <Rating rating={s.rating} url={s.google_reviews_url} />
            <Link to="/book/$slug" params={{ slug: s.slug }} className="mt-3 inline-flex text-sm font-semibold text-primary">Запиши час →</Link>
          </div>
        ))}
      </div>
      <footer className="mx-auto mt-10 max-w-xl border-t border-border px-4 pt-6 text-center">
        <p className="text-sm text-muted-foreground">Имаш бръснарница?</p>
        <Link to="/register-shop" className="mt-2 inline-flex font-display text-sm font-bold text-primary">Регистрирай салон →</Link>
      </footer>
    </div>
  );
}
