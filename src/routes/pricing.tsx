import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { formatEUR, PLANS, yearlyPrice } from "@/lib/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Цени и планове за бръснарници — от €10/месец" },
      { name: "description", content: "Изберете план Старт, Про или Премиум и приемайте онлайн резервации. Годишно плащане — 2 месеца безплатно." },
      { property: "og:title", content: "Цени и планове за бръснарници" },
      { property: "og:description", content: "Старт €10, Про €20, Премиум €35 на месец." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PricingPage,
});

function PricingPage() {
  const [yearly, setYearly] = useState(false);
  return (
    <div className="min-h-dvh pb-12">
      <header className="border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link to="/" className="grid size-10 place-items-center rounded-xl bg-card" aria-label="Назад"><ArrowLeft className="size-5" /></Link>
          <h1 className="font-display text-lg font-bold">Планове</h1>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="text-center">
          <p className="eyebrow !text-primary">Цени</p>
          <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Повече клиенти. По-малко обаждания.</h2>
          <p className="mx-auto mt-3 max-w-md text-muted-foreground">Появете се на картата и приемайте резервации 24/7. Изберете плана за вашия салон.</p>
          <label className="mt-6 inline-flex cursor-pointer items-center gap-3 rounded-full border border-border bg-card px-4 py-2">
            <span className="text-sm font-semibold">Плащане за 1 година - 2 месеца безплатно</span>
            <button type="button" role="switch" aria-checked={yearly} onClick={() => setYearly(!yearly)}
              className="relative h-6 w-11 rounded-full bg-muted transition data-[on=true]:bg-primary" data-on={yearly}>
              <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-foreground transition data-[on=true]:translate-x-5" data-on={yearly} />
            </button>
          </label>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.id} className={`lift glass relative flex flex-col p-6 ${p.popular ? "!border-2 !border-primary md:-translate-y-2" : ""}`}>
              {p.popular && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-foreground">Най-популярен</span>}
              <h3 className="font-display text-xl font-bold">{p.name}</h3>
              <p className="text-sm text-muted-foreground">{p.tagline}</p>
              <p className="mt-5">
                <span className="font-display text-4xl font-bold">{formatEUR(yearly ? yearlyPrice(p.monthly) : p.monthly)}</span>
                <span className="text-muted-foreground"> / {yearly ? "година" : "месец"}</span>
              </p>
              {yearly && <p className="text-xs font-semibold text-success">Спестявате {formatEUR(p.monthly * 2)}</p>}
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="size-4 shrink-0 text-primary" />{f}</li>)}
              </ul>
              <Link to="/register-shop" search={{ plan: p.id, billing: yearly ? "yearly" : "monthly" }} className="btn-primary mt-6 w-full">Избери план</Link>
            </div>
          ))}
        </div>
        <p className="mt-8 text-center text-xs text-muted-foreground">Всички цени са в евро (€). Без безплатен план.</p>
      </main>
    </div>
  );
}
