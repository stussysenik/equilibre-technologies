import init, { WasmTrainer } from "./pkg/kuhn_cfr_wasm.js";

const REPO_URL = "https://github.com/stussysenik/deep-zero";

// --- Analytical Nash targets (design.md), one row per infoset 0..11 ---------
// `fixed` rows hold the same value across the whole Nash family; `range` rows
// are the α-family (α ∈ [0, 1/3]) and are drawn as brackets.
type Target =
  | { kind: "fixed"; value: number }
  | { kind: "range"; lo: number; hi: number };

interface Row {
  infoset: number;
  label: string;
  target: Target;
}

const THIRD = 1 / 3;
const ROWS: Row[] = [
  { infoset: 0, label: "J · open", target: { kind: "range", lo: 0, hi: THIRD } },
  { infoset: 1, label: "J · vs check", target: { kind: "fixed", value: THIRD } },
  { infoset: 2, label: "J · vs bet", target: { kind: "fixed", value: 0 } },
  { infoset: 3, label: "J · vs check-bet", target: { kind: "fixed", value: 0 } },
  { infoset: 4, label: "Q · open", target: { kind: "fixed", value: 0 } },
  { infoset: 5, label: "Q · vs check", target: { kind: "fixed", value: 0 } },
  { infoset: 6, label: "Q · vs bet", target: { kind: "fixed", value: THIRD } },
  { infoset: 7, label: "Q · vs check-bet", target: { kind: "range", lo: THIRD, hi: 2 / 3 } },
  { infoset: 8, label: "K · open", target: { kind: "range", lo: 0, hi: 1 } },
  { infoset: 9, label: "K · vs check", target: { kind: "fixed", value: 1 } },
  { infoset: 10, label: "K · vs bet", target: { kind: "fixed", value: 1 } },
  { infoset: 11, label: "K · vs check-bet", target: { kind: "fixed", value: 1 } },
];

const COL = {
  ink: "#18181b",
  muted: "#71717a",
  line: "#e4e4e7",
  grid: "#f4f4f5",
  accent: "#2563eb",
  warn: "#d97706",
  p1: "#2563eb",
  p2: "#0ea5e9",
};

const THRESHOLD = 1e-3;

// --- DOM handles -------------------------------------------------------------
function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}

const playBtn = el<HTMLButtonElement>("play");
const resetBtn = el<HTMLButtonElement>("reset");
const segCfr = el<HTMLButtonElement>("v-cfr");
const segCfrp = el<HTMLButtonElement>("v-cfrp");
const rIter = el("r-iter");
const rIps = el("r-ips");
const rExpl = el("r-expl");
const rValue = el("r-value");
const chartCanvas = el<HTMLCanvasElement>("chart");
const barsCanvas = el<HTMLCanvasElement>("bars");
el<HTMLAnchorElement>("repo-link").href = REPO_URL;

// --- HiDPI canvas ------------------------------------------------------------
// CSS sizes the canvas (width:100% + aspect-ratio); we match the backing store to
// the measured CSS box × dpr and draw in CSS pixel coordinates.
interface Surface {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

function fitCanvas(canvas: HTMLCanvasElement): Surface {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width;
  const h = rect.height;
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// --- State -------------------------------------------------------------------
let trainer: WasmTrainer;
let usePlus = false;
let running = false;
// Log-uniform decimated sample buffer of (iteration, exploitability).
const samples: Array<[number, number]> = [];
let lastSampledIter = 0;
let ipsWindowIters = 0;
let ipsWindowStart = 0;
let ipsDisplay = 0;

function makeTrainer(): void {
  trainer = new WasmTrainer(usePlus);
  samples.length = 0;
  lastSampledIter = 0;
  ipsWindowIters = 0;
  ipsWindowStart = performance.now();
  ipsDisplay = 0;
  refreshReadouts(0, 0);
  render();
}

function refreshReadouts(expl: number, value: number): void {
  rIter.textContent = trainer.iterations().toLocaleString();
  rIps.textContent = ipsDisplay > 0 ? Math.round(ipsDisplay).toLocaleString() : "0";
  rExpl.textContent = expl > 0 ? expl.toExponential(2) : "—";
  rValue.textContent = trainer.iterations() > 0 ? value.toFixed(4) : "—";
}

// --- Training loop -----------------------------------------------------------
function frame(): void {
  if (running) {
    const did = trainer.run_for_millis(6);
    ipsWindowIters += did;
    const now = performance.now();
    const dt = now - ipsWindowStart;
    if (dt >= 250) {
      ipsDisplay = (ipsWindowIters / dt) * 1000;
      ipsWindowIters = 0;
      ipsWindowStart = now;
    }

    const iter = trainer.iterations();
    const expl = trainer.exploitability();
    if (iter >= Math.max(1, Math.floor(lastSampledIter * 1.02)) && expl > 0) {
      samples.push([iter, expl]);
      lastSampledIter = iter;
    }
    refreshReadouts(expl, trainer.game_value());
    render();
  }
  requestAnimationFrame(frame);
}

function render(): void {
  drawChart();
  drawBars();
}

// --- Chart A: log-log exploitability ----------------------------------------
function drawChart(): void {
  const { ctx, w: W, h: H } = fitCanvas(chartCanvas);
  const pad = { l: 52, r: 16, t: 14, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  // Fixed decades: x 10^0..10^8 iterations, y 10^-5..10^0 exploitability.
  const xMin = 0,
    xMax = 8;
  const yMin = -5,
    yMax = 0;
  const xToPx = (logIter: number) => pad.l + ((logIter - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (logExpl: number) => pad.t + ((yMax - logExpl) / (yMax - yMin)) * plotH;

  ctx.clearRect(0, 0, W, H);
  ctx.font = "11px ui-monospace, monospace";
  ctx.textBaseline = "middle";

  // Grid + axis labels.
  ctx.strokeStyle = COL.grid;
  ctx.fillStyle = COL.muted;
  ctx.lineWidth = 1;
  for (let x = xMin; x <= xMax; x++) {
    const px = xToPx(x);
    ctx.beginPath();
    ctx.moveTo(px, pad.t);
    ctx.lineTo(px, pad.t + plotH);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillText(`10${sup(x)}`, px, pad.t + plotH + 16);
  }
  for (let y = yMin; y <= yMax; y++) {
    const py = yToPx(y);
    ctx.beginPath();
    ctx.moveTo(pad.l, py);
    ctx.lineTo(pad.l + plotW, py);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(`10${sup(y)}`, pad.l - 8, py);
  }
  ctx.textAlign = "center";
  ctx.fillText("iterations", pad.l + plotW / 2, H - 6);

  // 1e-3 threshold line.
  const ty = yToPx(Math.log10(THRESHOLD));
  ctx.strokeStyle = COL.warn;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(pad.l, ty);
  ctx.lineTo(pad.l + plotW, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = COL.warn;
  ctx.textAlign = "left";
  ctx.fillText("1e−3 (near-Nash)", pad.l + 6, ty - 9);

  // Curve.
  if (samples.length > 1) {
    ctx.strokeStyle = COL.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let started = false;
    for (const [iter, expl] of samples) {
      const px = xToPx(Math.min(xMax, Math.log10(Math.max(1, iter))));
      const py = yToPx(Math.max(yMin, Math.min(yMax, Math.log10(expl))));
      if (started) ctx.lineTo(px, py);
      else {
        ctx.moveTo(px, py);
        started = true;
      }
    }
    ctx.stroke();
  }
}

// --- Chart B: strategy bars vs Nash -----------------------------------------
function drawBars(): void {
  const { ctx, w: W, h: H } = fitCanvas(barsCanvas);
  const avg = trainer.average_strategy();
  const labelW = 128;
  const pad = { l: labelW, r: 40, t: 10, b: 10 };
  const plotW = W - pad.l - pad.r;
  const rowH = (H - pad.t - pad.b) / ROWS.length;
  const barH = rowH * 0.5;

  ctx.clearRect(0, 0, W, H);
  ctx.font = "11px ui-monospace, monospace";
  ctx.textBaseline = "middle";
  const xToPx = (p: number) => pad.l + p * plotW;

  ROWS.forEach((row, idx) => {
    const cy = pad.t + rowH * idx + rowH / 2;
    const isP1 = row.infoset % 4 === 0 || row.infoset % 4 === 3;

    // Track.
    ctx.fillStyle = COL.grid;
    ctx.fillRect(pad.l, cy - barH / 2, plotW, barH);

    // Learned probability (bet/call = slot i*2+1).
    const p = avg[row.infoset * 2 + 1] ?? 0;
    ctx.fillStyle = isP1 ? COL.p1 : COL.p2;
    ctx.fillRect(pad.l, cy - barH / 2, p * plotW, barH);

    // Nash overlay.
    ctx.strokeStyle = COL.ink;
    ctx.fillStyle = COL.ink;
    if (row.target.kind === "fixed") {
      const mx = xToPx(row.target.value);
      ctx.beginPath();
      ctx.moveTo(mx, cy - barH / 2 - 3);
      ctx.lineTo(mx, cy + barH / 2 + 3);
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      const lo = xToPx(row.target.lo);
      const hi = xToPx(row.target.hi);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lo, cy - barH / 2 - 3);
      ctx.lineTo(lo, cy + barH / 2 + 3);
      ctx.moveTo(hi, cy - barH / 2 - 3);
      ctx.lineTo(hi, cy + barH / 2 + 3);
      ctx.moveTo(lo, cy);
      ctx.lineTo(hi, cy);
      ctx.stroke();
    }

    // Labels.
    ctx.fillStyle = COL.muted;
    ctx.textAlign = "right";
    ctx.fillText(row.label, labelW - 12, cy);
    ctx.fillStyle = COL.ink;
    ctx.textAlign = "left";
    ctx.fillText(p.toFixed(2), pad.l + plotW + 8, cy);
  });
}

function sup(n: number): string {
  const map: Record<string, string> = {
    "-": "⁻",
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
  };
  return String(n)
    .split("")
    .map((c) => map[c] ?? c)
    .join("");
}

// --- Controls ----------------------------------------------------------------
function setPlaying(next: boolean): void {
  running = next;
  playBtn.textContent = running ? "Pause" : "Play";
  playBtn.classList.toggle("primary", !running);
  if (running) ipsWindowStart = performance.now();
}

function setVariant(plus: boolean): void {
  usePlus = plus;
  segCfr.classList.toggle("active", !plus);
  segCfrp.classList.toggle("active", plus);
  segCfr.setAttribute("aria-pressed", String(!plus));
  segCfrp.setAttribute("aria-pressed", String(plus));
  makeTrainer();
}

playBtn.addEventListener("click", () => setPlaying(!running));
resetBtn.addEventListener("click", () => {
  makeTrainer();
});
segCfr.addEventListener("click", () => setVariant(false));
segCfrp.addEventListener("click", () => setVariant(true));
window.addEventListener("resize", render);

// --- Boot --------------------------------------------------------------------
async function main(): Promise<void> {
  await init();
  makeTrainer();
  requestAnimationFrame(frame);
  setPlaying(true);
}

void main();
