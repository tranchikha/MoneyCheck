# MoneyCheck — Implementation Plan

An offline-first personal finance, expense tracking, and spending-plan mobile app for **Android & iOS** (inspired by **Sổ thu chi MISA**), built with **React Native / Expo (TypeScript)**, local **SQLite**, and a **Cloudflare free-tier** cloud sync backend.

---

## 1. Architecture Overview

```mermaid
flowchart LR
    subgraph Mobile["Mobile App (Android & iOS — Expo / React Native)"]
        UI["Screens & Calculator Pad"]
        LocalDB["Local SQLite (expo-sqlite + Drizzle)"]
        Sync["Delta Sync Engine"]
        Smart["Receipt OCR & Bank Import"]
    end

    subgraph CF["Cloudflare (Free Tier)"]
        Worker["Cloudflare Workers (Hono API)"]
        D1["Cloudflare D1 (SQLite)"]
        R2["Cloudflare R2 (Receipts)"]
        WAI["Workers AI (Optional OCR)"]
    end

    UI --> LocalDB
    Smart --> UI
    LocalDB <--> Sync
    Sync <-->|HTTPS JSON + JWT| Worker
    Worker <--> D1
    Worker <--> R2
    Worker -.-> WAI
```

### Tech Stack
| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Mobile App** | React Native + **Expo (TypeScript)** + **Expo Router** | Single codebase for Android & iOS, fast iteration, native modules via Expo Dev Client |
| **UI & Charts** | **NativeWind** (Tailwind for RN) + **`react-native-gifted-charts`** (`react-native-svg`) | Works in both Expo Go (Phases 1–5) & Dev Builds (Phases 6–7) without heavy Skia binary overhead |
| **Local Storage** | `expo-sqlite` + **Drizzle ORM** + `expo-secure-store` | Offline SQLite matching D1 dialect; OS Keychain/Keystore for auth tokens |
| **Backend API** | **Cloudflare Workers** + **Hono** (TypeScript) | 100,000 free requests/day, zero cold-start pain, shared Zod types |
| **Cloud Database** | **Cloudflare D1** | Serverless SQLite (5 GB storage, 5M reads/day, 100k writes/day free) |
| **Receipt Files** | **Cloudflare R2** *(optional)* | 10 GB/month free, zero egress fees, async media sync queue |
| **State & Query** | **Zustand** + **TanStack Query** | Lightweight UI state + reactive local DB queries |
| **Auth** | **Sign in with Google & Apple** (OIDC JWKS in Worker) + **Guest mode** | Zero email-server cost; short-lived JWT + rotating hashed refresh tokens; Apple Guideline 4.8 compliant |
| **Monetization (Pro)** | **RevenueCat** (`react-native-purchases`) + Worker webhook *(Recommended)* | Handles StoreKit 2 + Play Billing receipt verification, signed offline cache & webhooks cleanly |
| **Observability** | **Sentry** (`@sentry/react-native`) with strict PII scrubbing | Production crash tracking while stripping amounts, notes & wallet names |
| **License Audit** | `LICENSE.md` + `pnpm licenses list` + native/asset audit | Tracks JS, native SDKs, icons & fonts; blocks non-commercial or strong-copyleft licenses |

> [!NOTE]
> **Cloudflare Free-Tier Limits & Cost Protection**
> - **Workers & D1**: 100k Worker requests/day, **10ms CPU/request**, 5 GB D1 storage, 5M reads/day, 100k writes/day. Batching sync payloads keeps CPU under 10ms, and gating cloud sync behind **Pro** prevents free-tier exhaustion if the app scales.
> - **R2**: 10 GB/month free with zero egress, though Cloudflare requires a payment method on file to activate R2. Keep receipt images local-only until you enable R2.

---

## 2. Core Data Model (Local SQLite & Cloudflare D1)

Every synced table shares sync metadata columns: `id` (UUID), `user_id`, `created_at`, `updated_at` (client ms), `server_updated_at` (monotonic D1 cursor ms for clock-skew-safe pulls), `deleted_at` (soft-delete tombstone), and `sync_status` (`pending` | `synced`).

> [!IMPORTANT]
> **Ledger Integrity, Timezone Safety & Deterministic Defaults**
> - **Integer minor units**: Store all amounts as **64-bit integer minor units** (`amount_minor`, e.g., `50000` for 50,000 VND, `1299` for \$12.99 USD) to prevent floating-point rounding bugs.
> - **Append-only ledger derivation (CRDT-safe)**: Never sync mutable running totals like `wallet.current_balance`, `savings_goals.current_amount`, or `debts.remaining_amount` (which overwrite each other during offline multi-device edits). Derive all balances, goal progress, and debt remaining amounts from linked `confirmed` rows in `transactions`!
> - **Civil dates vs. timestamps**: Store calendar dates (`occurred_date`, budget `start_date`/`end_date`, recurring `next_run_date`) as local `YYYY-MM-DD` strings alongside `occurred_at` (epoch ms for intraday sort) so traveling across timezones never shifts transactions into the wrong day or month.
> - **Deterministic default IDs**: Default categories use stable IDs (e.g., `cat_food`, `cat_salary`) so multi-device sign-in never duplicates seeded categories.
> - **Local-only columns**: Device paths like `receipt_local_uri` and `sync_status` stay local in SQLite and are never sent to D1.

- **`user_settings`** — App-wide preferences synced per user.
  - `reporting_currency` (default `VND`), `locale` (`vi` | `en`), `payday_day_of_month` (e.g., `1` or `25`), `hide_balances`
- **`wallets`** — Cash, Bank Account, E-Wallet (MoMo, ZaloPay, etc.), Credit Card, Savings Book.
  - `name`, `type`, `currency`, `initial_balance_minor`, `icon`, `color`, `include_in_total`, `is_archived`
- **`categories`** — 2-level hierarchy (parent + sub-category) for `expense`, `income`, and system `debt`/`transfer`/`adjustment`.
  - `parent_id`, `name`, `type`, `icon`, `color`, `is_default`
- **`events`** — MISA-style Trip / Event tags (e.g., *Tết 2027*, *Đà Lạt Trip*) to group spending across categories.
  - `name`, `start_date`, `end_date`, `budget_minor`, `is_archived`
- **`transactions`** — Expense, Income, Wallet-to-Wallet Transfer, Balance Adjustment, Goal Contribution, or Debt Repayment.
  - `type` (`expense` | `income` | `transfer` | `adjustment`), `amount_minor`, `currency`, `reporting_amount_minor` (snapshot in `reporting_currency` at transaction date so historical charts stay stable), `to_amount_minor` & `exchange_rate` (cross-currency transfers), `category_id`, `wallet_id`, `to_wallet_id`, `event_id`, `goal_id`, `debt_id`, `recurring_rule_id`, `occurred_date` (`YYYY-MM-DD`), `occurred_at` (ms), `note`, `receipt_r2_key`, `status` (`confirmed` | `draft`) *(plus local-only `receipt_local_uri`)*
  - *`adjustment` type* reconciles real wallet cash without distorting income/expense reports; *`draft` status* holds auto-imported bank notifications/OCR scans for 1-tap approval.
- **`budgets`** — Spending plans ("How will I spend money?").
  - `name`, `category_id` (null = overall budget), `wallet_id` (optional), `amount_limit_minor`, `period` (`weekly` | `monthly` | `yearly` | `custom`), `start_date`, `end_date`, `rollover_enabled`, `alert_threshold_pct` (e.g., `80`)
- **`savings_goals`** — Target savings buckets *(progress derived from linked `transactions.goal_id` + `initial_saved_minor`)*.
  - `name`, `target_amount_minor`, `initial_saved_minor`, `target_date`, `linked_wallet_id`, `icon`, `color`, `status` (`active` | `completed` | `archived`)
- **`recurring_rules`** — Scheduled income/bills (rent, salary, subscriptions).
  - `template_transaction_json`, `frequency` (`daily` | `weekly` | `monthly` | `yearly`), `interval`, `day_of_month` (clamps 31 → Feb 28/29 safely), `next_run_date` (`YYYY-MM-DD`), `end_date`, `auto_create` (vs reminder-only)
- **`debts`** — Borrowed ("Tôi nợ") & Lent ("Cho vay") *(remaining balance derived from `principal_amount_minor` minus linked repayment `transactions.debt_id`)*.
  - `type` (`borrow` | `lend`), `person_name`, `principal_amount_minor`, `due_date`, `wallet_id`, `note`, `status` (`open` | `settled`)
- **`fx_rates_cache`** *(local + optional sync)* — Cached daily exchange rates for multi-currency Net Worth conversion.
- **`sessions`** *(D1 cloud only)* — Hashed rotating refresh tokens per device for secure sign-out & instant revocation.
- **`entitlements`** — Reserved for **Buy Pro** monetization (verified server-side in Cloudflare Worker).
  - `user_id`, `tier` (`free` | `pro`), `plan_type` (`monthly` | `yearly` | `lifetime`), `store` (`apple` | `google`), `expires_at`, `original_transaction_id`, `status` (`active` | `expired` | `grace_period`), `updated_at`

---

## 3. Repository Structure (Monorepo)

```text
MoneyCheck/
├── LICENSE.md                # Third-party library & asset license ledger (commercial compliance)
├── package.json              # pnpm workspaces + license-check scripts
├── packages/
│   └── shared/               # Zod schemas, TypeScript types, feature-gate keys, money formatters
├── apps/
│   ├── mobile/               # Expo React Native app (Android & iOS)
│   │   ├── app/              # Expo Router tabs & modals (incl. Buy Pro paywall & OSS Licenses screen)
│   │   ├── db/               # expo-sqlite + Drizzle schema, migrations & seed
│   │   ├── services/         # Sync engine, IAP/Pro entitlement service, OCR parser, notification bridge
│   │   └── components/       # Calculator keypad, charts, ProGate wrapper, transaction rows
│   └── api/                  # Cloudflare Worker (Hono) + D1 Drizzle migrations + R2 + IAP webhook
```

---

## 4. Phased Implementation Roadmap

### Phase 1 — Foundation & Monorepo Setup
- Initialize pnpm monorepo (`apps/mobile`, `apps/api`, `packages/shared`) with `.npmrc` (`node-linker=hoisted`) and Expo `metro.config.js` monorepo `watchFolders` so React Native & native builds resolve cleanly on Windows/macOS.
- Scaffold Expo TypeScript app with **Expo Router** (Bottom Tabs: *Overview*, *Transactions*, *Add (+)*, *Plan/Budgets*, *More/Wallets*).
- Set up `expo-sqlite` + Drizzle ORM local migrations with **SQLite indexes** (`occurred_date`, `occurred_at`, `wallet_id`, `category_id`, `goal_id`, `debt_id`, `sync_status`, `deleted_at`) and pre-migration snapshot backups on app upgrade.
- Seed deterministic Vietnamese & English categories (Food, Transport, Bills, Salary, etc.), initial *Cash* and *Bank* wallets, and a first-launch onboarding flow (choose currency, payday date, initial balances).
- Build integer-safe minor-unit currency formatting utilities (VND + multi-currency) and civil-date helpers in `packages/shared`.
- **Reserve Pro Entitlement Hooks & License Ledger**:
  - Create `useEntitlement()` / `<ProGate feature="..." />` abstraction in `packages/shared` + `apps/mobile` (including an **offline Pro grace period** cache so paid users aren't locked out without internet).
  - Maintain [LICENSE.md](./LICENSE.md) on every dependency install and wire `pnpm run license:check` to flag restricted licenses.

### Phase 2 — Core Money Tracking (MVP)
- **Quick Add Transaction Modal** (MISA-style):
  - Built-in calculator keypad (`+`, `-`, `×`, `÷`, quick `000` button for VND, `expo-haptics` tactile feedback).
  - Segmented switch: *Expense* / *Income* / *Transfer*.
  - Fast category grid, wallet picker, date/time picker, note & receipt photo attachment.
- **Home Overview Dashboard**:
  - Total Net Balance (with hide/show eye toggle), this month's Total Income vs Expense, "Safe to Spend Today" card, and recent transactions.
- **Transactions & Search**:
  - Grouped daily ledger with daily net totals, search by note/amount, filters by wallet/category/event/date range, 5-second **Undo** toast on delete, and **Quick Templates** (e.g., 1-tap *Morning Coffee 35k*).
- **Wallets, Transfers & Adjustments**:
  - Create/edit/archive wallets; transfer between wallets (including cross-currency transfers with `exchange_rate`) and reconcile cash via `adjustment` entries without distorting reports.

### Phase 3 — Spending Plans, Budgets & Visual Reports
- **Budgets & Payday Allocation ("How Will I Spend Money")**:
  - Set monthly/weekly/payday-cycle overall and per-category spending limits, plus a **Payday Planner** to allocate income across categories & savings first.
  - Visual progress bars with **pace indicator** (comparing % spent vs % of period elapsed) and smarter **Safe to Spend Today** (`(remaining_budget - upcoming_unpaid_bills) / days_left`).
  - Local push notifications (`expo-notifications`) when reaching 80% warning or 100% limit.
- **Analytics & Reports**:
  - Income vs Expense bar chart across months.
  - Category & Event/Trip spending breakdowns (donut chart + ranked list).
  - Cashflow trend & wallet balance distribution (converted to `reporting_currency`).

### Phase 4 — Cloudflare Free-Tier Sync, Auth & Account Deletion
- Scaffold **Cloudflare Worker (Hono)** + **D1** database schema matching local SQLite, protected with **Cloudflare Rate Limiting** on `/auth/*`, `/sync/*`, and `/ocr`.
- Implement **Sign in with Google + Sign in with Apple** (OIDC/JWKS verified in Worker, 15m Access JWT + rotating hashed Refresh Token stored in `expo-secure-store` & D1 `sessions`) with **Guest/Local-first mode** that upgrades cleanly without losing local data or duplicating default categories.
- Build **Idempotent, Clock-Skew-Safe Delta Sync Engine**:
  - `POST /sync/push`: uploads `pending` rows in **topological dependency order** (`user_settings` → `wallets` → `categories` → `events` → `savings_goals` → `recurring_rules` → `debts` → `transactions` → `budgets`) using batched D1 writes (max 100 rows/batch to stay under Workers' 10ms CPU limit). Upserts enforce **tenant isolation** (`WHERE existing.user_id = :auth_user_id AND excluded.updated_at >= existing.updated_at`) to prevent IDOR and guarantee retry idempotency.
  - `GET /sync/pull?cursor=<server_updated_at>:<id>`: pulls remote changes in pages (`has_more`) using a **composite monotonic cursor `(server_updated_at, id)`** so tie timestamps in large batches are never skipped.
  - **Async Media Sync Queue**: Decouple receipt photo upload/download (compressed WebP/JPEG, max 2 MB, validated in Worker before writing to R2) so JSON sync stays fast.
  - Server-side **Pro entitlement middleware** verifying active Pro tier before allowing cloud sync/R2 endpoints.
- Add versioned **JSON (`schema_version`) / CSV Export & Import** with duplicate-ID detection, plus mandatory **In-App Account & Cloud Data Deletion (`DELETE /account`)** that revokes sessions and purges D1/R2 records.

### Phase 5 — Savings Goals, Recurring Bills & Debt/Loan Tracking
- **Savings Goals**: Goal progress cards, deposit/withdraw contributions linked to wallets, target-date projections.
- **Recurring Transactions**: Background/on-open rule evaluator that creates scheduled transactions or fires bill-due reminders.
- **Debt & Loan Ledger**: Track money lent/borrowed per person, record partial repayments as linked transactions, and view net receivable/payable totals.

### Phase 6 — Smart Input: Receipt OCR & Bank Auto-Import
- **Receipt OCR Scanning** (Android & iOS):
  - Capture/pick receipt photo -> run on-device OCR (ML Kit / Apple Vision via Expo dev build) or optional **Cloudflare Workers AI** -> parse **Total Amount**, **Date**, **Merchant**, and suggest **Category** into a pre-filled transaction form.
  - Optionally upload compressed receipt image to **Cloudflare R2**.
- **Bank Auto-Import (Platform-Specific Design)**:
  - **Android**: Implement an Android `NotificationListenerService` via a custom Expo config plugin to detect incoming banking/e-wallet notifications (e.g., VCB, TCB, MBBank, ACB, MoMo, ZaloPay) **100% on-device** (raw notification text is never uploaded) and turn them into **Draft Transactions** for 1-tap approval. Store bank regex parsers as **data-driven JSON rules** refreshable from a static Cloudflare endpoint (`GET /config/bank-parsers.json`) so bank wording changes don't require an app update. *(Preferred over `READ_SMS` due to strict Google Play policy restrictions.)*
  - **iOS**: Since iOS prohibits reading SMS or other apps' notifications, implement a deep-link URL scheme (`moneycheck://quick-add?amount=...&note=...`) + **Apple Shortcuts** template & **Share Sheet** integration so users can trigger automatic transaction drafts from iOS Automations or shared bank screenshots.

> [!IMPORTANT]
> Phase 6 native modules (custom Android NotificationListener & on-device OCR) require an **Expo Development Build** (`expo prebuild` / EAS Build) rather than Expo Go. Phases 1–5 can run smoothly in Expo Go during early development before switching to a Dev Client.

### Phase 7 — Monetization ("Buy Pro"), Security, Compliance & Release
- **Buy Pro (In-App Purchase & Paywall)**:
  - Implement Paywall modal & Settings upgrade card (*Monthly*, *Yearly*, *Lifetime Pro*) with **Restore Purchases** (mandatory for Apple App Store review).
  - Suggested Free vs. Pro split (configurable in `packages/shared`):
    - *Free*: Unlimited local transactions, core budgets, cash/bank wallets, basic charts, and on-device OCR ($0 server cost).
    - *Pro*: Cloudflare multi-device cloud sync, R2 receipt backup, Workers AI smart receipt parsing, unlimited savings goals/budgets, CSV/JSON bulk export & custom themes.
  - Connect **Google Play Billing** & **Apple StoreKit** (via **RevenueCat** `react-native-purchases`) + authenticated Cloudflare Worker webhook (`POST /billing/webhook`) updating `entitlements` in D1.
  - **Graceful Downgrade Policy**: If a Pro subscription expires, **never lock or delete local data**—offline tracking and local JSON/CSV export remain available while cloud sync pauses cleanly until renewal.
- **Commercial License Audit & Attribution**:
  - Run automated license scan across JS workspaces (`apps/mobile`, `apps/api`, `packages/shared`), plus native Android Gradle / iOS CocoaPods & icon/font assets, update `LICENSE.md`, and raise any non-commercial or strong-copyleft dependency before building release binaries.
  - Add an **"Open Source Licenses"** viewer in *Settings → About* so MIT/Apache/BSD attribution notices are shipped inside the app.
- **Security, Observability, Localization & Store Review Prep**:
  - Biometric app lock (`expo-local-authentication` — FaceID / Fingerprint) + optional PIN + **app-switcher privacy blur / Android `FLAG_SECURE`** so balances aren't leaked in recent-apps thumbnails.
  - Integrate **Sentry** crash reporting with strict PII scrubbing (strip notes, amounts, and wallet names).
  - Full **Vietnamese (`vi`)** and **English (`en`)** localization (`i18next`).
  - Publish Privacy Policy & Terms URLs, complete **Google Play Data Safety** & `NotificationListenerService` prominent disclosure, verify Apple **Sign in with Apple + Restore Purchases + Delete Account** checklist, and configure EAS Build profiles (`.apk`/`.aab` & TestFlight).

---

## 5. Commercial License Compliance Policy
- **Permitted automatically (commercial-safe):** `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `0BSD`, `CC0-1.0`, `Unlicense`.
- **Review / Attribution notes:** `MPL-2.0` (file-level weak copyleft — commercial use allowed if MPL files are kept separate/unchanged or modifications are shared), `CC-BY-4.0` (requires visible attribution for assets/icons).
- **Raise & Block immediately:** `GPL-*`, `AGPL-*`, `SSPL-*`, `BUSL-*`, `CC-BY-NC*`, `Proprietary`, or `UNKNOWN`/`UNLICENSED` — any package or source with these licenses will be flagged immediately and replaced with a commercial-friendly alternative.

---

## 6. Verification Strategy
- **Shared Package & API**: Unit tests (`vitest`) for integer-minor-unit money math, derived wallet/goal/debt ledger totals, end-of-month recurring date clamping, budget pace & Safe-to-Spend calculations, and sync edge cases (composite cursor pagination, retry idempotency, cross-user IDOR rejection, out-of-order push, guest-to-account merge); Worker endpoint integration tests using **Wrangler / Miniflare**.
- **Mobile App**: Component & hook tests (`jest-expo`), SQLite migration & upgrade-snapshot tests, automated `pnpm run license:check` gate, plus manual verification on Android Emulator / physical Android & iOS devices (offline -> online sync recovery, timezone change without day-shift, Pro offline grace window, and receipt OCR extraction).
