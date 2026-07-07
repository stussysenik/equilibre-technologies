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

### Requirement: Game Tree Visualization (Canvas B)

The demo SHALL render the full Kuhn Game Tree as a Directed Acyclic Graph (DAG) on a Vanilla Canvas. The edges of the graph SHALL visibly animate in thickness and color based on the live regret-matched strategies from the CFR engine.

#### Scenario: Visual strategy evolution

- **WHEN** training runs and strategies shift
- **THEN** the edge thicknesses smoothly interpolate to reflect the new probabilities, making the convergence to Nash visually legible.

### Requirement: Pause & Inspect Mode

The demo SHALL support simple bounding-box hit detection within the Game Tree canvas, allowing the user to inspect individual decision nodes.

#### Scenario: Clicking a decision node

- **WHEN** training is paused and a user clicks a node in the DAG
- **THEN** an inspector UI pops up revealing the exact infoset index, regret array, and strategy output for that specific node.

### Requirement: Poker Table State UI

The demo SHALL include a separate DOM-based UI panel acting as a "Poker Table" alongside the tree, animating the per-round semantic state (e.g. bets placed, cards revealed, and payoffs).

#### Scenario: Mapping abstract math to intuitive game rules

- **WHEN** the simulation evaluates a specific terminal history
- **THEN** the Poker Table UI reflects the actions visually (ante, bets, showdowns) to anchor the abstract tree into recognizable poker mechanics.

### Requirement: Lean frontend implementation

The demo SHALL be built with Vite + vanilla TypeScript + hand-written CSS only — no UI
framework, no chart library, no CSS framework. The visual style SHALL be a Modern Academic Light Theme matching the author's portfolio (stussysenik.com/works). It SHALL pass `tsc --noEmit` and oxlint with zero errors.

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
