import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { List, Map as MapIcon, UserRound, MapPin, Navigation, Search, Star } from "lucide-react";
import { Logo, LetterCover } from "@/components/Logo";
import { CATEGORIES, categoryOf } from "@/lib/categories";
import { avatarOf, useUser } from "@/lib/account";
import { distanceMeters, fetchTenants, formatDistance, formatPrice, serverPrefetch, type Tenant } from "@/lib/supabase";
import { InstallAppButton } from "@/components/InstallAppButton";
import { fetchRatings } from "@/lib/reviews";
import { demoModeFromUrl, isDemoSlug } from "@/lib/demo";
import { openStatus } from "@/lib/slots";

function OpenBadge({ week }: { week: Parameters<typeof openStatus>[0] }) {
  const s = openStatus(week);
  return s.open ? <span className="status-open">{s.text}</span> : <span className="status-closed">{s.text}</span>;
}

const ShopMap = lazy(() => import("@/components/ShopMap"));

export const Route = createFileRoute("/")({
  loader: async () => ({ tenants: await serverPrefetch(fetchTenants) }),
  head: () => ({
    meta: [
      { title: "Primo — запиши час онлайн при бръснар, фризьор или маникюр" },
      { name: "description", content: "Намери салон около теб, виж цени и отзиви от реални клиенти и запиши час онлайн за секунди." },
      { property: "og:title", content: "Primo — запиши час онлайн" },
      { property: "og:description", content: "Бръснари, фризьори, маникюр и козметика около теб — без обаждания." },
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
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [view, setView] = useState<"list" | "map">("list");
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
  const present = useMemo(() => CATEGORIES.filter((c) => all.some((t) => (t.category ?? "barber") === c.id)), [all]);
  const shops = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all.filter((s) =>
      (cat === "all" || (s.category ?? "barber") === cat) &&
      (!term || s.name.toLowerCase().includes(term) || (s.city ?? "").toLowerCase().includes(term) ||
        (s.address ?? "").toLowerCase().includes(term) || (s.services ?? []).some((x) => x.name.toLowerCase().includes(term))));
  }, [all, q, cat]);

  const navigate = useNavigate();
  const onOpen = useCallback((slug: string) => navigate({ to: "/book/$slug", params: { slug } }), [navigate]);

  return (
    <div className="min-h-dvh pb-10">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Logo />
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-extrabold leading-tight">Primo</p>
            <p className="flex items-center gap-1 truncate text-xs font-semibold text-muted-foreground">
              <Navigation className="size-3.5 text-primary" />{geo === "ok" ? "Около теб" : "София"}
            </p>
          </div>
          <Link to="/pricing" className="rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold hover:border-primary">За салони</Link>
          <AccountButton />
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 pt-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold leading-tight">Запиши час онлайн</h1>
          <p className="mt-1 text-sm text-muted-foreground">Бръснари, фризьори, маникюр и козметика около теб — без обаждания.</p>
        </div>

        <label id="search" className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <input className="field !h-12 !pl-12" type="search" placeholder="Салон, услуга или квартал"
            value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} />
        </label>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <button className="chip" data-active={cat === "all"} onClick={() => setCat("all")}>Всички</button>
          {present.map((c) => <button key={c.id} className="chip" data-active={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>)}
        </div>

        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-muted-foreground">{shops.length} {shops.length === 1 ? "салон" : "салона"}{geo === "ok" ? " · най-близките първо" : ""}</p>
          <div className="grid grid-cols-2 rounded-full border border-border bg-card p-0.5 text-xs font-semibold">
            <button className="flex items-center gap-1 rounded-full px-3 py-1.5 data-[active=true]:bg-primary data-[active=true]:text-primary-foreground" data-active={view === "list"} onClick={() => setView("list")}><List className="size-3.5" />Списък</button>
            <button className="flex items-center gap-1 rounded-full px-3 py-1.5 data-[active=true]:bg-primary data-[active=true]:text-primary-foreground" data-active={view === "map"} onClick={() => setView("map")}><MapIcon className="size-3.5" />Карта</button>
          </div>
        </div>

        {showDemo && (
          <button className="w-full rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground" onClick={() => setShowDemo(demoModeFromUrl("?demo=0"))}>
            Демо режим · Скрий демо салоните
          </button>
        )}

        {error && (
          <div role="alert" className="rounded-2xl border border-destructive/40 bg-card p-5">
            <p className="font-semibold">Салоните не могат да се заредят в момента.</p>
            <p className="mt-2 text-sm text-muted-foreground">Провери връзката и опитай пак.</p>
            <button className="btn-primary mt-4 w-full" disabled={isFetching} onClick={() => void refetch()}>
              {isFetching ? "Опитваме отново…" : "Опитай отново"}
            </button>
          </div>
        )}
        {!error && tenants && shops.length === 0 && (
          <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            {q || cat !== "all" ? <p>Няма салони по това търсене.</p> : (
              <>
                <p className="font-semibold text-foreground">Първите салони идват скоро.</p>
                {(tenants ?? []).some((t) => isDemoSlug(t.slug)) && (
                  <button className="mt-3 font-semibold text-primary" onClick={() => setShowDemo(demoModeFromUrl("?demo=1"))}>Виж демо →</button>
                )}
              </>
            )}
          </div>
        )}

        {isLoading && [0, 1, 2].map((i) => <div key={i} className="skeleton h-72 w-full" />)}

        {view === "map" && shops.length > 0 && (
          <div className="relative z-0 h-[65vh] w-full overflow-hidden rounded-2xl border border-border bg-card">
            {mounted && (
              <Suspense fallback={<div className="skeleton h-full w-full !rounded-none" />}>
                <ShopMap shops={shops} selectedId={undefined} user={user} onOpen={onOpen} />
              </Suspense>
            )}
          </div>
        )}

        {view === "list" && shops.map((s) => <ShopCard key={s.id} s={s} />)}
        {view === "list" && geo === "denied" && shops.length > 0 && (
          <p className="text-center text-xs text-muted-foreground">Разреши местоположението, за да видиш най-близките салони първо.</p>
        )}
      </main>

      <footer className="mx-auto mt-12 max-w-xl border-t border-border px-4 pt-6 text-center">
        <InstallAppButton className="mb-6" />
        <p className="text-sm text-muted-foreground">Имаш салон?</p>
        <Link to="/register-shop" className="mt-2 inline-flex font-display text-sm font-bold text-primary">Регистрирай салон →</Link>
        <Link to="/admin/login" className="mt-2 block text-xs font-semibold text-muted-foreground hover:text-primary">Вход за салони и служители</Link>
        <Link to="/pricing" className="mt-2 block text-xs font-semibold text-muted-foreground hover:text-primary">Цени и планове</Link>
        <p className="mt-4 flex justify-center gap-4 text-xs text-muted-foreground">
          <Link to="/privacy" className="hover:text-primary">Поверителност</Link>
          <Link to="/terms" className="hover:text-primary">Общи условия</Link>
        </p>
      </footer>
    </div>
  );
}

type ShopRow = Tenant & { distance: number | null; review_count?: number | null };

function ShopCard({ s }: { s: ShopRow }) {
  const services = [...(s.services ?? [])].sort((a, b) => a.price_bgn - b.price_bgn).slice(0, 2);
  const [imgOk, setImgOk] = useState(true);
  const img = s.image_url?.trim() && /^https:\/\//.test(s.image_url) && imgOk ? s.image_url : null;
  return (
    <Link to="/book/$slug" params={{ slug: s.slug }} className="lift block overflow-hidden rounded-2xl border border-border bg-card">
      <div className="relative h-40">
        {img ? <img src={img} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-full object-cover" onError={() => setImgOk(false)} />
          : <LetterCover name={s.name} className="size-full" />}
        <span className="absolute left-3 top-3 rounded-full bg-card/95 px-2.5 py-1 text-xs font-semibold">{categoryOf(s.category ?? "barber").one}</span>
        {isDemoSlug(s.slug) && <span className="absolute right-3 top-3"><DemoTag /></span>}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-display text-lg font-bold leading-snug">{s.name}</h3>
          {s.rating ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold"><Star className="size-4" fill="currentColor" />{s.rating.toFixed(1)}
              <span className="font-normal text-muted-foreground">({s.review_count})</span></span>
          ) : <span className="shrink-0 text-xs font-semibold text-muted-foreground">Нов</span>}
        </div>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" /><span className="truncate">{s.address ?? s.city}</span>
          {s.distance != null && <span className="shrink-0">· {formatDistance(s.distance)}</span>}
        </p>
        <div className="mt-2"><OpenBadge week={s.daily_schedule} /></div>
        {services.length > 0 && (
          <ul className="mt-3 divide-y divide-border border-t border-border text-sm">
            {services.map((x) => (
              <li key={x.name} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{x.name} <span className="text-muted-foreground">· {x.duration_minutes} мин</span></span>
                <span className="shrink-0 font-semibold">{formatPrice(x.price_bgn)}</span>
              </li>
            ))}
          </ul>
        )}
        <span className="btn-primary mt-3 !h-11 w-full !text-sm">Запиши час</span>
      </div>
    </Link>
  );
}

function DemoTag() {
  return <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-primary">Демо</span>;
}

function AccountButton() {
  const { user } = useUser();
  const avatar = avatarOf(user);
  return (
    <Link to="/me" className="grid size-10 place-items-center overflow-hidden rounded-full border border-border bg-card text-muted-foreground" aria-label={user ? "Моят профил" : "Вход"}>
      {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : <UserRound className="size-4" />}
    </Link>
  );
}
