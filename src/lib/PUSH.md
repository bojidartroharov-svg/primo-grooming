# Booking Web Push

Subscriptions live in the private Cloud `push_subscriptions` table. Existing shop records, owners and appointments remain in the original shop database. A successful booking issues a random appointment UUID, which the subscription-saving function verifies against that database and the supplied phone. Anonymous users cannot read subscriptions or appointment details.

## Delivery endpoint

`POST /api/public/send-notification`

Send the existing shop owner's access token in `Authorization: Bearer ...` and JSON:

```json
{
  "tenant_id": "the-shop-uuid",
  "phone_number": "0888123456",
  "message": "Часът ви е потвърден."
}
```

The handler verifies the token and approved, paid shop ownership against the original database. It normalizes Bulgarian phones, claims matching subscriptions with a 30-second delivery cooldown, sends encrypted Web Push, and removes expired subscriptions on 404/410. It returns `{ sent, failed }`; a successful request with no deliverable subscriptions returns zero. This is a TanStack server route, not a Supabase Edge Function, because new Edge Functions are unsupported in this app stack. No automatic reminders or schedule-change triggers are included.

The secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` must be the same existing VAPID pair. Only the public key is intentionally returned to the browser. Publish after secret changes.

## Browser behavior

Permission is requested only after a real successful INSERT; notification errors never undo the appointment. Browsers requiring a user gesture can use “Включи известия” on the success screen. Denied consent does not register or save a subscription. Unsupported browsers show an explanation. iOS requires opening the installed home-screen app. The worker only handles push and notification clicks: no offline caching or fetch interception.

## Verification

Unit tests cover consent, persisted fields, phone normalization, endpoint allowlisting and tenant requirements. Public-page checks verify the worker and unauthorized send rejection. Real browser push delivery remains unverified until a consenting device completes a real booking and its owner sends a message after publication.