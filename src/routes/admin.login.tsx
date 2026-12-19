import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatCountdown, useCooldown } from "@/lib/cooldown";
import { SocialLogin } from "@/components/SocialLogin";

export const Route = createFileRoute("/admin/login")({
  head: () => ({
    meta: [
      { title: "Вход за салони" },
      { name: "description", content: "Вход в таблото за управление на салона." },
      { property: "og:title", content: "Вход за салони" },
      { property: "og:description", content: "Вход в таблото за управление." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgotPassword, setForgotPassword] = useState(false);
  const cooldown = useCooldown();

  const recovery = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        if (error.status === 429 || /rate limit|security purposes/i.test(error.message)) throw new Error("Изпратихме писмо преди малко. Изчакайте минута и опитайте пак.");
        throw new Error(`Не успяхме да изпратим линка. ${error.message}`);
      }
    },
    onSuccess: () => cooldown.start(),
  });

  const login = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        console.error("Login error:", error);
        if (/confirm/i.test(error.message)) throw new Error("Първо потвърдете имейла си от писмото, което ви изпратихме.");
        throw new Error("Грешен имейл или парола.");
      }
    },
    onSuccess: () => {
      qc.clear();
      navigate({ to: "/admin", replace: true });
    },
  });

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
        <Lock className="size-6" />
      </div>
      <h1 className="mt-6 text-center font-display text-2xl font-bold">{forgotPassword ? "Забравена парола" : "Вход за салони и служители"}</h1>
      {forgotPassword && <p className="mt-3 text-center text-sm text-muted-foreground">Въведете имейла на профила на вашия салон. Ще получите линк за нова парола.</p>}
      <form className="mt-8 space-y-3" onSubmit={(e) => { e.preventDefault(); if (forgotPassword) recovery.mutate(); else if (email && password) login.mutate(); }}>
        <input className="field" type="email" required aria-label="Имейл" autoComplete="email" placeholder="Имейл" value={email} onChange={(e) => setEmail(e.target.value)} />
        {!forgotPassword && <input className="field" type="password" aria-label="Парола" autoComplete="current-password" placeholder="Парола" value={password} onChange={(e) => setPassword(e.target.value)} />}
        {!forgotPassword && login.error && <p role="alert" className="text-sm text-destructive">{(login.error as Error).message}</p>}
        {forgotPassword && recovery.error && <p role="alert" className="text-sm text-destructive">{recovery.error.message}</p>}
        {forgotPassword && recovery.isSuccess && <p role="status" className="text-sm text-primary">Ако има профил с този имейл, ще получите линк за нова парола. Проверете и папка „Спам“.</p>}
        <button className="btn-primary w-full" disabled={!email || (forgotPassword ? recovery.isPending || cooldown.left > 0 : !password || login.isPending)}>
          {forgotPassword ? (recovery.isPending ? "Изпращане…" : cooldown.left > 0 ? `Изпрати отново след ${formatCountdown(cooldown.left)}` : recovery.isSuccess ? "Изпрати линка отново" : "Изпрати линк за нова парола") : (login.isPending ? "Проверка…" : "Вход")}
        </button>
      </form>
      <button type="button" className="mt-4 text-center text-sm text-primary" onClick={() => { setForgotPassword(!forgotPassword); recovery.reset(); login.reset(); }}>
        {forgotPassword ? "Обратно към входа" : "Забравена парола?"}
      </button>
      {!forgotPassword && (
        <div className="mt-6 border-t border-border pt-6">
          <p className="mb-3 text-center text-xs text-muted-foreground">Служител с покана? Влез с Google или с код по имейл — със същия имейл.</p>
          <SocialLogin next="/admin" />
        </div>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Нямате профил? <Link to="/register-shop" className="text-primary">Регистрирай салон</Link>
      </p>
    </main>
  );
}
