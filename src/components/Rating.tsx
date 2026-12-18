import { ExternalLink, Star } from "lucide-react";

/** Verified rating (average of real clients' reviews) and an optional Google reviews link. */
export function Rating({ rating, count, url }: { rating?: number | null | undefined; count?: number | null | undefined; url?: string | null | undefined }) {
  const r = Number(rating ?? 0);
  const hasRating = Number.isFinite(r) && r > 0;
  const link = url?.trim() ? url.trim() : null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {!hasRating && (
        <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">Нов салон</span>
      )}
      {hasRating && (
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-sm font-bold text-primary">
          <span className="flex">
            {[1, 2, 3, 4, 5].map((i) => (
              <Star key={i} className="size-3.5" fill={i <= Math.round(r) ? "currentColor" : "none"} />
            ))}
          </span>
          {r.toFixed(1)}
          {count ? <span className="text-xs font-semibold opacity-80">({count})</span> : null}
        </span>
      )}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-sm font-semibold hover:border-primary">
          Google Отзиви <ExternalLink className="size-3.5" />
        </a>
      )}
    </div>
  );
}
