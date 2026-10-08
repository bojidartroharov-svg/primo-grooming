import { ExternalLink, Star } from "lucide-react";

export function Rating({ rating, url }: { rating?: number | null | undefined; url?: string | null | undefined }) {
  if (rating == null && !url) return null;
  const r = Number(rating ?? 0);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {rating != null && (
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-sm font-bold text-primary">
          <span className="flex">
            {[1, 2, 3, 4, 5].map((i) => (
              <Star key={i} className="size-3.5" fill={i <= Math.round(r) ? "currentColor" : "none"} />
            ))}
          </span>
          {r.toFixed(1)}
        </span>
      )}
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-sm font-semibold hover:border-primary">
          Google Отзиви <ExternalLink className="size-3.5" />
        </a>
      )}
    </div>
  );
}
