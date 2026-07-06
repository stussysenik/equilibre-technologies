# AGENTS.md — Deep-Zero (EquiLibre Portfolio)

Bridges global standards from `~/.gemini/GEMINI.md` (Artisan-MTS Mandate) and
`~/.claude/CLAUDE.md` (Surgical Minimal Essentialist) to this project context.

## Project Identity

**Deep-Zero** — a live visualization of Counterfactual Regret Minimization converging
to Nash equilibrium on Kuhn poker. Built as the portfolio centerpiece for a Junior
Research Scientist application at EquiLibre Technologies (founded by DeepStack authors).

## The Pivot Thesis (Context for Every Agent)

The author (Stüssy Senik) is a creative technologist — physics visualizations,
interactive tools, GPU-level rendering R&D. The EquiLibre role is a pivot, but the
creative-tech background is the **differentiator**, not a gap:

- **ML visualization/interpretability** is a genuine research need — making RL agents'
  learned strategies visible is hard and unsolved. Rich Sutton (Turing 2024, on
  EquiLibre's advisory board) has published on this.
- **Physics viz → game theory viz** is direct skills transfer (PH-213 → CFR game trees).
- **25-person lab** needs versatile builders who ship, not just theoreticians.
- **"Lab first, not a finance firm"** — they build things. So do you.

## The Project's Actual Sell (Not What the Spec Says)

| Spec says | The real sell |
|-----------|--------------|
| "Provably correct CFR on Kuhn poker" | "I built a visualization that makes game-theoretic learning visible" |
| "Rust engine, WASM bindings" | "You can watch CFR converge to Nash — frame by frame, pause and inspect any decision node, see the strategy evolution" |
| "Academic benchmark numbers" | "The learning trajectory is a story, not a number" |
| "Engineering project" | "Research communication tool" |

The engine correctness is *necessary but not sufficient*. The **visualization is the
product**. EquiLibre's founders can implement CFR blindfolded. What they can't do is
make the learning process visually legible — that's your edge.

## Global Standards (Read These First)

This file is project-specific. The following take absolute precedence:

1. **GEMINI.md** (`~/.gemini/GEMINI.md`) — the full Artisan-MTS Mandate:
   - §0: Agent Skills default (skill-driven ops)
   - §1: Code is a sacred liability (LOC debt, surgical strikes)
   - §2: DOP/FRP/Immutability (data-oriented, pure functions)
   - §3: SRP/KISS/DRY applied mechanically
   - §4: 95% Confidence Interview (don't code until directive)
   - §8: OpenSpec Framework
   - §9: Binary Truth (repro.sh, terminal-verified proof)
   - §10: Interpretability (SESSION.md, SESSION.json)

2. **CLAUDE.md** (`~/.claude/CLAUDE.md`) — Claude-adapted:
   - Surgical minimal essentialist (essentialism, not caps)
   - Sequential thinking by default
   - Runtime dev logs as first-class signal
   - Linting: oxc/oxlint by default
   - fff search tools by default
   - Addy Osmani agent-skills workflow
   - Token budget ≤300k per session
   - No auto-invoke brainstorm/grill-me unless explicit

## Project-Specific Conventions

### Evaluation Priority (in order)
1. **Does the visualization tell the learning story?** (Can you watch, pause, inspect?)
2. **Is the math correct?** (All 4 verification gates from design.md must pass.)
3. **Is the code minimal and defensible?** (Every line the author can explain in interview.)

### Tech Stack
- Rust engine: flat `[f64; 24]`, no HashMap, no unsafe, ~300 lines
- WASM: wasm-pack + wasm-bindgen (thin wrapper, no game logic)
- Web: Vite + vanilla TS + canvas (no framework)
- Notebook: marimo (math walkthrough, not product)
- Deploy: Vercel

### Verification Gates (Binary Truth, §9)
- `cargo test` — all 4 Nash gates green
- `cargo clippy -- -D warnings && cargo fmt --check`
- `tsc --noEmit && oxlint` (web/)
- `wasm-pack build --target web --release` (web/src/pkg/)
- `vite build` (web/)
- Demo at https://deep-zero.vercel.app — live, 60fps, console-clean

## File Map

| Path | Purpose |
|------|---------|
| `openspec/changes/add-deep-zero-cfr-lab/` | Active OpenSpec (proposal, design, specs, tasks) |
| `crates/kuhn-cfr/src/lib.rs` | CFR engine (the math) |
| `crates/kuhn-cfr-wasm/src/lib.rs` | WASM bindings |
| `web/src/main.ts` | Demo (the product) |
| `web/src/styles.css` | Demo styling |
| `notebook/` | marimo math walkthrough |
| `SESSION.md` | Current session narrative trace |

## Skill Invocation

For this project, the relevant agent skills are:
- `openspec-apply-change` — implement OpenSpec tasks
- `openspec-propose` — propose spec changes
- `grill-me` / `critical-reasoning` — stress-test the plan (only when user says "grill me")
- `spec-driven-development` — spec refinement
- `test-driven-development` — correctness gates
- `incremental-implementation` — atomic batches
