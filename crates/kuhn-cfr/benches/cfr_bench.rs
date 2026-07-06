//! Criterion benchmark backing the README throughput claim. Measures the cost of
//! one full CFR iteration (all six deals) for both variants; iterations/sec is the
//! reciprocal of the reported per-iteration time.

use criterion::{criterion_group, criterion_main, Criterion};
use kuhn_cfr::Trainer;
use std::hint::black_box;

fn bench_iteration(c: &mut Criterion) {
    let mut group = c.benchmark_group("cfr_iteration");

    group.bench_function("vanilla", |b| {
        let mut t = Trainer::new(false);
        b.iter(|| {
            t.train(black_box(1));
        });
    });

    group.bench_function("cfr_plus", |b| {
        let mut t = Trainer::new(true);
        b.iter(|| {
            t.train(black_box(1));
        });
    });

    group.finish();
}

criterion_group!(benches, bench_iteration);
criterion_main!(benches);
