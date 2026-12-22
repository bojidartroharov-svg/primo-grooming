import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueries, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { BellRing, Check, ChevronDown, Clock, Loader2, MapPin, Users } from "lucide-react";
import { calendarFileUrl } from "@/lib/calendar";
import { isDemoSlug } from "@/lib/demo";
import { displayName, fetchFavorites, fetchProfile, saveProfile, setFavorite, useUser } from "@/lib/account";
import { categoryOf } from "@/lib/categories";
import { LetterCover } from "@/components/Logo";
import { fetchReviews, formatReviewDate } from "@/lib/reviews";
import { Heart, Star } from "lucide-react";
import { detectInApp, type InApp } from "@/lib/inapp";
import { clean, cooldownLeft, isBot, markBooking, MAX_NAME, readLastBooking } from "@/lib/antispam";
import { buildAnySlots, dayBounds, dayScheduleFor, daySlots, nextDays, openStatus, toHHMM, type SlotOption } from "@/lib/slots";
import { AppHeader } from "@/components/AppHeader";
import { fetchServices, fetchStaff, formatPrice, supabase, fetchTenantBySlug, fetchBusy, fetchShopPage, prefetch, todayStr } from "@/lib/supabase";
import { sofiaParts, sofiaToUtc } from "@/lib/time";
import { WaitlistOffer } from "@/components/WaitlistOffer";
import { buildPairSlots, secondStart, type PairPlan } from "@/lib/pairs";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";
import { StaffAvatar } from "@/components/StaffAvatar";
import { planOf } from "@/lib/plans";

export const Route = createFileRoute("/book/$slug")({
  validateSearch: (s: Record<string, unknown>): { staff?: string | undefined } =>
    ({ staff: typeof s["staff"] === "string" && /^[0-9a-zA-Z-]{1,64}$/.test(s["staff"]) ? s["staff"] : undefined }),
  loader: async ({ params }) => {
    const page = await prefetch(() => fetchShopPage(params.slug));
    return page ?? { tenant: null, services: null, staff: null };
  },
  head: ({ loaderData }) => {
    const t = loaderData?.tenant;
    const name = t?.name ?? "салон";
    const where = t?.address ?? t?.city ?? "";
    const title = `Запази час — ${name}`;
    const description = t
      ? `Онлайн резервация в ${name}${where ? `, ${where}` : ""}. Избери услуга, специалист и свободен час.`
      : "Онлайн резервация в салон. Избери услуга, специалист и свободен час.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        ...(t?.image_url ? [{ property: "og:image", content: t.image_url }] : []),
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: BookingPage,
});


const ANY = "any";
const WEEKDAYS = ["Неделя", "Понеделник", "Вторник", "Сряда", "Четвъртък", "Петък", "Събота"];

function BookingPage() {
  const { slug } = Route.useParams();
  const initial = Route.useLoaderData();
  const tenant = useQuery({ queryKey: ["tenantSlug", slug], queryFn: () => fetchTenantBySlug(slug), initialData: initial.tenant ?? undefined });
  const tid = tenant.data?.id;
  const services = useQuery({ queryKey: ["services", tid], queryFn: () => tid ? fetchServices(tid) : Promise.resolve([]), enabled: !!tid, initialData: initial.services ?? undefined });
  const staff = useQuery({ queryKey: ["staff", tid], queryFn: () => tid ? fetchStaff(tid) : Promise.resolve([]), enabled: !!tid, initialData: initial.staff ?? undefined });
  const [serviceId, setServiceId] = useState<string>("");
  const search = Route.useSearch();
  const [staffId, setStaffId] = useState<string>(search.staff ?? "");
  const [date, setDate] = useState(todayStr());
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  // Booking for two people (e.g. father and son): same time with two specialists, or back to back.
  const [forTwo, setForTwo] = useState(false);
  const [secondName, setSecondName] = useState("");
  const [bookedPair, setBookedPair] = useState<{ plan: PairPlan; second: string } | null>(null);
  // Signed-in client: fill in name and phone from the profile.
  const { user } = useUser();
  const profile = useQuery({ queryKey: ["profile", user?.id], queryFn: () => fetchProfile(user!.id), enabled: !!user });
  useEffect(() => {
    if (!user) return;
    setName((n) => n || displayName(user, profile.data));
    setPhone((p) => p || profile.data?.phone || "");
  }, [user, profile.data]);
  const favs = useQuery({ queryKey: ["favorites", user?.id], queryFn: () => fetchFavorites(user!.id), enabled: !!user });
  const qcFav = useQueryClient();
  const isFav = !!tid && !!favs.data?.includes(tid);
  const toggleFav = async () => {
    if (!user) { window.location.href = `/login?next=${encodeURIComponent(`/book/${slug}`)}`; return; }
    if (!tid) return;
    try { await setFavorite(tid, !isFav); void qcFav.invalidateQueries({ queryKey: ["favorites"] }); } catch { /* table missing */ }
  };
  const [hp, setHp] = useState("");
  const [bookedWith, setBookedWith] = useState("");
  const [bookedStaffId, setBookedStaffId] = useState("");
  const [inApp, setInApp] = useState<InApp>(null);
  useEffect(() => setInApp(detectInApp(navigator.userAgent)), []);

  const book = useMutation({
    mutationFn: async () => {
      if (isBot(hp)) return null; // silent reject; never request push permission
      if (!tid) throw new Error("Изберете салон.");
      const left = cooldownLeft(readLastBooking());
      if (left > 0) throw new Error(`Моля, изчакайте ${Math.ceil(left / 1000)} сек. преди нова резервация.`);
      const cleanName = clean(name, MAX_NAME);
      if (!cleanName) throw new Error("Въведете име.");
      if (!phoneClean) throw new Error(PHONE_ERR);
      if (forTwo) {
        const cleanSecond = clean(secondName, MAX_NAME);
        if (!cleanSecond) throw new Error("Въведете името на втория човек.");
        const duration = service?.duration_minutes ?? 30;
        const plans = pairSlots.find((x) => x.time === time)?.plans ?? [];
        if (plans.length === 0) throw new Error("Този час вече не е свободен за двама. Моля, изберете друг.");
        const ids = [crypto.randomUUID(), crypto.randomUUID()];
        for (const plan of plans) {
          const [s1, s2] = plan.kind === "together" ? plan.staff : [plan.staff, plan.staff];
          const base = { tenant_id: tid, service_id: serviceId, client_phone: phoneClean, status: "confirmed" };
          // Both rows in one request: the database saves both or neither.
          const { error } = await supabase.from("appointments").insert([
            { ...base, id: ids[0], staff_id: s1, client_name: cleanName, start_time: sofiaToUtc(date, time) },
            { ...base, id: ids[1], staff_id: s2, client_name: cleanSecond, start_time: sofiaToUtc(date, secondStart(time, plan, duration)) },
          ]);
          if (error) { if (/slot_taken/.test(error.message)) continue; throw new Error(error.message); }
          const nameOf = (id: string) => barbers.find((b) => String(b.id) === id)?.name ?? "";
          setBookedWith(plan.kind === "together" ? `${nameOf(s1)} и ${nameOf(s2)}` : nameOf(s1));
          setBookedStaffId(s1);
          setBookedPair({ plan, second: cleanSecond });
          for (const id of ids) {
            void fetch("/api/public/new-booking", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ booking_id: id, tenant_id: tid }), keepalive: true,
            }).catch(() => {});
          }
          if (user && !profile.data?.phone) void saveProfile(user.id, { full_name: cleanName, phone: phoneClean }).catch(() => {});
          markBooking();
          return { booking_id: ids[0]!, tenant_id: tid, phone_number: phoneClean };
        }
        void refetchBusy();
        setTime("");
        throw new Error("Този час току-що беше зает. Моля, изберете друг.");
      }
      // A chosen barber, or — for "any barber" — every free barber for that time, least busy first.
      const candidates = staffId === ANY ? (slots.find((x) => x.time === time)?.staffIds ?? []) : [staffId];
      if (candidates.length === 0) throw new Error("Този час вече е зает. Моля, изберете друг.");
      const bookingId = crypto.randomUUID();
      let booked: string | null = null;
      for (const candidate of candidates) {
        const { error } = await supabase.from("appointments").insert({
          id: bookingId,
          tenant_id: tid,
          service_id: serviceId,
          staff_id: candidate,
          client_name: cleanName,
          client_phone: phoneClean,
          start_time: sofiaToUtc(date, time),
          status: "confirmed",
        });
        if (!error) { booked = candidate; break; }
        // The database refuses overlapping bookings for the same barber (prevent_double_booking trigger).
        if (!/slot_taken/.test(error.message)) throw new Error(error.message);
      }
      if (!booked) {
        void refetchBusy();
        setTime("");
        throw new Error("Този час току-що беше зает. Моля, изберете друг.");
      }
      setBookedWith(barbers.find((b) => String(b.id) === booked)?.name ?? "");
      // Tell the salon owner's phone (best effort; the booking is already saved).
      void fetch("/api/public/new-booking", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: bookingId, tenant_id: tid }), keepalive: true,
      }).catch(() => {});
      setBookedStaffId(booked);
      if (user && !profile.data?.phone) void saveProfile(user.id, { full_name: cleanName, phone: phoneClean }).catch(() => {});
      markBooking();
      return { booking_id: bookingId, tenant_id: tid, phone_number: phoneClean };
    },
  });

  const t = tenant.data;
  // Only barbers the salon pays for are bookable.
  const barbers = (staff.data ?? []).filter((x) => x.active !== false).slice(0, planOf(t?.plan_type).maxStaff);
  const anyBarber = staffId === ANY;
  const barber = barbers.find((x) => String(x.id) === staffId);
  const scheduleOf = (b?: (typeof barbers)[number]) => b?.schedule ?? t?.daily_schedule;
  const day = dayScheduleFor(date, scheduleOf(barber));
  const dayOff = anyBarber ? barbers.every((b) => !dayScheduleFor(date, scheduleOf(b)).active) : !day.active;
  const service = services.data?.find((x) => String(x.id) === serviceId);
  // Busy times of the chosen barber, or of every barber for "any barber".
  const busyFor = anyBarber ? barbers.map((b) => String(b.id)) : staffId ? [staffId] : [];
  const busyQueries = useQueries({
    queries: busyFor.map((id) => ({
      queryKey: ["busy", tid, id, date],
      queryFn: () => (tid ? fetchBusy(tid, id, date) : Promise.resolve([])),
      enabled: !!tid && !dayOff,
    })),
  });
  const refetchBusy = () => busyQueries.forEach((q) => void q.refetch());
  const busyKey = busyQueries.map((q) => q.dataUpdatedAt).join(",");
  const nowMin = sofiaParts().minutes;
  const slots: SlotOption[] = useMemo(() => {
    const duration = service?.duration_minutes ?? 30;
    const minStart = date === todayStr() ? nowMin : -1;
    if (anyBarber) {
      return buildAnySlots(
        barbers.map((b, i) => ({ id: String(b.id), day: dayScheduleFor(date, scheduleOf(b)), busy: busyQueries[i]?.data ?? [] })),
        duration,
        minStart,
      );
    }
    return daySlots(day, duration, busyQueries[0]?.data ?? [], minStart).map((x) => ({ ...x, staffIds: x.available ? [staffId] : [] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anyBarber, staffId, day.open_time, day.close_time, day.active, day.slots?.join(","), service, busyKey, date, barbers.length]);
  const pairSlots = useMemo(() => {
    if (!forTwo) return [];
    const duration = service?.duration_minutes ?? 30;
    const minStart = date === todayStr() ? nowMin : -1;
    const ids = anyBarber ? barbers.map((b) => String(b.id)) : staffId ? [staffId] : [];
    return buildPairSlots(
      ids.map((id, i) => ({ id, day: dayScheduleFor(date, scheduleOf(barbers.find((b) => String(b.id) === id))), busy: busyQueries[i]?.data ?? [] })),
      duration, minStart, anyBarber ? undefined : staffId,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forTwo, anyBarber, staffId, service, busyKey, date, barbers.length]);
  const shown: SlotOption[] = forTwo ? pairSlots.map((p) => ({ time: p.time, available: p.available, staffIds: [] })) : slots;
  useEffect(() => {
    if (time && !shown.find((s) => s.time === time && s.available)) setTime("");
  }, [shown, time]);
  const days = useMemo(() => nextDays(todayStr(), 14), []);
  const dayClosed = (d: string) =>
    barber ? !dayScheduleFor(d, scheduleOf(barber)).active
      : barbers.length ? barbers.every((b) => !dayScheduleFor(d, scheduleOf(b)).active)
      : !dayScheduleFor(d, t?.daily_schedule).active;
  const status = t ? openStatus(t.daily_schedule) : null;
  const cat = categoryOf(t?.category ?? "barber");
  const reviews = useQuery({ queryKey: ["reviews", tid], queryFn: () => fetchReviews(tid!), enabled: !!tid, staleTime: 5 * 60_000 });
  const avg = reviews.data?.length ? reviews.data.reduce((n, r) => n + r.rating, 0) / reviews.data.length : 0;

  const phoneClean = normalizeBgPhone(phone);
  const phoneValid = phoneClean !== null;
  const [phoneTouched, setPhoneTouched] = useState(false);
  const ready = !dayOff && phoneValid && serviceId && staffId && date && time && name.trim() && phone.trim() && (!forTwo || secondName.trim().length >= 2);

  if (book.isSuccess) {
    const remind = t && service ? { shop: t.slug, service: String(service.id), start: sofiaToUtc(date, time), staff: bookedStaffId || undefined, b: book.data?.booking_id } : null;
    const ics = remind ? calendarFileUrl(remind) : null;
    return (
      <div className="min-h-screen">
        <AppHeader mode="client" tenantId={tid} />
        <main className="mx-auto max-w-md px-4 py-12 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-8" />
          </div>
          <h2 className="mt-5 font-display text-2xl font-bold">Часът е запазен!</h2>
          <div className="mt-5 rounded-2xl border border-border bg-card p-4 text-left">
            <p className="font-display text-lg font-bold">{date.split("-").reverse().join(".")} · {time} ч.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {[service?.name, bookedWith && `при ${bookedWith}`].filter(Boolean).join(" ")}
            </p>
            {bookedPair && (
              <p className="mt-2 text-sm">
                Записани сте двамата: <b>{name.trim()}</b> и <b>{bookedPair.second}</b>
                {bookedPair.plan.kind === "together" ? " — едновременно." : ` — един след друг (${time} и ${secondStart(time, bookedPair.plan, service?.duration_minutes ?? 30)}).`}
              </p>
            )}
            {(t?.address ?? t?.city) && <p className="mt-1 text-sm text-muted-foreground">{t?.address ?? t?.city}</p>}
          </div>
          {remind && ics && (
            <>
              {inApp ? (
                // Instagram/Facebook can't add to the calendar: go to a page whose address opens fine in Safari.
                <Link to="/remind" search={remind} replace className="btn-primary mt-6 w-full gap-2">
                  <BellRing className="size-5" />Напомни ми
                </Link>
              ) : (
                <a className="btn-primary mt-6 w-full gap-2" href={ics}><BellRing className="size-5" />Напомни ми</a>
              )}
              <p className="mt-2 text-xs text-muted-foreground">Добавя часа в календара — ще ти напомни ден преди и час преди.</p>
            </>
          )}
          {book.data && (
            <Link to="/cancel/$id" params={{ id: book.data.booking_id }} search={{ t: book.data.tenant_id }} className="mt-6 block text-sm text-muted-foreground underline">
              Не можеш да дойдеш? Откажи часа
            </Link>
          )}
          <button className="mt-4 text-sm font-semibold text-primary" onClick={() => { book.reset(); setTime(""); setBookedPair(null); }}>Нова резервация</button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-32">
      <AppHeader mode="client" tenantId={tid} />
      <main className="mx-auto max-w-xl space-y-8 px-4 py-6">
        {isDemoSlug(slug) && (
          <p className="rounded-2xl border border-primary/30 bg-accent px-4 py-3 text-sm">
            <b>Демо салон.</b> Това не е истински салон — показва как изглежда Primo за клиентите.
          </p>
        )}
        {t && (
          <section className="overflow-hidden rounded-2xl border border-border bg-card">
            {t.image_url && /^https:\/\//.test(t.image_url)
              ? <img src={t.image_url} alt="" referrerPolicy="no-referrer" className="h-44 w-full object-cover" />
              : <LetterCover name={t.name} className="h-32 w-full" />}
            <div className="p-4">
            <p className="text-xs font-semibold text-muted-foreground">{cat.one}</p>
            <div className="flex items-start justify-between gap-3">
              <h1 className="font-display text-xl font-extrabold leading-tight">{t.name}</h1>
              <button onClick={() => void toggleFav()} aria-label={isFav ? "Махни от любими" : "Добави в любими"}
                className={`grid size-10 shrink-0 place-items-center rounded-full border border-border ${isFav ? "text-primary" : "text-muted-foreground"}`}>
                <Heart className="size-5" fill={isFav ? "currentColor" : "none"} />
              </button>
            </div>
            {!!reviews.data?.length && (
              <p className="mt-1 flex items-center gap-1 text-sm font-bold"><Star className="size-4" fill="currentColor" />{avg.toFixed(1)}
                <span className="font-normal text-muted-foreground">({reviews.data.length} отзива)</span></p>
            )}
            {(t.address ?? t.city) && <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" />{t.address ?? t.city}</p>}
            {status && <p className={`mt-1 text-sm font-semibold ${status.open ? "text-success" : "text-muted-foreground"}`}>{status.text}</p>}
            <details className="group mt-2">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-primary">
                Работно време <ChevronDown className="size-4 transition group-open:rotate-180" />
              </summary>
              <ul className="mt-2 space-y-1 text-sm">
                {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
                  const b = dayBounds(t.daily_schedule, wd);
                  const isToday = wd === sofiaParts().weekday;
                  return (
                    <li key={wd} className={`flex justify-between ${isToday ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                      <span>{WEEKDAYS[wd]}</span><span>{b ? `${toHHMM(b[0])} – ${toHHMM(b[1])}` : "Почивен ден"}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
            </div>
          </section>
        )}

        <section>
          <h2 className="section-title">1. Услуга</h2>
          {tenant.error && <p className="text-destructive">Салонът не е намерен.</p>}
          {(tenant.isLoading || services.isLoading) && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-20" />)}</div>}
          {services.error && <p className="text-destructive">{(services.error as Error).message}</p>}
          <div className="space-y-2">
            {services.data?.map((s) => (
              <button key={s.id} onClick={() => setServiceId(String(s.id))} className="choice" data-active={serviceId === String(s.id)}>
                <div className="flex-1 text-left">
                  <p className="font-semibold">{s.name}</p>
                  <p className="flex items-center gap-1 text-sm text-muted-foreground"><Clock className="size-3.5" />{s.duration_minutes} мин</p>
                </div>
                <span className="font-display font-bold">{formatPrice(s.price_bgn)}</span>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="section-title">2. {cat.staff}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {barbers.length > 1 && (
              <button onClick={() => setStaffId(ANY)} className="choice !items-start gap-3 text-left" data-active={anyBarber}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Users className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Без предпочитание</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">Първият свободен — най-много свободни часове</span>
                </span>
              </button>
            )}
            {barbers.map((b) => (
              <div key={b.id} className="relative">
                <button onClick={() => setStaffId(String(b.id))} className="choice !items-start gap-3 pb-9 text-left" data-active={staffId === String(b.id)}>
                  <StaffAvatar name={b.name} url={b.avatar_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{b.name}</span>
                    {b.bio?.trim() && <span className="mt-0.5 block text-sm text-muted-foreground line-clamp-3">{b.bio}</span>}
                  </span>
                </button>
                <Link to="/pro/$id" params={{ id: String(b.id) }} className="absolute bottom-3 left-[4.25rem] text-xs font-semibold text-primary">Профил и работа →</Link>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="section-title">3. Дата и час</h2>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2" role="listbox" aria-label="Дата">
            {days.map((d) => {
              const closed = dayClosed(d.date);
              return (
                <button key={d.date} role="option" aria-selected={date === d.date} onClick={() => setDate(d.date)}
                  className="slot !flex !h-auto min-w-[3.75rem] shrink-0 !flex-col !items-center !gap-0 !rounded-2xl !py-2" data-active={date === d.date} style={closed ? { opacity: 0.45 } : undefined}>
                  <span className="text-xs">{d.label}</span>
                  <span className="font-display text-lg font-bold leading-tight">{d.day}</span>
                  {closed && <span className="text-[10px]">почива</span>}
                </button>
              );
            })}
          </div>
          <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            Друга дата:
            <input type="date" className="field !h-9 !w-auto !text-sm" value={date} min={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
          <button type="button" role="switch" aria-checked={forTwo} onClick={() => { setForTwo((v) => !v); setTime(""); }}
            className="chip mt-3 gap-1.5" data-active={forTwo}>
            <Users className="size-4" />{forTwo ? "Час за двама ✓" : "Час за двама"}
          </button>
          {forTwo && (
            <p className="mt-2 text-xs text-muted-foreground">
              {anyBarber ? "Показваме часове, в които двама специалисти са свободни едновременно, или един може да ви поеме един след друг." : `Един след друг при избрания специалист — нужно е двойно време (${(service?.duration_minutes ?? 30) * 2} мин).`}
            </p>
          )}
          {dayOff ? (
            <p className="mt-3 rounded-2xl bg-muted p-4 text-center font-semibold text-muted-foreground">Почивен ден</p>
          ) : !serviceId || !staffId ? (
            <p className="mt-3 text-sm text-muted-foreground">Избери услуга и {cat.staff.toLowerCase()}, за да видиш свободните часове.</p>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {shown.map((s) => (
                <button key={s.time} disabled={!s.available} onClick={() => setTime(s.time)} className="slot" data-active={time === s.time}>{s.time}</button>
              ))}
              {shown.every((s) => !s.available) && (tid ? (
                <WaitlistOffer tenantId={tid} staffId={anyBarber ? null : staffId} serviceId={serviceId || null} date={date}
                  dateLabel={`${date.slice(8, 10)}.${date.slice(5, 7)}`} name={name} phone={phone} onName={setName} onPhone={setPhone} />
              ) : <p className="col-span-4 text-sm text-muted-foreground">Няма свободни часове за този ден.</p>)}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="section-title">4. Твоите данни</h2>
          <input className="field" placeholder="Твоето име" autoComplete="name" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} />
          {forTwo && <input className="field" placeholder="Име на втория човек" value={secondName} maxLength={MAX_NAME} onChange={(e) => setSecondName(e.target.value)} />}
          <input className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="Телефон, напр. 088 812 3456" value={phone} maxLength={20} aria-invalid={phoneTouched && !phoneValid} onBlur={() => setPhoneTouched(true)} onChange={(e) => setPhone(e.target.value)} />
          <input className="hp-field" name="website_hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} />
          {(phoneTouched || phone.replace(/\D/g, "").length >= 10) && !phoneValid && <p className="text-sm text-destructive">{PHONE_ERR}</p>}
          {book.error && <p className="text-sm text-destructive">{(book.error as Error).message}</p>}
        </section>
        {!!reviews.data?.length && (
          <section>
            <h2 className="section-title flex items-center gap-2">
              Отзиви <span className="inline-flex items-center gap-1 text-primary"><Star className="size-4" fill="currentColor" />{avg.toFixed(1)}</span>
              <span className="text-sm font-normal text-muted-foreground">({reviews.data.length})</span>
            </h2>
            <p className="-mt-2 mb-3 text-xs text-muted-foreground">Само от клиенти с реална резервация.</p>
            <ul className="space-y-2">
              {reviews.data.slice(0, 6).map((r) => (
                <li key={r.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex text-primary">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className="size-3.5" fill={n <= r.rating ? "currentColor" : "none"} />)}</span>
                    <span className="text-xs text-muted-foreground">{formatReviewDate(r.created_at)}</span>
                  </div>
                  {r.comment && <p className="mt-2 text-sm">{r.comment}</p>}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {[r.client_first_name, barbers.find((b) => String(b.id) === String(r.staff_id))?.name && `при ${barbers.find((b) => String(b.id) === String(r.staff_id))!.name}`].filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/90 p-4 backdrop-blur-xl">
        <div className="mx-auto max-w-xl">
          <button className="btn-primary w-full gap-2" disabled={!ready || book.isPending} onClick={() => { if (!book.isPending) book.mutate(); }}>
            {book.isPending ? <><Loader2 className="size-4 animate-spin" />Запазване…</> : "Запази час"}
          </button>
          <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
            С „Запази час“ приемаш <Link to="/privacy" className="underline">Политиката за поверителност</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
