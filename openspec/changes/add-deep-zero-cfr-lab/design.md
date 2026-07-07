# Design — Deep-Zero Kuhn Poker CFR Lab

## Context

Greenfield monorepo. Executor is expected to be a Claude session; this document pins
every decision that would otherwise require re-derivation, especially the game-theory
numerics, so implementation is mechanical and verification is binary.

## Goals / Non-Goals

**Goals**: provably correct CFR on Kuhn poker; flat-array engine; live WASM demo;
math notebook; reproducible benchmarks; Vercel deploy — all defensible in interview.

**Non-Goals**: Leduc/hold'em, MCCFR sampling variants, neural nets/Deep CFR, ONNX,
Zenoh/OpenTelemetry, multiplayer, Web Workers, GPU. These are README roadmap items.

## Game Definition (normative)

Cards J=0, Q=1, K=2. Both players ante 1. Deals: all 6 ordered pairs (p1card, p2card),
p1card ≠ p2card, uniform (chance probability 1/6).

Action alphabet per decision node: index **0 = pass** (check when no bet outstanding,
fold when facing a bet), index **1 = bet** (bet 1 when none outstanding, call when
facing a bet).

Histories and terminal payoffs (payoff = chips won by P1, zero-sum):

| History | Terminal? | P1 payoff |
|---|---|---|
| `cc` (check-check) | yes | +1 if p1card > p2card else −1 |
| `bc` (bet-call) | yes | +2 if p1card > p2card else −2 |
| `bf` (bet-fold) | yes | +1 |
| `cbf` (check-bet-fold) | yes | −1 |
| `cbc` (check-bet-call) | yes | +2 if p1card > p2card else −2 |

## Information Set Indexing (normative)

History class `h`: `0` = P1 root, `1` = P2 after P1 check, `2` = P2 after P1 bet,
`3` = P1 after check-bet.

**infoset index `i = card * 4 + h`** → 12 infosets (0..11). Action slot
`s = i * 2 + a` → 24 slots. Learner state is exactly:

```rust
regret_sum:   [f64; 24]
strategy_sum: [f64; 24]
```

No structs-of-vecs, no maps. Current strategy at an infoset is regret-matching over
its 2 slots: positive regrets normalized; uniform (0.5/0.5) if no positive regret.

## Algorithms

**Vanilla CFR**: one iteration = full recursive tree walk for each of the 6 deals
(weight 1/6), computing counterfactual values and accumulating regrets and
reach-weighted strategy sums for both players in a single pass (standard two-player
implementation with `(p1_reach, p2_reach)` probabilities).

**CFR+** (toggle): regret flooring (`regret_sum[s] = max(regret_sum[s] + r, 0.0)`) and
linear averaging (strategy sum weighted by iteration number t). Same traversal.

**Average strategy**: `strategy_sum` normalized per infoset; if a sum is ~0, uniform.

**Best response / exploitability**: for each player, walk the tree computing the
best-response value against the opponent's average strategy (expectimax over chance
and opponent strategy, max over own actions, computed per-infoset by aggregating the
opponent-reach-weighted values across deals consistent with the infoset).
`exploitability = (br_value_p1 + br_value_p2) / 2` where `br_value_p` is player p's
best-response value in a zero-sum game whose Nash value is v* for P1 (so at
equilibrium br_value_p1 → v*, br_value_p2 → −v*, exploitability → 0).

## Verification Targets (normative — tests assert these)

Nash family, parameter α ∈ [0, 1/3]:

| Infoset (card, situation) | Equilibrium bet/call probability |
|---|---|
| P1 J root | α |
| P1 Q root | 0 |
| P1 K root | 3α |
| P1 J after check-bet | 0 (always fold) |
| P1 Q after check-bet | α + 1/3 |
| P1 K after check-bet | 1 |
| P2 J facing check | 1/3 |
| P2 Q facing check | 0 |
| P2 K facing check | 1 |
| P2 J facing bet | 0 (always fold) |
| P2 Q facing bet | 1/3 |
| P2 K facing bet | 1 |

Test gates:
1. `exploitability(avg_strategy) < 1e-3` after ≤ 1_000_000 vanilla CFR iterations
   (CFR+ must reach it in ≤ 100_000).
2. Average game value for P1 within `−1/18 ± 0.005` at that point.
3. All fixed (non-α) equilibrium probabilities above within ±0.02; the three
   α-linked ones satisfy `|p(K root) − 3·p(J root)| < 0.03` and
   `|p(Q after check-bet) − (p(J root) + 1/3)| < 0.03`.
4. Exploitability is monotonically non-increasing when sampled at
   iterations {10^2, 10^3, 10^4, 10^5} within noise tolerance (factor 2).

## Decisions

1. **Full enumeration, not sampling.** 6 deals × tiny tree — exact vanilla CFR is
   both simpler and the correctness story. Sampling variants are roadmap.
2. **Flat arrays with arithmetic indexing.** Honest at this scale (fits in one cache
   line pair) and it is the interview talking point; alternative (HashMap keyed by
   history string, as most tutorials do) rejected as the exact anti-pattern.
3. **Main-thread WASM with time-budgeted batches.** Demo calls
   `trainer.run_for_millis(6)` per animation frame (wrapper loops iterations until a
   6 ms budget elapses, returns count). Kuhn CFR is fast enough that a Web Worker
   adds only complexity; rejected. `performance.now()` drives iters/sec display.
4. **No frontend framework.** Vite + vanilla TS + canvas. The author's demonstrated
   strength; also the "no bloat" narrative. The theme will be a modern academic light palette, closely aligned with the aesthetics of the author's creative portfolio. Typography will strictly use True LaTeX/Math fonts (e.g., Computer Modern / Latin Modern) for text, with a monospace font for data, achieving a rigorous academic feel.
5. **Visualization Pivot (The Core Sell)** (Tufte principles applied: maximum data-ink ratio, no grid lines, no bounding boxes, relying on whitespace and data labels):
   - **Canvas A (The Math)**: Log-log exploitability curve (decimated ring buffer) with no grid lines.
   - **Canvas B (The Game Tree)**: Full Kuhn game tree DAG using Vanilla Canvas. Edges animate thickness/color based on live strategy weightings. We will implement simple bounding-box hit detection for a "pause → inspect" mode where clicking a node reveals its regret/strategy array.
   - **DOM Panel (The Poker Table)**: A step-by-step interactive tutorial requiring user clicks ("Next Step") to advance and explain the hand, functioning like a FreeCodeCamp lesson that teaches AI to play the game legibly.
6. **Notebook mirrors, never drives.** The marimo notebook re-implements Kuhn CFR in
   ~100 lines of numpy for pedagogy and cross-checks the same verification targets;
   it does not import the Rust artifact. Sections: (a) Blackwell approachability —
   the halfspace/projection picture with an interactive α slider; (b) regret matching
   on rock-paper-scissors → converges to uniform; (c) CFR on Kuhn; (d) exploitability
   curve + Nash-family check. Exported with `marimo export html-wasm` into
   `web/dist/notebook/` at build time (static, runs client-side).
7. **Workspace layout** as in project.md; wasm crate holds zero game logic so the
   engine stays natively testable and benchable.
8. **Benchmark claim format.** README states: "N vanilla CFR iterations/sec,
   single-threaded, Apple Silicon (criterion, `cargo bench`)" — machine-relative,
   reproducible, no microsecond theater.

## Risks / Trade-offs

- **Author can't yet defend Rust** → engine capped ~400 lines, heavily
  invariant-commented; README includes a "read the engine in this order" section.
- **Exploitability implementation is the classic bug farm** (reach-probability
  aggregation per infoset). Mitigation: brute-force cross-check test — enumerate all
  pure best responses over the 2^6 opponent-visible… (small game: compute BR by
  per-infoset argmax over aggregated deal-weighted values, and validate the final
  exploitability against the notebook's independent numpy implementation; both must
  agree within 1e-9 on identical average strategies exported as JSON test fixture).
- **wasm-pack/Vite integration friction** → pin `vite-plugin-wasm`-free approach:
  `wasm-pack build --target web` + explicit `init()` import; known-good pattern.
- **marimo html-wasm export size** (~10–20 MB) → acceptable; it's a static asset on
  a separate route, lazy-visited from a README/demo link.

## Rollout

Single Vercel project. Build: `wasm-pack build → vite build → marimo export → copy
into web/dist/notebook → deploy`. Demo must be live before README badges reference it.
