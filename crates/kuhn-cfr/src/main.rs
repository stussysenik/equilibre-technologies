use kuhn_cfr::Trainer;
use std::fs;

/// Log-spaced iteration checkpoints — dense early (where exploitability is large
/// and falling fast), sparse late (where CFR+ has essentially converged). This is
/// what makes the convergence *legible* on a log-log axis.
const CHECKPOINTS: [u64; 13] = [
    10, 20, 50, 100, 200, 500, 1_000, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000,
];

const FIXTURE: &str = "notebook/fixtures/kuhn_convergence.json";

fn main() {
    println!("Deep-Zero CFR Engine — Kuhn Poker (CFR+)");
    println!("Recording log-spaced convergence trace...\n");

    let mut trainer = Trainer::new(true); // CFR+
    let mut trained = 0u64;
    let mut rows: Vec<String> = Vec::with_capacity(CHECKPOINTS.len());

    for &iters in CHECKPOINTS.iter() {
        trainer.train(iters - trained);
        trained = iters;

        let expl = trainer.exploitability();
        let value = trainer.game_value();
        println!("Iters {iters:>6} | Exploitability {expl:.6} | Value {value:.6}");
        rows.push(format!(
            "    {{ \"iterations\": {iters}, \"exploitability\": {expl}, \"game_value_p1\": {value} }}"
        ));
    }

    let json = format!(
        "{{\n  \"variant\": \"cfr-plus\",\n  \"description\": \"Log-spaced exploitability trace from the verified engine.\",\n  \"checkpoints\": [\n{}\n  ]\n}}\n",
        rows.join(",\n")
    );
    fs::write(FIXTURE, json).expect("write convergence fixture");

    println!(
        "\nTraining complete. Final value {:.6} (Nash = -1/18 = {:.6}).",
        trainer.game_value(),
        -1.0 / 18.0
    );
    println!("Wrote {} checkpoints to {FIXTURE}", CHECKPOINTS.len());
}
