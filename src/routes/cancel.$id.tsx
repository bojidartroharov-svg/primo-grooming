import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarX, Check, Loader2 } from "lucide-react";
import { fetchTenant } from "@/lib/supabase";
import { isUuid } from "@/lib/app-manifest";
import { cancelByPhone } from "@/lib/account";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";

// Link sent with the booking: the client cancels by confirming the phone they booked with.
export const Route = createFileRoute("/cancel/$id")({
  validateSearch: (s: Record<string, unknown>): { t?: string | undefined } => ({ t: isUuid(s["t"]) ? s["t"] : undefined }),
  head: () => ({ meta: [{ title: "Откажи час — Primo" }, { name: "robots", content: "noindex" }] }),
  component: CancelPage,
});

function CancelPage() {
  const { id } = Route.useParams();
  const { t } = Route.useSearch();
  const shop = useQuery({ queryKey: ["tenant", t], queryFn: () => fetchTenant(t!), enabled: !!t });
  const [phone, setPhone] = useState("");
  const cancel = useMutation({
    mutationFn: async () => {
      const p = normalizeBgPhone(phone);
      if (!p) throw new Error(PHONE_ERR);
      await cancelByPhone(id, p);
    },
  });
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10 text-center">
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-muted">
        {cancel.isSuccess ? <Check className="size-8 text-success" /> : <CalendarX className="size-8" />}
      </div>
      {!isUuid(id) ? <p className="mt-5 text-destructive">Линкът не е валиден.</p> : cancel.isSuccess ? (
        <>
          <h1 className="mt-5 font-display text-2xl font-extrabold">Часът е отказан</h1>
          <p className="mt-2 text-muted-foreground">{shop.data ? `${shop.data.name} е уведомен.` : "Салонът е уведомен."} Благодарим, че предупреди навреме.</p>
          {shop.data && <Link to="/book/$slug" params={{ slug: shop.data.slug }} className="btn-primary mt-6 w-full">Запиши друг час</Link>}
        </>
      ) : (
        <>
          <p className="eyebrow mt-5">{shop.data?.name ?? "Твоят час"}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold">Откажи часа</h1>
          <p className="mt-2 text-sm text-muted-foreground">За сигурност въведи телефона, с който записа часа.</p>
          <input className="field mt-5" type="tel" inputMode="tel" autoComplete="tel" placeholder="напр. 088 812 3456" maxLength={20}
            value={phone} onChange={(e) => setPhone(e.target.value)} />
          {cancel.error && <p className="mt-2 text-sm text-destructive">{(cancel.error as Error).message}</p>}
          <button className="btn-primary mt-3 w-full gap-2 !bg-destructive" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
            {cancel.isPending && <Loader2 className="size-4 animate-spin" />}Откажи часа
          </button>
          <Link to="/" className="mt-6 text-sm font-semibold text-primary">Не, запазвам часа</Link>
        </>
      )}
    </main>
  );
}
