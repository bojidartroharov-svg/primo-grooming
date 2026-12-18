import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";
import { SocialLogin } from "@/components/SocialLogin";
import { useUser } from "@/lib/account";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { next?: string | undefined } =>
    ({ next: typeof s["next"] === "string" && s["next"].startsWith("/") && !s["next"].startsWith("//") ? s["next"] : undefined }),
  head: () => ({ meta: [{ title: "Вход — Primo" }, { name: "robots", content: "noindex" }] }),
  component: Login,
});

function Login() {
  const { next } = Route.useSearch();
  const { user } = useUser();
  const navigate = useNavigate();
  useEffect(() => { if (user) void navigate({ to: next ?? "/me", replace: true }); }, [user, next, navigate]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <Logo className="mx-auto size-14 !text-3xl" />
      <h1 className="mt-6 text-center font-display text-2xl font-extrabold">Влез в Primo</h1>
      <p className="mt-2 text-center text-sm text-muted-foreground">Записвай часове с едно докосване, виж историята си и любимите си салони.</p>
      <div className="mt-8"><SocialLogin next={next ?? "/me"} /></div>
      <p className="mt-6 text-center text-xs text-muted-foreground">
        С влизането приемаш <Link to="/privacy" className="underline">Политиката за поверителност</Link>.
      </p>
      <div className="mt-10 border-t border-border pt-6 text-center text-sm">
        <p className="text-muted-foreground">Работиш в салон?</p>
        <Link to="/admin/login" className="mt-1 inline-flex font-semibold text-primary">Вход за салони и служители →</Link>
      </div>
    </main>
  );
}
