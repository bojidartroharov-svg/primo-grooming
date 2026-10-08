import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/admin/login")({
  head: () => ({
    meta: [
      { title: "Вход за салони" },
      { name: "description", content: "Вход в таблото за управление на бръснарницата." },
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
      <h1 className="mt-6 text-center font-display text-2xl font-bold">Вход за салони</h1>
      <form className="mt-8 space-y-3" onSubmit={(e) => { e.preventDefault(); if (email && password) login.mutate(); }}>
        <input className="field" type="email" autoComplete="email" placeholder="Имейл" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" type="password" autoComplete="current-password" placeholder="Парола" value={password} onChange={(e) => setPassword(e.target.value)} />
        {login.error && <p className="text-sm text-destructive">{(login.error as Error).message}</p>}
        <button className="btn-primary w-full" disabled={!email || !password || login.isPending}>
          {login.isPending ? "Проверка…" : "Вход"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Нямате профил? <Link to="/register-shop" className="text-primary">Регистрирай салон</Link>
      </p>
    </main>
  );
}
