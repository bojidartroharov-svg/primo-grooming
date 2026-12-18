import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Home as HomeIcon, LayoutDashboard, MapPin, Navigation, Scissors, Search, Store, Phone } from "lucide-react";
import { distanceMeters, fetchTenants, formatDistance, serverPrefetch } from "@/lib/supabase";
import { Rating } from "@/components/Rating";
import { InstallAppButton } from "@/components/InstallAppButton";
import { fetchRatings } from "@/lib/reviews";
import { demoModeFromUrl, isDemoSlug } from "@/lib/demo";
import { openStatus } from "@/lib/slots";

function OpenBadge({ week }: { week: Parameters<typeof openStatus>[0] }) {
  const s = openStatus(week);
  return s.open ? <span className="status-open">{s.text}</span> : <span className="status-closed">Затворено</span>;
}

const ShopMap = lazy(() => import("@/components/ShopMap"));

export const Route = createFileRoute("/")({
  loader: async () => ({ tenants: await serverPrefetch(fetchTenants) }),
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
  const initial = Route.useLoaderData();
  const { data: tenants, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["tenants"], queryFn: fetchTenants, retry: false, initialData: initial.tenants ?? undefined,
  });
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<[number, number] | null>(null);
  const [geo, setGeo] = useState<"pending" | "ok" | "denied">("pending");
  const [selected, setSelected] = useState<string>();
  const [q, setQ] = useState("");
  const [showDemo, setShowDemo] = useState(false);
  const ratings = useQuery({ queryKey: ["ratings"], queryFn: fetchRatings, staleTime: 5 * 60_000 });
  useEffect(() => setShowDemo(demoModeFromUrl(window.location.search)), []);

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
        .filter((t) => t.latitude != null && t.longitude != null && (showDemo || !isDemoSlug(t.slug)))
        // Only verified ratings (real clients' reviews); the old self-entered number is ignored.
        .map((t) => ({ ...t, rating: ratings.data?.[t.id]?.avg ?? null, review_count: ratings.data?.[t.id]?.count ?? null,
          latitude: Number(t.latitude), longitude: Number(t.longitude),
          distance: user ? distanceMeters(user, [Number(t.latitude), Number(t.longitude)]) : null }))
        .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0)),
    [tenants, user, showDemo, ratings.data],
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
    <div className="min-h-dvh pb-28 sm:pb-8">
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
        <label id="search" className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <input className="field !h-14 !pl-12 text-lg" type="search" placeholder="Търси по име или град…"
            value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} />
        </label>

        <div className="relative z-0 h-[480px] w-full overflow-hidden rounded-xl border border-border bg-card">
          {(!mounted || isLoading) && <div className="skeleton absolute inset-0 !rounded-none" />}
          {mounted && (
            <Suspense fallback={<div className="skeleton h-full w-full !rounded-none" />}>
              <ShopMap shops={shops} selectedId={current?.id} user={user} onOpen={onOpen} />
            </Suspense>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-2xl border border-destructive/40 bg-card p-5">
            <p className="font-semibold">Бръснарниците не могат да се заредят в момента.</p>
            <p className="mt-2 text-sm text-muted-foreground">Връзката със салоните е недостъпна. Това не означава, че няма регистрирани бръснарници.</p>
            <button className="btn-primary mt-4 w-full" disabled={isFetching} onClick={() => void refetch()}>
              {isFetching ? "Опитваме отново…" : "Опитай отново"}
            </button>
          </div>
        )}
        {!error && tenants && shops.length === 0 && (
          <div className="rounded-2xl bg-card p-5 text-center text-sm text-muted-foreground">
            {q ? <p>Няма резултати за „{q}“.</p> : (
              <>
                <p className="font-semibold text-foreground">Първите бръснарници идват скоро.</p>
                {(tenants ?? []).some((t) => isDemoSlug(t.slug)) && (
                  <button className="mt-3 font-semibold text-primary" onClick={() => setShowDemo(demoModeFromUrl("?demo=1"))}>Виж демо →</button>
                )}
              </>
            )}
          </div>
        )}
        {showDemo && (
          <button className="w-full text-center text-xs text-muted-foreground" onClick={() => setShowDemo(demoModeFromUrl("?demo=0"))}>
            Демо режим е включен · Скрий демо салоните
          </button>
        )}

        {isLoading && [0, 1, 2].map((i) => <div key={i} className="skeleton h-32 w-full" />)}
        {current && (
          <div id="nearest" className="lift glass scroll-mt-4 !rounded-3xl !border-2 !border-primary/60 p-5">
            {current.id === nearestId && <p className="eyebrow !text-primary">Най-близо до теб</p>}
            <div className="mt-1 flex items-start justify-between gap-2"><h2 className="font-display text-xl font-bold">{current.name}{isDemoSlug(current.slug) && <DemoTag />}</h2><OpenBadge week={current.daily_schedule} /></div>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" />{current.address ?? current.city}
            </p>
            {current.phone && (
              <a href={`tel:${current.phone}`} className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-primary">
                <Phone className="size-4" />{current.phone}
              </a>
            )}
            {current.distance != null && <p className="mt-2 font-semibold text-primary">{formatDistance(current.distance)}</p>}
            <Rating rating={current.rating} count={current.review_count} url={current.google_reviews_url} />
            {geo === "denied" && <p className="mt-2 text-xs text-muted-foreground">Разреши достъп до местоположението, за да видиш разстоянието.</p>}
            <Link to="/book/$slug" params={{ slug: current.slug }} className="btn-primary mt-4 w-full">Запиши час</Link>
          </div>
        )}

        {others.map((s) => (
          <div key={s.id} className="lift glass p-4">
            <button className="w-full text-left" onClick={() => setSelected(s.id)}>
              <span className="flex items-start justify-between gap-2"><h3 className="font-display font-bold">{s.name}{isDemoSlug(s.slug) && <DemoTag />}</h3><OpenBadge week={s.daily_schedule} /></span>
              <p className="text-sm text-muted-foreground">
                {s.address ?? s.city}{s.distance != null && ` · ${formatDistance(s.distance)}`}
              </p>
            </button>
            {s.phone && <a href={`tel:${s.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm text-primary"><Phone className="size-3.5" />{s.phone}</a>}
            <Rating rating={s.rating} count={s.review_count} url={s.google_reviews_url} />
            <Link to="/book/$slug" params={{ slug: s.slug }} className="mt-3 inline-flex text-sm font-semibold text-primary">Запиши час →</Link>
          </div>
        ))}
      </div>
      <footer className="mx-auto mt-10 max-w-xl border-t border-border px-4 pt-6 text-center">
        <InstallAppButton className="mb-6" />
        <p className="text-sm text-muted-foreground">Имаш бръснарница?</p>
        <Link to="/register-shop" className="mt-2 inline-flex font-display text-sm font-bold text-primary">Регистрирай салон →</Link>
        <Link to="/pricing" className="mt-2 block text-xs font-semibold text-muted-foreground hover:text-primary">Цени и планове</Link>
        <p className="mt-4 flex justify-center gap-4 text-xs text-muted-foreground">
          <Link to="/privacy" className="hover:text-primary">Поверителност</Link>
          <Link to="/terms" className="hover:text-primary">Общи условия</Link>
        </p>
      </footer>
      <nav className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-3 gap-1 rounded-2xl border border-border bg-card/90 p-1.5 shadow-2xl backdrop-blur-md sm:hidden">
        {[
          { label: "Начало", icon: HomeIcon, go: () => window.scrollTo({ top: 0, behavior: "smooth" }) },
          { label: "Търсене", icon: Search, go: () => { const i = document.querySelector<HTMLInputElement>("#search input"); i?.scrollIntoView({ behavior: "smooth", block: "center" }); i?.focus(); } },
          { label: "Най-близък", icon: Navigation, go: () => { if (nearestId) setSelected(nearestId); document.getElementById("nearest")?.scrollIntoView({ behavior: "smooth" }); } },
        ].map(({ label, icon: I, go }) => (
          <button key={label} onClick={go} className="flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold text-muted-foreground transition hover:bg-primary/10 hover:text-primary">
            <I className="size-5" />{label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function DemoTag() {
  return <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-primary">Демо</span>;
}
