import { useEffect, useRef, useState } from "react";
import { Bell, Loader2, PlusSquare, Share } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { enableBookingPush, isIOSNotStandalone, pushSupported, type PushBooking, type PushState } from "@/lib/push";
import { getPushPublicKey, savePushSubscription } from "@/lib/push.functions";

type Props = { booking: PushBooking };

function isInstalled(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

// Enable push inside the installed app, or guide iOS Safari users to install first.
export function NotificationInstallButton({ booking }: Props) {
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<PushState>("idle");
  const [error, setError] = useState("");
  const getKey = useServerFn(getPushPublicKey);
  const savePush = useServerFn(savePushSubscription);
  const autoRan = useRef(false);

  useEffect(() => { setInstalled(isInstalled()); }, []);

  useEffect(() => {
    // Same as before: ask for permission automatically right after the booking.
    if (installed === null || autoRan.current) return;
    autoRan.current = true;
    if (installed && pushSupported()) void enable();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installed]);

  const enable = async () => {
    setState("pending");
    setError("");
    try { setState(await enableBookingPush(booking, getKey, savePush)); }
    catch { setState("error"); setError("Часът е запазен, но известията не бяха включени."); }
  };

  if (installed === null) return null;

  // iOS Safari outside the installed app: guide the user to Add to Home Screen.
  if (isIOSNotStandalone()) {
    return (
      <>
        <Button variant="outline" onClick={() => setOpen(true)}><Share />Инсталирай за известия (iOS)</Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Добави на началния екран</DialogTitle>
              <DialogDescription>За да получавате напомняния за вашите часове на iPhone:</DialogDescription>
            </DialogHeader>
            <ol className="space-y-3 text-left text-sm">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted"><Share className="size-4" /></span>
                <span><span className="font-semibold">Стъпка 1:</span> Натиснете бутона Споделяне (иконката ⎋ долу в Safari).</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted"><PlusSquare className="size-4" /></span>
                <span><span className="font-semibold">Стъпка 2:</span> Изберете „Добави към началния екран“ (+).</span>
              </li>
            </ol>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>Разбрах</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  if (!installed || !pushSupported()) {
    return <p className="text-sm text-muted-foreground">Този браузър не поддържа push известия. На iPhone отворете приложението от началния екран.</p>;
  }

  // Installed app: enable notifications and save the subscription.
  return (
    <div className="space-y-3">
      {state === "pending" && <p className="flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Включване на известия…</p>}
      {state === "enabled" && <p className="text-primary">Известията са включени.</p>}
      {state === "denied" && <p className="text-sm text-muted-foreground">Известията са блокирани в настройките на браузъра.</p>}
      {error && <p className="text-sm text-muted-foreground">{error}</p>}
      {(state === "idle" || state === "error") && <Button variant="outline" onClick={() => void enable()}><Bell />Включи известия за час</Button>}
    </div>
  );
}
