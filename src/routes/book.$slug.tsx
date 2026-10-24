import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Bell, Check, Clock, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { enableBookingPush, isIOSNotStandalone, type PushBooking, type PushState } from "@/lib/push";
import { getPushPublicKey, savePushSubscription } from "@/lib/push.functions";
import { clean, cooldownLeft, isBot, markBooking, MAX_NAME, readLastBooking } from "@/lib/antispam";
import { buildFixedSlots, buildSlots, dayScheduleFor } from "@/lib/slots";
import { AppHeader } from "@/components/AppHeader";
import { fetchServices, fetchStaff, formatBGN, supabase, fetchTenantBySlug, fetchBusy, todayStr } from "@/lib/supabase";
import { StaffAvatar } from "@/components/StaffAvatar";
import { planOf } from "@/lib/plans";

export const Route = createFileRoute("/book/$slug")({
  head: () => ({
    meta: [
      { title: "Запази час — Gentlemen's Barber Sofia" },
      { name: "description", content: "Резервирай час за подстригване и бръснене в Gentlemen's Barber Sofia." },
      { property: "og:title", content: "Запази час — Gentlemen's Barber Sofia" },
      { property: "og:description", content: "Онлайн резервация за бръснарница в София." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BookingPage,
});

const PHONE_RE = /^(\+359|0)8[7-9]\d{7}$/;
const PHONE_ERR = "Моля, въведете валиден български телефонен номер (напр. 0888123456).";

function BookingPage() {
  const { slug } = Route.useParams();
  const tenant = useQuery({ queryKey: ["tenantSlug", slug], queryFn: () => fetchTenantBySlug(slug) });
  const tid = tenant.data?.id;
  const services = useQuery({ queryKey: ["services", tid], queryFn: () => tid ? fetchServices(tid) : Promise.resolve([]), enabled: !!tid });
  const staff = useQuery({ queryKey: ["staff", tid], queryFn: () => tid ? fetchStaff(tid) : Promise.resolve([]), enabled: !!tid });
  const [serviceId, setServiceId] = useState<string>("");
  const [staffId, setStaffId] = useState<string>("");
  const [date, setDate] = useState(todayStr());
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [pushState, setPushState] = useState<PushState>("idle");
  const [pushError, setPushError] = useState("");
  const getKey = useServerFn(getPushPublicKey);
  const savePush = useServerFn(savePushSubscription);
  const requestPush = async (booking: PushBooking) => {
    setPushState("pending");
    setPushError("");
    try { setPushState(await enableBookingPush(booking, getKey, savePush)); }
    catch { setPushState("error"); setPushError("Часът е запазен, но известията не бяха включени."); }
  };

  const book = useMutation({
    mutationFn: async () => {
      if (isBot(hp)) return null; // silent reject; never request push permission
      if (!tid) throw new Error("Изберете салон.");
      const left = cooldownLeft(readLastBooking());
      if (left > 0) throw new Error(`Моля, изчакайте ${Math.ceil(left / 1000)} сек. преди нова резервация.`);
      const cleanName = clean(name, MAX_NAME);
      if (!cleanName) throw new Error("Въведете име.");
      if (!PHONE_RE.test(phone.replace(/\s+/g, ""))) throw new Error(PHONE_ERR);
      const bookingId = crypto.randomUUID();
      const { error } = await supabase.from("appointments").insert({
        id: bookingId,
        tenant_id: tid,
        service_id: serviceId,
        staff_id: staffId,
        client_name: cleanName,
        client_phone: phoneClean,
        start_time: new Date(`${date}T${time}:00`).toISOString(),
        status: "confirmed",
      });
      if (error) throw new Error(error.message);
      markBooking();
      return { booking_id: bookingId, tenant_id: tid, phone_number: phoneClean };
    },
    onSuccess: (booking) => { if (booking) void requestPush(booking); },
  });

  const t = tenant.data;
  // Only barbers the salon pays for are bookable.
  const barbers = (staff.data ?? []).filter((x) => x.active !== false).slice(0, planOf(t?.plan_type).maxStaff);
  const barber = barbers.find((x) => String(x.id) === staffId);
  const day = dayScheduleFor(date, barber?.schedule ?? t?.daily_schedule);
  const dayOff = !day.active;
  const service = services.data?.find((x) => String(x.id) === serviceId);
  const busy = useQuery({
    queryKey: ["busy", tid, staffId, date],
    queryFn: () => tid ? fetchBusy(tid, staffId, date) : Promise.resolve([]),
    enabled: !!tid && !!staffId && !dayOff,
  });
  const now = new Date();
  const slots = useMemo(() => {
    const common = {
      duration: service?.duration_minutes ?? 30,
      busy: busy.data ?? [],
      minStart: date === todayStr() ? now.getHours() * 60 + now.getMinutes() : -1,
    };
    return day.slots?.length
      ? buildFixedSlots({ times: day.slots, ...common })
      : buildSlots({ open: day.open_time, close: day.close_time, interval: 30, ...common });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.open_time, day.close_time, day.slots?.join(","), service, busy.data, date]);
  useEffect(() => {
    if (time && !slots.find((s) => s.time === time && s.available)) setTime("");
  }, [slots, time]);

  const phoneClean = phone.replace(/\s+/g, "");
  const phoneValid = PHONE_RE.test(phoneClean);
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
          <p className="mt-2 text-muted-foreground">{date} в {time} ч. Очакваме те, {name}.</p>
          {book.data && <div className="mt-6 space-y-3" aria-live="polite">
            {pushState === "pending" && <p className="flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Включване на известия…</p>}
            {pushState === "enabled" && <p className="text-primary">Известията са включени.</p>}
            {pushState === "denied" && <p className="text-sm text-muted-foreground">Известията са блокирани в настройките на браузъра.</p>}
            {pushState === "unsupported" && <p className="text-sm text-muted-foreground">{isIOSNotStandalone() ? "За да получавате известия на iPhone, натиснете бутона Споделяне (Share) и изберете Добави към началния екран (Add to Home Screen)." : "Този браузър не поддържа push известия. На iPhone отворете приложението от началния екран."}</p>}
            {pushError && <p className="text-sm text-muted-foreground">{pushError}</p>}
            {(pushState === "idle" || pushState === "error") && <Button variant="outline" onClick={() => { if (book.data) void requestPush(book.data); }}><Bell />Включи известия</Button>}
          </div>}
          <button className="btn-primary mt-8" onClick={() => { book.reset(); setTime(""); }}>Нова резервация</button>
        </main>
      </div>
    );

  return (
    <div className="min-h-screen pb-32">
      <AppHeader mode="client" tenantId={tid} />
      <main className="mx-auto max-w-xl space-y-8 px-4 py-6">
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
                <span className="font-display font-bold text-primary">{formatBGN(s.price_bgn)}</span>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="section-title">2. Бръснар</h2>
          <div className="grid gap-2 sm:grid-cols-2">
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
          <input type="date" className="field" value={date} min={todayStr()} onChange={(e) => setDate(e.target.value)} />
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
          <input className="field" placeholder="Име" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} />
          <input className="field" type="tel" inputMode="tel" placeholder="0888123456" value={phone} maxLength={16} aria-invalid={phoneTouched && !phoneValid} onBlur={() => setPhoneTouched(true)} onChange={(e) => setPhone(e.target.value)} />
          <input className="hp-field" name="website_hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} />
          {(phoneTouched || phone.length >= 10) && !phoneValid && <p className="text-sm text-destructive">{PHONE_ERR}</p>}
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
