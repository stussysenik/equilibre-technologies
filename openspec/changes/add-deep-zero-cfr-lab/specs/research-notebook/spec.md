# research-notebook Specification

## ADDED Requirements

### Requirement: Math walkthrough notebook

The marimo notebook (`notebook/deep_zero.py`) SHALL present four sections in order:
(1) Blackwell approachability — the halfspace/projection intuition with an interactive
plot; (2) regret matching on rock-paper-scissors converging to the uniform
equilibrium; (3) CFR on Kuhn poker implemented independently in ~100 lines of numpy,
mirroring the Rust engine's indexing scheme; (4) exploitability curve and verification
against the Nash-family table from design.md. Prose SHALL explain each step at
peer-review clarity, citing Zinkevich et al. 2007 (CFR), Tammelin 2014 (CFR+), and
Blackwell 1956.

#### Scenario: Notebook runs end to end

- **WHEN** `marimo run notebook/deep_zero.py` executes all cells (or `python notebook/deep_zero.py` in script mode)
- **THEN** all cells complete without error, the RPS strategy converges to (1/3, 1/3, 1/3) ± 0.01, and the Kuhn CFR section reports exploitability < 1e-2 within its (smaller, notebook-scale) iteration budget

#### Scenario: Independent cross-check of the Rust engine

- **WHEN** the notebook loads the JSON average-strategy fixture exported by the Rust test suite
- **THEN** its numpy exploitability computation matches the Rust engine's recorded value within 1e-9

### Requirement: Static WASM export embedded in the demo

The notebook SHALL export via `marimo export html-wasm` into `web/dist/notebook/`
during the build so it is served on the deployed site as a static, client-side
runnable page.

#### Scenario: Notebook is reachable on the deployed site

- **WHEN** the deployed site's `/notebook/` route is visited
- **THEN** the exported notebook loads and its cells are runnable in the browser
