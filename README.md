# Deep-Zero

A CFR (Counterfactual Regret Minimization) lab for **Kuhn poker** — a Rust engine that
teaches itself the Nash equilibrium, exposed through two surfaces over **one source of truth**:

- **The lab** (`web/`) — a live, in-browser instrument. Rust → WASM, real-time training,
  game-tree DAG, poker table. *This is the one service you run.*
- **The deck** (`notebook/deck/`) — a Quarto → revealjs slide-deck you step through with
  `←/→/space` to learn the whole idea. Static HTML, data frozen from the engine.
- **The kernel** (`notebook/fixtures/*.json`) — deterministic outputs of the verified
  engine. Both surfaces read the same numbers. No fabricated metrics.

## What to run

```bash
make install     # one-time: Rust deps + web deps
make dev         # ► the lab — Vite dev server at http://localhost:5173  (daily driver)
make deck        # render + open the slide-deck (static; no server needed)
```

That's it. There's **one service** (`make dev`); everything else is a build tool run on demand.

| Command | What it does |
|---|---|
| `make dev` | Run the web lab (Vite, `:5173`) — **the service** |
| `make deck` | Render the slide-deck to static HTML and open it |
| `make deck-watch` | Live-preview the deck while authoring |
| `make engine` | Run the CFR engine; refreshes `notebook/fixtures/kuhn_convergence.json` |
| `make wasm` | Rebuild the WASM the lab loads (only after engine changes) |
| `make test` | Engine correctness gates |
| `make check` | Web typecheck + lint |

## Prerequisites

- **Rust** (`cargo`) + **wasm-pack** — engine and WASM
- **Node 18+** (`npm`) — the web lab
- **Quarto** + a **Python with Jupyter** (`pip install jupyter matplotlib`) — the deck only.
  Quarto is picked up from `PATH` or `~/.local/quarto/bin`; the `Makefile` points its
  Python engine at your `pyenv` interpreter automatically. (Prefer a system install?
  `brew install --cask quarto`.)

## Layout

```
crates/kuhn-cfr/        Verified CFR/CFR+ engine (flat arrays, no unsafe)
crates/kuhn-cfr-wasm/   Thin wasm-bindgen wrapper — no game logic
web/                    Vite + TS lab; loads WASM from web/src/pkg
notebook/deck/          Quarto revealjs deck (the narrative surface)
notebook/fixtures/      Frozen engine outputs — the shared source of truth
```
