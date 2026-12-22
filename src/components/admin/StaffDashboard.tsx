import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check, LogOut, Phone, Plus, UserX, X } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ManualBooking } from "@/components/admin/ManualBooking";
import { AskForReview } from "@/components/admin/AskForReview";
import { SeriesControls, useSeriesTopUp } from "@/components/admin/SeriesControls";
import { WaitlistPanel } from "@/components/admin/WaitlistPanel";
import { fetchAppointments, fetchTenant, formatPrice, signOutOwner, todayStr, type Staff } from "@/lib/supabase";
import { setMyAppointmentStatus } from "@/lib/staff";
import { sofiaTime } from "@/lib/time";

const STATUS: Record<string, string> = { confirmed: "Потвърдена", completed: "Завършена", canceled: "Отказана", no_show: "Не дойде" };

/** A specialist's own day: only their bookings, no salon settings. */
export function StaffDashboard({ staff }: { staff: (Staff & { tenant_id: string })[] }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [idx, setIdx] = useState(0);
  const me = staff[idx]!;
  const [date, setDate] = useState(todayStr());
  const [adding, setAdding] = useState(false);
  const series = useSeriesTopUp(me.tenant_id);
  const tenantInfo = useQuery({ queryKey: ["tenant", me.tenant_id], queryFn: () => fetchTenant(me.tenant_id) });
  const appts = useQuery({
    queryKey: ["appts", me.tenant_id, date, String(me.id)],
    queryFn: () => fetchAppointments(date, String(me.id), me.tenant_id),
    refetchInterval: 30_000,
  });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "completed" | "canceled" | "no_show" }) => setMyAppointmentStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["appts"] }),
  });
  return (
    <div className="min-h-screen pb-10">
      <AppHeader mode="admin" tenantId={me.tenant_id} />
      <main className="mx-auto max-w-xl px-4 py-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Моят график</p>
            <p className="font-display text-lg font-bold">{me.name}</p>
          </div>
          <button className="grid size-10 place-items-center rounded-full border border-border bg-card text-muted-foreground" aria-label="Изход"
            onClick={async () => { qc.clear(); await signOutOwner(); void navigate({ to: "/admin/login", replace: true }); }}><LogOut className="size-4" /></button>
        </div>
        {staff.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto">
            {staff.map((s, i) => <button key={s.id} className="chip" data-active={i === idx} onClick={() => setIdx(i)}>{s.name}</button>)}
          </div>
        )}
        <input type="date" className="field mt-4" value={date} onChange={(e) => setDate(e.target.value)} />
        {adding ? <ManualBooking tenantId={me.tenant_id} date={date} onlyStaffId={String(me.id)} onClose={() => setAdding(false)} /> : (
          <button className="btn-primary mt-3 w-full gap-2" onClick={() => setAdding(true)}><Plus className="size-4" />Добави час</button>
        )}
        {tenantInfo.data && (
          <WaitlistPanel tenantId={me.tenant_id} date={date} staffId={String(me.id)} salonName={tenantInfo.data.name} slug={tenantInfo.data.slug}
            freedTimes={(appts.data ?? []).filter((a) => (a.status === "canceled" || a.status === "cancelled") && Date.parse(a.start_time) > Date.now()).map((a) => sofiaTime(a.start_time))} />
        )}
        <p className="eyebrow mt-6">{appts.data?.length ?? 0} часа</p>
        {appts.data?.length === 0 && <p className="mt-8 text-center text-muted-foreground">Няма часове за този ден.</p>}
        {update.error && <p className="mt-2 text-sm text-destructive">{(update.error as Error).message}</p>}
        <ul className="mt-3 space-y-2">
          {appts.data?.map((a) => (
            <li key={a.id} className="card-appt" data-status={a.status}>
              <div className="flex items-start gap-4">
                <p className="font-display text-2xl font-bold tabular-nums">{sofiaTime(a.start_time)}</p>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold">{a.client_name}</p>
                    <span className="badge" data-status={a.status}>{STATUS[a.status] ?? a.status}</span>
                  </div>
                  {a.client_phone && <a href={`tel:${a.client_phone}`} className="mt-0.5 inline-flex items-center gap-1 text-sm text-primary"><Phone className="size-3.5" />{a.client_phone}</a>}
                  <p className="mt-1 text-sm text-muted-foreground">{a.services?.name}{a.services ? ` · ${formatPrice(a.services.price_bgn)}` : ""}</p>
                  {a.series_id && (
                    <SeriesControls seriesId={a.series_id} intervalWeeks={series.data?.get(a.series_id)?.interval_weeks}
                      active={series.data?.get(a.series_id)?.active} canStop={a.status === "confirmed"} />
                  )}
                </div>
              </div>
              {a.status === "confirmed" && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button className="btn-success" disabled={update.isPending} onClick={() => update.mutate({ id: String(a.id), status: "completed" })}><Check className="size-4" />Завършена</button>
                  <button className="btn-danger" disabled={update.isPending} onClick={() => update.mutate({ id: String(a.id), status: "canceled" })}><X className="size-4" />Отказана</button>
                  {Date.parse(a.start_time) < Date.now() && (
                    <button className="slot col-span-2 gap-2 text-sm text-destructive" disabled={update.isPending} onClick={() => update.mutate({ id: String(a.id), status: "no_show" })}><UserX className="size-4" />Не дойде</button>
                  )}
                </div>
              )}
              {a.status === "completed" && <AskForReview appointmentId={String(a.id)} tenantId={me.tenant_id} clientName={a.client_name} phone={a.client_phone || null} />}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
