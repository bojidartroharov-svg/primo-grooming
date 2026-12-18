import { useEffect, useState } from "react";
import { BellRing, Check, Loader2 } from "lucide-react";
import { enableOwnerPush, isIOSNotStandalone, pushSupported, type PushState } from "@/lib/push";
import { supabase } from "@/lib/supabase";

const KEY = "primo_owner_alerts";

/** "Get a notification on this phone for every new booking." */
export function OwnerAlerts({ tenantId }: { tenantId: string }) {
  const [state, setState] = useState<PushState>("idle");
  const [mode, setMode] = useState<"push" | "ios" | "unsupported" | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setMode(isIOSNotStandalone() ? "ios" : pushSupported() ? "push" : "unsupported");
    try { if (localStorage.getItem(KEY) === tenantId && Notification.permission === "granted") setState("enabled"); } catch { /* storage blocked */ }
  }, [tenantId]);
  if (mode === null || mode === "unsupported") return null;

  const enable = async () => {
    setError(""); setState("pending");
    try {
      const result = await enableOwnerPush(tenantId, async (row) => {
        const { error: e } = await supabase.from("owner_push_subscriptions").upsert(row, { onConflict: "tenant_id,endpoint" });
        if (e) throw new Error(e.code === "42P01" ? "Изпълнете SQL файла от 18.12, за да включите известията." : e.message);
      });
      setState(result);
      if (result === "enabled") try { localStorage.setItem(KEY, tenantId); } catch { /* storage blocked */ }
    } catch (e) {
      setState("error"); setError(e instanceof Error ? e.message : "Неуспешно включване.");
    }
  };

  if (state === "enabled") {
    return <p className="mt-3 flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground"><Check className="size-4 text-primary" />Известията за нови резервации са включени на този телефон.</p>;
  }
  return (
    <div className="mt-3 rounded-2xl border border-primary/30 bg-accent px-4 py-3">
      {mode === "ios" ? (
        <p className="text-sm">
          <b>Известия за нови резервации на iPhone:</b> натисни „Споделяне“ → „Добави към началния екран“, отвори Primo от иконата, влез и натисни бутона тук.
        </p>
      ) : (
        <button className="flex w-full items-center gap-2 text-left text-sm font-semibold text-primary" disabled={state === "pending"} onClick={() => void enable()}>
          {state === "pending" ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />}
          Получавай известие за всяка нова резервация на този телефон
        </button>
      )}
      {state === "denied" && <p className="mt-1 text-xs text-muted-foreground">Известията са забранени в настройките на браузъра.</p>}
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
