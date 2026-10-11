import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Scissors, CalendarCheck, LayoutDashboard, ArrowLeft } from "lucide-react";
import { fetchTenant } from "@/lib/supabase";

export function AppHeader({ mode, tenantId }: { mode: "client" | "admin"; tenantId?: string | undefined }) {
  const { data } = useQuery({ queryKey: ["tenant", tenantId ?? "default"], queryFn: () => fetchTenant(tenantId) });
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/"))}
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-card"
          aria-label="Назад"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
          <Scissors className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{mode === "admin" ? "Табло" : "Онлайн резервация"}</p>
          <h1 className="truncate font-display text-lg font-bold leading-tight">
            {data?.name ?? "Gentlemen's Barber Sofia"}
          </h1>
        </div>
        <Link
          to={mode === "admin" ? "/" : "/admin"}
          className="fab"
          aria-label={mode === "admin" ? "Клиентски изглед" : "Админ табло"}
        >
          {mode === "admin" ? <CalendarCheck className="size-5" /> : <LayoutDashboard className="size-5" />}
        </Link>
      </div>
    </header>
  );
}
