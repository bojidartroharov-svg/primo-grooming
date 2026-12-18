import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CalendarPlus, Heart, LayoutDashboard, LogOut, MapPin, RotateCcw, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { SocialLogin } from "@/components/SocialLogin";
import { avatarOf, cancelMyBooking, displayName, fetchFavorites, fetchMyBookings, fetchProfile, saveProfile, setFavorite, splitBookings, useUser, type MyBooking } from "@/lib/account";
import { fetchTenants, formatPrice, supabase } from "@/lib/supabase";
import { calendarFileUrl } from "@/lib/calendar";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";
import { sofiaParts, sofiaTime } from "@/lib/time";

export const Route = createFileRoute("/me")({
  head: () => ({ meta: [{ title: "Моят профил — Primo" }, { name: "robots", content: "noindex" }] }),
  component: Me,
});

const fmtDate = (iso: string) => sofiaParts(iso).date.split("-").reverse().join(".");

function Me() {
  const { user, ready } = useUser();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const uid = user?.id;
  const profile = useQuery({ queryKey: ["profile", uid], queryFn: () => fetchProfile(uid!), enabled: !!uid });
  const bookings = useQuery({ queryKey: ["myBookings", uid], queryFn: () => fetchMyBookings(uid!), enabled: !!uid });
  const favs = useQuery({ queryKey: ["favorites", uid], queryFn: () => fetchFavorites(uid!), enabled: !!uid });
  const shops = useQuery({ queryKey: ["tenants"], queryFn: fetchTenants, enabled: !!favs.data?.length });
  const isPro = useQuery({
    queryKey: ["isPro", uid], enabled: !!uid,
    queryFn: async () => {
      const [{ data: t }, { data: s }] = await Promise.all([
        supabase.from("tenants").select("id").eq("owner_id", uid!).limit(1),
        supabase.from("staff").select("id").eq("user_id", uid!).limit(1),
      ]);
      return !!(t?.length || s?.length);
    },
  });

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  useEffect(() => {
    if (!user) return;
    setName(displayName(user, profile.data));
    setPhone(profile.data?.phone ?? "");
  }, [user, profile.data]);

  const save = useMutation({
    mutationFn: async () => {
      const p = phone.trim() ? normalizeBgPhone(phone) : null;
      if (phone.trim() && !p) throw new Error(PHONE_ERR);
      await saveProfile(uid!, { full_name: name.trim().slice(0, 60) || null, phone: p });
    },
    onSuccess: () => { toast.success("Запазено"); void qc.invalidateQueries({ queryKey: ["profile"] }); },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => cancelMyBooking(id),
    onSuccess: () => { toast.success("Часът е отказан"); void qc.invalidateQueries({ queryKey: ["myBookings"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const unfav = useMutation({
    mutationFn: (tid: string) => setFavorite(tid, false),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["favorites"] }),
  });

  if (!ready) return <main className="mx-auto max-w-md px-5 py-16"><div className="skeleton h-40" /></main>;
  if (!user) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
        <Logo className="mx-auto size-14 !text-3xl" />
        <h1 className="mt-6 text-center font-display text-2xl font-extrabold">Твоят профил</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">Влез, за да видиш часовете си, да записваш по-бързо и да пазиш любими салони.</p>
        <div className="mt-8"><SocialLogin next="/me" /></div>
        <Link to="/" className="mt-8 text-center text-sm font-semibold text-primary">← Към салоните</Link>
      </main>
    );
  }

  const { upcoming, past } = splitBookings(bookings.data ?? []);
  const favShops = (shops.data ?? []).filter((t) => favs.data?.includes(t.id));
  const avatar = avatarOf(user);

  return (
    <div className="min-h-dvh pb-12">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Link to="/" aria-label="Начало"><Logo /></Link>
          <p className="flex-1 font-display text-lg font-extrabold">Моят профил</p>
          <button className="grid size-10 place-items-center rounded-full border border-border bg-card text-muted-foreground" aria-label="Изход"
            onClick={async () => { await supabase.auth.signOut(); qc.clear(); void navigate({ to: "/" }); }}>
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-8 px-4 pt-6">
        <section className="flex items-center gap-4">
          {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" className="size-16 rounded-full object-cover" />
            : <div className="grid size-16 place-items-center rounded-full bg-accent font-display text-2xl font-extrabold text-accent-foreground">{(name[0] ?? "?").toUpperCase()}</div>}
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-extrabold">{name || "Без име"}</p>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
        </section>

        {isPro.data && (
          <Link to="/admin" className="flex items-center gap-2 rounded-2xl border border-primary/30 bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground">
            <LayoutDashboard className="size-4" />Към панела на салона
          </Link>
        )}

        <section>
          <h2 className="section-title">Предстоящи часове</h2>
          {bookings.isLoading && <div className="skeleton h-24" />}
          {!bookings.isLoading && upcoming.length === 0 && (
            <div className="rounded-2xl border border-border bg-card p-5 text-center text-sm text-muted-foreground">
              Нямаш предстоящи часове. <Link to="/" className="font-semibold text-primary">Запиши час →</Link>
            </div>
          )}
          <ul className="space-y-2">
            {upcoming.map((b) => (
              <li key={b.id} className="rounded-2xl border border-border bg-card p-4">
                <BookingLine b={b} />
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {b.tenants && b.services && (
                    <a className="slot gap-1.5 text-sm" href={calendarFileUrl({ shop: b.tenants.slug, service: String(b.services.id), start: b.start_time, staff: b.staff?.id })}>
                      <CalendarPlus className="size-4" />В календара
                    </a>
                  )}
                  <button className="slot gap-1.5 text-sm" disabled={cancel.isPending}
                    onClick={() => { if (confirm("Да откажа ли този час?")) cancel.mutate(b.id); }}>
                    <X className="size-4" />Откажи
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {favShops.length > 0 && (
          <section>
            <h2 className="section-title">Любими салони</h2>
            <ul className="space-y-2">
              {favShops.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
                  <Link to="/book/$slug" params={{ slug: t.slug }} className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{t.name}</p>
                    <p className="flex items-center gap-1 truncate text-xs text-muted-foreground"><MapPin className="size-3" />{t.address ?? t.city}</p>
                  </Link>
                  <button className="grid size-9 place-items-center rounded-full text-primary" aria-label="Махни от любими" onClick={() => unfav.mutate(t.id)}>
                    <Heart className="size-5" fill="currentColor" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {past.length > 0 && (
          <section>
            <h2 className="section-title">История</h2>
            <ul className="space-y-2">
              {past.map((b) => (
                <li key={b.id} className="rounded-2xl border border-border bg-card p-4">
                  <BookingLine b={b} />
                  {b.status !== "canceled" && b.tenants && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Link to="/book/$slug" params={{ slug: b.tenants.slug }} search={{ staff: b.staff?.id }} className="slot gap-1.5 text-sm"><RotateCcw className="size-4" />Запиши пак</Link>
                      <Link to="/review/$id" params={{ id: b.id }} search={{ t: b.tenant_id }} className="slot gap-1.5 text-sm"><Star className="size-4" />Отзив</Link>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="font-display font-bold">Данни за резервации</h2>
          <p className="text-xs text-muted-foreground">Попълват се сами при всяка резервация.</p>
          <input className="field" placeholder="Име" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          <input className="field" type="tel" inputMode="tel" placeholder="Телефон, напр. 088 812 3456" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
          {save.error && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
          <button className="btn-primary !h-11 w-full" disabled={save.isPending} onClick={() => save.mutate()}>Запази</button>
        </section>

        {!isPro.data && (
          <section className="rounded-2xl border border-border bg-card p-4 text-sm">
            <p className="font-semibold">Салонът ти е с друг имейл?</p>
            <p className="mt-1 text-muted-foreground">Излез от клиентския профил и влез като салон.</p>
            <button className="mt-3 font-semibold text-primary"
              onClick={async () => { await supabase.auth.signOut(); qc.clear(); void navigate({ to: "/admin/login" }); }}>
              Вход за салони и служители →
            </button>
          </section>
        )}
      </main>
    </div>
  );
}

function BookingLine({ b }: { b: MyBooking }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-display text-base font-bold">{fmtDate(b.start_time)} · {sofiaTime(b.start_time)}</p>
        <p className="truncate text-sm">{b.tenants?.name}</p>
        <p className="truncate text-xs text-muted-foreground">{[b.services?.name, b.staff && `при ${b.staff.name}`].filter(Boolean).join(" ")}</p>
      </div>
      <div className="shrink-0 text-right">
        {b.services && <p className="text-sm font-semibold">{formatPrice(b.services.price_bgn)}</p>}
        {b.status === "canceled" && <p className="text-xs font-semibold text-destructive">Отказан</p>}
        {b.status === "completed" && <p className="text-xs font-semibold text-success">Посетен</p>}
        {b.status === "no_show" && <p className="text-xs font-semibold text-destructive">Не дойде</p>}
      </div>
    </div>
  );
}
