---
description: Standing repository rules for MoneyCheck (git push after verified tests, LICENSE.md commercial tracking, STATUS.md checkpoints, Pro feature gating).
---

# MoneyCheck — Project Rules

1. **Test, Update Status, Commit & Push**
   - Whenever code is written and all relevant tests/checks pass, update `STATUS.md` (and `LICENSE.md` if dependencies or assets changed), create a clear commit, and push to `origin` (`https://github.com/tranchikha/MoneyCheck.git`).
   - Do **not** push untested or failing code.

2. **Commercial Open-Source License Compliance (`LICENSE.md`)**
   - Every added library, native SDK, icon pack, font, or external source must be logged in `LICENSE.md` with its version and SPDX identifier.
   - Immediately **raise and block** any package or asset licensed under `GPL-*`, `AGPL-*`, `SSPL-*`, `BUSL-*`, `CC-BY-NC*`, `Proprietary`, or `UNLICENSED`/`UNKNOWN`.

3. **Token-Efficient Resume (`STATUS.md`)**
   - At session start, read `STATUS.md` first to resume from the next unchecked work item.
   - Keep `STATUS.md` concise and update checkboxes after completing each item.

4. **Buy Pro Reservation**
   - Route Pro-tier capabilities through `useEntitlement()` / `<ProGate />` (with server-side enforcement on Cloudflare Workers).
   - Never lock or delete local user data when a Pro subscription expires.
