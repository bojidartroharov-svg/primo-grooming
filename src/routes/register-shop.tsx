import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowLeft, Check, Loader2, LocateFixed, Search, Store } from "lucide-react";
import { currentPosition, geocodeAddress } from "@/lib/geocode";
import { AddressInput } from "@/components/AddressInput";
import { clean, isBot } from "@/lib/antispam";
import { formatEUR, isPlanId, PENDING_PLAN_KEY, PLANS, yearlyPrice, type PlanId } from "@/lib/plans";
import { toast } from "sonner";
import { PENDING_CATEGORY_KEY, PENDING_SHOP_KEY, setMyCategory, supabase } from "@/lib/supabase";
import { CATEGORIES, type CategoryId } from "@/lib/categories";

import { normalizeBgPhone } from "@/lib/phone";
import { REGISTER_SCHEDULE, registerErrorMessage, slugify, validateRegister, type RegisterInput } from "@/lib/register";

class RegisterError extends Error {
  constructor(message: string, readonly field?: string) { super(message); }
}

const PickMap = lazy(() => import("@/components/PickMap"));

export const Route = createFileRoute("/register-shop")({
  head: () => ({
    meta: [
      { title: "Регистрирай салон — онлайн резервации за салони" },
      { name: "description", content: "Регистрирай своя салон, появи се на картата и приемай резервации онлайн." },
      { property: "og:title", content: "Регистрирай салон" },
      { property: "og:description", content: "Появи се на картата и приемай резервации онлайн." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { plan?: PlanId | undefined; billing?: "monthly" | "yearly" | undefined } => ({
    plan: isPlanId(s["plan"]) ? s["plan"] : undefined,
    billing: s["billing"] === "yearly" ? "yearly" : s["billing"] === "monthly" ? "monthly" : undefined,
  }),
  component: RegisterPage,
});

const EMPTY: RegisterInput = { name: "", city: "", address: "", lat: "", lng: "", image: "", reviews: "", rating: "", phone: "", email: "", password: "" };
const OPT = <span className="normal-case tracking-normal text-muted-foreground/70"> (по избор / незадължително)</span>;

function RegisterPage() {
  const qc = useQueryClient();
  const [f, setF] = useState<RegisterInput>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [hp, setHp] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [category, setCategory] = useState<CategoryId>("barber");
  const search = Route.useSearch();
  const [plan, setPlan] = useState<PlanId>(search.plan ?? "pro");
  const [billing, setBilling] = useState<"monthly" | "yearly">(search.billing ?? "monthly");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const set = (k: keyof RegisterInput) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const reg = useMutation({
    mutationFn: async (): Promise<"done" | "confirm"> => {
      if (isBot(hp)) return "done"; // silent reject
      if (!agreed) throw new Error("Приемете Общите условия и Политиката за поверителност.");
      try {
        const blank = (v: string) => (v.trim() === "" ? null : v.trim().slice(0, 1000));
        const payload = {
          p_name: clean(f.name),
          p_slug: slugify(clean(f.name)),
          p_city: clean(f.city, 60),
          p_address: clean(f.address, 200),
          p_latitude: Number(f.lat),
          p_longitude: Number(f.lng),
          p_image_url: blank(f.image),
          p_google_reviews_url: blank(f.reviews),
          p_rating: null, // ratings come only from verified client reviews
          p_phone: normalizeBgPhone(f.phone) ?? f.phone.trim(),
          p_daily_schedule: REGISTER_SCHEDULE,
        };
        const { data: auth, error: authErr } = await supabase.auth.signUp({
          email: f.email.trim(),
          password: f.password,
          options: {
            emailRedirectTo: `${window.location.origin}/admin/login`,
            // Kept on the account too, so the shop is created even if the owner
            // confirms the email on another device (e.g. the mail app on their phone).
            data: { pending_shop: payload, pending_plan: { p_plan: plan, p_billing: billing }, pending_category: category },
          },
        });
        if (authErr) throw authErr;
        // Supabase answers an already-registered email with a user that has no identities.
        if (auth.user && auth.user.identities?.length === 0) throw { code: "user_already_exists" };
        if (!auth.session) {
          localStorage.setItem(PENDING_SHOP_KEY, JSON.stringify(payload));
          localStorage.setItem(PENDING_PLAN_KEY, JSON.stringify({ p_plan: plan, p_billing: billing }));
          localStorage.setItem(PENDING_CATEGORY_KEY, category);
          return "confirm";
        }
        const { error } = await supabase.rpc("register_shop", payload);
        if (error) throw error;
        const { error: planErr } = await supabase.rpc("set_my_plan", { p_plan: plan, p_billing: billing });
        if (planErr) console.error("Plan save error:", planErr);
        await setMyCategory(category);
        return "done";
      } catch (err) {
        console.error("Registration error:", err);
        const { field, message } = registerErrorMessage(err);
        throw new RegisterError(message, field);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenants"] }),
    onError: (e) => {
      const field = (e as RegisterError).field;
      if (field) setErrors((prev) => ({ ...prev, [field]: e.message }));
      toast.error(e.message);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateRegister(f);
    setErrors(errs);
    if (Object.keys(errs).length === 0 && !reg.isPending) reg.mutate();
  };

  const coords: [number, number] | null = f.lat !== "" && f.lng !== "" && !isNaN(+f.lat) && !isNaN(+f.lng) ? [+f.lat, +f.lng] : null;
  const [locating, setLocating] = useState<"address" | "gps" | null>(null);
  const [locateMsg, setLocateMsg] = useState("");
  const setPoint = ([la, ln]: [number, number]) => setF((p) => ({ ...p, lat: la.toFixed(6), lng: ln.toFixed(6) }));
  const findAddress = async () => {
    if (!f.address.trim()) return setLocateMsg("Първо напиши адреса горе.");
    setLocating("address"); setLocateMsg("");
    try {
      const p = await geocodeAddress(f.address, f.city);
      if (p) { setPoint(p); setLocateMsg("Намерихме адреса. Провери дали точката е на правилното място."); }
      else setLocateMsg("Не намерихме този адрес. Докосни картата на мястото на салона.");
    } catch { setLocateMsg("Търсенето не сработи. Докосни картата на мястото на салона."); }
    finally { setLocating(null); }
  };
  const locateMe = async () => {
    setLocating("gps"); setLocateMsg("");
    try { setPoint(await currentPosition()); setLocateMsg("Сложихме точката там, където си сега."); }
    catch (e) { setLocateMsg((e as Error).message); }
    finally { setLocating(null); }
  };
  const Err = ({ k }: { k: string }) => (errors[k] ? <p className="text-sm text-destructive">{errors[k]}</p> : null);

  if (reg.isSuccess)
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
        <div className="rounded-3xl border-2 border-primary/60 bg-card p-6 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-8" /></div>
          <h1 className="mt-5 font-display text-xl font-bold">Заявката е изпратена!</h1>
          <p className="mt-3 text-lg font-semibold">{f.name}</p>
          {reg.data === "confirm" ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Изпратихме ви имейл на <b className="text-foreground">{f.email}</b>. Потвърдете адреса и влезте — салонът ще бъде създаден автоматично.
            </p>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Салонът чака одобрение и плащане на абонамента. Ще се появи на картата, след като абонаментът е активен.</p>
          )}
          <Link to="/admin/login" className="btn-primary mt-6 w-full">Към входа за салони</Link>
        </div>
      </main>
    );

  return (
    <div className="min-h-dvh pb-10">
      <header className="border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Link to="/" className="grid size-10 place-items-center rounded-full bg-card" aria-label="Назад"><ArrowLeft className="size-5" /></Link>
          <h1 className="font-display text-lg font-bold">Регистрирай салон</h1>
        </div>
      </header>
      <form onSubmit={submit} noValidate className="mx-auto max-w-xl space-y-6 px-4 py-6">
        <section className="space-y-3">
          <h2 className="section-title">План *</h2>
          <div className="grid grid-cols-2 gap-1 rounded-full border border-border bg-card p-1 text-sm">
            <button type="button" className="slot !h-9 !border-0" data-active={billing === "monthly"} onClick={() => setBilling("monthly")}>Месечно</button>
            <button type="button" className="slot !h-9 !border-0" data-active={billing === "yearly"} onClick={() => setBilling("yearly")}>Годишно (2 м. безплатно)</button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {PLANS.map((p) => (
              <button type="button" key={p.id} className="choice !block text-left" data-active={plan === p.id} onClick={() => setPlan(p.id)}>
                <span className="block font-display font-bold">{p.name}{p.popular && <span className="ml-1 text-xs text-primary">★</span>}</span>
                <span className="block text-sm text-muted-foreground">{formatEUR(billing === "yearly" ? yearlyPrice(p.monthly) : p.monthly)} / {billing === "yearly" ? "год." : "мес."}</span>
              </button>
            ))}
          </div>
          <Link to="/pricing" className="text-xs font-semibold text-primary">Сравни плановете →</Link>
        </section>

        <section className="space-y-3">
          <h2 className="section-title flex items-center gap-2"><Store className="size-4" />Салон</h2>
          <div className="space-y-1">
            <span className="eyebrow">Вид *</span>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button type="button" key={c.id} className="chip" data-active={category === c.id} onClick={() => setCategory(c.id)}>{c.one}</button>
              ))}
            </div>
          </div>
          <label className="block space-y-1"><span className="eyebrow">Име на салона *</span>
            <input className="field" value={f.name} maxLength={100} onChange={set("name")} /><Err k="name" /></label>
          <label className="block space-y-1"><span className="eyebrow">Град *</span>
            <input className="field" value={f.city} maxLength={60} placeholder="София" onChange={set("city")} /><Err k="city" /></label>
          <label className="block space-y-1"><span className="eyebrow">Телефон за контакти на салона *</span>
            <input className="field" type="tel" inputMode="tel" placeholder="напр. 088 812 3456" value={f.phone} maxLength={20} onChange={set("phone")} /><Err k="phone" /></label>
          <label className="block space-y-1"><span className="eyebrow">Адрес *</span>
            <AddressInput value={f.address} city={f.city}
              onChange={(v) => setF((p) => ({ ...p, address: v }))}
              onPick={(sug) => { setF((p) => ({ ...p, address: sug.address, city: p.city.trim() ? p.city : sug.city })); setPoint(sug.point); setLocateMsg("Точката е на избрания адрес. Ако не е точно на входа, премести я."); }}
              onBlur={() => { if (!coords) void findAddress(); }} /><Err k="address" /></label>
        </section>

        <section className="space-y-3">
          <h2 className="section-title">Местоположение *</h2>
          <p className="text-sm text-muted-foreground">Намираме салона по адреса. Ако точката не е точно на входа, премести я с пръст.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="chip gap-1.5" disabled={locating !== null} onClick={() => void findAddress()}>
              {locating === "address" ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Намери адреса на картата
            </button>
            <button type="button" className="chip gap-1.5" disabled={locating !== null} onClick={() => void locateMe()}>
              {locating === "gps" ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}В салона съм сега
            </button>
          </div>
          {locateMsg && <p role="status" className="text-sm text-muted-foreground">{locateMsg}</p>}
          <div className="relative z-0 h-72 w-full overflow-hidden rounded-2xl border border-border bg-card">
            {mounted && (
              <Suspense fallback={null}>
                <PickMap value={coords} onPick={setPoint} />
              </Suspense>
            )}
          </div>
          {coords && <p className="flex items-center gap-1.5 text-sm text-primary"><Check className="size-4" />Точката е поставена.</p>}
          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer">Въведи координати ръчно</summary>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input className="field" inputMode="decimal" placeholder="Latitude" value={f.lat} onChange={set("lat")} />
              <input className="field" inputMode="decimal" placeholder="Longitude" value={f.lng} onChange={set("lng")} />
            </div>
          </details>
          <Err k="coords" />
        </section>

        <section className="space-y-3">
          <h2 className="section-title">Google профил</h2>
          <label className="block space-y-1"><span className="eyebrow">Снимка от Google Business{OPT}</span>
            <input className="field" type="url" placeholder="https://…" value={f.image} maxLength={1000} onChange={set("image")} /><Err k="image" /></label>
          <label className="block space-y-1"><span className="eyebrow">Линк към Google Отзиви{OPT}</span>
            <input className="field" type="url" placeholder="https://g.page/r/…/review" value={f.reviews} maxLength={1000} onChange={set("reviews")} /><Err k="reviews" /></label>

        </section>

        <section className="space-y-3">
          <h2 className="section-title">Достъп</h2>
          <p className="text-sm text-muted-foreground">С тези данни ще влизате в панела. Салонът се показва на картата след одобрение.</p>
          <label className="block space-y-1"><span className="eyebrow">Имейл *</span>
            <input className="field" type="email" autoComplete="email" value={f.email} maxLength={255} onChange={set("email")} /><Err k="email" /></label>
          <label className="block space-y-1"><span className="eyebrow">Парола *</span>
            <input className="field" type="password" autoComplete="new-password" placeholder="поне 8 символа" value={f.password} maxLength={72} onChange={set("password")} /><Err k="password" /></label>
        </section>

        <p className="text-xs text-muted-foreground">Работно време по подразбиране: Пн–Сб 09:00–19:00, Нд почивен. Може да го промениш в панела.</p>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>Приемам <Link to="/terms" className="font-semibold text-primary" target="_blank">Общите условия</Link> и{" "}
            <Link to="/privacy" className="font-semibold text-primary" target="_blank">Политиката за поверителност</Link>.</span>
        </label>
        <input className="hp-field" name="website_hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} />
        {reg.error && <p className="text-sm text-destructive">{(reg.error as Error).message}</p>}
        <button className="btn-primary w-full gap-2" disabled={reg.isPending}>{reg.isPending ? <><Loader2 className="size-4 animate-spin" />Регистриране…</> : "Регистрирай салон"}</button>
      </form>
    </div>
  );
}
