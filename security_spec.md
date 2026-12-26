# AgasoBanuye Firestore & Storage Security Spec

## Data Invariants
1. **Identity Isolation**: Every user profile (`Users/{uid}`) and its subcollections (`Watchlist`, `Favorites`, `ViewingHistory`, `Notifications`) belong strictly to `request.auth.uid == uid` (or a verified admin).
2. **No Self-Assigned Admin**: Public users cannot write `AdminUsers/{uid}`, nor inject `role`, `isAdmin`, or `permissions` keys into `Users/{uid}` during create or update.
3. **UID-Primary Verified Admin & Owner Governance**: Administrator permissions prioritize authenticated Firebase User UID presence in `/AdminUsers/{uid}` (with `email_verified == true`), initialized either via verified bootstrapped owner emails (`developersabin76@gmail.com` or `irakozelionelsabin191@gmail.com`) or Firebase Console UID registration. Only `owner` or bootstrapped owner accounts can promote/demote `owner` entries, and `owner` documents cannot be deleted or revoked by other staff admins.
4. **Public Published Read**: Unauthenticated visitors can read published catalog content (`status == 'PUBLISHED'` or legacy docs where `isEnabled != false`), and cannot read drafts unless admin.
5. **No Passwords or Base64 Blobs**: Passwords are never persisted in Firestore (handled solely by Firebase Auth). Profile photos store `photoURL` (HTTPS URL) and `photoStoragePath` only; images live in Firebase Storage with 5 MB max size and image MIME allowlist.
6. **Bounded Arrays & Strings**: Every string and array validates `.size()` bounds. Document IDs match `^[a-zA-Z0-9_-]{1,128}$`.
7. **Owner-Scoped Queries**: Every `allow list` on private collections (`Watchlists`, `Favorites`, `ViewingHistory`, `ContentReports`, `UserFeedback`) enforces `resource.data.uid == request.auth.uid || isAdmin()`.
8. **Advertiser Isolation & Billing Integrity**: Every advertiser account (`advertisers/{uid}`), campaign (`campaigns/{id}`), payment (`payments/{id}`), and report (`advertiserReports/{id}`) enforces strict owner UID scoping (`advertiserUid == request.auth.uid || isAdmin()`). Advertisers cannot self-approve campaigns (`status == 'PENDING_REVIEW'` forced on create), cannot forge payment verification (`paymentStatus == 'UNPAID'`, `status == 'PENDING_VERIFICATION'` forced on create), and cannot write `adEvents` or `campaignDailyStats` from client SDKs.
9. **Public Live Placement Delivery**: Public visitors can read only `campaigns` where `status == 'APPROVED' && paymentStatus == 'VERIFIED'`. Real-time impression/click events are validated and persisted exclusively server-side (`/api/ad-events/track`) with HMAC-hashed visitor identifiers and no raw IP/User-Agent PII.
10. **Dynamic Analytics Configuration Security**: `AnalyticsSettings/{settingId}` permits public single-document reads (`allow get`) so visitors dynamically initialize GA4 regardless of domain, while strictly enforcing verified admin writes (`isAdmin()` + strict `G-[A-Z0-9]{6,20}` or empty regex validation) and blocking non-admin listing/tampering.
11. **PLAYBOX AI Assistant Isolation & Configuration Integrity**: `AiAssistantSettings/{settingId}` permits public single-document reads (`allow get`) and restricts writes/listing strictly to verified admins (`isAdmin()`). Signed-in users' saved conversation threads (`Users/{uid}/ChatThreads/{threadId}`) are strictly owner-only (`request.auth.uid == uid`), bounded to <= 40 messages per thread, and never store API keys or credentials.

## Adversarial Test Cases ("Dirty Dozen")
1. Unauthenticated write to `Movies/m1` -> `PERMISSION_DENIED`
2. Non-admin user creating `AdminUsers/{ownUid}` -> `PERMISSION_DENIED`
3. User creating `Users/{uid}` with extra field `role: "ADMIN"` -> `PERMISSION_DENIED` (blocked by `hasOnly`)
4. User updating `Users/{uid}` with `accountStatus: "ACTIVE"` or `uid` spoofing -> `PERMISSION_DENIED`
5. User reading another user's `Users/{otherUid}` (PII email exposure) -> `PERMISSION_DENIED`
6. User writing another user's `Users/{otherUid}/Watchlist/item1` -> `PERMISSION_DENIED`
7. Spoofed admin email with `email_verified: false` modifying `Movies/m1` -> `PERMISSION_DENIED`
8. Unfiltered list query on `Users` or `UserFeedback` by non-admin -> `PERMISSION_DENIED`
9. Oversized `displayName` (> 100 chars) or `movieGenres` (> 25 items) -> `PERMISSION_DENIED`
10. Document ID poisoning (`../../bad` or >128 chars) on single-doc operations -> `PERMISSION_DENIED`
11. User injecting `photoURL: "data:image/png;base64,..."` into `Users/{uid}` -> `PERMISSION_DENIED`
12. Non-admin modifying `AppSettings/platform` -> `PERMISSION_DENIED`
