import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Phone, X } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { fetchAppointments, fetchStaff, formatBGN, supabase, todayStr } from "@/lib/supabase";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Табло — Gentlemen's Barber Sofia" },
      { name: "description", content: "Дневен график на часовете за бръснарите." },
      { property: "og:title", content: "Табло — Gentlemen's Barber Sofia" },
      { property: "og:description", content: "Управление на резервациите за деня." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

const STATUS: Record<string, string> = { confirmed: "Потвърдена", completed: "Завършена", canceled: "Отказана" };

function AdminPage() {
  const qc = useQueryClient();
  const [date, setDate] = useState(todayStr());
  const [staffId, setStaffId] = useState("all");
  const staff = useQuery({ queryKey: ["staff"], queryFn: () => fetchStaff() });
  const appts = useQuery({ queryKey: ["appts", date, staffId], queryFn: () => fetchAppointments(date, staffId) });

  const update = useMutation({
    mutationFn: async ({ id, status }: { id: string | number; status: string }) => {
      const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["appts"] }),
  });

  return (
    <div className="min-h-screen pb-10">
      <AppHeader mode="admin" />
      <main className="mx-auto max-w-xl px-4 py-5">
        <div className="grid grid-cols-2 gap-2">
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
      </main>
    </div>
  );
}
