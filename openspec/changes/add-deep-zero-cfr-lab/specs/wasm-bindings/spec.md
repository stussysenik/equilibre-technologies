# wasm-bindings Specification

## ADDED Requirements

### Requirement: Trainer WASM API

The `kuhn-cfr-wasm` crate SHALL expose via wasm-bindgen a `WasmTrainer` with:
`new(use_plus: bool)`, `run(n: u32)`, `run_for_millis(budget_ms: f64) -> u32`
(loops iterations until the budget elapses, returns iterations performed),
`iterations() -> u32` (u32 is sufficient: >4B iterations is far beyond any demo
session), `exploitability() -> f64`, `average_strategy() -> Float64Array` (24 bet
probabilities... exactly the 24 slots, where each infoset's pair sums to 1), and
`reset()`. The crate SHALL contain no game logic of its own.

#### Scenario: API surface is callable from JS

- **WHEN** the built package is imported in a browser context and `new WasmTrainer(false)` runs 1000 iterations
- **THEN** `iterations()` returns 1000, `exploitability()` returns a finite positive number, and `average_strategy()` returns a Float64Array of length 24 with each infoset pair summing to 1 ± 1e-9

#### Scenario: Time-budgeted run respects the budget

- **WHEN** `run_for_millis(6)` is called
- **THEN** it returns a positive iteration count and wall time does not exceed the budget by more than one iteration's duration

### Requirement: WASM build pipeline

The package SHALL build with `wasm-pack build --target web` and be consumed by the
web demo via explicit async `init()` import, with the built artifact size (release,
gzipped) under 100 KB.

#### Scenario: Build produces a consumable package

- **WHEN** `wasm-pack build --target web --release` runs
- **THEN** it exits 0 and produces `pkg/` with `.wasm`, JS glue, and TypeScript definitions importable from the Vite app
