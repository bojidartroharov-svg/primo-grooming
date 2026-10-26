<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Shop owners sign in with Supabase email/password; each tenant has owner_id + status (pending/approved/rejected) and only approved shops are public or manageable. Why: replaces insecure shared PINs and lets the platform owner vet shops.
- Database access rules live in RLS (is_tenant_owner / is_super_admin security-definer helpers); busy slots come from the get_busy RPC so guests never read client names/phones. Why: the app is client-only, so the database is the only real security boundary.
- Push subscriptions are private Cloud records scoped to original shop tenant IDs; saving verifies a random booking capability and phone against the original database, and sending verifies the original owner's session and approved paid shop. Why: keep existing booking/auth data intact while preventing cross-shop notification access.
- Push delivery uses a messaging-only worker and a Worker-compatible Web Crypto sender exposed at /api/public/send-notification, not new Supabase Edge Functions. Why: TanStack server routes are the supported runtime and messaging must never cache the app shell.
- All notification paths share deliverPush for provider error logging and expired-subscription cleanup. Why: manual sends, confirmations and reminders must handle invalid devices consistently without logging subscription secrets.
