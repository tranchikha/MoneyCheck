# MoneyCheck — Project Status Tracker

> **Purpose:** Compact, token-efficient checkpoint for resuming work quickly across sessions. Update this file whenever a task starts or finishes.

- **Current Phase:** ALL PHASES (1–7) COMPLETE — Ready for Live Device QA, Cloudflare Deploy & Store Submission
- **Next Up:** Deploy `apps/api` to Cloudflare (`wrangler deploy` + D1 migrations), configure RevenueCat/Google/Apple credentials, and run EAS production builds (`eas build --profile production`)
- **Key Docs:** [implementation_plan.md](./implementation_plan.md) | [LICENSE.md](./LICENSE.md) | [AGENTS.md](./AGENTS.md) | [docs/PRIVACY_POLICY.md](./docs/PRIVACY_POLICY.md) | [docs/STORE_COMPLIANCE_CHECKLIST.md](./docs/STORE_COMPLIANCE_CHECKLIST.md)
- **GitHub Remote:** `https://github.com/tranchikha/MoneyCheck.git`

## Locked Decisions
- **Platforms:** Android & iOS (React Native / Expo + TypeScript)
- **Storage & Sync:** Local-first SQLite (`expo-sqlite` + Drizzle) + Cloudflare Free Tier (Workers + Hono + D1 + optional R2)
- **Money & Dates:** 64-bit integer minor units (`amount_minor`); local civil dates (`YYYY-MM-DD`); derived ledger balances (no mutable running totals)
- **Auth:** Sign in with Google & Apple (OIDC JWKS in Worker) + Guest local-only mode
- **Monetization:** "Buy Pro" reserved via `useEntitlement()` / `<ProGate />` + RevenueCat + Worker webhook
- **Compliance:** Track every JS/native/asset dependency in `LICENSE.md`; block `GPL`/`AGPL`/`SSPL`/`BUSL`/`CC-BY-NC`/`UNLICENSED`

---

## Work Items

### Bootstrap
- [x] Define architecture & phased roadmap (`implementation_plan.md`)
- [x] Create commercial license ledger (`LICENSE.md`)
- [x] Initialize Git repository & status tracker (`STATUS.md`)
- [x] Add standing workspace rules (`AGENTS.md`) & configure GitHub `origin` remote

### Phase 1 — Foundation & Monorepo Setup
- [x] Configure pnpm workspace (`apps/mobile`, `apps/api`, `packages/shared`), `.npmrc` (`node-linker=hoisted`), and Metro `watchFolders`
- [x] Scaffold Expo TypeScript app with Expo Router tabs (*Overview*, *Transactions*, *Add (+)*, *Plan*, *More*)
- [x] Set up `expo-sqlite` + Drizzle ORM schema, indexes, and pre-migration snapshot helper
- [x] Seed deterministic Vietnamese/English default categories, initial wallets, and first-launch onboarding
- [x] Build `packages/shared` integer minor-unit currency formatters, civil-date helpers, and Zod schemas
- [x] Reserve `useEntitlement()` / `<ProGate />` (with offline Pro grace cache)
- [x] Wire `pnpm run license:check` and populate `LICENSE.md` with Phase 1 dependencies

### Phase 2 — Core Money Tracking (MVP)
- [x] Build MISA-style Quick Add modal (calculator keypad, `000` key, haptics, Expense/Income/Transfer)
- [x] Build Home Overview Dashboard (net balance, eye toggle, monthly summary, Safe-to-Spend, recent list)
- [x] Build Daily Transactions ledger (search, filters, 5s Undo toast, Quick Templates)
- [x] Build Wallet management, cross-currency transfers, and `adjustment` reconciliations

### Phase 3 — Spending Plans, Budgets & Visual Reports
- [x] Implement Budgets & Payday Allocation Planner (cycle pace indicator, Safe-to-Spend minus upcoming bills)
- [x] Implement local 80% / 100% budget alerts (`budgetAlerts.ts` + `BudgetAlertBanner`)
- [x] Build Analytics screens (zero-dependency `MonthlyBarChart`, `CategoryBreakdownList`, `WalletDistributionCard`)

### Phase 4 — Cloudflare Free-Tier Sync, Auth & Account Deletion
- [x] Scaffold Cloudflare Worker (Hono) + D1 Drizzle/SQL migrations + Rate Limiting
- [x] Implement Sign in with Google & Apple (OIDC JWKS) + 15m JWT / rotating refresh tokens (`expo-secure-store`) + Guest upgrade
- [x] Build idempotent, topological `POST /sync/push` (100-row batches, tenant-scoped) & composite-cursor `GET /sync/pull`
- [x] Build async Receipt Media Sync Queue (compressed WebP/JPEG -> R2) & server-side Pro middleware
- [x] Implement versioned JSON/CSV Export & Import + in-app `DELETE /account`

### Phase 5 — Savings Goals, Recurring Bills & Debt/Loan Tracking
- [x] Build Savings Goals UI & ledger-derived progress (`transactions.goal_id`)
- [x] Build Recurring Transactions engine (end-of-month clamping + bill reminders)
- [x] Build Debt & Loan ledger (`transactions.debt_id` partial repayments + net totals)

### Phase 6 — Smart Input: Receipt OCR & Bank Auto-Import
- [x] Add Android Expo Development Build Config Plugin (`withBankNotificationListener.js` + `MoneyCheckNotificationListener.kt`)
- [x] Implement Receipt OCR parsing (free on-device `parseReceiptOcrText` + Pro Cloudflare `POST /ocr/parse`)
- [x] Implement Android `NotificationListenerService` + refreshable JSON bank-parser rules (`GET /config/bank-parsers.json`, 100% on-device) + Draft Inbox
- [x] Implement iOS `moneycheck://quick-add` deep-link + Apple Shortcuts template & listener

### Phase 7 — Monetization ("Buy Pro"), Security, Compliance & Release
- [x] Build Buy Pro Paywall (*Monthly* / *Yearly* / *Lifetime*) + Restore Purchases + RevenueCat webhook (`POST /billing/webhook` & `GET /billing/entitlement`) + graceful downgrade
- [x] Complete full JS/native/asset license audit, update `LICENSE.md`, generate `oss-licenses.json` (880 notices), and add in-app *Open Source Licenses* screen
- [x] Add PIN/Biometric App Lock + app-switcher privacy shield (`AppLockOverlay`), PII-scrubbed telemetry (`scrubFinancialPii`), and `vi`/`en` i18n
- [x] Complete App Store & Google Play compliance (`docs/PRIVACY_POLICY.md`, `docs/STORE_COMPLIANCE_CHECKLIST.md`) & EAS Build profiles (`apps/mobile/eas.json`)

### Post-Launch / External Setup Backlog (Do Later)
- [ ] Rename Cloudflare `workers.dev` subdomain (replace `khab1304690.workers.dev`) or attach custom domain (e.g. `api.moneycheck.vn`) before public store launch
- [ ] Create Google Play Console & App Store Connect subscriptions (`$2.99/mo` with 3-day free trial) + connect RevenueCat webhook
- [ ] Configure Google OAuth Client ID & Apple Sign-In Bundle/Services ID in Cloudflare Worker secrets
- [ ] Enable Cloudflare R2 (`moneycheck-receipts`) after adding payment method in Cloudflare Dashboard (optional)
- [ ] Build & share standalone Android preview `.apk` (`eas build --profile preview`) for friend testing, then `production` binaries for stores

---

## Session Log
- **2026-12-13:** Completed implementation plan & architecture hardening; added `LICENSE.md`, `STATUS.md`, and initialized Git repo.
- **2026-12-13:** Completed **Phase 1** via 2 parallel agents (`packages/shared`, `apps/mobile/db`, Expo Router shell, onboarding, `<ProGate />`, and SPDX-aware `license:check`). Verified 18/18 Vitest unit tests, zero TS errors across both packages, and 748 production dependency license checks passed.
- **2026-12-13:** Completed **Phase 2** via 2 parallel agents (calculator parser, ledger math, schema v2 `quick_templates`, wallet/transaction/adjustment repositories, MISA Quick Add modal, live Dashboard, Daily Ledger with 5s UndoToast, and Wallets screen). Verified 29/29 Vitest tests and 0 TS errors across all workspaces.
- **2026-12-13:** Completed **Phase 3** via 2 parallel agents (budget cycle/pace/payday math, cashflow/category analytics, SQLite budget/analytics repos, 80%/100% budget alerts, Payday Planner, and Analytics screen — all in ≤ 80-line atomic commits). Verified 35/35 Vitest tests, 0 TS errors, and 748 license checks passed.
- **2026-12-13:** Completed **Phase 5** via 2 parallel agents on Medium effort (ledger-derived Savings Goals, end-of-month-clamped Recurring Bills, Debt/Loan ledger + UI screens — all in ≤ 80-line atomic commits). Verified 45/45 Vitest tests, 0 TS errors, and 748 license checks passed.
- **2026-12-13:** Completed **Phase 4** via 2 parallel High-effort agents (Cloudflare Worker Hono + D1/R2 API, OIDC JWKS Google/Apple auth, 15m JWT + rotating refresh tokens, tenant-scoped topological `/sync/push`, composite-cursor `/sync/pull`, async Media Sync Queue, JSON/CSV backup, and `DELETE /account` — all in ≤ 80-line atomic commits). Verified 55/55 Vitest tests, 0 TS errors across all 3 packages, and 750 license checks passed.
- **2026-12-13:** Completed **Phase 6** via 2 parallel High-effort agents (data-driven VCB/TCB/MBBank/ACB/MoMo/ZaloPay parsers, on-device Receipt OCR parser, `moneycheck://quick-add` deep-link, Cloudflare `/config/bank-parsers.json` & Pro `/ocr/parse`, Android `NotificationListenerService` Expo plugin + Kotlin service, Draft Inbox, and Smart Import Hub — all in ≤ 80-line atomic commits). Verified 70/70 Vitest tests, 0 TS errors across all 3 packages, and 750 license checks passed.
- **2026-12-13:** Completed **Phase 7 (Final Phase)** via 2 parallel High-effort agents (RevenueCat billing webhook & server entitlement sync, financial PII crash scrubber, `vi`/`en` i18n, PIN & App-Switcher Privacy Shield, 880-entry in-app Open Source Licenses viewer, Privacy Policy, Store Compliance Checklist, and EAS Build profiles — all in ≤ 80-line atomic commits). Verified **80/80** Vitest tests, **0 TS errors** across all 3 packages, and **750** production license entries passed with 0 blocked.
- **2026-12-13:** Completed full live **Google Pixel 8 QA** over USB across all 15 screens (Onboarding, Overview, Quick Templates, MISA Calculator Quick Add `50k + 25k = 75k`, Daily Ledger, Spending Plan, Visual Analytics, Wallets, Savings Goals, Recurring Bills, Debts & Loans, Smart Import & OCR, Cloud Sync & Backup, Security & Language, Open Source Licenses `885`, and Buy Pro Paywall) with **0 ReactNativeJS/AndroidRuntime crashes**; fixed onboarding locale sync to `useI18nStore` and paywall bottom safe padding.
- **2026-12-13:** Added store-compliant **3-Day Free Trial Popup (`ProTrialModal`)** & `$2.99/mo` post-trial monthly offer (`trialing` entitlement state in `@moneycheck/shared` + RevenueCat `TRIAL` webhook mapping + `startFreeTrial()`/`dismissTrialPrompt()` with 7-day cooldown). Verified **82/82** Vitest tests and **0 TS errors**.
- **2026-12-13:** Completed remaining code & store-readiness tasks via 2 parallel High-effort agents: Free-tier caps (`FREE_MAX_BUDGETS=3`, `FREE_MAX_GOALS=2`), real `expo-local-authentication` biometric unlock, `expo-image-picker` camera/gallery receipt capture, Android `BANK_NOTIFICATION` JS event bridge, Cloudflare Workers AI Vision OCR hook, full live Vietnamese/English UI localization (`vi`/`en`), `__DEV__` **Reset & Preview 3-Day Trial** button, original 1024×1024 App Icon/Adaptive Icon/Splash PNGs (`scripts/generate-brand-assets.mjs`), and public HTML Privacy Policy (`docs/index.html`, `docs/privacy.html`). Verified **84/84** Vitest tests, **0 TS errors**, and **758** commercial license checks passed.
- **2026-12-13:** Deployed **Cloudflare Production Backend & Privacy Site**: APAC D1 `moneycheck-db` (`e8998cd0-307d-40e9-b272-bb8cdb56ee50`) migrated (`3/3`), Workers AI enabled, secrets set (`JWT_SECRET`, `REVENUECAT_WEBHOOK_SECRET`), live Worker verified (`https://moneycheck-api.khab1304690.workers.dev/health` → `200`, `/config/bank-parsers.json` → `6 rules`), live Pages Privacy Policy verified (`https://moneycheck-web.pages.dev/privacy` → `200`), and `EXPO_PUBLIC_API_URL` wired into `apps/mobile/.env` and `eas.json`.
- **2026-12-13:** Completed Final Polish via 2 parallel High-effort agents: localized all remaining 11 mobile screens in `vi`/`en` (+67 keys), built **Categories & Events (Trips)** screen & DB repo (`apps/mobile/app/categories.tsx`), wired `IS_TEST_MODE` (`EXPO_PUBLIC_TEST_MODE="true"` in `preview`, `"false"` in `production`), mounted root Android `BANK_NOTIFICATION` listener + foreground Pro auto-sync, added RevenueCat runtime adapter (`billingSdk.ts`), and wrote `docs/RELEASE_GUIDE.md`. Verified **84/84** Vitest tests, **0 TS errors**, and **758** commercial license checks passed.
- **2026-12-13:** Verified **Categories & Events**, **Receipt OCR**, and live Android **Gallery Photo Picker** on **Google Pixel 8**; caught & fixed NativeWind v4 dynamic `shadow-sm` Pressable navigation-context crash in `smart-import.tsx` and `add-transaction.tsx`.
- **2026-12-13:** Fixed Camera/Gallery Receipt OCR `0 ₫` bug: upgraded Cloudflare Worker Vision OCR (`@cf/meta/llama-3.2-11b-vision-instruct` compact JSON prompt + `/scan/receipt` rate-limited endpoint) and wired `ImagePicker` `base64: true` auto-scan into `ReceiptOcrSection.tsx`. Verified live against real Vietnamese receipt photo (`2,858,000 VND`, `2026-12-12`, `cat_exp_food`, `high` confidence).
- **2026-12-13:** Locked & greyed out **Receipt OCR (Camera, Gallery, OCR input & AI Parse)** for Free tier (tapping any locked control opens the Pro / 3-Day Free Trial paywall; zero-amount parse cards suppressed); fixed Workers AI parsed-object response handling in `visionOcr.ts` + `Thành tiền` / entertainment category support in `receiptParser.ts`, redeployed Worker (`857f0f85`), and verified live against both user receipts (`Karaoke Thái Anh` → `410,667 ₫` & `Hoa Sim Bình Quới 1` → `2,858,000 ₫`) plus Free/Pro UI on Pixel 8.
- **2026-12-13:** Extended consistent **greyed-out Free-tier Pro locking** across all remaining Pro surfaces: greyed-out Cloud Sync card (`sync-settings.tsx`), locked `Receipt OCR` tab pill (`smart-import.tsx`), and greyed-out lock buttons + Free quota pills (`X/3 Free • PRO`, `X/2 Free • PRO`) in `plan.tsx` and `goals.tsx` (while keeping Local JSON/CSV Backup always free). Verified 0 TS errors, 84/84 tests, 758 license checks, and live Pixel 8 screenshots.
- **2026-12-13:** Fixed **Receipt OCR → Open Quick Add** bug (`0 ₫` & empty form): passed scanned `amountMinor`, `currency`, `categoryId`, `occurredDate`, and `[OCR] merchant` note params from `ReceiptOcrSection.tsx` into `add-transaction.tsx` (with both initial state and `useEffect` prefill hydration), and cleared the `EXTRACTED` card & inputs upon tapping **Open Quick Add** or **Save as Draft**. Verified live on Pixel 8 (`64,000 ₫`, `Ăn uống`, `2026-12-13`, `[OCR] HIGHLANDS COFFEE`).
- **2026-12-13:** Added **Multi-Receipt Batch Scanning from Gallery** (`allowsMultipleSelection: true`, up to 10 photos per batch) with live `Scanning X/Y...` progress, per-receipt thumbnails/actions, and 1-tap **Save All as Drafts (N)** via `ScannedReceiptsList.tsx` & `receiptBatch.ts`. Verified 0 TS errors and 84/84 tests.
- **2026-12-13:** Added **Continuous Multi-Receipt Camera Scan with 10s Auto-Summary** (`CameraBatchBanner.tsx` + `ScannedReceiptsList.tsx` Scan Summary total + separate items per receipt): after each camera receipt scan, starts a 10s countdown with **Scan Next Receipt** / **Finish**, automatically stopping after 10s idle to show the batch total and per-receipt action cards. Verified 0 TS errors and 84/84 tests.
- **2026-12-13:** Upgraded Camera batch scan to **Split-Screen Live Continuous Camera (`expo-camera@16.0.18` MIT)** via `LiveCameraBatchModal.tsx` & `LiveCameraItemRow.tsx`: top 50% keeps `<CameraView />` live continuously while bottom 50% lists receipts scanning in background via Workers AI; auto-stops after 10s idle (or tapping **Done**) to display the full Scan Summary with separate items per receipt. Verified 0 TS errors, 84/84 tests, and license check passed.
- **2026-12-13:** Completed end-to-end **Cloud Sync & Backup**: added D1 `0004_users.sql` migration, PBKDF2-SHA256 `/auth/register` & `/auth/login`, one-time server `/billing/start-trial`, deployed to Cloudflare (`08cd330d`), and wired `CloudAccountCard.tsx`, live pending-change count in `sync-settings.tsx`, and Share + Saved Backup Restore in `LocalBackupCard.tsx`. Verified 0 TS errors, 85/85 tests, 759 license checks, and live Cloudflare D1 push/pull/delete smoke test.
- **2026-12-13:** Fixed `POST /sync/push` `403 FORBIDDEN_TENANT` bug: excluded built-in default categories (`is_default = 1`) from pending sync push, auto-upgraded guest records before pushing, and scoped `user_settings` ID (`settings_local` ↔ `settings_<userId>`) to prevent multi-user primary-key collisions in D1.
- **2026-12-13:** Fixed multi-account Cloud Sync `403 FORBIDDEN_TENANT` collision: namespaced all shared default IDs (`settings_local`, `wallet_cash`, `wallet_bank` + wallet FK columns) per `userId` in `syncEngine.ts`, scoped pending sync queries to current `userId`, and cleared sync cursor on `signOut()`.
- **2026-12-13:** Added automatic **every-2-hour Cloud Sync** (`AUTO_SYNC_INTERVAL_MS` + `syncIfDue()` in `syncEngine.ts`, wired on startup, foreground resume, and 15-min check timer in `_layout.tsx`, with `Auto-sync every 2h` status in `sync-settings.tsx`). Verified 0 TS errors and 85/85 tests.
- **2026-12-13:** Switched official periodic Cloud Sync to **30 minutes** (`DEFAULT_AUTO_SYNC_MS = 30 * 60 * 1000`) and added **10-second debounced auto-push** (`scheduleDebouncedSync` + `syncHook.ts`) on every new/updated/deleted/approved transaction. Verified 0 TS errors and 85/85 tests.
- **2026-12-13:** Added **Forgot / Reset Password via 6-Digit Email OTP**: applied D1 `0005_password_resets.sql` migration, deployed `/auth/forgot-password` & `/auth/reset-password` (Resend email support + preview code fallback until `RESEND_API_KEY` is set, SHA-256 hashed 15m TTL, max 5 attempts, session revocation) to Cloudflare (`dccf5f4c`), and wired `ForgotPasswordModal.tsx` into `CloudAccountCard.tsx`. Verified 0 TS errors, 86/86 tests, and 759 license checks.
- **2026-12-13:** Added Cloudflare-controlled **VIP Lifetime Pro (`VIP_PRO_EMAILS`)** & **Timed Global Event Promo (`PROMO_PRO_ENABLED`, `PROMO_PRO_UNTIL`, `PROMO_PRO_LABEL`)** with strict priority (`store` > `vip_grant` > `promo_event` > `trial` > `free`), `GET /config/promo`, `keep_vars = true`, deployed Worker (`ebef4cce`), and wired automatic mobile entitlement refresh on startup/resume/sign-in. Verified 0 TS errors, 87/87 tests, and 759 license checks.
- **2026-12-13:** Removed **Developer Mode** UI & `setDevProOverride` now that remote Cloudflare `VIP_PRO_EMAILS` and `PROMO_PRO_*` controls are live and verified (`more.tsx`, `entitlements.ts`, `eas.json`). Verified 0 TS errors and 87/87 tests.
