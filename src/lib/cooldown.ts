import { useEffect, useState } from "react";

/** Supabase lets each address get one auth email per minute. */
export const RESEND_SECONDS = 60;

/** Seconds left before another email may be sent; `start()` resets the countdown. */
export function useCooldown(seconds = RESEND_SECONDS) {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until <= now) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [until, now]);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return { left, start: () => { const t = Date.now(); setNow(t); setUntil(t + seconds * 1000); } };
}

export function formatCountdown(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
