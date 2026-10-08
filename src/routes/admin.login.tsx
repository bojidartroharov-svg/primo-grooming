import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Lock } from "lucide-react";
import { fetchTenants, setAdminTenant, supabase, TENANT_SLUG } from "@/lib/supabase";

export const Route = createFileRoute("/admin/login")({
  head: () => ({
    meta: [
      { title: "Вход за бръснари" },
      { name: "description", content: "Вход в таблото за управление на бръснарницата." },
      { property: "og:title", content: "Вход за бръснари" },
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
  const tenants = useQuery({ queryKey: ["tenants"], queryFn: fetchTenants });
  const [slug, setSlug] = useState(TENANT_SLUG);
  const [pin, setPin] = useState("");

  const login = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("admin_login", { p_slug: slug, p_pin: pin.trim() });
      if (error) throw new Error("Входът не е наличен. Проверете настройките на базата.");
      if (!data) throw new Error("Грешен ПИН код.");
      return data as string;
    },
    onSuccess: (id) => {
      setAdminTenant(id);
      navigate({ to: "/admin", replace: true });
    },
  });

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
        <Lock className="size-6" />
      </div>
      <h1 className="mt-6 text-center font-display text-2xl font-bold">Вход за бръснари</h1>
      <form
        className="mt-8 space-y-3"
        onSubmit={(e) => { e.preventDefault(); if (pin.trim()) login.mutate(); }}
      >
        <select className="field" value={slug} onChange={(e) => setSlug(e.target.value)}>
          {(tenants.data ?? []).map((t) => <option key={t.id} value={t.slug}>{t.name}</option>)}
        </select>
        <input className="field text-center tracking-[0.5em]" type="password" inputMode="numeric" autoComplete="current-password"
          placeholder="ПИН" maxLength={32} value={pin} onChange={(e) => setPin(e.target.value)} />
        {login.error && <p className="text-sm text-destructive">{(login.error as Error).message}</p>}
        <button className="btn-primary w-full" disabled={!pin.trim() || login.isPending}>
          {login.isPending ? "Проверка…" : "Вход"}
        </button>
      </form>
    </main>
  );
}
