import { canAddStaff, formatEUR, staffOverLimit, paymentLink, planOf, PLANS, yearlyPrice, type PlanId } from "@/lib/plans";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { BellRing, Check, Clock, Hourglass, LogOut, Pencil, Phone, Plus, ShieldCheck, Trash2, X , UserX } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_WEEK, HALF_HOURS, type DaySchedule, type WeekSchedule } from "@/lib/slots";
import { AppHeader } from "@/components/AppHeader";
import { ImageInput } from "@/components/ImageInput";
import { StaffAvatar } from "@/components/StaffAvatar";
import { sendOwnerNotification } from "@/lib/push";
import { describeDelivery } from "@/lib/push-schema";
import type { Appointment, Service, Staff, Tenant } from "@/lib/supabase";
import { sofiaParts, sofiaTime } from "@/lib/time";
import { loadOwner, type Owner } from "@/lib/owner";
import { ManualBooking } from "@/components/admin/ManualBooking";
import { OwnerAlerts } from "@/components/admin/OwnerAlerts";
import { AskForReview } from "@/components/admin/AskForReview";
import { newIds } from "@/lib/owner-alerts";
import { fetchClientHistory, phoneKey, summarizeClients } from "@/lib/clients";
import { ClientBadge } from "@/components/admin/ClientBadge";
import { SeriesControls, useSeriesTopUp } from "@/components/admin/SeriesControls";
import { WaitlistPanel } from "@/components/admin/WaitlistPanel";
import { MonthlyReport } from "@/components/admin/MonthlyReport";
import { CATEGORIES, isCategory } from "@/lib/categories";
import { fetchStaffInvites, saveStaffExtras, unlinkStaff } from "@/lib/staff";
import { PortfolioEditor } from "@/components/admin/PortfolioEditor";
import { StaffDashboard } from "@/components/admin/StaffDashboard";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";
import {
  fetchAppointments, fetchServices, fetchStaff, fetchTenant, formatPrice, signOutOwner, supabase, todayStr,
} from "@/lib/supabase";

/** Hour rows 08–20 (extended to cover any booking), each with its appointments. */
function hourRows(list: Appointment[]) {
  const hourOf = (a: Appointment) => Math.floor(sofiaParts(a.start_time).minutes / 60);
  const hs = list.map(hourOf);
  const from = Math.min(8, ...hs), to = Math.max(20, ...hs);
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const h = from + i;
    return { hour: `${String(h).padStart(2, "0")}:00`, items: list.filter((a) => hourOf(a) === h) };
  });
}

export const Route = createFileRoute("/admin/")({
  ssr: false,
  beforeLoad: async () => {
    const owner = await loadOwner();
    if (!owner) throw redirect({ to: "/admin/login" });
    if (!owner.tenant && owner.superAdmin) throw redirect({ to: "/admin/approvals" });
    return { owner };
  },
  head: () => ({
    meta: [
      { title: "Табло — график за деня" },
      { name: "description", content: "Дневен график на часовете на екипа." },
      { property: "og:title", content: "Табло — график за деня" },
      { property: "og:description", content: "Управление на резервациите за деня." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

const STATUS: Record<string, string> = { confirmed: "Потвърдена", completed: "Завършена", canceled: "Отказана", no_show: "Не дойде" };
const DAYS = [
  { v: 1, l: "Пн" }, { v: 2, l: "Вт" }, { v: 3, l: "Ср" }, { v: 4, l: "Чт" },
  { v: 5, l: "Пт" }, { v: 6, l: "Сб" }, { v: 0, l: "Нд" },
];

function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await qc.cancelQueries();
    qc.clear();
    await signOutOwner();
    navigate({ to: "/admin/login", replace: true });
  };
}

function AdminPage() {
  const { owner } = Route.useRouteContext();
  if (owner.tenant?.status === "approved") return <Dashboard tenantId={owner.tenant.id} superAdmin={owner.superAdmin} />;
  if (!owner.tenant && owner.staff.length) return <StaffDashboard staff={owner.staff} />;
  return <StatusScreen owner={owner} />;
}

function StatusScreen({ owner }: { owner: Owner }) {
  const logout = useLogout();
  const t = owner.tenant;
  const title = !t ? "Няма салон към този профил" : t.status === "rejected" ? "Заявката е отказана" : "Салонът чака одобрение";
  const text = !t
    ? "Регистрирайте салон, за да получите достъп до панела."
    : t.status === "rejected"
      ? "Свържете се с нас, ако смятате, че това е грешка."
      : "Ще можете да управлявате салона и да приемате резервации веднага след като администратор го одобри.";
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 text-center">
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-card text-primary"><Hourglass className="size-7" /></div>
      <h1 className="mt-5 font-display text-xl font-bold">{title}</h1>
      {t && <p className="mt-2 text-lg font-semibold">{t.name}</p>}
      <p className="mt-3 text-sm text-muted-foreground">{text}</p>
      <p className="mt-2 text-xs text-muted-foreground">{owner.email}</p>
      {!t && <Link to="/register-shop" className="btn-primary mt-6 w-full">Регистрирай салон</Link>}
      <button className="slot mt-3 w-full gap-2" onClick={logout}><LogOut className="size-4" />Изход</button>
    </main>
  );
}

function Dashboard({ tenantId, superAdmin }: { tenantId: string; superAdmin: boolean }) {
  const qc = useQueryClient();
  const logout = useLogout();
  const [tab, setTab] = useState<"schedule" | "report" | "services" | "staff" | "hours" | "profile">("schedule");
  const [date, setDate] = useState(todayStr());
  const [staffId, setStaffId] = useState("all");
  const staff = useQuery({ queryKey: ["staff", tenantId], queryFn: () => fetchStaff(tenantId) });
  const [adding, setAdding] = useState(false);
  const series = useSeriesTopUp(tenantId);
  const tenantInfo = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  const appts = useQuery({
    queryKey: ["appts", tenantId, date, staffId],
    queryFn: () => fetchAppointments(date, staffId, tenantId),
    refetchInterval: 30_000, // new online bookings show up on their own
  });
  // A booking that appears while the panel is open: toast + short sound.
  const seen = useRef<{ key: string; list: Appointment[] } | null>(null);
  useEffect(() => {
    const key = `${date}|${staffId}`;
    const list = appts.data;
    if (!list) return;
    const fresh = seen.current?.key === key ? newIds(seen.current.list, list) : [];
    seen.current = { key, list };
    if (fresh.length) {
      for (const a of fresh) toast.success(`Нова резервация: ${a.client_name}, ${sofiaTime(a.start_time)}`, { description: [a.services?.name, a.staff?.name].filter(Boolean).join(" · "), duration: 10000 });
      beep();
    }
  }, [appts.data, date, staffId]);

  const history = useQuery({
    queryKey: ["clientHistory", tenantId, (appts.data ?? []).map((a) => a.client_phone).join(",")],
    queryFn: () => fetchClientHistory(tenantId, (appts.data ?? []).map((a) => a.client_phone)),
    enabled: !!appts.data?.length,
    staleTime: 60_000,
  });
  const clientStats = summarizeClients(history.data ?? []);
  const update = useMutation({
    mutationFn: async ({ id, status }: { id: string | number; status: string }) => {
      const { error } = await supabase.from("appointments").update({ status }).eq("id", id).eq("tenant_id", tenantId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["appts"] }),
  });

  // Owner-initiated reminder: any error or non-200 response surfaces verbatim in a toast.
  const notify = useMutation({
    mutationFn: async (a: Appointment) => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Необходим е вход.");
      const time = sofiaTime(a.start_time);
      return sendOwnerNotification({ tenant_id: tenantId, phone_number: a.client_phone ?? "", message: `Напомняне за вашия час: ${date} в ${time}.`, accessToken: token });
    },
    onSuccess: ({ sent, results }) => {
      const description = results.map(describeDelivery).join("\n");
      if (sent > 0) toast.success("Известието е прието за доставка.", { description, duration: 8000 });
      else toast.error("Известието е отказано от всички устройства.", { description, duration: 12000 });
    },
    onError: (err) => toast.error("Грешка при изпращане на известието", { description: (err as Error).message }),
  });

  return (
    <div className="min-h-screen pb-10">
      <AppHeader mode="admin" tenantId={tenantId} />
      <main className="mx-auto max-w-xl px-4 py-5">
        {superAdmin && (
          <Link to="/admin/approvals" className="mb-3 flex items-center gap-2 rounded-full border border-primary/40 bg-card px-4 py-3 text-sm font-semibold text-primary">
            <ShieldCheck className="size-4" />Одобрение на салони
          </Link>
        )}
        <SubscriptionBanner tenantId={tenantId} />
        <div className="flex gap-2">
          <div className="no-scrollbar flex min-w-0 flex-1 gap-0.5 overflow-x-auto rounded-full border border-border bg-card p-1 text-xs sm:text-sm">
            <button className="slot !h-9 shrink-0 !border-0 !px-3" data-active={tab === "schedule"} onClick={() => setTab("schedule")}>График</button>
            <button className="slot !h-9 shrink-0 !border-0 !px-3" data-active={tab === "report"} onClick={() => setTab("report")}>Отчет</button>
            <button className="slot !h-9 shrink-0 !border-0 !px-3" data-active={tab === "services"} onClick={() => setTab("services")}>Услуги</button>
            <button className="slot !h-9 shrink-0 !border-0 !px-3" data-active={tab === "staff"} onClick={() => setTab("staff")}>Екип</button>
            <button className="slot !h-9 shrink-0 !border-0 !px-3" data-active={tab === "hours"} onClick={() => setTab("hours")}>Часове</button>
            <button className="slot !h-9 shrink-0 !border-0 !px-3" data-active={tab === "profile"} onClick={() => setTab("profile")}>Профил</button>
          </div>
          <button onClick={logout} className="grid size-11 place-items-center rounded-full bg-card text-muted-foreground" aria-label="Изход">
            <LogOut className="size-4" />
          </button>
        </div>

        {tab === "report" ? (
          <MonthlyReport tenantId={tenantId} />
        ) : tab === "staff" ? (
          <StaffManager tenantId={tenantId} />
        ) : tab === "services" ? (
          <ServicesManager tenantId={tenantId} />
        ) : tab === "profile" ? (
          <ProfileSettings tenantId={tenantId} />
        ) : tab === "hours" ? (
          <HoursSettings tenantId={tenantId} />
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
              <select className="field" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="all">Целият екип</option>
                {staff.data?.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
              </select>
            </div>

            <OwnerAlerts tenantId={tenantId} />
            {adding ? <ManualBooking tenantId={tenantId} date={date} onClose={() => setAdding(false)} /> : (
              <button className="btn-primary mt-3 w-full gap-2" onClick={() => setAdding(true)}><Plus className="size-4" />Добави час (телефон / от улицата)</button>
            )}
            {tenantInfo.data && (
              <WaitlistPanel tenantId={tenantId} date={date} staffId={staffId} salonName={tenantInfo.data.name} slug={tenantInfo.data.slug}
                freedTimes={(appts.data ?? []).filter((a) => (a.status === "canceled" || a.status === "cancelled") && Date.parse(a.start_time) > Date.now()).map((a) => sofiaTime(a.start_time))} />
            )}

            <p className="eyebrow mt-6">{appts.data?.length ?? 0} часа</p>
            {appts.isLoading && <p className="mt-4 text-muted-foreground">Зареждане…</p>}
            {appts.error && <p className="mt-4 text-destructive">{(appts.error as Error).message}</p>}
            {appts.data?.length === 0 && <p className="mt-10 text-center text-muted-foreground">Няма часове за този ден.</p>}
            {update.error && <p className="mt-2 text-sm text-destructive">{(update.error as Error).message}</p>}

            <div className="mt-3 space-y-1">
              {hourRows(appts.data ?? []).map(({ hour, items }) => (
                <div key={hour} className="flex gap-3 border-t border-border pt-2">
                  <p className={`w-12 shrink-0 pt-1 font-display text-sm font-bold tabular-nums ${items.length ? "text-primary" : "text-muted-foreground"}`}>{hour}</p>
                  <ul className="min-w-0 flex-1 space-y-2 pb-2">
                    {items.length === 0 && <li className="py-1 text-xs text-muted-foreground">свободно</li>}
                    {items.map((a) => (
                <li key={a.id} className="card-appt" data-status={a.status}>
                  <div className="flex items-start gap-4">
                    <p className="font-display text-2xl font-bold tabular-nums">
                      {sofiaTime(a.start_time)}
                    </p>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-semibold">{a.client_name}</p>
                        <span className="badge" data-status={a.status}>{STATUS[a.status] ?? a.status}</span>
                      </div>
                      {a.client_phone ? (
                        <a href={`tel:${a.client_phone}`} className="mt-0.5 inline-flex items-center gap-1 text-sm text-primary">
                          <Phone className="size-3.5" />{a.client_phone}
                        </a>
                      ) : <p className="mt-0.5 text-sm text-muted-foreground">без телефон</p>}
                      {a.client_phone && <ClientBadge stats={clientStats.get(phoneKey(a.client_phone))} />}
                      <p className="mt-2 text-sm text-muted-foreground">
                        {a.services?.name} · <span className="text-foreground">{a.services ? formatPrice(a.services.price_bgn) : ""}</span> · {a.staff?.name}
                      </p>
                      {a.series_id && (
                        <SeriesControls seriesId={a.series_id} intervalWeeks={series.data?.get(a.series_id)?.interval_weeks}
                          active={series.data?.get(a.series_id)?.active} canStop={a.status === "confirmed"} />
                      )}
                    </div>
                  </div>
                  {a.status === "completed" && (
                    <AskForReview appointmentId={String(a.id)} tenantId={tenantId} clientName={a.client_name} phone={a.client_phone || null} />
                  )}
                  {a.status === "confirmed" && (
                    <>
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <button className="btn-success" disabled={update.isPending} onClick={() => update.mutate({ id: a.id, status: "completed" })}>
                          <Check className="size-4" />Завършена
                        </button>
                        <button className="btn-danger" disabled={update.isPending} onClick={() => update.mutate({ id: a.id, status: "canceled" })}>
                          <X className="size-4" />Отказана
                        </button>
                      </div>
                      {Date.parse(a.start_time) < Date.now() && (
                        <button className="slot mt-2 w-full gap-2 text-sm text-destructive" disabled={update.isPending} onClick={() => update.mutate({ id: a.id, status: "no_show" })}>
                          <UserX className="size-4" />Не дойде
                        </button>
                      )}
                      {a.client_phone && <button className="slot mt-2 w-full gap-2 text-sm" disabled={notify.isPending} onClick={() => notify.mutate(a)}>
                        <BellRing className="size-4" />{notify.isPending && notify.variables?.id === a.id ? "Изпращане…" : "Напомни на клиента"}
                      </button>}
                    </>
                  )}
                </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function HoursSettings({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const tenant = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  const staff = useQuery({ queryKey: ["staff", tenantId], queryFn: () => fetchStaff(tenantId) });
  const [target, setTarget] = useState("shop");
  const [week, setWeek] = useState<WeekSchedule>(DEFAULT_WEEK);
  const [sel, setSel] = useState("1");
  const [custom, setCustom] = useState("");
  const member = staff.data?.find((s) => String(s.id) === target);

  useEffect(() => {
    const src = member?.schedule ?? tenant.data?.daily_schedule;
    setWeek({ ...DEFAULT_WEEK, ...(src ?? {}) });
  }, [tenant.data, member, target]);

  const resetMember = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("staff").update({ schedule: null }).eq("id", target).eq("tenant_id", tenantId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["staff"] }),
  });

  const day = week[sel]!;
  const times = day.slots?.length
    ? [...day.slots].sort()
    : HALF_HOURS.filter((t) => t >= day.open_time && t < day.close_time);
  const setDay = (k: string, patch: Partial<DaySchedule>) =>
    setWeek((w) => ({ ...w, [k]: { ...w[k]!, ...patch } }));
  const setTimes = (list: string[]) => {
    const s = [...new Set(list)].sort();
    setDay(sel, { slots: s, open_time: s[0] ?? day.open_time, close_time: s.at(-1) ?? day.close_time });
  };
  const toggle = (t: string) => setTimes(times.includes(t) ? times.filter((x) => x !== t) : [...times, t]);
  const grid = [...new Set([...HALF_HOURS, ...times])].sort();

  const save = useMutation({
    mutationFn: async () => {
      for (const d of DAYS) {
        const w = week[String(d.v)]!;
        if (w.active && w.slots && w.slots.length === 0) throw new Error(`${d.l}: изберете поне един час или го направете почивен.`);
      }
      const { error } = target === "shop"
        ? await supabase.from("tenants").update({ daily_schedule: week }).eq("id", tenantId)
        : await supabase.from("staff").update({ schedule: week }).eq("id", target).eq("tenant_id", tenantId);
      if (error?.message.includes("schedule")) throw new Error("Липсва колона за графика на екипа — изпълнете SQL скрипта.");
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tenant"] }); qc.invalidateQueries({ queryKey: ["staff"] }); },
  });

  return (
    <section className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 font-display font-bold"><Clock className="size-4 text-primary" />Часове за записване</h2>
      <label className="block space-y-1"><span className="eyebrow">График на</span>
        <select className="field" value={target} onChange={(e) => { setTarget(e.target.value); save.reset(); }}>
          <option value="shop">Целия салон (по подразбиране)</option>
          {staff.data?.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select></label>
      {target !== "shop" && (
        <p className="text-xs text-muted-foreground">
          {member?.schedule ? "Има собствен график." : "Използва графика на салона, докато не запазите собствен."}
          {member?.schedule && <button className="ml-2 text-primary underline" onClick={() => resetMember.mutate()}>Върни към графика на салона</button>}
        </p>
      )}
      <p className="text-sm text-muted-foreground">Изберете ден и маркирайте точните часове, в които клиентите могат да се запишат.</p>
      <div className="grid grid-cols-7 gap-1">
        {DAYS.map((d) => {
          const k = String(d.v);
          return (
            <button key={k} className="slot !px-0" data-active={sel === k} onClick={() => setSel(k)}>
              <span className={week[k]!.active ? "" : "line-through opacity-50"}>{d.l}</span>
            </button>
          );
        })}
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="size-4 accent-primary" checked={day.active} onChange={(e) => setDay(sel, { active: e.target.checked })} />
        Работен ден
      </label>
      {day.active ? (
        <>
          <div className="grid grid-cols-4 gap-2">
            {grid.map((t) => (
              <button key={t} className="slot" data-active={times.includes(t)} onClick={() => toggle(t)}>{t}</button>
            ))}
          </div>
          <div className="flex gap-2">
            <input type="time" className="field !h-11" value={custom} onChange={(e) => setCustom(e.target.value)} />
            <button className="slot shrink-0 gap-1" disabled={!custom} onClick={() => { setTimes([...times, custom]); setCustom(""); }}>
              <Plus className="size-4" />Друг час
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <button className="slot" onClick={() => setTimes([])}>Изчисти</button>
            <button className="slot" onClick={() => setWeek((w) => Object.fromEntries(Object.entries(w).map(([k, v]) =>
              [k, v.active ? { ...v, slots: times, open_time: day.open_time, close_time: day.close_time } : v])))}>
              Копирай към всички дни
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Избрани: {times.length} часа</p>
        </>
      ) : (
        <p className="rounded-2xl bg-muted p-4 text-center text-sm text-muted-foreground">Почивен ден</p>
      )}
      {save.error && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
      {save.isSuccess && <p className="text-sm text-success">Запазено.</p>}
      <button className="btn-primary w-full" disabled={save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? "Запазване…" : "Запази"}
      </button>
    </section>
  );
}

type ServiceForm = { id: string | number | null; name: string; duration: string; price: string };

function ServicesManager({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const services = useQuery({ queryKey: ["services", tenantId], queryFn: () => fetchServices(tenantId) });
  const [form, setForm] = useState<ServiceForm | null>(null);

  const save = useMutation({
    mutationFn: async (f: ServiceForm) => {
      const name = f.name.trim();
      const duration = Number(f.duration);
      const price = Number(f.price.replace(",", "."));
      if (!name) throw new Error("Въведете име на услугата.");
      if (!Number.isInteger(duration) || duration < 5 || duration > 480) throw new Error("Продължителността трябва да е между 5 и 480 минути.");
      if (Number.isNaN(price) || price < 0) throw new Error("Въведете валидна цена.");
      const row = { name, duration_minutes: duration, price_bgn: price };
      const { error } = f.id == null
        ? await supabase.from("services").insert({ ...row, tenant_id: tenantId })
        : await supabase.from("services").update(row).eq("id", f.id).eq("tenant_id", tenantId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { setForm(null); qc.invalidateQueries({ queryKey: ["services"] }); },
  });

  const remove = useMutation({
    mutationFn: async (s: Service) => {
      if (!confirm(`Изтриване на „${s.name}“?`)) return;
      const { error } = await supabase.from("services").delete().eq("id", s.id).eq("tenant_id", tenantId);
      if (error) throw new Error(error.message.includes("foreign key") ? "Услугата има записани часове и не може да бъде изтрита." : error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["services"] }),
  });

  return (
    <section className="mt-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold">Услуги и цени</h2>
        {!form && (
          <button className="btn-primary !h-10 !px-4 text-sm" onClick={() => { save.reset(); setForm({ id: null, name: "", duration: "30", price: "" }); }}>
            <Plus className="size-4" />Добави услуга
          </button>
        )}
      </div>
      {form && (
        <div className="space-y-3 rounded-2xl border-2 border-primary/50 bg-card p-5">
          <label className="block space-y-1"><span className="eyebrow">Име на услугата *</span>
            <input className="field" value={form.name} maxLength={80} placeholder="Подстригване" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1"><span className="eyebrow">Минути *</span>
              <input className="field" inputMode="numeric" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} /></label>
            <label className="block space-y-1"><span className="eyebrow">Цена (€) *</span>
              <input className="field" inputMode="decimal" placeholder="25" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
          </div>
          {save.error && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button className="slot" onClick={() => setForm(null)}>Отказ</button>
            <button className="btn-primary" disabled={save.isPending} onClick={() => save.mutate(form)}>{save.isPending ? "Запазване…" : "Запази"}</button>
          </div>
        </div>
      )}
      {services.isLoading && <p className="text-muted-foreground">Зареждане…</p>}
      {services.error && <p className="text-destructive">{(services.error as Error).message}</p>}
      {remove.error && <p className="text-sm text-destructive">{(remove.error as Error).message}</p>}
      {services.data?.length === 0 && <p className="py-6 text-center text-muted-foreground">Все още няма добавени услуги.</p>}
      <ul className="space-y-3">
        {services.data?.map((s) => (
          <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{s.name}</p>
              <p className="text-sm text-muted-foreground">{s.duration_minutes} мин</p>
            </div>
            <span className="font-display font-bold">{formatPrice(s.price_bgn)}</span>
            <button className="grid size-9 place-items-center rounded-lg bg-muted" aria-label="Редактирай"
              onClick={() => { save.reset(); setForm({ id: s.id, name: s.name, duration: String(s.duration_minutes), price: String(s.price_bgn) }); }}>
              <Pencil className="size-4" /></button>
            <button className="grid size-9 place-items-center rounded-lg bg-muted text-destructive" aria-label="Изтрий"
              disabled={remove.isPending} onClick={() => remove.mutate(s)}><Trash2 className="size-4" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProfileSettings({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const tenant = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  const [image, setImage] = useState("");
  const [reviews, setReviews] = useState("");
  const [imgOk, setImgOk] = useState(true);
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState("barber");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const t = tenant.data;
    if (!t) return;
    setImage(t.image_url ?? "");
    setPhone(t.phone ?? "");
    setReviews(t.google_reviews_url ?? "");
    setCategory(t.category ?? "barber");
  }, [tenant.data]);

  const save = useMutation({
    mutationFn: async () => {
      const ph = normalizeBgPhone(phone);
      if (!ph) throw new Error(PHONE_ERR);
      const url = (v: string) => (v.trim() === "" ? null : /^https:\/\/\S+$/.test(v.trim()) ? v.trim() : false);
      const img = url(image), rev = url(reviews);
      if (img === false) throw new Error("Линкът към снимката трябва да започва с https://");
      if (rev === false) throw new Error("Линкът към отзивите трябва да започва с https://");
      const { error } = await supabase.from("tenants")
        .update({ phone: ph, image_url: img, google_reviews_url: rev, ...(tenant.data && "category" in tenant.data && isCategory(category) ? { category } : {}) }).eq("id", tenantId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenant"] }),
  });

  return (
    <section className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-display font-bold">Профил на салона</h2>
      <div className="grid aspect-video place-items-center overflow-hidden rounded-xl bg-muted text-4xl text-muted-foreground">
        {image && imgOk ? <img src={image} alt="" referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setImgOk(false)} /> : "✂"}
      </div>
      <div className="space-y-1">
        <span className="eyebrow">Вид на салона</span>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => <button type="button" key={c.id} className="chip" data-active={category === c.id} onClick={() => setCategory(c.id)}>{c.one}</button>)}
        </div>
      </div>
      <label className="block space-y-1"><span className="eyebrow">Телефон за контакти на салона</span>
        <input className="field" type="tel" inputMode="tel" placeholder="напр. 088 812 3456" value={phone} maxLength={20}
          onChange={(e) => setPhone(e.target.value)} /></label>
      <ImageInput label="Снимка на салона (по избор)" folder={`shops/${tenantId}`} value={image}
        onBusy={setUploading} onChange={(url) => { setImage(url); setImgOk(true); }} />
      <label className="block space-y-1"><span className="eyebrow">Линк към Google отзиви (по избор / незадължително)</span>
        <input className="field" type="url" placeholder="https://g.page/r/…/review" value={reviews} maxLength={1000}
          onChange={(e) => setReviews(e.target.value)} /></label>
      <p className="text-xs text-muted-foreground">Оценката на салона се смята само от отзиви на реални клиенти. След посещение натисни „Отзив по SMS/Viber“ в графика.</p>
      {save.error && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
      {save.isSuccess && <p className="text-sm text-success">Запазено.</p>}
      <button className="btn-primary w-full" disabled={save.isPending || uploading} onClick={() => save.mutate()}>
        {save.isPending ? "Запазване…" : "Запази"}
      </button>
      <PlanSettings tenantId={tenantId} />
    </section>
  );
}

function PlanSettings({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const tenant = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  const t = tenant.data as (Tenant & { requested_plan?: string | null }) | undefined;
  const [plan, setPlan] = useState<PlanId>("pro");
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  useEffect(() => {
    if (!t) return;
    setPlan(planOf(t.plan_type).id);
    setBilling(t.billing_period === "yearly" ? "yearly" : "monthly");
  }, [t?.plan_type, t?.billing_period]);
  const staffQ = useQuery({ queryKey: ["staff", tenantId], queryFn: () => fetchStaff(tenantId) });
  const activeStaff = (staffQ.data ?? []).filter((s) => s.active !== false);
  const over = staffOverLimit(plan, activeStaff.length);
  const [keep, setKeep] = useState<string[]>([]);
  const change = useMutation({
    mutationFn: async () => {
      if (over > 0) {
        if (keep.length !== planOf(plan).maxStaff) throw new Error(`Изберете точно ${planOf(plan).maxStaff} специалист(и), които да останат.`);
        const off = activeStaff.filter((s) => !keep.includes(String(s.id))).map((s) => s.id);
        const { error: e1 } = await supabase.from("staff").update({ active: false }).in("id", off).eq("tenant_id", tenantId);
        if (e1) throw new Error("Неуспешно изключване на специалистите. Опитайте отново.");
      }
      const { error } = await supabase.rpc("change_my_plan", { p_plan: plan, p_billing: billing });
      if (error) throw new Error("Неуспешна смяна на плана. Опитайте отново.");
    },
    onSuccess: () => { setKeep([]); qc.invalidateQueries({ queryKey: ["tenant"] }); qc.invalidateQueries({ queryKey: ["staff"] }); },
  });
  if (!t) return null;
  const current = planOf(t.plan_type);
  const same = plan === current.id && billing === (t.billing_period === "yearly" ? "yearly" : "monthly");
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="font-display font-bold">Абонаментен план</h3>
      <p className="text-sm text-muted-foreground">Текущ план: <b className="text-foreground">{current.name}</b> · {t.billing_period === "yearly" ? "годишно" : "месечно"}</p>
      {(() => {
        const target = t.requested_plan ?? (t.subscription_status !== "active" ? t.plan_type : null);
        if (!target) return null;
        const url = paymentLink(target, t.billing_period, tenantId);
        return (
          <div className="space-y-2 rounded-2xl border border-primary/40 bg-primary/10 p-4">
            <p className="text-sm font-semibold text-primary">
              {t.requested_plan ? `Заявена смяна към ${planOf(t.requested_plan).name} — чака плащане.` : `План ${planOf(target).name} — чака плащане.`}
            </p>
            {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="btn-primary !h-10 w-full text-sm">Плати {planOf(target).name} ({formatEUR(t.billing_period === "yearly" ? yearlyPrice(planOf(target).monthly) : planOf(target).monthly)})</a>
              : <p className="text-xs text-muted-foreground">Плащането за този период още не е налично. Свържете се с нас.</p>}
          </div>
        );
      })()}
      <div className="grid grid-cols-2 gap-1 rounded-full border border-border bg-background p-1 text-sm">
        <button type="button" className="slot !h-9 !border-0" data-active={billing === "monthly"} onClick={() => setBilling("monthly")}>Месечно</button>
        <button type="button" className="slot !h-9 !border-0" data-active={billing === "yearly"} onClick={() => setBilling("yearly")}>Годишно</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {PLANS.map((p) => (
          <button type="button" key={p.id} className="choice !block text-left" data-active={plan === p.id} onClick={() => setPlan(p.id)}>
            <span className="block font-display font-bold">{p.name}{p.id === current.id && <span className="ml-1 text-xs text-muted-foreground">(текущ)</span>}</span>
            <span className="block text-sm text-muted-foreground">{formatEUR(billing === "yearly" ? yearlyPrice(p.monthly) : p.monthly)} / {billing === "yearly" ? "год." : "мес."}</span>
            <span className="block text-xs text-muted-foreground">{p.maxStaff === Infinity ? "Неограничено специалисти" : `До ${p.maxStaff} ${p.maxStaff > 1 ? "специалисти" : "специалист"}`}</span>
          </button>
        ))}
      </div>
      {over > 0 && (
        <KeepPicker staff={activeStaff} max={planOf(plan).maxStaff} keep={keep} setKeep={setKeep}
          note={`План ${planOf(plan).name} позволява до ${planOf(plan).maxStaff} ${planOf(plan).maxStaff > 1 ? "специалисти" : "специалист"}. Изберете кои да останат — останалите ще бъдат скрити от записването.`} />
      )}
      {change.error && <p className="text-sm text-destructive">{(change.error as Error).message}</p>}
      {change.isSuccess && <p className="text-sm text-success">Планът е обновен.</p>}
      <button className="btn-primary w-full" disabled={same || change.isPending} onClick={() => change.mutate()}>
        {change.isPending ? "Запазване…" : "Смени плана"}
      </button>
    </div>
  );
}

function KeepPicker({ staff, max, keep, setKeep, note }: { staff: Staff[]; max: number; keep: string[]; setKeep: (v: string[]) => void; note: string }) {
  return (
    <div className="space-y-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-4">
      <p className="text-sm font-semibold text-destructive">{note}</p>
      <p className="text-xs text-muted-foreground">Избрани: {keep.length} / {max}</p>
      {staff.map((s) => {
        const id = String(s.id), on = keep.includes(id);
        return (
          <button type="button" key={id} className="choice w-full text-left" data-active={on}
            disabled={!on && keep.length >= max}
            onClick={() => setKeep(on ? keep.filter((k) => k !== id) : [...keep, id])}>
            <StaffAvatar name={s.name} url={s.avatar_url} /><span className="flex-1 font-semibold">{s.name}</span>{on && <Check className="size-4 text-primary" />}
          </button>
        );
      })}
    </div>
  );
}

type StaffForm = { id: string | number | null; name: string; bio: string; avatar: string; email: string; portfolio: string[] };
const EMPTY_STAFF: StaffForm = { id: null, name: "", bio: "", avatar: "", email: "", portfolio: [] };

function SubscriptionBanner({ tenantId }: { tenantId: string }) {
  const tenant = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  if (!tenant.data || tenant.data.subscription_status === "active") return null;
  const plan = planOf(tenant.data.plan_type);
  return (
    <div className="mb-4 rounded-2xl border border-destructive/40 bg-destructive/10 p-4">
      <p className="text-sm font-semibold text-destructive">Вашият абонамент не е активен. Платете, за да се показва салонът ви на картата.</p>
      <p className="mt-1 text-xs text-muted-foreground">План: {plan.name} · {formatEUR(tenant.data.billing_period === "yearly" ? yearlyPrice(plan.monthly) : plan.monthly)} / {tenant.data.billing_period === "yearly" ? "година" : "месец"}</p>
      {(() => { const url = paymentLink(tenant.data.plan_type, tenant.data.billing_period, tenantId);
        return url ? <a href={url} target="_blank" rel="noopener noreferrer" className="btn-primary mt-3 !h-10 w-full text-sm">Плати сега</a>
          : <Link to="/pricing" className="btn-primary mt-3 !h-10 w-full text-sm">Плати сега</Link>; })()}
    </div>
  );
}

function StaffManager({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const staff = useQuery({ queryKey: ["staff", tenantId], queryFn: () => fetchStaff(tenantId) });
  const tenantQ = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  const planType = tenantQ.data?.plan_type ?? "starter";
  const invites = useQuery({ queryKey: ["staffInvites", tenantId], queryFn: () => fetchStaffInvites(tenantId) });
  const active = (staff.data ?? []).filter((s) => s.active !== false);
  const canAdd = canAddStaff(planType, active.length);
  const over = staffOverLimit(planType, active.length);
  const [keep, setKeep] = useState<string[]>([]);
  const trim = useMutation({
    mutationFn: async () => {
      const max = planOf(planType).maxStaff;
      if (keep.length !== max) throw new Error(`Изберете точно ${max} специалист(и).`);
      const off = active.filter((s) => !keep.includes(String(s.id))).map((s) => s.id);
      const { error } = await supabase.from("staff").update({ active: false }).in("id", off).eq("tenant_id", tenantId);
      if (error) throw new Error("Неуспешно запазване. Опитайте отново.");
    },
    onSuccess: () => { setKeep([]); qc.invalidateQueries({ queryKey: ["staff"] }); },
  });
  const toggle = useMutation({
    mutationFn: async (s: Staff) => {
      const turnOn = s.active === false;
      if (turnOn && !canAdd) throw new Error("Достигнахте лимита на вашия план.");
      const { error } = await supabase.from("staff").update({ active: turnOn }).eq("id", s.id).eq("tenant_id", tenantId);
      if (error) throw new Error(error.message.includes("лимита") ? "Достигнахте лимита на вашия план." : error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["staff"] }),
  });
  const [form, setForm] = useState<StaffForm | null>(null);
  const [uploading, setUploading] = useState(false);

  const save = useMutation({
    mutationFn: async (f: StaffForm) => {
      const name = f.name.trim();
      if (!name) throw new Error("Въведете име.");
      if (f.id == null && !canAddStaff(planType, active.length)) throw new Error("Достигнахте лимита на вашия план.");
      const avatar = f.avatar.trim();
      if (avatar && !/^https:\/\/\S+$/.test(avatar)) throw new Error("Линкът към снимката трябва да започва с https://");
      const email = f.email.trim().toLowerCase();
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Невалиден имейл за вход.");
      const row = { name, bio: f.bio.trim() || null, avatar_url: avatar || null };
      const res = f.id == null
        ? await supabase.from("staff").insert({ ...row, tenant_id: tenantId }).select("id").single()
        : await supabase.from("staff").update(row).eq("id", f.id).eq("tenant_id", tenantId).select("id").single();
      if (res.error) throw new Error(res.error.message);
      const staffId = String(res.data.id);
      await saveStaffExtras(staffId, tenantId, email, f.portfolio);
    },
    onSuccess: () => { setForm(null); qc.invalidateQueries({ queryKey: ["staff"] }); qc.invalidateQueries({ queryKey: ["staffInvites"] }); },
  });

  const remove = useMutation({
    mutationFn: async (s: Staff) => {
      if (!confirm(`Изтриване на ${s.name}?`)) return;
      const { error } = await supabase.from("staff").delete().eq("id", s.id).eq("tenant_id", tenantId);
      if (error) throw new Error(error.message.includes("foreign key") ? "Специалистът има записани часове и не може да бъде изтрит." : error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["staff"] }),
  });

  return (
    <section className="mt-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold">Екип</h2>
        {!form && canAdd && (
          <button className="btn-primary !h-10 !px-4 text-sm" onClick={() => { save.reset(); setForm(EMPTY_STAFF); }}>
            <Plus className="size-4" />Добави специалист
          </button>
        )}
      </div>
      {over > 0 && (
        <div className="space-y-2">
          <KeepPicker staff={active} max={planOf(planType).maxStaff} keep={keep} setKeep={setKeep}
            note={`Вашият план (${planOf(planType).name}) позволява до ${planOf(planType).maxStaff} ${planOf(planType).maxStaff > 1 ? "специалисти" : "специалист"}. Изберете кои да останат активни. Дотогава клиентите виждат само първите ${planOf(planType).maxStaff}.`} />
          {trim.error && <p className="text-sm text-destructive">{(trim.error as Error).message}</p>}
          <button className="btn-primary w-full" disabled={trim.isPending} onClick={() => trim.mutate()}>{trim.isPending ? "Запазване…" : "Запази избора"}</button>
        </div>
      )}
      {toggle.error && <p className="text-sm text-destructive">{(toggle.error as Error).message}</p>}
      {!canAdd && !form && (
        <Link to="/pricing" className="block rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm font-semibold text-primary">
          {planType === "starter" ? "Преминете към Про план (€20/месец) за до 5 специалисти" : "Преминете към Премиум план (€35/месец) за неограничен брой специалисти"}
        </Link>
      )}

      {form && (
        <div className="space-y-3 rounded-2xl border-2 border-primary/50 bg-card p-5">
          <p className="font-semibold">{form.id == null ? "Нов специалист" : "Редакция"}</p>
          <label className="block space-y-1"><span className="eyebrow">Име *</span>
            <input className="field" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="block space-y-1"><span className="eyebrow">Описание / Характеристика (по избор)</span>
            <textarea className="field !h-24 py-2" value={form.bio} maxLength={500} placeholder="10 години опит, класически бръснения…"
              onChange={(e) => setForm({ ...form, bio: e.target.value })} /></label>
          <ImageInput label="Снимка / Аватар (по избор)" folder={`staff/${tenantId}`} round value={form.avatar}
            onBusy={setUploading} onChange={(url) => setForm((f) => (f ? { ...f, avatar: url } : f))} />
          <PortfolioEditor tenantId={tenantId} value={form.portfolio} onBusy={setUploading}
            onChange={(portfolio) => setForm((f) => (f ? { ...f, portfolio } : f))} />
          <label className="block space-y-1"><span className="eyebrow">Имейл за вход (по избор)</span>
            <input className="field" type="email" placeholder="ime@gmail.com" value={form.email} maxLength={120}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <span className="block text-xs text-muted-foreground">Специалистът влиза с този имейл (или с Google) и вижда само своя график.</span></label>
          {save.error && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button className="slot" onClick={() => setForm(null)}>Отказ</button>
            <button className="btn-primary" disabled={save.isPending || uploading} onClick={() => save.mutate(form)}>{save.isPending ? "Запазване…" : "Запази"}</button>
          </div>
        </div>
      )}

      {staff.isLoading && <p className="text-muted-foreground">Зареждане…</p>}
      {staff.error && <p className="text-destructive">{(staff.error as Error).message}</p>}
      {remove.error && <p className="text-sm text-destructive">{(remove.error as Error).message}</p>}
      {staff.data?.length === 0 && <p className="py-6 text-center text-muted-foreground">Все още няма добавени специалисти.</p>}
      <ul className="space-y-3">
        {staff.data?.map((s) => (
          <li key={s.id} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4" style={{ opacity: s.active === false ? 0.55 : 1 }}>
            <StaffAvatar name={s.name} url={s.avatar_url} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{s.name}</p>
              {s.bio?.trim() && <p className="mt-0.5 text-sm text-muted-foreground">{s.bio}</p>}
              {s.active === false && <p className="mt-1 text-xs font-semibold text-muted-foreground">Неактивен — не се показва на клиентите</p>}
              {s.user_id ? (
                <p className="mt-1 flex items-center gap-2 text-xs font-semibold text-success">Свързан профил
                  <button className="font-normal text-muted-foreground underline" onClick={() => void unlinkStaff(String(s.id)).then(() => qc.invalidateQueries({ queryKey: ["staff"] }))}>прекъсни</button></p>
              ) : invites.data?.[String(s.id)] ? (
                <p className="mt-1 text-xs text-muted-foreground">Покана: {invites.data[String(s.id)]}</p>
              ) : null}
              <Link to="/pro/$id" params={{ id: String(s.id) }} className="mt-1 inline-flex text-xs font-semibold text-primary">Публичен профил →</Link>
            </div>
            {(s.active === false ? canAdd : over === 0) && (
              <button className="slot !h-9 !px-3 text-xs" disabled={toggle.isPending} onClick={() => toggle.mutate(s)}>
                {s.active === false ? "Активирай" : "Изключи"}</button>
            )}
            <button className="grid size-9 place-items-center rounded-lg bg-muted" aria-label="Редактирай"
              onClick={() => { save.reset(); setForm({ id: s.id, name: s.name, bio: s.bio ?? "", avatar: s.avatar_url ?? "",
                email: invites.data?.[String(s.id)] ?? "", portfolio: s.portfolio ?? [] }); }}>
              <Pencil className="size-4" /></button>
            <button className="grid size-9 place-items-center rounded-lg bg-muted text-destructive" aria-label="Изтрий"
              disabled={remove.isPending} onClick={() => remove.mutate(s)}><Trash2 className="size-4" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Short two-tone chime for a new booking (no audio file needed). */
function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.start(t); o.stop(t + 0.17);
    });
  } catch { /* audio blocked until the page is touched */ }
}
