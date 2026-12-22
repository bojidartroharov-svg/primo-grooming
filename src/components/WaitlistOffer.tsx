import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BellPlus, Check, Loader2 } from "lucide-react";
import { joinWaitlist } from "@/lib/waitlist";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";

/** Fully booked day: the client leaves name + phone and the salon calls if a slot frees up. */
export function WaitlistOffer(props: {
  tenantId: string;
  staffId: string | null;
  serviceId: string | null;
  date: string;
  dateLabel: string;
  name: string;
  phone: string;
  onName: (v: string) => void;
  onPhone: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const join = useMutation({
    mutationFn: () => {
      const phone = normalizeBgPhone(props.phone);
      if (props.name.trim().length < 2) throw new Error("Въведете име.");
      if (!phone) throw new Error(PHONE_ERR);
      return joinWaitlist({
        tenantId: props.tenantId,
        staffId: props.staffId,
        serviceId: props.serviceId,
        date: props.date,
        name: props.name.trim(),
        phone,
      });
    },
  });
  if (join.isSuccess) {
    return (
      <div className="col-span-4 rounded-2xl bg-accent p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold text-primary">
          <Check className="size-4" />
          Записан си в листа на чакащите{join.data > 1 ? ` (№ ${join.data})` : ""}.
        </p>
        <p className="mt-1 text-muted-foreground">
          Ако някой откаже час на {props.dateLabel}, салонът ще ти пише или ще ти се обади.
        </p>
      </div>
    );
  }
  return (
    <div className="col-span-4 rounded-2xl border border-primary/40 bg-card p-4 text-sm">
      <p className="font-semibold">Няма свободни часове на {props.dateLabel}.</p>
      {!open ? (
        <button className="btn-primary mt-3 w-full gap-2" onClick={() => setOpen(true)}>
          <BellPlus className="size-4" />
          Чакай за освободен час
        </button>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-muted-foreground">
            Ако някой откаже, салонът ще ти пише първо на теб.
          </p>
          <input
            className="field"
            placeholder="Твоето име"
            autoComplete="name"
            value={props.name}
            maxLength={60}
            onChange={(e) => props.onName(e.target.value)}
          />
          <input
            className="field"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="Телефон, напр. 088 812 3456"
            value={props.phone}
            maxLength={20}
            onChange={(e) => props.onPhone(e.target.value)}
          />
          {join.error && <p className="text-destructive">{(join.error as Error).message}</p>}
          <button
            className="btn-primary w-full gap-2"
            disabled={join.isPending}
            onClick={() => join.mutate()}
          >
            {join.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <BellPlus className="size-4" />
            )}
            Запиши ме в чакащите
          </button>
        </div>
      )}
    </div>
  );
}
