//! Thin wasm-bindgen wrapper over [`kuhn_cfr::Trainer`]. Contains no game logic —
//! it only exposes the engine to JavaScript and adds a wall-clock-budgeted train
//! loop for smooth in-browser animation.

use kuhn_cfr::Trainer;
use wasm_bindgen::prelude::*;

/// Browser-facing CFR trainer. Every method delegates to the native engine.
#[wasm_bindgen]
pub struct WasmTrainer {
    inner: Trainer,
    use_plus: bool,
}

#[wasm_bindgen]
impl WasmTrainer {
    /// `use_plus = true` selects CFR+ (regret flooring + linear averaging).
    #[wasm_bindgen(constructor)]
    pub fn new(use_plus: bool) -> WasmTrainer {
        WasmTrainer {
            inner: Trainer::new(use_plus),
            use_plus,
        }
    }

    /// Run exactly `n` full CFR iterations.
    pub fn run(&mut self, n: u32) {
        self.inner.train(n as u64);
    }

    /// Run iterations until `budget_ms` of wall time has elapsed; returns the
    /// number performed. Iterations are done in small chunks so the time check
    /// itself stays cheap. Drives the 60fps demo (one call per animation frame).
    pub fn run_for_millis(&mut self, budget_ms: f64) -> u32 {
        let perf = web_sys::window()
            .and_then(|w| w.performance())
            .expect("performance.now() is required");
        let start = perf.now();
        let mut done: u32 = 0;
        loop {
            self.inner.train(64);
            done += 64;
            if perf.now() - start >= budget_ms {
                return done;
            }
        }
    }

    pub fn iterations(&self) -> u32 {
        self.inner.iterations() as u32
    }

    pub fn exploitability(&self) -> f64 {
        self.inner.exploitability()
    }

    /// Game value for P1 under the current average strategy (tends to -1/18).
    pub fn game_value(&self) -> f64 {
        self.inner.game_value()
    }

    /// The 24 average-strategy slots as a `Float64Array`; each infoset pair
    /// (slots `2i`, `2i+1`) sums to 1.
    pub fn average_strategy(&self) -> Box<[f64]> {
        Box::new(self.inner.average_strategy())
    }

    /// Discard all progress and start a fresh run of the same variant.
    pub fn reset(&mut self) {
        self.inner = Trainer::new(self.use_plus);
    }
}
