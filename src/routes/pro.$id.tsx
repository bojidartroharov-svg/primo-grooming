import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, MapPin, Star, X } from "lucide-react";
import { fetchStaffPage, formatPrice, prefetch } from "@/lib/supabase";
import { fetchStaffReviews, formatReviewDate } from "@/lib/reviews";
import { categoryOf } from "@/lib/categories";
import { isDemoSlug } from "@/lib/demo";
import { StaffAvatar } from "@/components/StaffAvatar";

// Public page of one specialist: photo, about, work, reviews, and booking with them.
export const Route = createFileRoute("/pro/$id")({
  loader: async ({ params }) => ({ page: /^[0-9a-zA-Z-]{1,64}$/.test(params.id) ? await prefetch(() => fetchStaffPage(params.id)) : null }),
  head: ({ loaderData }) => {
    const p = loaderData?.page;
    const title = p ? `${p.staff.name} — ${categoryOf(p.tenant.category ?? "barber").staff.toLowerCase()} в ${p.tenant.name} | Primo` : "Специалист | Primo";
    const description = p ? (p.staff.bio?.slice(0, 150) || `Запиши час при ${p.staff.name} в ${p.tenant.name}.`) : "Профил на специалист в Primo.";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description },
      ...(p?.staff.avatar_url ? [{ property: "og:image", content: p.staff.avatar_url }] : [])] };
  },
  component: Pro,
});

function Pro() {
  const { id } = Route.useParams();
  const initial = Route.useLoaderData();
  const page = useQuery({ queryKey: ["staffPage", id], queryFn: () => fetchStaffPage(id), initialData: initial.page ?? undefined, retry: false });
  const reviews = useQuery({ queryKey: ["staffReviews", id], queryFn: () => fetchStaffReviews(id), staleTime: 5 * 60_000 });
  const [open, setOpen] = useState<string | null>(null);

  if (page.isLoading) return <main className="mx-auto max-w-xl px-4 py-10"><div className="skeleton h-64" /></main>;
  if (!page.data) return <main className="mx-auto max-w-xl px-4 py-16 text-center"><p>Профилът не е намерен.</p><Link to="/" className="mt-4 inline-flex font-semibold text-primary">Към салоните</Link></main>;
  const { staff: s, tenant: t, services } = page.data;
  const cat = categoryOf(t.category ?? "barber");
  const list = reviews.data ?? [];
  const avg = list.length ? list.reduce((n, r) => n + r.rating, 0) / list.length : 0;
  const portfolio = (s.portfolio ?? []).filter((u) => /^https:\/\//.test(u));

  return (
    <div className="min-h-dvh pb-28">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Link to="/book/$slug" params={{ slug: t.slug }} className="grid size-10 place-items-center rounded-full border border-border bg-card" aria-label="Към салона"><ArrowLeft className="size-5" /></Link>
          <p className="truncate font-display font-bold">{t.name}</p>
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-8 px-4 pt-6">
        {isDemoSlug(t.slug) && <p className="rounded-2xl border border-primary/30 bg-accent px-4 py-3 text-sm"><b>Демо профил.</b> Показва как изглежда страницата на специалист.</p>}
        <section className="flex flex-col items-center text-center">
          <StaffAvatar name={s.name} url={s.avatar_url} size="size-28 text-3xl" />
          <h1 className="mt-4 font-display text-2xl font-extrabold">{s.name}</h1>
          <p className="text-sm text-muted-foreground">{cat.staff} · <Link to="/book/$slug" params={{ slug: t.slug }} className="font-semibold text-foreground">{t.name}</Link></p>
          {list.length > 0 && (
            <p className="mt-2 flex items-center gap-1 text-sm font-bold"><Star className="size-4" fill="currentColor" />{avg.toFixed(1)}
              <span className="font-normal text-muted-foreground">({list.length} отзива)</span></p>
          )}
          {(t.address ?? t.city) && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3.5" />{t.address ?? t.city}</p>}
          {s.bio?.trim() && <p className="mt-4 max-w-md text-sm leading-relaxed">{s.bio}</p>}
        </section>

        {portfolio.length > 0 && (
          <section>
            <h2 className="section-title">Работа</h2>
            <div className="grid grid-cols-3 gap-1.5">
              {portfolio.map((u) => (
                <button key={u} className="aspect-square overflow-hidden rounded-xl bg-muted" onClick={() => setOpen(u)}>
                  <img src={u} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
                </button>
              ))}
            </div>
          </section>
        )}

        {services.length > 0 && (
          <section>
            <h2 className="section-title">Услуги</h2>
            <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
              {services.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span>{x.name} <span className="text-muted-foreground">· {x.duration_minutes} мин</span></span>
                  <span className="font-semibold">{formatPrice(x.price_bgn)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {list.length > 0 && (
          <section>
            <h2 className="section-title">Отзиви</h2>
            <ul className="space-y-2">
              {list.slice(0, 10).map((r) => (
                <li key={r.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className="size-3.5" fill={n <= r.rating ? "currentColor" : "none"} />)}</span>
                    <span className="text-xs text-muted-foreground">{formatReviewDate(r.created_at)}</span>
                  </div>
                  {r.comment && <p className="mt-2 text-sm">{r.comment}</p>}
                  {r.client_first_name && <p className="mt-2 text-xs text-muted-foreground">{r.client_first_name}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto max-w-xl">
          <Link to="/book/$slug" params={{ slug: t.slug }} search={{ staff: String(s.id) }} className="btn-primary w-full">Запиши час при {s.name.split(" ")[0]}</Link>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4" onClick={() => setOpen(null)} role="dialog" aria-label="Снимка">
          <img src={open} alt="" referrerPolicy="no-referrer" className="max-h-full max-w-full rounded-xl object-contain" />
          <button className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/15 text-white" aria-label="Затвори"><X className="size-5" /></button>
        </div>
      )}
    </div>
  );
}
