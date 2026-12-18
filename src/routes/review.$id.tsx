import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Loader2, Star } from "lucide-react";
import { fetchTenant } from "@/lib/supabase";
import { isUuid } from "@/lib/app-manifest";
import { submitReview } from "@/lib/reviews";
import { normalizeBgPhone, PHONE_ERR } from "@/lib/phone";

// Link a barber sends after the visit. Only the client with that booking's phone can leave a review.
export const Route = createFileRoute("/review/$id")({
  validateSearch: (s: Record<string, unknown>): { t?: string | undefined } => ({ t: isUuid(s["t"]) ? s["t"] : undefined }),
  head: () => ({ meta: [{ title: "Остави отзив — Primo" }, { name: "robots", content: "noindex" }] }),
  component: ReviewPage,
});

const LABELS = ["", "Лошо", "Слабо", "Добре", "Много добре", "Отлично!"];

function ReviewPage() {
  const { id } = Route.useParams();
  const { t } = Route.useSearch();
  const shop = useQuery({ queryKey: ["tenant", t], queryFn: () => fetchTenant(t!), enabled: !!t });
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [phone, setPhone] = useState("");
  const send = useMutation({
    mutationFn: async () => {
      if (!rating) throw new Error("Избери от 1 до 5 звезди.");
      const p = normalizeBgPhone(phone);
      if (!p) throw new Error(PHONE_ERR);
      await submitReview(id, p, rating, comment.trim());
    },
  });

  if (!isUuid(id)) return <Shell><p className="text-destructive">Линкът не е валиден.</p></Shell>;
  if (send.isSuccess) {
    return (
      <Shell>
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-8" /></div>
        <h1 className="mt-5 font-display text-2xl font-bold">Благодарим!</h1>
        <p className="mt-2 text-muted-foreground">Отзивът ти е публикуван{shop.data ? ` в профила на ${shop.data.name}` : ""}.</p>
        {shop.data && <Link to="/book/$slug" params={{ slug: shop.data.slug }} className="btn-primary mt-6 w-full">Запиши следващия час</Link>}
      </Shell>
    );
  }
  return (
    <Shell>
      <p className="eyebrow">{shop.data?.name ?? "Твоят бръснар"}</p>
      <h1 className="mt-1 font-display text-2xl font-bold">Как беше?</h1>
      <div className="mt-5 flex justify-center gap-2" role="radiogroup" aria-label="Оценка">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} звезди`} onClick={() => setRating(n)} className="p-1 text-primary">
            <Star className="size-10" fill={n <= rating ? "currentColor" : "none"} />
          </button>
        ))}
      </div>
      <p className="mt-1 h-5 text-sm font-semibold text-primary">{LABELS[rating]}</p>
      <textarea className="field mt-4 !h-28 resize-none py-3 text-left" placeholder="Напиши няколко думи (по желание)" maxLength={500}
        value={comment} onChange={(e) => setComment(e.target.value)} />
      <label className="mt-3 block space-y-1 text-left">
        <span className="eyebrow">Телефонът, с който записа часа</span>
        <input className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="напр. 088 812 3456" maxLength={20}
          value={phone} onChange={(e) => setPhone(e.target.value)} />
        <span className="block text-xs text-muted-foreground">Само за проверка, че си бил клиент. Не се показва.</span>
      </label>
      {send.error && <p className="mt-3 text-sm text-destructive">{(send.error as Error).message}</p>}
      <button className="btn-primary mt-4 w-full gap-2" disabled={send.isPending} onClick={() => send.mutate()}>
        {send.isPending && <Loader2 className="size-4 animate-spin" />}Публикувай отзива
      </button>
      <p className="mt-3 text-xs text-muted-foreground">Показват се само първото ти име, оценката и коментарът.</p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10 text-center">{children}</main>;
}
