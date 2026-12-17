# Web Push
# Salon password recovery
- [ ] Add a forgot-password request and public password-reset page using the existing salon accounts.
- [ ] Check recovery validation, request errors, and reset completion.

- [x] Implement booking permission and messaging-only worker.
- [x] Store private subscriptions and protect sending with shop ownership.
- [x] Validate tests and public booking page (23 tests pass; unauthorized send returns 401; worker serves correctly).
- [ ] Verify real subscription and delivered device notification (requires consenting device and a real booking on published app).
- [x] Configure existing VAPID keys (saved through secure form).

# Shop discovery availability
- [x] Reproduce missing shops and verify the original shop address does not resolve.
- [x] Bound the shop-list request and show a clear connection error with a retry button.
- [ ] Restore real shop loading (awaits restoration of the original shop project or its replacement address; Lovable Cloud currently contains only push subscriptions).