import { useRef, useState } from "react";
import { ImageUp, Link2, Loader2, X } from "lucide-react";
import { uploadImage } from "@/lib/upload";

type Props = {
  value: string;
  onChange: (url: string) => void;
  folder: string;
  label: string;
  onBusy?: (busy: boolean) => void;
  round?: boolean;
};

export function ImageInput({ value, onChange, folder, label, onBusy, round }: Props) {
  const [mode, setMode] = useState<"file" | "url">("file");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    setErr(null); setBusy(true); onBusy?.(true);
    try {
      onChange(await uploadImage(file, folder));
      setBroken(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false); onBusy?.(false);
      if (ref.current) ref.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
        <button type="button" className="inline-flex items-center gap-1 text-xs text-primary"
          onClick={() => { setMode(mode === "file" ? "url" : "file"); setErr(null); }}>
          {mode === "file" ? <><Link2 className="size-3.5" />Постави линк</> : <><ImageUp className="size-3.5" />Качи файл</>}
        </button>
      </div>
      <div className="flex items-center gap-3">
        <div className={`relative grid shrink-0 place-items-center overflow-hidden bg-muted text-2xl text-muted-foreground ${round ? "size-20 rounded-full" : "h-20 w-28 rounded-xl"}`}>
          {value && !broken ? (
            <img src={value} alt="" referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setBroken(true)} />
          ) : "✂"}
          {busy && <div className="absolute inset-0 grid place-items-center bg-background/70"><Loader2 className="size-6 animate-spin text-primary" /></div>}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {mode === "file" ? (
            <>
              <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
              <button type="button" className="slot w-full gap-2" disabled={busy} onClick={() => ref.current?.click()}>
                {busy ? <><Loader2 className="size-4 animate-spin" />Качване…</> : <><ImageUp className="size-4" />Избери снимка</>}
              </button>
              <p className="text-xs text-muted-foreground">JPEG, PNG или WEBP, до 5 MB</p>
            </>
          ) : (
            <input className="field" type="url" placeholder="https://…" value={value} maxLength={1000}
              onChange={(e) => { onChange(e.target.value); setBroken(false); }} />
          )}
          {value && !busy && (
            <button type="button" className="inline-flex items-center gap-1 text-xs text-muted-foreground" onClick={() => onChange("")}>
              <X className="size-3.5" />Премахни снимката
            </button>
          )}
        </div>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}
