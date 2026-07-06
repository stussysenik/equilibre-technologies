# Project Context

## Purpose

**Deep-Zero** — a Kuhn-poker Counterfactual Regret Minimization (CFR) lab built as a
portfolio project for the EquiLibre Technologies Junior Research application. The
audience is the DeepStack founding team: world-class imperfect-information game
researchers. The project must prove three things, in this order:

1. **Research correctness** — CFR implemented from first principles, verified against
   the known analytical Nash equilibrium of Kuhn poker, with a measured exploitability
   curve converging toward zero.
2. **Systems taste** — a lean Rust core using flat primitive arrays (no hash maps, no
   allocation in the hot loop), benchmarked, compiled to WASM.
3. **Communication craft** — a live browser demo (canvas, 60fps) where CFR trains in
   front of the viewer, plus a marimo notebook walking the math from Blackwell
   approachability → regret matching → CFR → exploitability.

Correct and small beats ambitious and broken. Every line must be defensible by the
author in a live interview.

## Tech Stack

- **Core**: Rust (stable, 2021 edition), zero runtime deps in the engine crate
- **WASM**: wasm-bindgen + wasm-pack (`crates/kuhn-cfr-wasm`)
- **Bench**: criterion (native only, dev-dependency)
- **Web demo**: Vite + vanilla TypeScript + hand-rolled CSS + HTML5 canvas (no UI framework)
- **Notebook**: marimo (Python 3.12+, numpy, matplotlib), exported via `marimo export html-wasm`
- **Deploy**: Vercel (static output from `web/dist`)
- **Lint/verify**: `cargo test`, `cargo clippy -- -D warnings`, `cargo fmt --check`, `tsc --noEmit`, oxlint

## Project Conventions

- Monorepo layout:
  - `crates/kuhn-cfr/` — pure engine (game rules, CFR, CFR+, best response / exploitability)
  - `crates/kuhn-cfr-wasm/` — thin wasm-bindgen wrapper, no game logic
  - `web/` — Vite demo consuming the wasm package
  - `notebook/` — marimo notebook (`deep_zero.py`)
- Game state and learner state live in flat primitive arrays with arithmetic indexing;
  no `HashMap` anywhere in the engine.
- Engine crate is deterministic given a seed; tests assert numeric targets, not vibes.
- Comments explain math invariants (indexing scheme, regret update), never narration.
- Binary truth: no claim ("converges", "60fps", "N iters/sec") appears in the README
  without a command that reproduces it.

## Domain Context

Kuhn poker: 3 cards (J=0, Q=1, K=2), each player antes 1 and receives 1 card; 6 equally
likely deals. P1 checks or bets 1; facing a bet the opponent folds or calls; after
check-check or a call, high card wins the pot. Game value for P1 is **−1/18**. Nash
equilibria form a one-parameter family in α ∈ [0, 1/3] (see design.md of the active
change for the full table). 12 information sets, 2 actions each — 24 regret slots total.

## Important Constraints

- Deadline-driven: application within days. Tasks are ordered so a deployable demo
  exists as early as possible; later tasks only polish.
- The author is frontend-fluent but new to Rust: engine code must stay small (~400
  lines) and idiomatic so it can be studied and defended.
- No fabricated metrics. Latency/throughput claims come from criterion output on the
  author's machine, stated as such.

## External Dependencies

- Vercel account (existing, used by author's portfolio)
- Rust toolchain + `wasm-pack`, Node 20+, Python 3.12+ with `uv` or `pip` for marimo
