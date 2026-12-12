# Third-Party Licenses & Commercial Compliance Ledger

This file tracks **every external library, SDK, icon pack, font, and borrowed source** used in **MoneyCheck** to ensure full compliance for commercial publishing on the **Apple App Store** and **Google Play Store**.

---

## 1. Commercial License Policy

| Category | SPDX Identifiers | Policy |
| :--- | :--- | :--- |
| **Permissive (Approved)** | `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `0BSD`, `CC0-1.0`, `Unlicense` | Safe for commercial closed-source distribution. Retain copyright/license notices in the app's *Open Source Licenses* screen. |
| **Weak Copyleft / Attribution (Review)** | `MPL-2.0`, `LGPL-*` (dynamic only), `CC-BY-4.0` | Commercial use allowed with conditions. Do not modify `MPL-2.0` files without publishing file changes; include visible attribution for `CC-BY-4.0` assets. |
| **Restricted / Non-Commercial (RAISE & BLOCK)** | `GPL-*`, `AGPL-*`, `SSPL-*`, `BUSL-*`, `CC-BY-NC*`, `Proprietary`, `UNLICENSED` / `UNKNOWN` | **NOT allowed** without explicit legal review or commercial license purchase. Must be raised immediately and replaced before release. |

---

## 2. Tracked Dependencies & Sources

> **Status:** Project not yet scaffolded. Entries below will be populated and verified against installed `package.json` / `node_modules` metadata during Phase 1 and every subsequent phase.

| Package / Source | Workspace | Version | License (SPDX) | Commercial OK? | Attribution / Notes | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| *(Pending Phase 1 scaffold)* | — | — | — | — | Run `pnpm licenses list` after installing packages | Pending |

---

## 3. Verification Checklist (Run Before Every Release)
1. Run `pnpm licenses list --prod` across `apps/mobile`, `apps/api`, and `packages/shared`.
2. Audit **native Android (Gradle) / iOS (CocoaPods)** dependencies plus bundled **icon packs, fonts, and Lottie/media assets** (not just npm packages).
3. Verify no dependency carries `GPL`, `AGPL`, `SSPL`, `BUSL`, `NC`, or `UNKNOWN`.
4. Update the table above with exact installed versions and SPDX identifiers.
5. Regenerate the bundled notices JSON for the in-app **Settings → Open Source Licenses** screen.
