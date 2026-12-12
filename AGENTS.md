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

5. **Model Effort Policy by Phase**
   - **Phases 1, 2, 3, 5:** Use **Gemini 4 Neon (Medium)**.
   - **Phases 4, 6, 7:** Use **Gemini 4 Neon (High)**.
   - Because the agent cannot change the UI Model Selection setting automatically, remind the user to switch effort before starting a phase that requires a different effort level.

6. **Small Atomic Commits (≤ 80 Lines Changed, Phase 2+)**
   - From Phase 2 onward, keep every commit to **80 changed lines or fewer** (`insertions + deletions <= 80`, excluding auto-generated lockfiles like `pnpm-lock.yaml`).
   - Prefer multiple small, logical, well-tested commits (splitting large modules/screens into focused files or staged hunks) over large monolithic commits.
