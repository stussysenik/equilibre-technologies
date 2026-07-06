# browser-demo Specification

## ADDED Requirements

### Requirement: Live training dashboard

The web demo SHALL train CFR live in the browser on the main thread using
`run_for_millis(6)` per `requestAnimationFrame` tick, and display: iteration count,
measured iterations/sec, current exploitability, the CFR/CFR+ variant toggle, and
play / pause / reset controls as plain DOM elements.

#### Scenario: Training runs live and stays responsive

- **WHEN** the page loads and the user presses play
- **THEN** the iteration counter and exploitability update continuously, and the page maintains ~60fps (no frame budget overrun from training, verified via DevTools performance trace showing no long tasks > 50 ms during steady-state training)

#### Scenario: Variant toggle resets and retrains

- **WHEN** the user switches between CFR and CFR+
- **THEN** the trainer resets to iteration 0 and the exploitability curve restarts, and CFR+ visibly reaches low exploitability in fewer iterations

### Requirement: Exploitability convergence chart

The demo SHALL render a log-log exploitability-vs-iterations chart on a canvas from a
decimated sample buffer (one sample per animation frame), with axis labels and the
1e-3 threshold line.

#### Scenario: Curve converges on screen

- **WHEN** training runs for ~10 seconds
- **THEN** the plotted curve descends below the 1e-3 threshold line and the chart remains legible (log-log scaling, no unbounded buffer growth)

### Requirement: Strategy visualization with Nash overlays

The demo SHALL render all 12 information sets as labeled horizontal probability bars
(bet/call probability) on a canvas, overlaying the analytical Nash targets: fixed
values as tick markers and α-family rows as bracketed ranges per the design.md table.

#### Scenario: Learned strategy approaches Nash markers

- **WHEN** training has run past 100,000 iterations
- **THEN** every fixed-target bar visually aligns with its tick within the bar's rendering resolution, and α-family bars lie within their bracketed ranges

### Requirement: Lean frontend implementation

The demo SHALL be built with Vite + vanilla TypeScript + hand-written CSS only — no UI
framework, no chart library, no CSS framework — and SHALL pass `tsc --noEmit` and
oxlint with zero errors.

#### Scenario: Dependency and quality audit

- **WHEN** `package.json` dependencies are inspected and `tsc --noEmit && oxlint` runs
- **THEN** runtime dependencies contain only the local wasm package, and both checks exit 0

### Requirement: Explanatory framing on the page

The demo page SHALL include a short header explaining what Kuhn poker, CFR, and
exploitability are (3–5 sentences), the −1/18 game value, and links to the GitHub
repository and the embedded notebook — so a founder landing cold understands the
result in under a minute.

#### Scenario: Cold visitor comprehension

- **WHEN** the deployed page is opened with no prior context
- **THEN** the header states the game, the algorithm, what the descending curve proves, and links to repo and notebook resolve with HTTP 200
