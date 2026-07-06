import { defineConfig } from "vite";

// Static site. The wasm-pack `web` target loads its `.wasm` via
// `new URL(..., import.meta.url)`, which Vite fingerprints and serves as an
// asset — no wasm plugin required.
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
  },
});
