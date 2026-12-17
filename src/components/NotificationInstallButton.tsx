import { useEffect, useState } from "react";
import { Bell, BellRing, Loader2, PlusSquare, Share } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { enableBookingPush, isIOSNotStandalone, pushSupported, type PushBooking, type PushState } from "@/lib/push";
import { getPushPublicKey, savePushSubscription } from "@/lib/push.functions";
import { bookingManifestUrl } from "@/lib/app-manifest";
import { toast } from "sonner";

type Props = { booking: PushBooking };

// After a booking: a big modal opens; its main button requests permission and saves the subscription.
export function NotificationInstallButton({ booking }: Props) {
  const [mode, setMode] = useState<"ios" | "push" | "unsupported" | null>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<PushState>("idle");
  const [error, setError] = useState("");
  const getKey = useServerFn(getPushPublicKey);
  const savePush = useServerFn(savePushSubscription);

  useEffect(() => {
    const m = isIOSNotStandalone() ? "ios" : pushSupported() ? "push" : "unsupported";
    setMode(m);
    if (m === "ios") {
      // The app added to the Home Screen will open on this booking, where reminders can be switched on.
      const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      if (link) link.href = bookingManifestUrl(booking.booking_id, booking.tenant_id);
    }
    // On iPhone the calendar button above is the quick option; the install steps open only on request.
    if (m === "push") setOpen(true);
  }, []);

  const enable = async () => {
    setState("pending");
    setError("");
    try {
      const result = await enableBookingPush(booking, getKey, savePush);
      setState(result);
      if (result === "enabled") {
        setOpen(false);
        toast.success("Напомнянията са включени.");
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Часът е запазен, но известията не бяха включени.";
      setState("error");
      setError(message);
    }
  };

  if (mode === null) return null;
  if (mode === "unsupported") return <p className="text-sm text-muted-foreground">Този браузър не поддържа push известия.</p>;

  return (
    <div className="space-y-3">
      {state === "enabled" && <p className="text-primary">Известията са включени.</p>}
      {state === "denied" && <p className="text-sm text-muted-foreground">Известията са блокирани в настройките на браузъра.</p>}
      {state !== "enabled" && (
        <Button variant="outline" onClick={() => setOpen(true)}>
          {mode === "ios" ? <><Share />Инсталирай за известия (iOS)</> : <><Bell />Включи известия за час</>}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-primary/40 sm:max-w-md">
          <div className="mx-auto grid size-20 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30">
            <BellRing className="size-10" />
          </div>
          <DialogHeader className="text-center sm:text-center">
            <DialogTitle className="font-display text-2xl">🔔 Включете известия за вашия час</DialogTitle>
            <DialogDescription className="text-base">
              {mode === "ios"
                ? "На iPhone напомнянията идват чрез приложението Primo. Инсталира се за 10 секунди, без App Store."
                : "Ще ви изпратим напомняне ден преди и 1 час преди посещението, за да не го забравите."}
            </DialogDescription>
          </DialogHeader>
          {mode === "ios" ? (
            <>
              <ol className="space-y-3 text-left text-sm">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted"><Share className="size-4" /></span>
                  <span><span className="font-semibold">Стъпка 1:</span> Натиснете бутона Споделяне долу в Safari.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted"><PlusSquare className="size-4" /></span>
                  <span><span className="font-semibold">Стъпка 2:</span> Изберете „Добави към началния екран“ → „Добави“.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted"><Bell className="size-4" /></span>
                  <span><span className="font-semibold">Стъпка 3:</span> Отворете Primo от иконата и натиснете „Включи напомнянията“.</span>
                </li>
              </ol>
              <DialogFooter><Button className="w-full" onClick={() => setOpen(false)}>Разбрах</Button></DialogFooter>
            </>
          ) : (
            <>
              {state === "denied" && <p className="text-center text-sm text-muted-foreground">Известията са блокирани в настройките на браузъра.</p>}
              {error && <p className="text-center text-sm text-destructive">{error}</p>}
              <Button size="lg" className="h-14 w-full text-lg font-bold tracking-wide" disabled={state === "pending"} onClick={() => void enable()}>
                {state === "pending" ? <><Loader2 className="animate-spin" />Включване…</> : <><Bell />ВКЛЮЧИ ИЗВЕСТИЯТА</>}
              </Button>
              <button className="text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={() => setOpen(false)}>Не сега</button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
