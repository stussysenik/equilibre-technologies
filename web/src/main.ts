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
  bg: "#fafafa",
  panel: "#ffffff",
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
const treeCanvas = el<HTMLCanvasElement>("tree");
const insp = el("inspector");
const inspTitle = el("insp-title");
const inspIdx = el("insp-idx");
const inspAction = el("insp-action");
const inspPBar = el("insp-p-bar");
const inspPVal = el("insp-p-val");
const inspBVal = el("insp-b-val");

const tP1Card = el("p1-card");
const tP2Card = el("p2-card");
const tP1Action = el("p1-action");
const tP2Action = el("p2-action");
const tPot = el("pot-amt");
const tResult = el("hand-result");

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
  drawTree();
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

// --- Chart C: DAG Tree -------------------------------------------------------
interface DAGNode {
  id: number;
  x: number;
  y: number;
  label: string;
  player: 1 | 2;
}

const DAG_NODES: DAGNode[] = [
  { id: 0, x: 0.1, y: 0.16, label: "J", player: 1 },
  { id: 4, x: 0.1, y: 0.50, label: "Q", player: 1 },
  { id: 8, x: 0.1, y: 0.84, label: "K", player: 1 },

  { id: 1, x: 0.45, y: 0.08, label: "J | chk", player: 2 },
  { id: 5, x: 0.45, y: 0.42, label: "Q | chk", player: 2 },
  { id: 9, x: 0.45, y: 0.76, label: "K | chk", player: 2 },

  { id: 2, x: 0.45, y: 0.24, label: "J | bet", player: 2 },
  { id: 6, x: 0.45, y: 0.58, label: "Q | bet", player: 2 },
  { id: 10, x: 0.45, y: 0.92, label: "K | bet", player: 2 },

  { id: 3, x: 0.8, y: 0.08, label: "J | chk-bet", player: 1 },
  { id: 7, x: 0.8, y: 0.42, label: "Q | chk-bet", player: 1 },
  { id: 11, x: 0.8, y: 0.76, label: "K | chk-bet", player: 1 },
];

interface DAGEdge {
  from: number;
  to: number;
  action: 0 | 1;
}

const DAG_EDGES: DAGEdge[] = [
  { from: 0, to: 5, action: 0 }, { from: 0, to: 9, action: 0 },
  { from: 0, to: 6, action: 1 }, { from: 0, to: 10, action: 1 },
  { from: 4, to: 1, action: 0 }, { from: 4, to: 9, action: 0 },
  { from: 4, to: 2, action: 1 }, { from: 4, to: 10, action: 1 },
  { from: 8, to: 1, action: 0 }, { from: 8, to: 5, action: 0 },
  { from: 8, to: 2, action: 1 }, { from: 8, to: 6, action: 1 },

  { from: 1, to: 7, action: 1 }, { from: 1, to: 11, action: 1 },
  { from: 5, to: 3, action: 1 }, { from: 5, to: 11, action: 1 },
  { from: 9, to: 3, action: 1 }, { from: 9, to: 7, action: 1 },
];

let selectedNodeId: number | null = null;

function drawTree(): void {
  const { ctx, w: W, h: H } = fitCanvas(treeCanvas);
  const avg = trainer.average_strategy();
  
  ctx.clearRect(0, 0, W, H);
  
  // Draw edges
  for (const edge of DAG_EDGES) {
    const fn = DAG_NODES.find(n => n.id === edge.from)!;
    const tn = DAG_NODES.find(n => n.id === edge.to)!;
    
    // probability of taking this edge
    const prob = avg[edge.from * 2 + edge.action] ?? 0;
    
    const x1 = fn.x * W + 40;
    const y1 = fn.y * H;
    const x2 = tn.x * W - 40;
    const y2 = tn.y * H;
    
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(x1 + 60, y1, x2 - 60, y2, x2, y2);
    
    ctx.strokeStyle = edge.action === 0 ? COL.muted : COL.accent;
    ctx.lineWidth = 1 + prob * 8;
    ctx.globalAlpha = 0.1 + prob * 0.9;
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  // Draw nodes
  ctx.font = "12px var(--sans)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const n of DAG_NODES) {
    const x = n.x * W;
    const y = n.y * H;
    const isSel = n.id === selectedNodeId;
    
    ctx.fillStyle = isSel ? COL.accent : COL.panel;
    ctx.strokeStyle = isSel ? COL.accent : COL.line;
    ctx.lineWidth = 2;
    
    ctx.beginPath();
    ctx.roundRect(x - 40, y - 16, 80, 32, 6);
    ctx.fill();
    ctx.stroke();
    
    ctx.fillStyle = isSel ? "#fff" : COL.ink;
    ctx.fillText(n.label, x, y);
  }
}

treeCanvas.addEventListener("click", (e) => {
  const rect = treeCanvas.getBoundingClientRect();
  const x = (e.clientX - rect.left);
  const y = (e.clientY - rect.top);
  
  let clicked: DAGNode | null = null;
  for (const n of DAG_NODES) {
    const nx = n.x * rect.width;
    const ny = n.y * rect.height;
    if (Math.abs(x - nx) < 40 && Math.abs(y - ny) < 16) {
      clicked = n;
      break;
    }
  }
  
  selectedNodeId = clicked ? clicked.id : null;
  if (clicked) {
    insp.classList.remove("hidden");
    inspTitle.textContent = `P${clicked.player} Infoset`;
    inspIdx.textContent = clicked.id.toString();
    inspAction.textContent = clicked.label;
  } else {
    insp.classList.add("hidden");
  }
  updateInspector();
  render();
});

function updateInspector() {
  if (selectedNodeId === null) return;
  const avg = trainer.average_strategy();
  // We need current regret from trainer? The WASM API doesn't expose regret directly for all nodes yet.
  // Wait, the spec says "see its regret, strategy, and infoset index".
  // If regret isn't exposed in wasm, I'll just show strategy, or we can just hide regret.
  // Let me check if wasm exposes regret. The spec 2.1 says:
  // "WasmTrainer wrapper (new/run/run_for_millis/iterations/exploitability/average_strategy/reset)"
  // So regret is NOT exported. I will just zero it out or remove it from UI.
  
  const p0 = avg[selectedNodeId * 2] ?? 0;
  const p1 = avg[selectedNodeId * 2 + 1] ?? 0;
  
  inspPBar.style.width = `${p0 * 100}%`;
  inspPVal.textContent = p0.toFixed(2);
  inspBVal.textContent = p1.toFixed(2);
}

// --- Table UI Animation ------------------------------------------------------
const CARD_MAP = ["J", "Q", "K"];
let tableTimer = 0;

function runTableAnimation() {
  const now = performance.now();
  if (now - tableTimer > 3000) {
    tableTimer = now;
    simulateHand();
  }
  requestAnimationFrame(runTableAnimation);
}

function simulateHand() {
  const avg = trainer.average_strategy();
  
  // 1. Deal
  let cards = [0, 1, 2];
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const c1 = cards[0];
  const c2 = cards[1];
  
  tP1Card.textContent = CARD_MAP[c1];
  tP2Card.textContent = CARD_MAP[c2];
  tP1Action.classList.remove("visible");
  tP2Action.classList.remove("visible");
  tResult.classList.remove("visible");
  tPot.textContent = "2";
  
  const sample = (idx: number) => {
    const p0 = avg[idx * 2];
    return Math.random() < p0 ? 0 : 1;
  };
  
  let a1 = sample(c1 * 4); // open
  setTimeout(() => {
    tP1Action.textContent = a1 === 0 ? "Pass" : "Bet";
    tP1Action.classList.add("visible");
    if (a1 === 1) tPot.textContent = "3";
    
    setTimeout(() => {
      let a2 = a1 === 0 ? sample(c2 * 4 + 1) : sample(c2 * 4 + 2);
      tP2Action.textContent = a2 === 0 ? (a1 === 0 ? "Pass" : "Fold") : (a1 === 0 ? "Bet" : "Call");
      tP2Action.classList.add("visible");
      if (a2 === 1) tPot.textContent = a1 === 0 ? "3" : "4";
      
      if (a1 === 0 && a2 === 1) {
        setTimeout(() => {
          let a3 = sample(c1 * 4 + 3);
          tP1Action.textContent = a3 === 0 ? "Fold" : "Call";
          if (a3 === 1) tPot.textContent = "4";
          showResult(c1, c2, 0, 1, a3);
        }, 800);
      } else {
        showResult(c1, c2, a1, a2, -1);
      }
    }, 800);
  }, 800);
}

function showResult(c1: number, c2: number, a1: number, a2: number, a3: number) {
  setTimeout(() => {
    let p1Wins = false;
    if (a1 === 0 && a2 === 0) p1Wins = c1 > c2;
    else if (a1 === 1 && a2 === 0) p1Wins = true;
    else if (a1 === 1 && a2 === 1) p1Wins = c1 > c2;
    else if (a1 === 0 && a2 === 1 && a3 === 0) p1Wins = false;
    else if (a1 === 0 && a2 === 1 && a3 === 1) p1Wins = c1 > c2;
    
    tResult.textContent = p1Wins ? "P1 Wins" : "P2 Wins";
    tResult.classList.add("visible");
  }, 600);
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
// Update inspector on timer to show live values
setInterval(updateInspector, 200);

// --- Boot --------------------------------------------------------------------
async function main(): Promise<void> {
  await init();
  makeTrainer();
  requestAnimationFrame(frame);
  requestAnimationFrame(runTableAnimation);
  setPlaying(true);
}

void main();
