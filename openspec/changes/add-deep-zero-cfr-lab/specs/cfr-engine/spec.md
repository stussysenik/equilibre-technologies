# cfr-engine Specification

## ADDED Requirements

### Requirement: Kuhn poker game rules

The engine SHALL implement Kuhn poker exactly as defined in design.md (cards J=0/Q=1/K=2,
6 uniform deals, action alphabet pass=0/bet=1, the five terminal histories with the
normative payoff table), exposed as pure functions over primitive integer state with no
heap allocation in the traversal path.

#### Scenario: Terminal payoffs match the normative table

- **WHEN** the payoff function is evaluated for every deal and every terminal history
- **THEN** results equal the design.md table (e.g. deal (K,Q) with history `bc` pays +2 to P1; any deal with history `bf` pays +1; deal (J,Q) with `cc` pays −1)

#### Scenario: Infoset indexing is the flat scheme

- **WHEN** an information set is derived from (card, history)
- **THEN** its index equals `card * 4 + history_class` and learner state is exactly two `[f64; 24]` arrays with slot `i * 2 + action`

### Requirement: Vanilla CFR and CFR+ training

The engine SHALL provide a `Trainer` supporting vanilla CFR and CFR+ (regret flooring +
linear averaging), where one iteration performs an exact full-tree traversal over all 6
deals, accumulating regrets and reach-weighted strategy sums for both players, and
SHALL expose the normalized average strategy.

#### Scenario: Convergence to the Kuhn Nash family

- **WHEN** a vanilla CFR trainer runs 1,000,000 iterations
- **THEN** exploitability of the average strategy is below 1e-3, the average game value for P1 is within −1/18 ± 0.005, all fixed equilibrium probabilities match within ±0.02, and the α-consistency relations from design.md hold within ±0.03

#### Scenario: CFR+ converges faster

- **WHEN** a CFR+ trainer runs 100,000 iterations
- **THEN** exploitability of the average strategy is below 1e-3

#### Scenario: Determinism

- **WHEN** two trainers of the same variant run the same number of iterations
- **THEN** their regret and strategy-sum arrays are bitwise identical (traversal is exact and unseeded)

### Requirement: Best response and exploitability

The engine SHALL compute, for a given average strategy profile, each player's
best-response value via per-infoset argmax over opponent-reach-and-chance-weighted
counterfactual values, and SHALL define exploitability as the mean of the two
best-response values.

#### Scenario: Exploitability of a known non-equilibrium strategy is positive

- **WHEN** exploitability is computed for the uniform-random strategy profile
- **THEN** the result is positive and finite (uniform play is exploitable in Kuhn poker)

#### Scenario: Exploitability decreases over training

- **WHEN** exploitability is sampled at iterations 10^2, 10^3, 10^4, 10^5 of a vanilla CFR run
- **THEN** each sample is no more than 2× the previous sample and the final sample is the minimum

#### Scenario: Cross-implementation agreement on a fixture

- **WHEN** the average strategy after 10,000 iterations is exported as a JSON fixture and exploitability is computed by both the Rust engine and the notebook's independent numpy implementation
- **THEN** the two exploitability values agree within 1e-9

### Requirement: Native benchmark

The engine SHALL include a criterion benchmark measuring vanilla CFR iterations per
second single-threaded, runnable via `cargo bench`, whose output backs the README
performance claim.

#### Scenario: Benchmark runs and reports

- **WHEN** `cargo bench` is executed in the workspace
- **THEN** it completes without error and reports time per iteration for vanilla CFR and CFR+

### Requirement: Engine quality gates

The engine crate SHALL pass `cargo test`, `cargo clippy -- -D warnings`, and
`cargo fmt --check`, contain no `HashMap`/`BTreeMap` usage, no `unsafe`, and stay
within approximately 400 lines excluding tests.

#### Scenario: Quality gates pass

- **WHEN** `cargo test && cargo clippy -- -D warnings && cargo fmt --check` runs
- **THEN** all three exit 0
