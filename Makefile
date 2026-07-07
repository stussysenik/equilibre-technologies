# Deep-Zero — one command per thing you actually do.
# `make` or `make help` lists targets.

# Quarto isn't on PATH by default (installed user-locally, no sudo); fall back to it.
QUARTO        ?= $(shell command -v quarto || echo $(HOME)/.local/quarto/bin/quarto)
# Quarto's Python engine needs the interpreter that has Jupyter (pyenv here).
QUARTO_PYTHON ?= $(shell pyenv which python3 2>/dev/null || command -v python3)
export QUARTO_PYTHON

DECK := notebook/deck/cfr-lab.qmd

.DEFAULT_GOAL := help

## dev: run the web lab — the one service you run daily (Vite, http://localhost:5173)
dev:
	cd web && npm run dev

## deck: render the CFR slide-deck to static HTML and open it
deck:
	$(QUARTO) render $(DECK)
	open notebook/deck/cfr-lab.html

## deck-watch: live-preview the deck while authoring (temporary server)
deck-watch:
	$(QUARTO) preview $(DECK)

## engine: run the CFR engine — refreshes the frozen convergence fixture
engine:
	cargo run -p kuhn-cfr

## wasm: rebuild the WASM the web lab loads (only after engine changes)
wasm:
	wasm-pack build crates/kuhn-cfr-wasm --target web --release --out-dir ../../web/src/pkg

## test: engine correctness gates
test:
	cargo test -p kuhn-cfr

## check: web typecheck + lint
check:
	cd web && npm run check

## install: one-time setup (Rust deps + web deps)
install:
	cargo build
	cd web && npm install

## help: list targets
help:
	@grep -E '^## ' $(MAKEFILE_LIST) | sed 's/## /  /'

.PHONY: dev deck deck-watch engine wasm test check install help
