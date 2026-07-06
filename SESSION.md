# SESSION.md — add-deep-zero-cfr-lab

**Date:** 2026-07-06
**Agent:** Claude (Opencode)
**Intent:** Implement Deep CFR lab — Rust engine → WASM → live browser demo → notebook → ship

---

## What's Done (Milestones 1–3, verified)

### ✅ Milestone 1 — Engine (crates/kuhn-cfr)
- Full Kuhn poker CFR/CFR+ over flat `[f64; 24]` arrays (no HashMap, no unsafe)
- 301 lines, all 12 tests green, clippy + fmt clean
- Four normative convergence gates pass (exploitability < 1e-3, value −1/18 ± 0.005, equilibrium probs ±0.02, α-family relations ±0.03)
- Criterion bench measures iterations/sec
- Fixture exported to `notebook/fixtures/`

### ✅ Milestone 2 — WASM (crates/kuhn-cfr-wasm)
- wasm-bindgen Trainer wrapper, 11 KB gzipped
- Node smoke test: 1000 iterations → finite exploitability, 24-element Float64Array

### ⚠️ Milestone 3 — Browser Demo (web/)
- ✓ Vite + vanilla TS scaffold, tsc + oxlint clean
- ✓ Training loop (rAF + run_for_millis), play/pause/reset, variant toggle
- ✓ Canvas A (log-log exploitability chart) — wired but has a known sizing bug
- ✓ Canvas B (12 strategy bars with Nash markers) — wired but has same sizing bug
- ✓ Deployed to Vercel at https://deep-zero.vercel.app (verified HTTP 200, live training)
- ✗ **NEEDS REWORK** (3.8): The user wants:
  1. Light theme (not dark)
  2. Game tree visualization — full Kuhn poker sequences (6 deals, per-round betting, card states, payoffs) with live strategy-weighted edges
  3. Pause → inspect mode so you can stop and explore a snapshot
  4. "Looks like a game" — visual representation of rounds per sequence

### Known Bugs
1. **Canvas sizing**: `fitCanvas` was rewritten to return `{ ctx, w, h }` in CSS pixels but `drawChart()` and `drawBars()` still reference the old `const ctx = fitCanvas(canvas)` pattern and don't use the returned `w, h` for plot dimensions. Fix: update both draw functions to destructure `{ ctx, w, h } = fitCanvas(canvas)` and use `w`/`h` for layout.
2. **Chart y-range**: Updated to `-5..0` but the old `-4..1` may persist in some draw paths.

### ❌ Not Started
- **Milestone 4** — marimo notebook (4.1–4.5)
- **Milestone 5** — Docs/CI/ship (5.1–5.5)
- **semantic-release** — user wants it wired (not in spec)

---

## Next Session Quick-Start

1. **Fix canvas bug** (1–2 edits in `web/src/main.ts`):
   - `drawChart`: `const { ctx, w, h } = fitCanvas(chartCanvas)` then use `w`/`h`
   - `drawBars`: same pattern

2. **Light theme + game tree** (task 3.8):
   - Swap `:root` CSS vars to light palette
   - Add a third canvas/panel that renders the Kuhn game DAG — deal nodes → P1/P2 decision nodes → terminal payoffs, with edge opacity = current strategy probability
   - Pause button freezes the snapshot; clicking a node shows its regret/strategy/infoset index

3. **CI + semantic-release**: GH Actions workflow with Rust gates + web build + semantic-release (conventional-commits → CHANGELOG.md + GitHub Release). The existing commit history is already conventional-commit formatted.

4. **Private repo**: Create at `github.com/stussysenik/deep-zero` (private). Before applying, flip to public or add reviewers.

5. **Notebook** (unblocked — fixture exists at `notebook/fixtures/`):
   - `uv init --app` in `notebook/`
   - marimo cells for Blackwell + numpy Kuhn + cross-check

6. **README + NOTES.md**: Per spec — every number must have reproducing command.

---

## Key File Map

| Path | Purpose |
|------|---------|
| `crates/kuhn-cfr/src/lib.rs` | Engine — CFR over flat arrays |
| `crates/kuhn-cfr/tests/convergence.rs` | 4 normative Nash gates |
| `crates/kuhn-cfr/benches/cfr_bench.rs` | Criterion bench |
| `crates/kuhn-cfr-wasm/src/lib.rs` | WASM bindings |
| `web/src/main.ts` | Browser demo (needs repair + rework) |
| `web/src/styles.css` | Dark theme (needs → light) |
| `notebook/fixtures/` | Rust-exported fixture for cross-check |
| `openspec/changes/add-deep-zero-cfr-lab/` | Full spec |
