import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, LogOut, MapPin, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { loadOwner } from "@/lib/owner";
import { signOutOwner, supabase, type Tenant } from "@/lib/supabase";

export const Route = createFileRoute("/admin/approvals")({
  ssr: false,
  beforeLoad: async () => {
    const o = await loadOwner();
    if (!o) throw redirect({ to: "/admin/login" });
    if (!o.superAdmin) throw redirect({ to: "/admin" });
    return { owner: o };
  },
  head: () => ({
    meta: [
      { title: "Одобрение на салони" },
      { name: "description", content: "Преглед и одобрение на новорегистрирани салони." },
      { property: "og:title", content: "Одобрение на салони" },
      { property: "og:description", content: "Преглед и одобрение на нови салони." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ApprovalsPage,
});

const LABEL: Record<string, string> = { pending: "Чака", approved: "Одобрен", rejected: "Отказан" };

function ApprovalsPage() {
  const { owner } = Route.useRouteContext();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const list = useQuery({
    queryKey: ["all-tenants", filter],
    queryFn: async () => {
      let q = supabase.from("tenants").select("*").order("name");
      if (filter === "pending") q = q.eq("status", "pending");
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data as Tenant[];
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("tenants").update({ status }).eq("id", id);
      if (error) throw new Error(error.message);
      return status;
    },
    onSuccess: (s) => {
      toast.success(s === "approved" ? "Салонът е одобрен." : "Салонът е отказан.");
      qc.invalidateQueries({ queryKey: ["all-tenants"] });
      qc.invalidateQueries({ queryKey: ["tenants"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const logout = async () => {
    await signOutOwner();
    qc.clear();
    navigate({ to: "/admin/login", replace: true });
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="eyebrow">Главен администратор</p>
          <h1 className="font-display text-xl font-bold">Одобрение на салони</h1>
        </div>
        <div className="flex gap-2">
          {owner.tenant && <Link to="/admin" className="slot !h-10 px-3 text-sm">Моят салон</Link>}
          <button onClick={logout} className="grid size-10 place-items-center rounded-full bg-card text-muted-foreground" aria-label="Изход"><LogOut className="size-4" /></button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-border bg-card p-1">
        <button className="slot !h-9 !border-0" data-active={filter === "pending"} onClick={() => setFilter("pending")}>Чакащи</button>
        <button className="slot !h-9 !border-0" data-active={filter === "all"} onClick={() => setFilter("all")}>Всички</button>
      </div>

      {list.isLoading && <p className="mt-6 text-muted-foreground">Зареждане…</p>}
      {list.error && <p className="mt-6 text-destructive">{(list.error as Error).message}</p>}
      {list.data?.length === 0 && <p className="mt-10 text-center text-muted-foreground">Няма салони, които чакат одобрение.</p>}

      <ul className="mt-4 space-y-3">
        {list.data?.map((t) => (
          <li key={t.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold">{t.name}</p>
              <span className="badge" data-status={t.status === "approved" ? "completed" : t.status === "rejected" ? "canceled" : "confirmed"}>
                {LABEL[t.status ?? ""] ?? t.status}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-3.5" />{t.city}, {t.address}</p>
            {t.phone && <a href={`tel:${t.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm text-primary"><Phone className="size-3.5" />{t.phone}</a>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="btn-success" disabled={setStatus.isPending || t.status === "approved"} onClick={() => setStatus.mutate({ id: t.id, status: "approved" })}>
                <Check className="size-4" />Одобри
              </button>
              <button className="btn-danger" disabled={setStatus.isPending || t.status === "rejected"} onClick={() => setStatus.mutate({ id: t.id, status: "rejected" })}>
                <X className="size-4" />Откажи
              </button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
