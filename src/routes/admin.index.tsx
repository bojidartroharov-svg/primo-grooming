import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, Clock, LogOut, Phone, X } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import {
  fetchAppointments, fetchStaff, fetchTenant, formatBGN, getAdminTenant, setAdminTenant, supabase, todayStr,
} from "@/lib/supabase";

export const Route = createFileRoute("/admin/")({
  ssr: false,
  beforeLoad: () => {
    const tenantId = getAdminTenant();
    if (!tenantId) throw redirect({ to: "/admin/login" });
    return { tenantId };
  },
  head: () => ({
    meta: [
      { title: "Табло — график за деня" },
      { name: "description", content: "Дневен график на часовете за бръснарите." },
      { property: "og:title", content: "Табло — график за деня" },
      { property: "og:description", content: "Управление на резервациите за деня." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

const STATUS: Record<string, string> = { confirmed: "Потвърдена", completed: "Завършена", canceled: "Отказана" };
const DAYS = [
  { v: 1, l: "Пн" }, { v: 2, l: "Вт" }, { v: 3, l: "Ср" }, { v: 4, l: "Чт" },
  { v: 5, l: "Пт" }, { v: 6, l: "Сб" }, { v: 0, l: "Нд" },
];

function AdminPage() {
  const { tenantId } = Route.useRouteContext();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"schedule" | "hours">("schedule");
  const [date, setDate] = useState(todayStr());
  const [staffId, setStaffId] = useState("all");
  const staff = useQuery({ queryKey: ["staff", tenantId], queryFn: () => fetchStaff(tenantId) });
  const appts = useQuery({
    queryKey: ["appts", tenantId, date, staffId],
    queryFn: () => fetchAppointments(date, staffId, tenantId),
  });

  const update = useMutation({
    mutationFn: async ({ id, status }: { id: string | number; status: string }) => {
      const { error } = await supabase.from("appointments").update({ status }).eq("id", id).eq("tenant_id", tenantId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["appts"] }),
  });

  const logout = () => {
    setAdminTenant(null);
    qc.clear();
    navigate({ to: "/admin/login", replace: true });
  };

  return (
    <div className="min-h-screen pb-10">
      <AppHeader mode="admin" tenantId={tenantId} />
      <main className="mx-auto max-w-xl px-4 py-5">
        <div className="flex gap-2">
          <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-card p-1">
            <button className="slot !h-9 !border-0" data-active={tab === "schedule"} onClick={() => setTab("schedule")}>График</button>
            <button className="slot !h-9 !border-0" data-active={tab === "hours"} onClick={() => setTab("hours")}>Работно време</button>
          </div>
          <button onClick={logout} className="grid size-11 place-items-center rounded-xl bg-card text-muted-foreground" aria-label="Изход">
            <LogOut className="size-4" />
          </button>
        </div>

        {tab === "hours" ? (
          <HoursSettings tenantId={tenantId} />
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
              <select className="field" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="all">Всички бръснари</option>
                {staff.data?.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
              </select>
            </div>

            <p className="eyebrow mt-6">{appts.data?.length ?? 0} часа</p>
            {appts.isLoading && <p className="mt-4 text-muted-foreground">Зареждане…</p>}
            {appts.error && <p className="mt-4 text-destructive">{(appts.error as Error).message}</p>}
            {appts.data?.length === 0 && <p className="mt-10 text-center text-muted-foreground">Няма часове за този ден.</p>}
            {update.error && <p className="mt-2 text-sm text-destructive">{(update.error as Error).message}</p>}

            <ul className="mt-3 space-y-3">
              {appts.data?.map((a) => (
                <li key={a.id} className="card-appt" data-status={a.status}>
                  <div className="flex items-start gap-4">
                    <p className="font-display text-2xl font-bold tabular-nums">
                      {new Date(a.start_time).toLocaleTimeString("bg-BG", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-semibold">{a.client_name}</p>
                        <span className="badge" data-status={a.status}>{STATUS[a.status] ?? a.status}</span>
                      </div>
                      <a href={`tel:${a.client_phone}`} className="mt-0.5 inline-flex items-center gap-1 text-sm text-primary">
                        <Phone className="size-3.5" />{a.client_phone}
                      </a>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {a.services?.name} · <span className="text-foreground">{a.services ? formatBGN(a.services.price_bgn) : ""}</span> · {a.staff?.name}
                      </p>
                    </div>
                  </div>
                  {a.status === "confirmed" && (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button className="btn-success" disabled={update.isPending} onClick={() => update.mutate({ id: a.id, status: "completed" })}>
                        <Check className="size-4" />Завършена
                      </button>
                      <button className="btn-danger" disabled={update.isPending} onClick={() => update.mutate({ id: a.id, status: "canceled" })}>
                        <X className="size-4" />Отказана
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}

function HoursSettings({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const tenant = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  const [open, setOpen] = useState("09:00");
  const [close, setClose] = useState("19:00");
  const [interval, setIntervalMin] = useState(30);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);

  useEffect(() => {
    const t = tenant.data;
    if (!t) return;
    if (t.opening_time) setOpen(t.opening_time.slice(0, 5));
    if (t.closing_time) setClose(t.closing_time.slice(0, 5));
    if (t.slot_interval_minutes) setIntervalMin(t.slot_interval_minutes);
    if (t.working_days) setDays(t.working_days.map((d) => d % 7));
  }, [tenant.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (open >= close) throw new Error("Краят трябва да е след началото.");
      const { error } = await supabase
        .from("tenants")
        .update({ opening_time: open, closing_time: close, working_days: [...days].sort(), slot_interval_minutes: interval })
        .eq("id", tenantId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenant"] }),
  });

  return (
    <section className="mt-5 space-y-5 rounded-2xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 font-display font-bold"><Clock className="size-4 text-primary" />Работно време</h2>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1"><span className="eyebrow">Отваря</span>
          <input type="time" className="field" value={open} onChange={(e) => setOpen(e.target.value)} /></label>
        <label className="space-y-1"><span className="eyebrow">Затваря</span>
          <input type="time" className="field" value={close} onChange={(e) => setClose(e.target.value)} /></label>
      </div>
      <div className="space-y-2">
        <span className="eyebrow">Работни дни</span>
        <div className="grid grid-cols-7 gap-1">
          {DAYS.map((d) => (
            <button key={d.v} className="slot" data-active={days.includes(d.v)}
              onClick={() => setDays((p) => (p.includes(d.v) ? p.filter((x) => x !== d.v) : [...p, d.v]))}>{d.l}</button>
          ))}
        </div>
      </div>
      <label className="block space-y-1"><span className="eyebrow">Интервал между часовете</span>
        <select className="field" value={interval} onChange={(e) => setIntervalMin(Number(e.target.value))}>
          {[15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} мин</option>)}
        </select></label>
      {save.error && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
      {save.isSuccess && <p className="text-sm text-success">Запазено.</p>}
      <button className="btn-primary w-full" disabled={save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? "Запазване…" : "Запази"}
      </button>
    </section>
  );
}
