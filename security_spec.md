# AgasoBanuye Firestore & Storage Security Spec

## Data Invariants
1. **Identity Isolation**: Every user profile (`Users/{uid}`) and its subcollections (`Watchlist`, `Favorites`, `ViewingHistory`, `Notifications`) belong strictly to `request.auth.uid == uid` (or a verified admin).
2. **No Self-Assigned Admin**: Public users cannot write `AdminUsers/{uid}`, nor inject `role`, `isAdmin`, or `permissions` keys into `Users/{uid}` during create or update.
3. **UID-Primary Verified Admin & Owner Governance**: Administrator permissions prioritize authenticated Firebase User UID presence in `/AdminUsers/{uid}` (with `email_verified == true`), initialized either via verified bootstrapped owner emails (`developersabin76@gmail.com` or `irakozelionelsabin191@gmail.com`) or Firebase Console UID registration. Only `owner` or bootstrapped owner accounts can promote/demote `owner` entries, and `owner` documents cannot be deleted or revoked by other staff admins.
4. **Public Published Read**: Unauthenticated visitors can read published catalog content (`status == 'PUBLISHED'` or legacy docs where `isEnabled != false`), and cannot read drafts unless admin.
5. **No Passwords or Base64 Blobs**: Passwords are never persisted in Firestore (handled solely by Firebase Auth). Profile photos store `photoURL` (HTTPS URL) and `photoStoragePath` only; images live in Firebase Storage with 5 MB max size and image MIME allowlist.
6. **Bounded Arrays & Strings**: Every string and array validates `.size()` bounds. Document IDs match `^[a-zA-Z0-9_-]{1,128}$`.
7. **Owner-Scoped Queries**: Every `allow list` on private collections (`Watchlists`, `Favorites`, `ViewingHistory`, `ContentReports`, `UserFeedback`) enforces `resource.data.uid == request.auth.uid || isAdmin()`.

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
