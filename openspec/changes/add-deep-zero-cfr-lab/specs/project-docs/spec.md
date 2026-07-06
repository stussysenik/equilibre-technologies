# project-docs Specification

## ADDED Requirements

### Requirement: README with verified claims only

The repository README SHALL contain: a 3-sentence pitch framed for imperfect-
information game research; an ASCII architecture diagram (engine → wasm → demo,
notebook alongside); a "Verified results" section (exploitability < 1e-3, game value
−1/18 ± 0.005, Nash-family match — each with the exact command that reproduces it); a
benchmark table from actual criterion output labeled with the machine it ran on; a
"Read the engine in this order" guide for reviewers; links to the live demo and
notebook; and a roadmap section (Leduc → MCCFR → Deep CFR → ONNX-in-Rust → telemetry)
explicitly marked as future work. Every quantitative claim in the README SHALL be
reproducible by a stated command; no unmeasured latency or throughput figures.

#### Scenario: Claims audit

- **WHEN** each quantitative claim in the README is checked against its stated command's output
- **THEN** every claim is reproduced and no claim exists without a command

#### Scenario: Roadmap honesty

- **WHEN** the roadmap section is read
- **THEN** unbuilt items (Leduc, Deep CFR, ONNX, telemetry) appear only under future work with no implication they exist

### Requirement: Vercel deployment

The project SHALL deploy `web/dist` (demo + `/notebook/` export) as a static Vercel
site via a single documented build command chain
(`wasm-pack build → vite build → marimo export → copy → vercel deploy`).

#### Scenario: Deployed site is live and complete

- **WHEN** the production URL is visited
- **THEN** the demo page returns HTTP 200, trains live, and the `/notebook/` route serves the exported notebook

### Requirement: Repository hygiene

The repository SHALL be a public GitHub repo with a git history of small, sensible
commits (no single "initial commit" dump), an MIT or Apache-2.0 license, and CI
(GitHub Actions) running the Rust and web quality gates on push.

#### Scenario: CI green on main

- **WHEN** CI runs on the main branch
- **THEN** `cargo test`, `cargo clippy -- -D warnings`, `cargo fmt --check`, `tsc --noEmit`, and the web build all pass
