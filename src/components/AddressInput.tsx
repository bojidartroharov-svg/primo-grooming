import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { suggestAddresses, type AddressSuggestion } from "@/lib/geocode";

/** Address field that suggests real addresses while typing (OpenStreetMap). */
export function AddressInput({ value, city, onChange, onPick, onPreview, onBlur }: {
  value: string;
  city: string;
  onChange: (v: string) => void;
  onPick: (s: AddressSuggestion) => void;
  /** Called with the best match while typing, so the map can follow along. */
  onPreview?: (s: AddressSuggestion) => void;
  onBlur?: () => void;
}) {
  const [items, setItems] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef(false);
  const picked = useRef(false);
  const preview = useRef(onPreview);
  preview.current = onPreview;

  useEffect(() => {
    if (!typed.current || value.trim().length < 3) { setItems([]); return; }
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      suggestAddresses(value, city, ctrl.signal)
        .then((r) => { setItems(r); setActive(-1); setOpen(true); const best = r[0]; if (best) preview.current?.(best); })
        .catch(() => { /* typing on; ignore aborted or failed lookups */ });
    }, 300);
    return () => { window.clearTimeout(t); ctrl.abort(); };
  }, [value, city]);

  const pick = (s: AddressSuggestion) => {
    typed.current = false;
    picked.current = true;
    setOpen(false); setItems([]);
    onPick(s);
  };

  return (
    <div className="relative">
      <input
        className="field" value={value} maxLength={200} placeholder="Започни да пишеш: ул. Граф Игнатиев 10"
        autoComplete="off" role="combobox" aria-expanded={open && items.length > 0} aria-autocomplete="list"
        onChange={(e) => { typed.current = true; picked.current = false; onChange(e.target.value); }}
        onFocus={() => items.length && setOpen(true)}
        onBlur={() => window.setTimeout(() => { setOpen(false); if (!picked.current) onBlur?.(); }, 150)}
        onKeyDown={(e) => {
          if (!open || !items.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          const chosen = items[active];
          if (e.key === "Enter" && chosen) { e.preventDefault(); pick(chosen); }
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && items.length > 0 && (
        <ul role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
          {items.map((s, i) => (
            <li key={s.label} role="option" aria-selected={i === active}>
              <button type="button" className={`flex w-full items-start gap-2 px-4 py-3 text-left text-sm hover:bg-accent ${i === active ? "bg-accent" : ""}`}
                onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)}>
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />{s.label}
              </button>
            </li>
          ))}
          <li className="px-4 py-1.5 text-[10px] text-muted-foreground">© OpenStreetMap</li>
        </ul>
      )}
    </div>
  );
}
