import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Bell, BellRing, Check, Loader2, PlusSquare, Share } from "lucide-react";
import { fetchTenant } from "@/lib/supabase";
import { enableBookingPush, isIOSNotStandalone, pushSupported, type PushState } from "@/lib/push";
import { getPushPublicKey, savePushSubscription } from "@/lib/push.functions";
import { isUuid } from "@/lib/app-manifest";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";

// Opened by the installed app (iPhone Home Screen), so the client can switch on reminders for a booking.
export const Route = createFileRoute("/my-booking/$id")({
  validateSearch: (s: Record<string, unknown>): { t?: string | undefined } => ({ t: isUuid(s["t"]) ? s["t"] : undefined }),
  head: () => ({ meta: [{ title: "Моят час — Primo" }, { name: "robots", content: "noindex" }] }),
  component: MyBooking,
});

function MyBooking() {
  const { id } = Route.useParams();
  const { t } = Route.useSearch();
  const valid = isUuid(id) && !!t;
  const shop = useQuery({ queryKey: ["tenant", t], queryFn: () => fetchTenant(t!), enabled: valid });
  const [mode, setMode] = useState<"ios" | "push" | "unsupported" | null>(null);
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<PushState>("idle");
  const [error, setError] = useState("");
  const getKey = useServerFn(getPushPublicKey);
  const savePush = useServerFn(savePushSubscription);

  useEffect(() => setMode(isIOSNotStandalone() ? "ios" : pushSupported() ? "push" : "unsupported"), []);

  const enable = async () => {
    const normalized = normalizeBgPhone(phone);
    if (!normalized) return setError(PHONE_ERR);
    if (!valid) return setError("Линкът към часа не е валиден.");
    setError("");
    setState("pending");
    try {
      setState(await enableBookingPush({ booking_id: id, tenant_id: t!, phone_number: normalized }, getKey, savePush));
    } catch (cause) {
      setState("error");
      setError(cause instanceof Error ? cause.message : "Неуспешно включване на напомнянията.");
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="rounded-3xl border-2 border-primary/60 bg-card p-6 text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-primary-foreground">
          {state === "enabled" ? <Check className="size-8" /> : <BellRing className="size-8" />}
        </div>
        <p className="eyebrow mt-5">{shop.data?.name ?? "Твоят час"}</p>
        <h1 className="mt-1 font-display text-xl font-bold">
          {state === "enabled" ? "Напомнянията са включени" : "Включи напомнянията за часа си"}
        </h1>

        {!valid && <p className="mt-4 text-sm text-destructive">Линкът към часа не е валиден.</p>}

        {valid && state === "enabled" && (
          <p className="mt-3 text-sm text-muted-foreground">Ще получиш известие ден преди и 1 час преди часа си.</p>
        )}

        {valid && mode === "ios" && state !== "enabled" && (
          <ol className="mt-5 space-y-3 text-left text-sm">
            <li className="flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted"><Share className="size-4" /></span>
              <span>Натисни „Споделяне“ долу в Safari.</span></li>
            <li className="flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted"><PlusSquare className="size-4" /></span>
              <span>Избери „Добави към началния екран“ → „Добави“.</span></li>
            <li className="flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted"><Bell className="size-4" /></span>
              <span>Отвори Primo от иконата и включи напомнянията.</span></li>
          </ol>
        )}

        {valid && mode === "push" && state !== "enabled" && (
          <div className="mt-5 space-y-3 text-left">
            <label className="block space-y-1">
              <span className="eyebrow">Телефонът, с който записа часа</span>
              <input className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="напр. 088 812 3456"
                value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
            </label>
            {state === "denied" && <p className="text-sm text-muted-foreground">Известията са забранени в настройките на телефона. Разреши ги за Primo и опитай пак.</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <button className="btn-primary w-full gap-2" disabled={state === "pending"} onClick={() => void enable()}>
              {state === "pending" ? <><Loader2 className="size-4 animate-spin" />Включване…</> : <><Bell className="size-4" />Включи напомнянията</>}
            </button>
          </div>
        )}

        {mode === "unsupported" && <p className="mt-4 text-sm text-muted-foreground">Този браузър не поддържа известия.</p>}

        <Link to="/" className="mt-6 inline-flex text-sm font-semibold text-primary">Към бръснарниците →</Link>
      </div>
    </main>
  );
}
