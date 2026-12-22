import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { fetchMonthReport, monthLabel, shiftMonth, thisMonth, weekdayName } from "@/lib/report";
import { formatPrice } from "@/lib/supabase";

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string | undefined;
  tone?: "good" | "bad" | undefined;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`font-display text-2xl font-bold tabular-nums ${tone === "bad" ? "text-destructive" : tone === "good" ? "text-primary" : ""}`}
      >
        {value}
      </p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Owner's month at a glance: money, clients, no-shows, best services and team. */
export function MonthlyReport({ tenantId }: { tenantId: string }) {
  const [month, setMonth] = useState(thisMonth());
  const report = useQuery({
    queryKey: ["report", tenantId, month],
    queryFn: () => fetchMonthReport(tenantId, month),
  });
  const r = report.data;
  const maxDay = r ? Math.max(1, ...r.byWeekday) : 1;
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between rounded-full border border-border bg-card p-1">
        <button
          className="grid size-9 place-items-center rounded-full hover:bg-muted"
          aria-label="Предишен месец"
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft className="size-4" />
        </button>
        <p className="font-display font-bold capitalize">{monthLabel(month)}</p>
        <button
          className="grid size-9 place-items-center rounded-full hover:bg-muted disabled:opacity-30"
          aria-label="Следващ месец"
          disabled={month >= thisMonth()}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      {report.isLoading && <p className="mt-6 text-center text-muted-foreground">Зареждане…</p>}
      {report.error && <p className="mt-4 text-destructive">{(report.error as Error).message}</p>}
      {r && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Stat
              label="Приход"
              value={formatPrice(r.revenue)}
              hint={r.expected ? `+ ${formatPrice(r.expected)} очаквани` : undefined}
              tone="good"
            />
            <Stat
              label="Посещения"
              value={String(r.visits)}
              hint={`средно ${formatPrice(r.avgTicket)}`}
            />
            <Stat label="Клиенти" value={String(r.clients)} hint={`${r.newClients} нови`} />
            <Stat
              label="Не дойдоха"
              value={`${r.noShowRate}%`}
              hint={`${r.noShows} неявявания · ${r.canceled} отказа`}
              tone={r.noShowRate >= 10 ? "bad" : undefined}
            />
          </div>
          {r.booked === 0 && (
            <p className="mt-6 text-center text-muted-foreground">Няма часове през този месец.</p>
          )}
          {r.topServices.length > 0 && (
            <section className="mt-5">
              <p className="eyebrow">Най-търсени услуги</p>
              <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card">
                {r.topServices.map((s) => (
                  <li
                    key={s.name}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {s.count} × ·{" "}
                      <span className="text-foreground">{formatPrice(s.revenue)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {r.byStaff.length > 1 && (
            <section className="mt-5">
              <p className="eyebrow">Екип</p>
              <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card">
                {r.byStaff.map((s) => (
                  <li
                    key={s.name}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {s.visits} посещ. ·{" "}
                      <span className="text-foreground">{formatPrice(s.revenue)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {r.booked > 0 && (
            <section className="mt-5">
              <p className="eyebrow">Натовареност по дни</p>
              <div className="mt-2 space-y-1.5 rounded-2xl border border-border bg-card p-4">
                {order.map((d) => (
                  <div key={d} className="flex items-center gap-2 text-xs">
                    <span className="w-20 shrink-0 text-muted-foreground">{weekdayName(d)}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${((r.byWeekday[d] ?? 0) / maxDay) * 100}%` }}
                      />
                    </div>
                    <span className="w-6 text-right tabular-nums">{r.byWeekday[d]}</span>
                  </div>
                ))}
                {r.busiestHour !== null && (
                  <p className="pt-2 text-xs text-muted-foreground">
                    Най-натоварен час:{" "}
                    <b className="text-foreground">{String(r.busiestHour).padStart(2, "0")}:00</b>
                  </p>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
