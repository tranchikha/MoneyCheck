# MoneyCheck — Managing Pro Accounts (VIP Forever & 7-Day Event Promo)

Control Pro licenses remotely from **Cloudflare** without rebuilding the APK or releasing a store update.

## Priority Order (No Conflicts)
1. **Paid Store Purchase** (`play_store` / `app_store` in D1 `entitlements`) — always wins.
2. **VIP Pro Forever** (`VIP_PRO_EMAILS`) — lifetime Pro until you remove the email.
3. **Timed Event Promo** (`PROMO_PRO_*`) — free Pro for all users until `PROMO_PRO_UNTIL`.
4. **3-Day Free Trial** (`trialing` in D1) → **Free Tier**.

---

## 1. Grant Pro Forever to Specific Users (`VIP_PRO_EMAILS`)

### Via Cloudflare Dashboard
1. Open **Workers & Pages → `moneycheck-api` → Settings → Variables and Secrets**:
   `https://dash.cloudflare.com/99b3fd6d63d21d6d87cd3b689da43427/workers/services/view/moneycheck-api/production/settings`
2. Click **+ Add** (or edit existing `VIP_PRO_EMAILS`):
   - **Type:** `Secret` *(keeps emails hidden)* or `Text`
   - **Variable name:** `VIP_PRO_EMAILS`
   - **Value:** Comma-separated emails, e.g.:
     `tranchikha1106@gmail.com,friend1@gmail.com`
3. Click **Deploy**.

### Via Terminal (`pnpm` / `npm`)
```powershell
# Using pnpm (recommended in this repo)
pnpm --filter @moneycheck/api exec wrangler secret put VIP_PRO_EMAILS

# Or using npm / npx
npx --prefix apps/api wrangler secret put VIP_PRO_EMAILS
```
When prompted, enter the comma-separated email list (e.g. `tranchikha1106@gmail.com,friend1@gmail.com`) and press **Enter**.

---

## 2. Enable 7-Day (or Custom) Event Promo for All Users (`PROMO_PRO_*`)

### Via Cloudflare Dashboard
1. Open **Workers & Pages → `moneycheck-api` → Settings → Variables and Secrets**.
2. Add or update these 3 **Text** variables:
   - `PROMO_PRO_ENABLED` = `true`
   - `PROMO_PRO_UNTIL` = `2026-12-20T23:59:59+07:00` *(ISO date; auto-expires when passed)*
   - `PROMO_PRO_LABEL` = `Launch Event — Free Pro for 7 Days`
3. Click **Deploy**.
4. **To stop early:** Change `PROMO_PRO_ENABLED` to `false` and click **Deploy**.

### Via Terminal (`pnpm` / `npm`)
```powershell
# Enable 7-day promo (secrets override/persist across deploys)
"true" | pnpm --filter @moneycheck/api exec wrangler secret put PROMO_PRO_ENABLED
"2026-12-20T23:59:59+07:00" | pnpm --filter @moneycheck/api exec wrangler secret put PROMO_PRO_UNTIL
"Launch Event - Free Pro for 7 Days" | pnpm --filter @moneycheck/api exec wrangler secret put PROMO_PRO_LABEL

# Or using npm / npx
"true" | npx --prefix apps/api wrangler secret put PROMO_PRO_ENABLED
"2026-12-20T23:59:59+07:00" | npx --prefix apps/api wrangler secret put PROMO_PRO_UNTIL
"Launch Event - Free Pro for 7 Days" | npx --prefix apps/api wrangler secret put PROMO_PRO_LABEL

# Disable promo early
"false" | pnpm --filter @moneycheck/api exec wrangler secret put PROMO_PRO_ENABLED
```

---

## 3. Verify Live Status
- **Check global promo endpoint:**
  ```powershell
  curl.exe https://moneycheck-api.khab1304690.workers.dev/config/promo
  ```
- **Check on phone:** Turn **OFF** *More → Developer Mode → Simulate MoneyCheck Pro*, sign in with the VIP email (or reopen the app for global promo), and check the **More** top banner (`Plan: VIP Lifetime • Forever` or `Plan: Launch Event...`).
