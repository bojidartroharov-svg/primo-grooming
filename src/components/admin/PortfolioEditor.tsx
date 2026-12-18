import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { uploadImage } from "@/lib/upload";

/** Up to 12 photos of a specialist's work, shown on their public profile. */
export function PortfolioEditor({ tenantId, value, onChange, onBusy }: { tenantId: string; value: string[]; onChange: (v: string[]) => void; onBusy?: (b: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(""); setBusy(true); onBusy?.(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files).slice(0, 12 - value.length)) urls.push(await uploadImage(f, `portfolio/${tenantId}`));
      onChange([...value, ...urls]);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); onBusy?.(false); if (ref.current) ref.current.value = ""; }
  };
  return (
    <div className="space-y-2">
      <span className="eyebrow">Портфолио — снимки на работата (по избор)</span>
      <div className="grid grid-cols-4 gap-2">
        {value.map((u) => (
          <div key={u} className="relative aspect-square overflow-hidden rounded-xl bg-muted">
            <img src={u} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
            <button type="button" className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/60 text-white" aria-label="Махни снимката"
              onClick={() => onChange(value.filter((x) => x !== u))}><X className="size-3.5" /></button>
          </div>
        ))}
        {value.length < 12 && (
          <button type="button" className="grid aspect-square place-items-center rounded-xl border border-dashed border-border text-muted-foreground" onClick={() => ref.current?.click()} disabled={busy} aria-label="Добави снимки">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void add(e.target.files)} />
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}
