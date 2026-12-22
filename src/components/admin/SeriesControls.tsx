import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Repeat } from "lucide-react";
import { toast } from "sonner";
import { fetchSeries, stopSeries, topUpSeries } from "@/lib/recurring";

/** Tops up every weekly / bi-weekly series once per day when the panel opens. */
export function useSeriesTopUp(tenantId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const key = `primo_series_${tenantId}_${new Date().toISOString().slice(0, 10)}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage unavailable */
    }
    void topUpSeries(tenantId).then((n) => {
      if (n) void qc.invalidateQueries({ queryKey: ["appts"] });
    });
  }, [tenantId, qc]);
  return useQuery({
    queryKey: ["series", tenantId],
    queryFn: () => fetchSeries(tenantId),
    staleTime: 60_000,
  });
}

/** "↻ Всяка седмица" on a visit, plus a two-tap "stop the series". */
export function SeriesControls({
  seriesId,
  intervalWeeks,
  active,
  canStop,
}: {
  seriesId: string;
  intervalWeeks?: number | undefined;
  active?: boolean | undefined;
  canStop: boolean;
}) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const stop = useMutation({
    mutationFn: () => stopSeries(seriesId),
    onSuccess: (n) => {
      toast.success(`Повторението е спряно.${n ? ` Отказани бъдещи часове: ${n}.` : ""}`);
      void qc.invalidateQueries({ queryKey: ["appts"] });
      void qc.invalidateQueries({ queryKey: ["series"] });
      void qc.invalidateQueries({ queryKey: ["busy"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const label = intervalWeeks === 2 ? "През седмица" : "Всяка седмица";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-primary">
        <Repeat className="size-3.5" />
        {active === false ? "Повторението е спряно" : label}
      </span>
      {canStop &&
        active !== false &&
        (confirm ? (
          <>
            <button
              className="rounded-full bg-destructive px-3 py-1 text-xs font-semibold text-white"
              disabled={stop.isPending}
              onClick={() => stop.mutate()}
            >
              {stop.isPending ? "Спиране…" : "Да, спри и откажи бъдещите"}
            </button>
            <button
              className="text-xs text-muted-foreground underline"
              onClick={() => setConfirm(false)}
            >
              Не
            </button>
          </>
        ) : (
          <button
            className="text-xs text-muted-foreground underline"
            onClick={() => setConfirm(true)}
          >
            Спри повторението
          </button>
        ))}
    </div>
  );
}
