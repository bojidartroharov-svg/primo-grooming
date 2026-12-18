import { useState } from "react";
import { Loader2 } from "lucide-react";
import { signInWith, type Provider } from "@/lib/account";

/** "Continue with Google / Apple" buttons. */
export function SocialLogin({ next = "/me" }: { next?: string }) {
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState("");
  const go = async (p: Provider) => {
    setError(""); setBusy(p);
    try { await signInWith(p, next); } catch (e) { setError(e instanceof Error ? e.message : "Входът не успя."); setBusy(null); }
  };
  return (
    <div className="space-y-2">
      <button className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-card font-semibold transition hover:border-foreground/30"
        disabled={!!busy} onClick={() => void go("google")}>
        {busy === "google" && <Loader2 className="size-4 animate-spin" />}
        Продължи с Google
      </button>
      <button className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground font-semibold text-background transition hover:opacity-90"
        disabled={!!busy} onClick={() => void go("apple")}>
        {busy === "apple" && <Loader2 className="size-4 animate-spin" />}
        Продължи с Apple
      </button>
      {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
    </div>
  );
}
