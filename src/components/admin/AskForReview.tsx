import { MessageSquare, Share2 } from "lucide-react";
import { toast } from "sonner";
import { reviewMessage, smsLink } from "@/lib/reviews";

/** After a visit: the barber sends the client a review link from their own phone (SMS or Viber). */
export function AskForReview({ appointmentId, tenantId, clientName, phone }: { appointmentId: string; tenantId: string; clientName: string; phone: string | null }) {
  const text = reviewMessage(clientName, `${window.location.origin}/review/${appointmentId}?t=${tenantId}`);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast.success("Съобщението е копирано — постави го във Viber."); }
    } catch { /* cancelled */ }
  };
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      {phone && (
        <a className="slot gap-2 text-sm" href={smsLink(phone, text, /iPhone|iPad|iPod/.test(navigator.userAgent))}>
          <MessageSquare className="size-4" />Отзив по SMS
        </a>
      )}
      <button className={`slot gap-2 text-sm ${phone ? "" : "col-span-2"}`} onClick={() => void share()}>
        <Share2 className="size-4" />Отзив по Viber
      </button>
    </div>
  );
}
