# Deep-Zero

A Rust CFR learner for Kuhn poker that you can watch converge in the browser.

**Reviewed 2026-11-27** · 2026-07-06 → 2026-07-07 · 10 commits

- **What it is** — A verified engine, a WASM-backed lab, and a Quarto deck over one set of engine outputs.
- **Focus** — Make game-theoretic learning legible instead of proving it only on paper.
- **Learning outcome** — Step through a Nash-convergence story with the same numbers the engine produced.
- **Innovation** — The learner is two flat `[f64; 24]` arrays with bit-packed history and no maps or unsafe; the deck and the lab both read frozen fixtures from that engine.
- **Build** — 1 day, 10 commits

## Screenshots / evidence

![Browser lab verification capture](web/demo-verify.png)
Capture of the live WASM lab surface.

## Run

```bash
make install
make dev
make deck
```

## Details

- `make dev` serves Vite at `http://localhost:5173`; `make deck` renders static revealjs slides.
- `make engine` refreshes `notebook/fixtures/kuhn_convergence.json`; `make wasm` rebuilds the binding.
- `make test` runs Nash gates; `make check` covers web typecheck and lint.
