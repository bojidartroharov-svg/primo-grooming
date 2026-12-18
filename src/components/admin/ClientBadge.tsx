import { useState } from "react";
import { History } from "lucide-react";
import type { ClientStats } from "@/lib/clients";
import { sofiaParts, sofiaTime } from "@/lib/time";

const LABEL: Record<string, string> = { completed: "Посетен", no_show: "Не дойде", canceled: "Отказан", cancelled: "Отказан", confirmed: "Записан" };

/** "5 visits · 1 no-show" under the client's name, with the history on tap. */
export function ClientBadge({ stats }: { stats: ClientStats | undefined }) {
  const [open, setOpen] = useState(false);
  if (!stats || (!stats.visits && !stats.noShows && !stats.canceled)) {
    return <p className="mt-1 text-xs font-semibold text-primary">Нов клиент</p>;
  }
  return (
    <div className="mt-1">
      <button className="inline-flex items-center gap-1 text-xs text-muted-foreground" onClick={() => setOpen(!open)}>
        <History className="size-3.5" />
        {stats.visits} {stats.visits === 1 ? "посещение" : "посещения"}
        {stats.noShows > 0 && <span className="font-semibold text-destructive"> · {stats.noShows} {stats.noShows === 1 ? "неявяване" : "неявявания"}</span>}
        {stats.canceled > 0 && <span> · {stats.canceled} отказани</span>}
        <span className="underline">{open ? "скрий" : "история"}</span>
      </button>
      {open && (
        <ul className="mt-2 space-y-1 rounded-xl bg-muted p-2 text-xs">
          {stats.history.slice(0, 10).map((h, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span>{sofiaParts(h.start_time).date.split("-").reverse().join(".")} {sofiaTime(h.start_time)} · {h.services?.name}{h.staff ? ` · ${h.staff.name}` : ""}</span>
              <span className={h.status === "no_show" ? "font-semibold text-destructive" : "text-muted-foreground"}>{LABEL[h.status] ?? h.status}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
