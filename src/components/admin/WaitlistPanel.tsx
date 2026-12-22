import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Hourglass, MessageSquare, Phone, X } from "lucide-react";
import {
  fetchWaitlist,
  freedSlotMessage,
  setWaitlistStatus,
  smsLink,
  type WaitlistEntry,
} from "@/lib/waitlist";

/** Who waits for a slot on this day; one tap to text or call them when something frees up. */
export function WaitlistPanel({
  tenantId,
  date,
  staffId,
  salonName,
  slug,
  freedTimes,
}: {
  tenantId: string;
  date: string;
  staffId: string;
  salonName: string;
  slug: string;
  freedTimes: string[];
}) {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["waitlist", tenantId, date, staffId],
    queryFn: () => fetchWaitlist(tenantId, date, staffId),
    refetchInterval: 60_000,
  });
  const mark = useMutation({
    mutationFn: ({ id, status }: { id: string; status: WaitlistEntry["status"] }) =>
      setWaitlistStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["waitlist"] }),
  });
  const entries = list.data ?? [];
  if (!entries.length) return null;
  const origin =
    typeof window === "undefined" ? "https://primo-grooming.lovable.app" : window.location.origin;
  const message = freedSlotMessage(salonName, date, freedTimes, `${origin}/book/${slug}`);
  return (
    <section className="mt-4 rounded-2xl border-2 border-primary/50 bg-card p-4">
      <h3 className="flex items-center gap-2 font-display text-base font-bold">
        <Hourglass className="size-4 text-primary" />
        Чакащи за този ден: {entries.length}
      </h3>
      {freedTimes.length > 0 ? (
        <p className="mt-1 rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-primary">
          Освободи се: {freedTimes.join(", ")} — пиши на първия в списъка.
        </p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">
          Когато някой откаже час, пиши им оттук.
        </p>
      )}
      <ol className="mt-3 space-y-2">
        {entries.map((e, i) => (
          <li key={e.id} className="rounded-xl border border-border p-3" data-status={e.status}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {i + 1}. {e.client_name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[e.services?.name, e.staff?.name ?? "всеки специалист"]
                    .filter(Boolean)
                    .join(" · ")}
                  {e.status === "contacted" && " · писано"}
                </p>
              </div>
              <button
                className="grid size-8 shrink-0 place-items-center rounded-full bg-muted"
                aria-label="Махни от списъка"
                disabled={mark.isPending}
                onClick={() => mark.mutate({ id: e.id, status: "removed" })}
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <a
                className="slot flex items-center justify-center gap-1"
                href={smsLink(e.client_phone, message)}
                onClick={() => mark.mutate({ id: e.id, status: "contacted" })}
              >
                <MessageSquare className="size-3.5" />
                SMS
              </a>
              <a
                className="slot flex items-center justify-center gap-1"
                href={`tel:${e.client_phone}`}
                onClick={() => mark.mutate({ id: e.id, status: "contacted" })}
              >
                <Phone className="size-3.5" />
                Обади се
              </a>
              <button
                className="slot flex items-center justify-center gap-1"
                disabled={mark.isPending}
                onClick={() => mark.mutate({ id: e.id, status: "booked" })}
              >
                <Check className="size-3.5" />
                Записан
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
