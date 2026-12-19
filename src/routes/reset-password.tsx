import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { isRecoveryHash, LANDING_HASH, linkErrorInHash, passwordRecoveryError, RECOVERY_FLAG } from "@/lib/password-recovery";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Нова парола | Primo Grooming" },
    { name: "description", content: "Задайте нова парола за профила на вашия салон." },
    { property: "og:title", content: "Нова парола | Primo Grooming" },
    { property: "og:description", content: "Възстановяване на достъпа до вашия салон." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const qc = useQueryClient();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [usedLink, setUsedLink] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  useEffect(() => {
    let active = true;
    let recovered = false;
    let flagged = false;
    try { flagged = sessionStorage.getItem(RECOVERY_FLAG) === "1"; sessionStorage.removeItem(RECOVERY_FLAG); } catch { /* storage unavailable */ }
    const recoveryHash = isRecoveryHash(LANDING_HASH) || isRecoveryHash(window.location.hash) || flagged;
    if (linkErrorInHash(LANDING_HASH)) setUsedLink(true);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        recovered = true;
        if (active) setState("ready");
      }
    });
    void supabase.auth.getUser().then(({ data, error }) => {
      if (active && !recovered) setState(recoveryHash && data.user && !error ? "ready" : "invalid");
    }).catch(() => { if (active && !recovered) setState("invalid"); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const reset = useMutation({
    mutationFn: async () => {
      if (state !== "ready") throw new Error("Отворете валиден линк от имейла за нова парола.");
      const validation = passwordRecoveryError(password, confirmation);
      if (validation) throw new Error(validation);
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(`Паролата не е променена. ${error.message}`);
      await qc.cancelQueries();
      qc.clear();
      await supabase.auth.signOut();
    },
  });

  return <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
    <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground"><Lock className="size-6" /></div>
    <h1 className="mt-6 text-center font-display text-2xl font-bold">Нова парола</h1>
    {state === "checking" && <p role="status" className="mt-6 text-center text-muted-foreground">Проверка на линка…</p>}
    {state === "invalid" && <p role="alert" className="mt-6 text-center text-sm text-destructive">{usedLink ? "Този линк вече е използван или е изтекъл." : "Линкът е невалиден или е изтекъл."} Работи само <b>последният</b> изпратен линк и само веднъж. Поискайте нов от <Link to="/admin/login" className="underline">„Забравена парола?“</Link> и отворете най-новото писмо.</p>}
    {reset.isSuccess ? <p role="status" className="mt-6 text-center text-primary">Паролата е променена успешно. Влезте с новата си парола.</p> : state === "ready" && <form className="mt-8 space-y-3" onSubmit={(e) => { e.preventDefault(); reset.mutate(); }}>
      <label className="block text-sm">Нова парола<input className="field mt-2" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <label className="block text-sm">Повторете паролата<input className="field mt-2" type="password" autoComplete="new-password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></label>
      <p className="text-xs text-muted-foreground">Използвайте поне 8 символа.</p>
      {reset.error && <p role="alert" className="text-sm text-destructive">{reset.error.message}</p>}
      <button className="btn-primary w-full" disabled={reset.isPending}>{reset.isPending ? "Запазване…" : "Запази новата парола"}</button>
    </form>}
    <Link to="/admin/login" className="mt-6 text-center text-sm text-primary">Обратно към входа</Link>
  </main>;
}