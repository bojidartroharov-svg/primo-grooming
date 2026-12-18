/** Primo mark: "P." on an indigo tile. */
export function Logo({ className = "size-10" }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl bg-primary font-display text-xl font-extrabold leading-none text-primary-foreground ${className}`} aria-hidden="true">
      <span className="flex items-end">P<span className="mb-[3px] ml-[2px] size-[5px] rounded-full bg-current" /></span>
    </span>
  );
}

/** Coloured block with the first letter, shown when a salon has no photo yet. */
export function LetterCover({ name, className = "" }: { name: string; className?: string }) {
  const letter = (name.replace(/^Primo Демо · /, "").trim()[0] ?? "P").toUpperCase();
  const hues = [278, 250, 300, 220, 330, 200];
  const h = hues[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % hues.length];
  return (
    <div className={`grid place-items-center font-display text-5xl font-extrabold ${className}`}
      style={{ background: `oklch(0.94 0.04 ${h})`, color: `oklch(0.45 0.18 ${h})` }} aria-hidden="true">
      {letter}
    </div>
  );
}
