import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Repeat as RepeatIcon, X } from "lucide-react";
import { toast } from "sonner";
import { fetchBusy, fetchServices, fetchStaff, fetchTenant, supabase, todayStr } from "@/lib/supabase";
import { dayScheduleFor, daySlots } from "@/lib/slots";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";
import { sofiaParts, sofiaToUtc } from "@/lib/time";
import { createSeries, describeRepeat, nextDates, REPEAT_LABEL, shortDate, type Repeat } from "@/lib/recurring";

/** Owner or specialist adds a booking that came by phone or walked in — once, or every (other) week. */
export function ManualBooking({ tenantId, date: initialDate, onClose, onlyStaffId }: { tenantId: string; date: string; onClose: () => void; onlyStaffId?: string }) {
  const qc = useQueryClient();
  const tenant = useQuery({ queryKey: ["tenant", tenantId], queryFn: () => fetchTenant(tenantId) });
  const staff = useQuery({ queryKey: ["staff", tenantId], queryFn: () => fetchStaff(tenantId) });
  const services = useQuery({ queryKey: ["services", tenantId], queryFn: () => fetchServices(tenantId) });
  const barbers = (staff.data ?? []).filter((b) => b.active !== false && (!onlyStaffId || String(b.id) === onlyStaffId));

  const [date, setDate] = useState(initialDate);
  const [staffId, setStaffId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [repeat, setRepeat] = useState<Repeat>(0);
  const barber = barbers.find((b) => String(b.id) === (staffId || String(barbers[0]?.id ?? "")));
  const service = services.data?.find((s) => String(s.id) === (serviceId || String(services.data?.[0]?.id ?? "")));

  const busy = useQuery({
    queryKey: ["busy", tenantId, String(barber?.id ?? ""), date],
    queryFn: () => fetchBusy(tenantId, String(barber!.id), date),
    enabled: !!barber,
  });
  const slots = useMemo(() => {
    if (!barber || !service) return [];
    const day = dayScheduleFor(date, barber.schedule ?? tenant.data?.daily_schedule);
    return daySlots(day, service.duration_minutes, busy.data ?? [], date === todayStr() ? sofiaParts().minutes : -1);
  }, [barber, service, date, busy.data, tenant.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!barber || !service) throw new Error("Изберете специалист и услуга.");
      if (!/^\d{2}:\d{2}$/.test(time)) throw new Error("Изберете час.");
      if (name.trim().length < 2) throw new Error("Въведете име на клиента.");
      const cleanPhone = phone.trim() ? normalizeBgPhone(phone) : null;
      if (phone.trim() && !cleanPhone) throw new Error(PHONE_ERR);
      if (repeat) {
        const r = await createSeries({ tenantId, staffId: barber.id, serviceId: service.id, name: name.trim().slice(0, 60), phone: cleanPhone, date, time, repeat });
        return { series: true as const, ...r };
      }
      const row = {
        id: crypto.randomUUID(), tenant_id: tenantId, staff_id: barber.id, service_id: service.id,
        client_name: name.trim().slice(0, 60), client_phone: cleanPhone, start_time: sofiaToUtc(date, time), status: "confirmed",
      };
      let { error } = await supabase.from("appointments").insert(row);
      // Older databases still require a phone: save the walk-in with an empty one.
      if (error?.code === "23502" && !cleanPhone) ({ error } = await supabase.from("appointments").insert({ ...row, client_phone: "" }));
      if (error) {
        if (/slot_taken/.test(error.message)) throw new Error("Този час вече е зает при този специалист.");
        if (error.code === "42501") throw new Error("Нямате права да добавяте часове. Изпълнете SQL файла от 18.12.");
        throw new Error(error.message);
      }
      return { series: false as const, created: 1, skipped: [] as string[] };
    },
    onSuccess: (r) => {
      if (r.series) {
        toast.success(`Повтарящ се час: ${name.trim()}, ${describeRepeat(date, time, repeat)}`, {
          description: `Записани ${r.created} часа напред в календара.${r.skipped.length ? ` Пропуснати (заето): ${r.skipped.join(", ")}.` : ""}`,
          duration: 10000,
        });
        void qc.invalidateQueries({ queryKey: ["series"] });
      } else toast.success(`Часът е добавен: ${time}, ${name.trim()}`);
      void qc.invalidateQueries({ queryKey: ["appts"] });
      void qc.invalidateQueries({ queryKey: ["busy"] });
      onClose();
    },
  });

  return (
    <div className="mt-4 rounded-2xl border-2 border-primary/60 bg-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold">Нов час</h3>
        <button onClick={onClose} className="grid size-9 place-items-center rounded-full bg-muted" aria-label="Затвори"><X className="size-4" /></button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <select className="field" value={String(barber?.id ?? "")} onChange={(e) => { setStaffId(e.target.value); setTime(""); }} aria-label="Специалист">
          {barbers.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
        </select>
        <select className="field" value={String(service?.id ?? "")} onChange={(e) => { setServiceId(e.target.value); setTime(""); }} aria-label="Услуга">
          {services.data?.map((s) => <option key={s.id} value={String(s.id)}>{s.name} · {s.duration_minutes} мин</option>)}
        </select>
      </div>
      <input type="date" className="field mt-2" value={date} min={todayStr()} onChange={(e) => { setDate(e.target.value); setTime(""); }} aria-label="Дата" />
      <p className="eyebrow mt-3">Свободни часове</p>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {slots.filter((s) => s.available).map((s) => (
          <button key={s.time} className="slot" data-active={time === s.time} onClick={() => setTime(s.time)}>{s.time}</button>
        ))}
      </div>
      {slots.length > 0 && !slots.some((s) => s.available) && <p className="mt-1 text-sm text-muted-foreground">Няма свободни часове този ден.</p>}
      <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        Друг час:
        <input type="time" step={300} className="field !h-9 !w-auto !text-sm" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <div className="mt-3 space-y-2">
        <input className="field" placeholder="Име на клиента" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <input className="field" type="tel" inputMode="tel" placeholder="Телефон (по желание)" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <p className="eyebrow mt-3">Повтаряне</p>
      <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Повтаряне">
        {([0, 1, 2] as Repeat[]).map((r) => (
          <button key={r} type="button" role="radio" aria-checked={repeat === r} className="slot text-xs" data-active={repeat === r} onClick={() => setRepeat(r)}>{REPEAT_LABEL[r]}</button>
        ))}
      </div>
      {repeat > 0 && (
        <div className="mt-2 rounded-xl bg-accent/60 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-semibold"><RepeatIcon className="size-4 text-primary" />{time ? `${name.trim() || "Клиентът"} — ${describeRepeat(date, time, repeat)}` : "Изберете час"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Следващи: {nextDates(date, repeat, 4).map(shortDate).join(", ")}… Часовете се добавят сами 12 седмици напред, докато не спрете повторението. Ако някоя дата е заета, тя се пропуска.
          </p>
        </div>
      )}
      {save.error && <p className="mt-2 text-sm text-destructive">{(save.error as Error).message}</p>}
      <button className="btn-primary mt-3 w-full gap-2" disabled={save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? <Loader2 className="size-4 animate-spin" /> : repeat ? <RepeatIcon className="size-4" /> : <Plus className="size-4" />}{repeat ? "Запиши повтарящия се час" : "Запиши часа"}
      </button>
    </div>
  );
}
