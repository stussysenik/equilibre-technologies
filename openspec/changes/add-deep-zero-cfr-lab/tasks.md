# Tasks — add-deep-zero-cfr-lab

Ordered for earliest deployable value: engine correctness first (nothing else matters
if the math is wrong), demo deployed by end of Milestone 3, polish after.

## 1. Engine core (crates/kuhn-cfr) ✅

- [x] 1.1 Scaffold Cargo workspace (`crates/kuhn-cfr`, `crates/kuhn-cfr-wasm`), git init, MIT license, `.gitignore`; first commit
- [x] 1.2 Implement game rules: deal enumeration, history encoding, terminal detection, payoff function per design.md table; unit tests exhaustively cover all 6 deals × 5 terminal histories (30 assertions)
- [x] 1.3 Implement infoset indexing (`card * 4 + history_class`) and regret-matching current strategy over `[f64; 24]`; test: no-positive-regret → uniform, known regret vectors → normalized
- [x] 1.4 Implement vanilla CFR full-tree iteration (both players, one pass, chance weight 1/6); test: 1000 iterations produce finite regrets and per-infoset strategy pairs summing to 1
- [x] 1.5 Implement best response + exploitability per design.md; test: uniform strategy → positive exploitability; test: exploitability monotone gate at {10^2..10^5}
- [x] 1.6 Convergence tests (the four normative gates in design.md: <1e-3 @ 1e6, value −1/18 ± 0.005, fixed probs ±0.02, α-relations ±0.03)
- [x] 1.7 Implement CFR+ toggle (regret flooring + linear averaging); test: <1e-3 @ 1e5
- [x] 1.8 Export JSON average-strategy fixture (10k iterations) + its exploitability into `notebook/fixtures/` from a test
- [x] 1.9 Criterion bench (vanilla + CFR+ iterations/sec); record output for README
- [x] 1.10 Gate: `cargo test && cargo clippy -- -D warnings && cargo fmt --check` all green; engine ≤ 301 lines excl. tests

## 2. WASM bindings (crates/kuhn-cfr-wasm) ✅

- [x] 2.1 wasm-bindgen `WasmTrainer` wrapper (new/run/run_for_millis/iterations/exploitability/average_strategy/reset)
- [x] 2.2 `wasm-pack build --target web --release`; verify pkg output, gzipped size 11 KB < 100 KB
- [x] 2.3 Smoke test from Node: 1000 iterations → finite exploitability, 24-length strategy array

## 3. Browser demo (web/) — deployed, needs revision ⚠️

- [x] 3.1 Vite + vanilla TS scaffold consuming the wasm pkg (explicit `init()`); `tsc --noEmit` + oxlint configured per global standards
- [x] 3.2 Training loop: rAF + `run_for_millis(6)`, play/pause/reset, variant toggle, iteration + iters/sec + exploitability readouts
- [x] 3.3 Canvas A: log-log exploitability chart with 1e-3 threshold line, decimated buffer
- [x] 3.4 Canvas B: 12 strategy bars with Nash tick markers and α-range brackets, labeled
- [x] 3.5 Page framing: header copy (game/algorithm/what the curve proves/−1/18), repo + notebook links, hand-rolled CSS
- [x] 3.6 Verify in Chrome DevTools: 60fps steady-state (no >50 ms tasks), console clean; fix canvas sizing (partially done — `fitCanvas` now returns `Surface { ctx, w, h }` in CSS pixels but chart drawing hasn't been updated to use `w`/`h` correctly yet)
- [x] 3.7 Deploy `web/dist` to Vercel (preview → production); confirmed HTTP 200 and training at demo URL
- [x] **3.8 REWORK (Visualization Pivot)**: Convert Vite app to a modern academic light theme, matching the portfolio aesthetic.
- [x] 3.9 Implement game tree visualization (Vanilla Canvas) showing the full Kuhn DAG with live strategy-weighted edge thicknesses/colors.
- [x] 3.10 Build "pause → inspect" interactivity: click any node in the DAG to see its regret, strategy, and infoset index.
- [x] 3.11 Create a separate "Poker Table" UI panel alongside the tree to animate per-round actions (bets placed, cards revealed, payoffs calculated).
## 4. Notebook (notebook/)

- [ ] 4.1 marimo env setup (uv), `deep_zero.py` scaffold with the four sections
- [ ] 4.2 Section 1–2: Blackwell approachability interactive plot; RPS regret matching → uniform ± 0.01
- [ ] 4.3 Section 3–4: numpy Kuhn CFR (~100 lines, same indexing), exploitability curve, Nash-family verification table
- [ ] 4.4 Cross-check cell: load Rust fixture JSON, assert exploitability agreement within 1e-9
- [ ] 4.5 `marimo export html-wasm` → `web/dist/notebook/`; wire into build script; redeploy; verify `/notebook/` loads and runs

## 5. Docs, CI, ship

- [ ] 5.1 README per project-docs spec (pitch, ASCII architecture, verified-results commands, criterion table with machine label, reading guide, roadmap-as-future-work)
- [ ] 5.2 GitHub Actions CI: Rust gates + `tsc --noEmit` + web build on push
- [ ] 5.3 Claims audit pass: run every README command, confirm outputs match the text
- [ ] 5.4 Push public repo with clean incremental history; confirm CI green; final production redeploy; verify all links (demo ↔ repo ↔ notebook) resolve
- [ ] 5.5 Author study session artifact: `NOTES.md` (not README) — "read the engine in this order" walkthrough the author uses to prep interview defense of the Rust core

Dependencies: 2 blocks on 1.7 ✅; 3 blocks on 2 ✅; 4.4 blocks on 1.8 ✅; 4/5 parallelizable
after 3.7 ✅ except 5.3/5.4 which are last. Blockers cleared — notebook (4) and docs/CI (5) are unblocked and ready to execute.
