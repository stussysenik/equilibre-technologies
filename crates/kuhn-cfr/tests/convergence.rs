//! The normative verification gates from design.md. These make "it works" a
//! binary fact: CFR must converge to the analytical Kuhn Nash family.

use kuhn_cfr::Trainer;

/// Bet/call probability at an infoset = the action-1 slot of the average strategy.
fn bet(avg: &[f64; 24], infoset: usize) -> f64 {
    avg[infoset * 2 + 1]
}

/// Assert every fixed (α-independent) equilibrium probability from the design.md
/// table. Infoset index = card * 4 + history_class.
fn assert_fixed_nash(avg: &[f64; 24], tol: f64) {
    // (infoset, expected bet/call probability, label)
    let fixed = [
        (4, 0.0, "P1 Q root = 0"),
        (3, 0.0, "P1 J after check-bet folds"),
        (11, 1.0, "P1 K after check-bet calls"),
        (1, 1.0 / 3.0, "P2 J facing check bets 1/3"),
        (5, 0.0, "P2 Q facing check checks"),
        (9, 1.0, "P2 K facing check bets"),
        (2, 0.0, "P2 J facing bet folds"),
        (6, 1.0 / 3.0, "P2 Q facing bet calls 1/3"),
        (10, 1.0, "P2 K facing bet calls"),
    ];
    for (i, want, label) in fixed {
        let got = bet(avg, i);
        assert!(
            (got - want).abs() < tol,
            "{label}: got {got}, want {want} (tol {tol})"
        );
    }
}

/// The α-family consistency relations: P1 K root = 3·(P1 J root) and
/// P1 Q after check-bet = P1 J root + 1/3.
fn assert_alpha_relations(avg: &[f64; 24], tol: f64) {
    let alpha = bet(avg, 0); // P1 J root
    let k_root = bet(avg, 8); // P1 K root
    let q_cb = bet(avg, 7); // P1 Q after check-bet
    assert!(
        (k_root - 3.0 * alpha).abs() < tol,
        "K root ({k_root}) should be 3*alpha ({})",
        3.0 * alpha
    );
    assert!(
        (q_cb - (alpha + 1.0 / 3.0)).abs() < tol,
        "Q after check-bet ({q_cb}) should be alpha + 1/3 ({})",
        alpha + 1.0 / 3.0
    );
    assert!(
        (0.0..=1.0 / 3.0 + tol).contains(&alpha),
        "alpha ({alpha}) out of [0, 1/3]"
    );
}

/// Gate 1 + 2 + 3: vanilla CFR reaches the Nash family at 1e6 iterations.
#[test]
fn vanilla_cfr_converges_to_nash() {
    let mut t = Trainer::new(false);
    t.train(1_000_000);
    let avg = t.average_strategy();

    let expl = t.exploitability();
    assert!(expl < 1e-3, "exploitability {expl} should be < 1e-3");

    let value = Trainer::expected_value(&avg);
    assert!(
        (value + 1.0 / 18.0).abs() < 5e-3,
        "game value {value} should be -1/18 ± 0.005"
    );

    assert_fixed_nash(&avg, 0.02);
    assert_alpha_relations(&avg, 0.03);
}

/// Gate: CFR+ reaches the same target an order of magnitude sooner.
#[test]
fn cfr_plus_converges_faster() {
    let mut t = Trainer::new(true);
    t.train(100_000);
    let expl = t.exploitability();
    assert!(
        expl < 1e-3,
        "CFR+ exploitability {expl} should be < 1e-3 at 1e5 iters"
    );
    assert_fixed_nash(&t.average_strategy(), 0.02);
}

/// Gate 4: exploitability of the running average is monotonically non-increasing
/// (within a factor-of-two noise tolerance) as training proceeds.
#[test]
fn exploitability_decreases_monotonically() {
    let mut t = Trainer::new(false);
    let checkpoints = [100u64, 1_000, 10_000, 100_000];
    let mut samples = Vec::new();
    let mut prev = 0;
    for &c in &checkpoints {
        t.train(c - prev);
        prev = c;
        samples.push(t.exploitability());
    }
    for w in samples.windows(2) {
        assert!(
            w[1] <= w[0] * 2.0,
            "exploitability rose too much: {} -> {}",
            w[0],
            w[1]
        );
    }
    let last = *samples.last().unwrap();
    assert!(
        samples.iter().all(|&s| last <= s + 1e-12),
        "final sample must be the minimum: {samples:?}"
    );
}

/// Task 1.8: export the 10k-iteration average strategy + its exploitability as the
/// JSON fixture the notebook cross-checks against. Written to notebook/fixtures/.
#[test]
fn export_notebook_fixture() {
    let mut t = Trainer::new(false);
    t.train(10_000);
    let avg = t.average_strategy();
    let expl = t.exploitability();
    let value = Trainer::expected_value(&avg);

    let strat = avg
        .iter()
        .map(|v| format!("{v:.17}"))
        .collect::<Vec<_>>()
        .join(", ");
    let json = format!(
        "{{\n  \"iterations\": 10000,\n  \"variant\": \"vanilla-cfr\",\n  \"indexing\": \"infoset = card*4 + history_class, slot = infoset*2 + action\",\n  \"average_strategy\": [{strat}],\n  \"exploitability\": {expl:.17},\n  \"game_value_p1\": {value:.17}\n}}\n"
    );

    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../notebook/fixtures");
    std::fs::create_dir_all(dir).unwrap();
    std::fs::write(format!("{dir}/kuhn_avg_10k.json"), json).unwrap();
}
