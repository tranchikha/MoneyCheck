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

> **Last Audited:** 2026-12-13 (`pnpm run license:check` — **758** production entries checked, **0** blocked).

### Direct Dependencies
| Package / Source | Workspace | Version | License (SPDX) | Commercial OK? | Attribution / Notes | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `zod` | `packages/shared` | `3.25.76` | `MIT` | Yes | Runtime schema validation | Approved |
| `vitest` *(dev)* | `packages/shared` | `3.2.7` | `MIT` | Yes | Unit test runner (not shipped in app binary) | Approved |
| `typescript` *(dev)* | root / all | `5.9.3` | `Apache-2.0` | Yes | TypeScript compiler (build-time only) | Approved |
| `@expo/metro-runtime` | `apps/mobile` | `4.0.1` | `MIT` | Yes | Expo Router Metro runtime | Approved |
| `@expo/vector-icons` | `apps/mobile` | `14.1.0` | `MIT` | Yes | Bundled icon sets (verify specific icon pack notices before release) | Approved |
| `@tanstack/react-query` | `apps/mobile` | `5.108.7` | `MIT` | Yes | Async state & query cache | Approved |
| `drizzle-orm` | `apps/mobile` | `0.38.4` | `Apache-2.0` | Yes | Type-safe SQLite ORM | Approved |
| `expo` | `apps/mobile` | `52.0.49` | `MIT` | Yes | Expo SDK runtime | Approved |
| `expo-camera` | `apps/mobile` | `16.0.18` | `MIT` | Yes | Continuous split-screen live camera receipt scanner | Approved |
| `expo-constants` | `apps/mobile` | `17.0.8` | `MIT` | Yes | App metadata constants | Approved |
| `expo-file-system` | `apps/mobile` | `18.0.12` | `MIT` | Yes | Pre-migration SQLite snapshot backups | Approved |
| `expo-image-picker` | `apps/mobile` | `16.0.6` | `MIT` | Yes | Camera & gallery receipt photo capture | Approved |
| `expo-linking` | `apps/mobile` | `7.0.5` | `MIT` | Yes | Deep links (`moneycheck://`) | Approved |
| `expo-local-authentication` | `apps/mobile` | `15.0.2` | `MIT` | Yes | Biometric FaceID / Fingerprint app lock | Approved |
| `expo-router` | `apps/mobile` | `4.0.22` | `MIT` | Yes | File-based navigation | Approved |
| `expo-secure-store` | `apps/mobile` | `14.0.1` | `MIT` | Yes | OS Keychain/Keystore secure storage | Approved |
| `expo-sqlite` | `apps/mobile` | `15.1.4` | `MIT` | Yes | Local offline SQLite engine | Approved |
| `expo-status-bar` | `apps/mobile` | `2.0.1` | `MIT` | Yes | Status bar styling | Approved |
| `nativewind` | `apps/mobile` | `4.2.7` | `MIT` | Yes | Tailwind CSS styling for React Native | Approved |
| `react` | `apps/mobile` | `18.3.1` | `MIT` | Yes | React UI library | Approved |
| `react-native` | `apps/mobile` | `0.76.9` | `MIT` | Yes | React Native framework | Approved |
| `react-native-css-interop` | `apps/mobile` | `0.2.7` | `MIT` | Yes | NativeWind v4 JSX/CSS interop runtime | Approved |
| `@babel/runtime` | `apps/mobile` | `7.29.19` | `MIT` | Yes | Babel runtime helpers for Metro bundling | Approved |
| `query-string` | `apps/mobile` | `7.1.3` | `MIT` | Yes | URL query parsing required by `expo-router` | Approved |
| `react-native-safe-area-context` | `apps/mobile` | `4.12.0` | `MIT` | Yes | Safe area inset handling | Approved |
| `react-native-screens` | `apps/mobile` | `4.4.0` | `MIT` | Yes | Native navigation screen containers | Approved |
| `zustand` | `apps/mobile` | `5.1.0` | `MIT` | Yes | Lightweight state management | Approved |
| `@babel/core` *(dev)* | `apps/mobile` | `7.29.19` | `MIT` | Yes | JS transpiler (build-time only) | Approved |
| `@types/react` *(dev)* | `apps/mobile` | `18.3.32` | `MIT` | Yes | React TS definitions (build-time only) | Approved |
| `tailwindcss` *(dev)* | `apps/mobile` | `3.4.19` | `MIT` | Yes | CSS utility compiler (build-time only) | Approved |
| `hono` | `apps/api` | `4.13.24` | `MIT` | Yes | Cloudflare Workers lightweight HTTP router | Approved |
| `@cloudflare/workers-types` *(dev)* | `apps/api` | `4.20260702.1` | `MIT OR Apache-2.0` | Yes | Cloudflare Workers TS definitions (build-time only) | Approved |
| `wrangler` *(dev)* | `apps/api` | `3.114.17` | `MIT OR Apache-2.0` | Yes | Cloudflare Workers CLI (dev/deploy only) | Approved |

### Notable Transitive / Review-Flagged Dependencies
| Package / Source | Workspace | Version | License (SPDX) | Commercial OK? | Attribution / Notes | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `node-forge` | transitive (`apps/mobile`) | `1.4.4` | `(BSD-3-Clause OR GPL-2.0)` | Yes (via `BSD-3-Clause`) | Dual-licensed; MoneyCheck elects `BSD-3-Clause` | Approved |
| `lightningcss` & `lightningcss-win32-x64-msvc` | transitive (`nativewind`) | `1.27.0` | `MPL-2.0` | Yes (build-time, unmodified) | Unmodified CSS compiler used during bundling | Reviewed |
| `caniuse-lite` | transitive (`nativewind`) | `1.0.30001832` | `CC-BY-4.0` | Yes (attribution) | Build-time browser feature DB; include notice if bundled | Reviewed |

---

## 3. Verification Checklist (Run Before Every Release)
1. Run `pnpm run license:check` across `apps/mobile`, `apps/api`, and `packages/shared`.
2. Audit **native Android (Gradle) / iOS (CocoaPods)** dependencies plus bundled **icon packs, fonts, and Lottie/media assets** (not just npm packages).
3. Verify no dependency carries `GPL`, `AGPL`, `SSPL`, `BUSL`, `NC`, or `UNKNOWN` (unless dual-licensed with a permissive `OR` branch).
4. Update the table above with exact installed versions and SPDX identifiers.
5. Regenerate the bundled notices JSON for the in-app **Settings → Open Source Licenses** screen.
