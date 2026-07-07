# Add Deep-Zero: Kuhn Poker CFR Lab

## Why

The author is applying for the Junior Research role at EquiLibre Technologies, founded
by DeepStack researchers. Their visible portfolio (creative frontend, terminal
graphics, physics visualizations) shows craft but zero imperfect-information /
game-theory work — the exact gap this project closes. A small, provably correct CFR
implementation with a live convergence demo signals research potential far better than
a large half-finished systems tower; the ambitious extensions (Leduc, Deep CFR, ONNX,
Zenoh) are documented as a roadmap instead of faked as features.

## What Changes

- New Rust workspace with `crates/kuhn-cfr` (engine) and `crates/kuhn-cfr-wasm` (bindings)
- Vanilla CFR and CFR+ over exact full-tree traversal of Kuhn poker, flat-array state
- Best-response computation → exploitability metric; tests verify convergence to the
  known Nash family (game value −1/18, exploitability → 0)
- Criterion benchmark reporting iterations/sec natively
- WASM package exposing a `Trainer` API (run n iterations, read strategy/exploitability)
- `web/`: Vite + vanilla TS dashboard — live training at 60fps. Features a modern academic light theme, log-log exploitability curve, an interactive Kuhn game tree DAG (showing live strategy weights and click-to-inspect nodes), a visual Poker Table state panel, CFR/CFR+ toggle, and play/pause/reset controls.
- `notebook/`: marimo notebook — Blackwell approachability → regret matching (RPS) →
  CFR on Kuhn (numpy mirror of the Rust engine) → exploitability; exported to static
  WASM HTML and linked from the demo
- README: pitch, architecture, reproducible benchmark table, verification section,
  honest roadmap
- Vercel deployment of `web/dist` (demo + embedded notebook export)

## Capabilities

### New

- `cfr-engine` — Rust Kuhn poker rules, CFR/CFR+, best response, exploitability, tests, bench
- `wasm-bindings` — wasm-bindgen Trainer API over the engine
- `browser-demo` — live-training canvas dashboard (Vite + TS), 60fps, no framework
- `research-notebook` — marimo math walkthrough, exported as static WASM HTML
- `project-docs` — README with verified claims, roadmap, and Vercel deployment

### Modified

- None (greenfield repository)

## Impact

- New code: entire repository (~400 lines Rust engine, ~100 lines wasm wrapper,
  ~500 lines TS/CSS, ~300 lines Python notebook)
- No existing systems affected
- External surface: one public Vercel URL, one public GitHub repository
