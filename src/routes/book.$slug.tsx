import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueries, useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CalendarPlus, Check, ChevronDown, Clock, Loader2, MapPin, Users } from "lucide-react";
import { NotificationInstallButton } from "@/components/NotificationInstallButton";
import { InstallAppButton } from "@/components/InstallAppButton";
import { calendarFileUrl, googleCalendarUrl } from "@/lib/calendar";
import { detectInApp, externalBrowserUrl, type InApp } from "@/lib/inapp";
import { clean, cooldownLeft, isBot, markBooking, MAX_NAME, readLastBooking } from "@/lib/antispam";
import { buildAnySlots, dayBounds, dayScheduleFor, daySlots, nextDays, openStatus, toHHMM, type SlotOption } from "@/lib/slots";
import { AppHeader } from "@/components/AppHeader";
import { fetchServices, fetchStaff, formatPrice, supabase, fetchTenantBySlug, fetchBusy, fetchShopPage, prefetch, todayStr } from "@/lib/supabase";
import { sofiaParts, sofiaToUtc } from "@/lib/time";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";
import { StaffAvatar } from "@/components/StaffAvatar";
import { planOf } from "@/lib/plans";

export const Route = createFileRoute("/book/$slug")({
  loader: async ({ params }) => {
    const page = await prefetch(() => fetchShopPage(params.slug));
    return page ?? { tenant: null, services: null, staff: null };
  },
  head: ({ loaderData }) => {
    const t = loaderData?.tenant;
    const name = t?.name ?? "бръснарница";
    const where = t?.address ?? t?.city ?? "";
    const title = `Запази час — ${name}`;
    const description = t
      ? `Онлайн резервация в ${name}${where ? `, ${where}` : ""}. Избери услуга, бръснар и свободен час.`
      : "Онлайн резервация за бръснарница. Избери услуга, бръснар и свободен час.";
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
  const [staffId, setStaffId] = useState<string>("");
  const [date, setDate] = useState(todayStr());
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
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
      setBookedStaffId(booked);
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
  useEffect(() => {
    if (time && !slots.find((s) => s.time === time && s.available)) setTime("");
  }, [slots, time]);
  const days = useMemo(() => nextDays(todayStr(), 14), []);
  const dayClosed = (d: string) =>
    barber ? !dayScheduleFor(d, scheduleOf(barber)).active
      : barbers.length ? barbers.every((b) => !dayScheduleFor(d, scheduleOf(b)).active)
      : !dayScheduleFor(d, t?.daily_schedule).active;
  const status = t ? openStatus(t.daily_schedule) : null;

  const phoneClean = normalizeBgPhone(phone);
  const phoneValid = phoneClean !== null;
  const [phoneTouched, setPhoneTouched] = useState(false);
  const ready = !dayOff && phoneValid && serviceId && staffId && date && time && name.trim() && phone.trim();

  if (book.isSuccess)
    return (
      <div className="min-h-screen">
        <AppHeader mode="client" tenantId={tid} />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-8" />
          </div>
          <h2 className="mt-6 font-display text-2xl font-bold">Часът е запазен!</h2>
          <p className="mt-2 text-muted-foreground">{date.split("-").reverse().join(".")} в {time} ч.{bookedWith && <> при <b className="text-foreground">{bookedWith}</b></>}. Очакваме те, {name}.</p>
          {t && service && (() => {
            const ics = calendarFileUrl({ shop: t.slug, service: String(service.id), start: sofiaToUtc(date, time), staff: bookedStaffId });
            const href = inApp ? externalBrowserUrl(new URL(ics, window.location.origin).toString(), inApp) : ics;
            return (
              <div className="mt-6 grid gap-2">
                <a className="btn-primary w-full gap-2" href={href}>
                  <CalendarPlus className="size-5" />{inApp ? `Добави в календара (отваря ${inApp.ios ? "Safari" : "Chrome"})` : "Добави в календара"}
                </a>
                {inApp ? (
                  <p className="rounded-xl bg-muted p-3 text-left text-xs text-muted-foreground">
                    Отвори ли се в {inApp.app}? Ако бутонът не сработи, натисни <b className="text-foreground">⋯</b> горе вдясно →{" "}
                    <b className="text-foreground">„Отвори във {inApp.ios ? "Safari" : "външен браузър"}“</b>. Часът ти вече е запазен.
                  </p>
                ) : (
                  <a className="text-sm font-semibold text-primary" target="_blank" rel="noreferrer"
                    href={googleCalendarUrl({ start: new Date(sofiaToUtc(date, time)), minutes: service.duration_minutes, shop: t.name, service: service.name, barber: bookedWith, address: t.address ?? t.city ?? undefined })}>
                    или в Google Календар
                  </a>
                )}
                <p className="text-xs text-muted-foreground">Телефонът ще ти напомни ден преди и 1 час преди часа.</p>
              </div>
            );
          })()}
          {book.data && !inApp && <div className="mt-6 space-y-3" aria-live="polite"><NotificationInstallButton booking={book.data} /></div>}
          <InstallAppButton className="mt-4" />
          <button className="btn-primary mt-8" onClick={() => { book.reset(); setTime(""); }}>Нова резервация</button>
        </main>
      </div>
    );

  return (
    <div className="min-h-screen pb-32">
      <AppHeader mode="client" tenantId={tid} />
      <main className="mx-auto max-w-xl space-y-8 px-4 py-6">
        {t && (
          <section className="rounded-2xl border border-border bg-card p-4">
            {(t.address ?? t.city) && <p className="flex items-start gap-1.5 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" />{t.address ?? t.city}</p>}
            {status && <p className={`mt-2 text-sm font-semibold ${status.open ? "text-primary" : "text-muted-foreground"}`}>{status.text}</p>}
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
          </section>
        )}

        <section>
          <h2 className="section-title">1. Услуга</h2>
          {tenant.error && <p className="text-destructive">Бръснарницата не е намерена.</p>}
          {(tenant.isLoading || services.isLoading) && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-20" />)}</div>}
          {services.error && <p className="text-destructive">{(services.error as Error).message}</p>}
          <div className="space-y-2">
            {services.data?.map((s) => (
              <button key={s.id} onClick={() => setServiceId(String(s.id))} className="choice" data-active={serviceId === String(s.id)}>
                <div className="flex-1 text-left">
                  <p className="font-semibold">{s.name}</p>
                  <p className="flex items-center gap-1 text-sm text-muted-foreground"><Clock className="size-3.5" />{s.duration_minutes} мин</p>
                </div>
                <span className="font-display font-bold text-primary">{formatPrice(s.price_bgn)}</span>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="section-title">2. Бръснар</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {barbers.length > 1 && (
              <button onClick={() => setStaffId(ANY)} className="choice !items-start gap-3 text-left" data-active={anyBarber}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Users className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Без предпочитание</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">Първият свободен бръснар — най-много свободни часове</span>
                </span>
              </button>
            )}
            {barbers.map((b) => (
              <button key={b.id} onClick={() => setStaffId(String(b.id))} className="choice !items-start gap-3 text-left" data-active={staffId === String(b.id)}>
                <StaffAvatar name={b.name} url={b.avatar_url} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{b.name}</span>
                  {b.bio?.trim() && <span className="mt-0.5 block text-sm text-muted-foreground line-clamp-3">{b.bio}</span>}
                </span>
              </button>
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
          {dayOff ? (
            <p className="mt-3 rounded-xl bg-muted p-4 text-center font-semibold text-muted-foreground">Почивен ден</p>
          ) : !serviceId || !staffId ? (
            <p className="mt-3 text-sm text-muted-foreground">Избери услуга и бръснар, за да видиш свободните часове.</p>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {slots.map((s) => (
                <button key={s.time} disabled={!s.available} onClick={() => setTime(s.time)} className="slot" data-active={time === s.time}>{s.time}</button>
              ))}
              {slots.every((s) => !s.available) && <p className="col-span-4 text-sm text-muted-foreground">Няма свободни часове за този ден.</p>}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="section-title">4. Твоите данни</h2>
          <input className="field" placeholder="Твоето име" autoComplete="name" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} />
          <input className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="Телефон, напр. 088 812 3456" value={phone} maxLength={20} aria-invalid={phoneTouched && !phoneValid} onBlur={() => setPhoneTouched(true)} onChange={(e) => setPhone(e.target.value)} />
          <input className="hp-field" name="website_hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} />
          {(phoneTouched || phone.replace(/\D/g, "").length >= 10) && !phoneValid && <p className="text-sm text-destructive">{PHONE_ERR}</p>}
          {book.error && <p className="text-sm text-destructive">{(book.error as Error).message}</p>}
        </section>
      </main>
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/90 p-4 backdrop-blur-xl">
        <div className="mx-auto max-w-xl">
          <button className="btn-primary w-full gap-2" disabled={!ready || book.isPending} onClick={() => { if (!book.isPending) book.mutate(); }}>
            {book.isPending ? <><Loader2 className="size-4 animate-spin" />Запазване…</> : "Запази час"}
          </button>
        </div>
      </div>
    </div>
  );
}
