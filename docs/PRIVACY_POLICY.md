# MoneyCheck Privacy Policy

**Effective Date:** 2026-04-12  
**App Package / Bundle ID:** `com.moneycheck.app`

MoneyCheck is an offline-first personal finance application. Protecting your financial privacy is a core design principle.

## 1. Data Stored Locally on Your Device
- By default, all wallets, transactions, budgets, savings goals, debts, recurring rules, and settings are stored **exclusively on your device** in a local SQLite database.
- You can use MoneyCheck indefinitely without creating an account.

## 2. Optional Cloud Sync & Pro Services
- If you sign in with Google or Apple (OIDC) and subscribe to **MoneyCheck Pro**, your ledger records and compressed receipt photos are synced over HTTPS to Cloudflare Workers, Cloudflare D1, and Cloudflare R2 so you can access them across devices.
- Subscription status is managed via Apple App Store / Google Play and RevenueCat. MoneyCheck never receives or stores your payment card numbers.
- If a Pro subscription expires, cloud sync pauses, but **your local device data is never locked or deleted**.

## 3. Bank Notification Auto-Capture & Receipt Scanning
- **Android (`NotificationListenerService`):** Strictly opt-in. Raw bank notification text is parsed **entirely on-device** to draft pending transactions for your review. MoneyCheck never requests `READ_SMS` permission and never uploads raw banking notifications to any server.
- **iOS (Shortcuts / Deep Links):** Strictly user-initiated via iOS Personal Automation (`moneycheck://quick-add`).
- **Receipt OCR:** On-device OCR runs locally. Optional Pro AI OCR sends only the receipt image you explicitly choose to scan; images are not retained for model training.
- MoneyCheck **never** asks for banking usernames, passwords, PINs, or OTP codes.

## 4. Crash Reporting & PII Scrubbing
- Diagnostics and crash reports pass through a strict client-side PII scrubber before transmission.
- Monetary amounts, balances, notes, wallet names, person names, emails, PINs, and authentication tokens are redacted prior to upload.

## 5. Data Retention & Deletion
- You can export your data (CSV/JSON) or delete your local data at any time.
- Signed-in users can permanently delete their cloud account and all remote D1 records, sessions, entitlements, and R2 receipt objects directly in-app (**Settings → Security & Privacy → Delete Account**, calling `DELETE /auth/account`).

## 6. Third-Party Processors
- **Cloudflare, Inc.** — API hosting, D1 sync database, and R2 receipt storage (Pro sync users only).
- **RevenueCat, Inc.** — Subscription receipt verification and entitlement management.
- **Sentry (Functional Software, Inc.)** — Redacted crash diagnostics.

## 7. Children's Privacy
- MoneyCheck is not directed at children under 13 (or the minimum age required by local law) and does not knowingly collect data from children.

## 8. Contact
- Privacy inquiries or data requests: `tranchikha1106@gmail.com`
