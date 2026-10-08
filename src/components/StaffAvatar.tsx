import { useState } from "react";

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("") || "?";
}

export function StaffAvatar({ name, url, size = "size-12" }: { name: string; url?: string | null | undefined; size?: string }) {
  const [ok, setOk] = useState(true);
  const src = url?.trim();
  return (
    <span className={`${size} grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary/80 to-primary/30 font-display font-bold text-primary-foreground ring-2 ring-border`}>
      {src && ok ? (
        <img src={src} alt={name} referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setOk(false)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}
