//! Counterfactual Regret Minimization on Kuhn poker.
//!
//! The whole learner is two flat `[f64; 24]` arrays — no maps, no per-node heap
//! allocation, arithmetic indexing only. Read [`Trainer::cfr`] to understand the
//! algorithm and [`Trainer::best_response_value`] to understand exploitability.
//!
//! # Game (see design.md for the normative tables)
//! Cards J=0, Q=1, K=2. Both players ante 1. Six equally-likely ordered deals.
//! Per decision node the action alphabet is `0 = pass` (check with no bet
//! outstanding, else fold) and `1 = bet` (bet 1, else call).
//!
//! History is carried through the recursion with zero allocation as
//! `(plays, actions)`: `plays` is the ply count and `actions` packs one bit per
//! ply (`bit k` = the action taken at ply `k`).

/// The six ordered deals `(p1_card, p2_card)` with `p1_card != p2_card`, each with
/// chance probability `1/6`.
pub const DEALS: [(u8, u8); 6] = [(0, 1), (0, 2), (1, 0), (1, 2), (2, 0), (2, 1)];

/// 12 infosets, 2 actions each.
pub const N_SLOTS: usize = 24;
const PASS: u8 = 0;
const BET: u8 = 1;

/// P1's payoff for a *terminal* history under a fixed deal, or `None` if the node
/// is still a decision node. This is the single source of truth for the payoff
/// table in design.md.
///
/// Terminal histories: `cc` (check-check), `bf` (bet-fold), `bc` (bet-call),
/// `cbf` (check-bet-fold), `cbc` (check-bet-call).
#[inline]
pub fn terminal_p1_payoff(p1_card: u8, p2_card: u8, plays: u8, actions: u8) -> Option<f64> {
    if plays < 2 {
        return None;
    }
    // +1 when P1 holds the higher card at showdown, else -1.
    let showdown = if p1_card > p2_card { 1.0 } else { -1.0 };
    let a0 = actions & 1;
    let a1 = (actions >> 1) & 1;
    match (plays, a0, a1) {
        (2, PASS, PASS) => Some(showdown), // cc: showdown for the ante (±1)
        (2, BET, PASS) => Some(1.0),       // bf: P2 folds, P1 wins the ante
        (2, BET, BET) => Some(2.0 * showdown), // bc: showdown for ante+bet (±2)
        (2, PASS, BET) => None,            // check-bet: P1 acts again
        (3, PASS, BET) => {
            let a2 = (actions >> 2) & 1;
            if a2 == PASS {
                Some(-1.0) // cbf: P1 folds, loses the ante
            } else {
                Some(2.0 * showdown) // cbc: showdown for ante+bet (±2)
            }
        }
        _ => unreachable!("non-terminal or unreachable history"),
    }
}

/// History class of a *decision* node (design.md): `0` = P1 root, `1` = P2 after a
/// check, `2` = P2 after a bet, `3` = P1 after check-bet.
#[inline]
fn history_class(plays: u8, actions: u8) -> usize {
    match plays {
        0 => 0,
        1 => {
            if actions & 1 == PASS {
                1
            } else {
                2
            }
        }
        // The only non-terminal 2-ply history is check-bet (`pb`).
        _ => 3,
    }
}

/// Which player acts at an infoset: history classes `0` and `3` are P1, `1` and
/// `2` are P2.
#[inline]
pub fn acting_player(infoset: usize) -> usize {
    match infoset % 4 {
        0 | 3 => 0,
        _ => 1,
    }
}

/// Vanilla CFR / CFR+ trainer over the whole Kuhn tree. Deterministic and
/// unseeded: an iteration is an exact enumeration, so two trainers of the same
/// variant run for the same count are bitwise identical.
#[derive(Clone)]
pub struct Trainer {
    regret_sum: [f64; N_SLOTS],
    strategy_sum: [f64; N_SLOTS],
    iteration: u64,
    use_plus: bool,
}

impl Trainer {
    pub fn new(use_plus: bool) -> Self {
        Self {
            regret_sum: [0.0; N_SLOTS],
            strategy_sum: [0.0; N_SLOTS],
            iteration: 0,
            use_plus,
        }
    }

    pub fn iterations(&self) -> u64 {
        self.iteration
    }

    /// Current regret-matching strategy at `infoset`: positive regrets normalized,
    /// uniform `(0.5, 0.5)` when no regret is positive. Also folds this node's
    /// reach-weighted strategy into `strategy_sum` (linear-averaged by iteration
    /// number under CFR+, per Tammelin 2014).
    fn regret_matching(&mut self, infoset: usize, reach: f64) -> [f64; 2] {
        let s = infoset * 2;
        let r0 = self.regret_sum[s].max(0.0);
        let r1 = self.regret_sum[s + 1].max(0.0);
        let sum = r0 + r1;
        let strategy = if sum > 0.0 {
            [r0 / sum, r1 / sum]
        } else {
            [0.5, 0.5]
        };
        let weight = if self.use_plus {
            reach * self.iteration as f64
        } else {
            reach
        };
        self.strategy_sum[s] += weight * strategy[0];
        self.strategy_sum[s + 1] += weight * strategy[1];
        strategy
    }

    /// One recursive CFR pass for a single deal. Returns the node's expected value
    /// from the perspective of the player about to act; the caller negates on
    /// descent because the child is the opponent's node.
    ///
    /// `p0` / `p1` are the two players' reach probabilities. Regret at an infoset
    /// is weighted by the *opponent's* reach (counterfactual); the average
    /// strategy is weighted by the acting player's *own* reach. The uniform chance
    /// factor `1/6` is a constant across all six deals, so it cancels in both
    /// regret matching and average-strategy normalization and is applied only when
    /// reporting the game value.
    fn cfr(&mut self, p1_card: u8, p2_card: u8, plays: u8, actions: u8, p0: f64, p1: f64) -> f64 {
        let player = (plays % 2) as usize;
        if let Some(payoff) = terminal_p1_payoff(p1_card, p2_card, plays, actions) {
            return if player == 0 { payoff } else { -payoff };
        }

        let card = if player == 0 { p1_card } else { p2_card };
        let infoset = card as usize * 4 + history_class(plays, actions);
        let own_reach = if player == 0 { p0 } else { p1 };
        let strategy = self.regret_matching(infoset, own_reach);

        let mut util = [0.0; 2];
        let mut node_util = 0.0;
        for a in 0..2u8 {
            let next_actions = actions | (a << plays);
            let child = if player == 0 {
                self.cfr(
                    p1_card,
                    p2_card,
                    plays + 1,
                    next_actions,
                    p0 * strategy[a as usize],
                    p1,
                )
            } else {
                self.cfr(
                    p1_card,
                    p2_card,
                    plays + 1,
                    next_actions,
                    p0,
                    p1 * strategy[a as usize],
                )
            };
            util[a as usize] = -child;
            node_util += strategy[a as usize] * util[a as usize];
        }

        let cf_reach = if player == 0 { p1 } else { p0 };
        for (a, &u) in util.iter().enumerate() {
            let slot = infoset * 2 + a;
            let regret = u - node_util;
            if self.use_plus {
                self.regret_sum[slot] = (self.regret_sum[slot] + cf_reach * regret).max(0.0);
            } else {
                self.regret_sum[slot] += cf_reach * regret;
            }
        }
        node_util
    }

    /// Run `n` full iterations (each an exact walk over all six deals).
    pub fn train(&mut self, n: u64) {
        for _ in 0..n {
            self.iteration += 1;
            for &(p1_card, p2_card) in &DEALS {
                self.cfr(p1_card, p2_card, 0, 0, 1.0, 1.0);
            }
        }
    }

    /// Normalized average strategy over all 24 slots; each infoset's pair sums to
    /// 1 (uniform if never visited). Slot `i*2 + 1` is the bet/call probability.
    pub fn average_strategy(&self) -> [f64; N_SLOTS] {
        let mut out = [0.0; N_SLOTS];
        for i in 0..12 {
            let (a, b) = (self.strategy_sum[i * 2], self.strategy_sum[i * 2 + 1]);
            let sum = a + b;
            if sum > 1e-12 {
                out[i * 2] = a / sum;
                out[i * 2 + 1] = b / sum;
            } else {
                out[i * 2] = 0.5;
                out[i * 2 + 1] = 0.5;
            }
        }
        out
    }

    /// Expected P1 payoff when *both* players play `strategy` (probabilities per
    /// slot). Averaged over the six deals — this is the game value when `strategy`
    /// is an equilibrium average.
    pub fn expected_value(strategy: &[f64; N_SLOTS]) -> f64 {
        let mut total = 0.0;
        for &(p1_card, p2_card) in &DEALS {
            total += expectation(p1_card, p2_card, 0, 0, strategy);
        }
        total / 6.0
    }

    /// Best-response value for `responder` (0 or 1) against `strategy`, returned as
    /// the responder's own expected payoff. Because a best response can always be
    /// taken pure and the responder controls only its ≤6 binary infosets, we
    /// enumerate all `2^6` pure responder policies exactly and take the max. This
    /// is provably the best-response value for a game this small; at larger scale
    /// it would be replaced by the recursive BR algorithm (see roadmap).
    pub fn best_response_value(&self, strategy: &[f64; N_SLOTS], responder: usize) -> f64 {
        let mut infosets = [0usize; 6];
        let mut k = 0;
        for i in 0..12 {
            if acting_player(i) == responder {
                infosets[k] = i;
                k += 1;
            }
        }
        let mut best = f64::NEG_INFINITY;
        for mask in 0u32..(1 << 6) {
            let mut pure = *strategy;
            for (bit, &i) in infosets.iter().enumerate() {
                let a = (mask >> bit) & 1;
                pure[i * 2] = if a == 0 { 1.0 } else { 0.0 };
                pure[i * 2 + 1] = if a == 1 { 1.0 } else { 0.0 };
            }
            let ev_p1 = Self::expected_value(&pure);
            // Responder maximizes its own payoff (P1: +ev, P2: -ev in a zero-sum game).
            let gain = if responder == 0 { ev_p1 } else { -ev_p1 };
            if gain > best {
                best = gain;
            }
        }
        best
    }

    /// Exploitability of the current average strategy: the mean of both players'
    /// best-response values. At a Nash equilibrium the two BR values are `v*` and
    /// `-v*`, so this tends to 0.
    pub fn exploitability(&self) -> f64 {
        let avg = self.average_strategy();
        (self.best_response_value(&avg, 0) + self.best_response_value(&avg, 1)) / 2.0
    }

    /// Game value for P1 under the current average strategy (tends to -1/18).
    pub fn game_value(&self) -> f64 {
        Self::expected_value(&self.average_strategy())
    }
}

/// Expected P1 payoff at a node when every player follows `strategy` — the pure
/// expectation with no maximization, used by both game value and best response.
fn expectation(p1_card: u8, p2_card: u8, plays: u8, actions: u8, strategy: &[f64; N_SLOTS]) -> f64 {
    if let Some(payoff) = terminal_p1_payoff(p1_card, p2_card, plays, actions) {
        return payoff;
    }
    let player = (plays % 2) as usize;
    let card = if player == 0 { p1_card } else { p2_card };
    let infoset = card as usize * 4 + history_class(plays, actions);
    let mut value = 0.0;
    for a in 0..2u8 {
        let prob = strategy[infoset * 2 + a as usize];
        if prob == 0.0 {
            continue;
        }
        let next_actions = actions | (a << plays);
        value += prob * expectation(p1_card, p2_card, plays + 1, next_actions, strategy);
    }
    value
}

#[cfg(test)]
mod tests {
    use super::*;

    // --- Task 1.2: exhaustive terminal payoff coverage (6 deals × 5 terminals) ---

    /// Encode a history string ("cc", "bf", "bc", "cbf", "cbc") as (plays, actions).
    fn history(name: &str) -> (u8, u8) {
        match name {
            "cc" => (2, 0b00),   // pass, pass
            "bf" => (2, 0b01),   // bet, pass
            "bc" => (2, 0b11),   // bet, bet
            "cbf" => (3, 0b010), // pass, bet, pass
            "cbc" => (3, 0b110), // pass, bet, bet
            _ => unreachable!(),
        }
    }

    #[test]
    fn terminal_payoffs_match_table() {
        let terminals = ["cc", "bf", "bc", "cbf", "cbc"];
        for &(p1, p2) in &DEALS {
            let high = p1 > p2;
            for name in terminals {
                let (plays, actions) = history(name);
                let got = terminal_p1_payoff(p1, p2, plays, actions).unwrap();
                let want = match name {
                    "cc" => {
                        if high {
                            1.0
                        } else {
                            -1.0
                        }
                    }
                    "bf" => 1.0,
                    "bc" => {
                        if high {
                            2.0
                        } else {
                            -2.0
                        }
                    }
                    "cbf" => -1.0,
                    "cbc" => {
                        if high {
                            2.0
                        } else {
                            -2.0
                        }
                    }
                    _ => unreachable!(),
                };
                assert_eq!(got, want, "deal ({p1},{p2}) history {name}");
            }
        }
    }

    #[test]
    fn decision_nodes_are_not_terminal() {
        // Root, after-check, after-bet, after-check-bet are all decision nodes.
        assert!(terminal_p1_payoff(2, 1, 0, 0).is_none());
        assert!(terminal_p1_payoff(2, 1, 1, 0b0).is_none());
        assert!(terminal_p1_payoff(2, 1, 1, 0b1).is_none());
        assert!(terminal_p1_payoff(2, 1, 2, 0b10).is_none());
    }

    // --- Task 1.3: infoset indexing + regret matching ---

    #[test]
    fn infoset_indexing_is_flat_scheme() {
        // infoset = card * 4 + history_class over the four decision-node shapes.
        let idx = |card: usize, plays, actions| card * 4 + history_class(plays, actions);
        assert_eq!(idx(0, 0, 0), 0); // J root
        assert_eq!(idx(2, 0, 0), 8); // K root
        assert_eq!(idx(1, 1, 0b0), 5); // Q facing check
        assert_eq!(idx(0, 1, 0b1), 2); // J facing bet
        assert_eq!(idx(2, 2, 0b01), 11); // K after check-bet
    }

    #[test]
    fn regret_matching_uniform_without_positive_regret() {
        let mut t = Trainer::new(false);
        // All regrets zero -> uniform.
        let s = t.regret_matching(0, 1.0);
        assert_eq!(s, [0.5, 0.5]);
    }

    #[test]
    fn regret_matching_normalizes_positive_regret() {
        let mut t = Trainer::new(false);
        t.regret_sum[0] = 3.0;
        t.regret_sum[1] = 1.0;
        let s = t.regret_matching(0, 1.0);
        assert!((s[0] - 0.75).abs() < 1e-12 && (s[1] - 0.25).abs() < 1e-12);
    }

    // --- Task 1.4: vanilla CFR produces valid strategies ---

    #[test]
    fn trained_strategies_are_valid_distributions() {
        let mut t = Trainer::new(false);
        t.train(1000);
        let avg = t.average_strategy();
        for i in 0..12 {
            let sum = avg[i * 2] + avg[i * 2 + 1];
            assert!((sum - 1.0).abs() < 1e-9, "infoset {i} sums to {sum}");
            assert!(avg[i * 2] >= 0.0 && avg[i * 2 + 1] >= 0.0);
        }
    }

    #[test]
    fn training_is_deterministic() {
        let mut a = Trainer::new(false);
        let mut b = Trainer::new(false);
        a.train(500);
        b.train(500);
        assert_eq!(a.regret_sum, b.regret_sum);
        assert_eq!(a.strategy_sum, b.strategy_sum);
    }

    // --- Task 1.5: exploitability of a non-equilibrium strategy is positive ---

    #[test]
    fn uniform_strategy_is_exploitable() {
        let t = Trainer::new(false);
        let uniform = [0.5; N_SLOTS];
        let expl = (t.best_response_value(&uniform, 0) + t.best_response_value(&uniform, 1)) / 2.0;
        assert!(
            expl.is_finite() && expl > 0.0,
            "uniform play must be exploitable, got {expl}"
        );
    }
}
