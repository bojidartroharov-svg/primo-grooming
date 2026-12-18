import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BellRing, MoreHorizontal } from "lucide-react";
import { fetchShopPage, prefetch } from "@/lib/supabase";
import { calendarFileUrl } from "@/lib/calendar";
import { detectInApp, externalBrowserUrl, type InApp } from "@/lib/inapp";
import { sofiaParts, sofiaTime } from "@/lib/time";

type Search = { shop: string; service: string; start: string; staff?: string | undefined; b?: string | undefined };
const SLUG = /^[a-z0-9-]{1,60}$/, ID = /^[0-9a-zA-Z-]{1,64}$/;

// A page that only adds a booking to the phone's calendar. Its address survives
// "Open in Safari" from Instagram/Facebook, so the client lands right back here.
export const Route = createFileRoute("/remind")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    shop: typeof s["shop"] === "string" && SLUG.test(s["shop"]) ? s["shop"] : "",
    service: typeof s["service"] === "string" && ID.test(s["service"]) ? s["service"] : "",
    start: typeof s["start"] === "string" && !Number.isNaN(Date.parse(s["start"])) ? s["start"] : "",
    staff: typeof s["staff"] === "string" && ID.test(s["staff"]) ? s["staff"] : undefined,
    b: typeof s["b"] === "string" && /^[0-9a-f-]{36}$/i.test(s["b"]) ? s["b"] : undefined,
  }),
  loaderDeps: ({ search }) => ({ shop: search.shop }),
  loader: async ({ deps }) => ({ page: deps.shop ? await prefetch(() => fetchShopPage(deps.shop)) : null }),
  head: () => ({ meta: [{ title: "Напомни ми — Primo" }, { name: "robots", content: "noindex" }] }),
  component: Remind,
});

function Remind() {
  const q = Route.useSearch();
  const initial = Route.useLoaderData();
  const page = useQuery({ queryKey: ["shopPage", q.shop], queryFn: () => fetchShopPage(q.shop), enabled: !!q.shop, initialData: initial.page ?? undefined });
  const [inApp, setInApp] = useState<InApp>(null);
  useEffect(() => setInApp(detectInApp(navigator.userAgent)), []);

  const valid = !!(q.shop && q.service && q.start);
  const shop = page.data?.tenant;
  const service = page.data?.services.find((s) => String(s.id) === q.service);
  const barber = page.data?.staff.find((s) => String(s.id) === q.staff);
  const ics = valid ? calendarFileUrl(q) : null;
  const date = valid ? sofiaParts(q.start).date.split("-").reverse().join(".") : "";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10 text-center">
      {inApp && (
        <div className="fixed right-3 top-2 z-50 flex flex-col items-end text-primary" aria-hidden="true">
          <span className="animate-bounce text-4xl leading-none">↗</span>
        </div>
      )}
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-primary-foreground"><BellRing className="size-8" /></div>
      <h1 className="mt-5 font-display text-2xl font-bold">Напомняне за часа</h1>

      {valid && (
        <div className="mt-5 rounded-2xl border border-border bg-card p-4 text-left">
          <p className="font-display text-lg font-bold">{date} · {sofiaTime(q.start)} ч.</p>
          <p className="mt-1 text-sm text-muted-foreground">{[service?.name, barber && `при ${barber.name}`].filter(Boolean).join(" ")}</p>
          {shop && <p className="mt-1 text-sm text-muted-foreground">{shop.name}{shop.address ? `, ${shop.address}` : ""}</p>}
        </div>
      )}

      {!valid && <p className="mt-4 text-sm text-destructive">Линкът не е валиден.</p>}

      {valid && ics && !inApp && (
        <>
          <a className="btn-primary mt-6 w-full gap-2" href={ics}><BellRing className="size-5" />Напомни ми</a>
          <p className="mt-2 text-xs text-muted-foreground">Добавя часа в календара — ще ти напомни ден преди и час преди.</p>
        </>
      )}

      {valid && ics && inApp && (
        <div className="mt-6 rounded-2xl border-2 border-primary/60 bg-card p-5 text-left">
          <p className="font-semibold">{inApp.app} не може да добавя в календара. Отвори страницата в {inApp.ios ? "Safari" : "браузъра"}:</p>
          <ol className="mt-3 space-y-3 text-sm">
            <li className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><MoreHorizontal className="size-5" /></span>
              <span>Натисни <b>⋯</b> горе вдясно</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted font-bold">2</span>
              <span>Избери <b>„Отвори във {inApp.ios ? "външен браузър" : "браузъра"}“</b></span>
            </li>
            <li className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted font-bold">3</span>
              <span>Натисни <b>„Напомни ми“</b></span>
            </li>
          </ol>
          <a className="mt-4 block text-center text-xs text-muted-foreground underline"
            href={externalBrowserUrl(new URL(ics, window.location.origin).toString(), inApp)}>
            или опитай да се отвори автоматично
          </a>
        </div>
      )}

      {valid && q.b && shop && (
        <Link to="/cancel/$id" params={{ id: q.b }} search={{ t: shop.id }} className="mt-6 text-sm text-muted-foreground underline">Не можеш да дойдеш? Откажи часа</Link>
      )}
      <Link to="/" className="mt-8 text-sm font-semibold text-primary">Към салоните</Link>
    </main>
  );
}
