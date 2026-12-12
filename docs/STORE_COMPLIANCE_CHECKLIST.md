# MoneyCheck — Store Compliance Checklist (Apple App Store & Google Play)

## 1. Google Play Data Safety & Permissions
- [ ] **No `READ_SMS` / `RECEIVE_SMS`:** Verify `AndroidManifest.xml` does NOT declare SMS permissions (avoid Restricted SMS Policy rejection).
- [ ] **`NotificationListenerService` Prominent Disclosure:** Display an explicit in-app disclosure modal BEFORE opening Android Notification Access settings explaining:
  - Only allowlisted banking/e-wallet app notifications are parsed.
  - Parsing runs 100% on-device; raw notification text is never sent to external servers.
  - Feature is optional and can be disabled at any time in Settings.
- [ ] **Data Safety Form:**
  - Declare Financial Info (user-entered transactions) as *Optional — synced only if user opts into Pro Cloud Sync*.
  - Declare Photos (receipts) as *Optional — uploaded to R2 only for Pro receipt backup or explicit AI OCR*.
  - Declare Crash Logs as *Collected, PII-scrubbed, not linked to financial amounts*.
  - Confirm **Data is encrypted in transit (HTTPS/TLS)** and **Users can request deletion in-app**.

## 2. Apple App Store Review Guidelines
- [ ] **Guideline 5.1.1(v) — Account Deletion:** Verify in-app **Delete Account** (`DELETE /auth/account`) purges D1 ledger rows, sessions, entitlements, and R2 objects without requiring email/support intervention.
- [ ] **Guideline 4.8 — Sign in with Apple:** Include Sign in with Apple alongside Google Sign-In on iOS.
- [ ] **Guideline 3.1.1 — In-App Purchases (RevenueCat):**
  - Use StoreKit / RevenueCat for all digital Pro subscriptions (`monthly`, `yearly`, `lifetime`).
  - Include a clearly visible **Restore Purchases** button on the Paywall screen.
  - Display auto-renewable subscription pricing, billing period, cancellation instructions, Privacy Policy link, and Terms of Use link on the Paywall.
- [ ] **Privacy Manifest (`PrivacyInfo.xcprivacy`) & Usage Descriptions:**
  - `NSCameraUsageDescription`: Capture receipt photos for expense tracking.
  - `NSPhotoLibraryUsageDescription`: Attach existing receipt photos to transactions.
  - `NSFaceIDUsageDescription`: Unlock MoneyCheck with Face ID to protect financial records.
  - Declare `UserDefaults` / SQLite file timestamp API reasons in `PrivacyInfo.xcprivacy`.

## 3. Offline-First & Pro Downgrade Compliance
- [ ] Verify expired Pro accounts retain full read/write access to all local SQLite data (never lock or delete local records).
- [ ] Verify `POST /billing/webhook` validates `Authorization: Bearer <REVENUECAT_WEBHOOK_SECRET>` in constant time.
- [ ] Verify `GET /billing/entitlement` requires valid JWT and matches server-side D1 state.

## 4. Diagnostics, Security & Open-Source Attribution
- [ ] Confirm Sentry `beforeSend` runs `scrubFinancialPii()` on every event and breadcrumb (zero amounts, balances, notes, tokens, emails, or PINs leaked).
- [ ] Run `node scripts/generate-oss-notices.mjs` before every release build to refresh `apps/mobile/assets/oss-licenses.json`.
- [ ] Verify **Settings → Open-Source Licenses** renders the generated notice list offline.
- [ ] Confirm `LICENSE.md` contains zero `GPL-*`, `AGPL-*`, `SSPL-*`, `BUSL-*`, `CC-BY-NC*`, or `UNKNOWN` production dependencies.
- [ ] Host `docs/PRIVACY_POLICY.md` at a public HTTPS URL linked from App Store Connect, Google Play Console, and the in-app Settings screen.
