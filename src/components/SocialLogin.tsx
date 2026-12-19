import { useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { sendEmailCode, verifyEmailCode } from "@/lib/account";
import { signInWith, type Provider } from "@/lib/account";
import { formatCountdown, useCooldown } from "@/lib/cooldown";

const APPLE_ENABLED = false;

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
      {/* Apple sign-in: add back when an Apple Developer account is set up (APPLE_ENABLED). */}
      {APPLE_ENABLED && (
        <button className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground font-semibold text-background transition hover:opacity-90"
          disabled={!!busy} onClick={() => void go("apple")}>
          {busy === "apple" && <Loader2 className="size-4 animate-spin" />}
          Продължи с Apple
        </button>
      )}
      {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
      <div className="flex items-center gap-3 py-2 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />или с имейл<span className="h-px flex-1 bg-border" /></div>
      <EmailLogin next={next} />
    </div>
  );
}

/** Passwordless: we email a sign-in link and a 6-digit code; either one works. */
function EmailLogin({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);
  const cooldown = useCooldown();
  const send = async () => {
    setError("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Въведи валиден имейл.");
    setBusy(true);
    try { await sendEmailCode(email.trim(), next); if (sent) setResent(true); setSent(true); cooldown.start(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const verify = async () => {
    setError("");
    if (!/^\d{6,8}$/.test(code.trim())) return setError("Въведи кода от писмото.");
    setBusy(true);
    try { await verifyEmailCode(email.trim(), code.trim()); window.location.href = next; } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  if (sent) {
    return (
      <div className="space-y-2 rounded-2xl border border-border bg-card p-4 text-left">
        <p className="text-sm">Изпратихме писмо на <b>{email.trim()}</b>. Натисни линка в него или въведи кода:</p>
        <p className="text-xs text-muted-foreground">Не го виждаш? Провери папка <b>Спам</b> и натисни „Не е спам“.</p>
        <input className="field text-center tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={8}
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        <button className="btn-primary !h-11 w-full gap-2" disabled={busy} onClick={() => void verify()}>{busy && <Loader2 className="size-4 animate-spin" />}Влез</button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {resent && cooldown.left > 0 && <p role="status" className="text-center text-xs text-primary">Изпратихме нов код.</p>}
        <div className="flex items-center justify-between gap-2 pt-1 text-xs">
          <button type="button" className="font-semibold text-primary disabled:font-normal disabled:text-muted-foreground" disabled={busy || cooldown.left > 0} onClick={() => void send()}>
            {cooldown.left > 0 ? `Нов код след ${formatCountdown(cooldown.left)}` : "Изпрати нов код"}
          </button>
          <button type="button" className="text-muted-foreground underline" onClick={() => { setSent(false); setResent(false); setCode(""); setError(""); }}>Друг имейл</button>
        </div>
      </div>
    );
  }
  return (
    <form className="space-y-2" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <input className="field" type="email" autoComplete="email" placeholder="ime@primer.bg" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-card font-semibold transition hover:border-foreground/30" disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}Продължи с имейл
      </button>
      {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
    </form>
  );
}
