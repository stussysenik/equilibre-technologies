import init, { WasmTrainer } from "./pkg/kuhn_cfr_wasm.js";
import katex from "katex";
import "katex/dist/katex.min.css";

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
const tP1Thought = el("p1-thought");
const tP2Thought = el("p2-thought");
const tPot = el("pot-amt");
const tResult = el("hand-result");
const seatP1 = el("p1-ui");
const seatP2 = el("p2-ui");

el<HTMLAnchorElement>("repo-link").href = REPO_URL;
katex.render("-\\tfrac{1}{18} \\approx -0.0556", el("gv-math"), {
  throwOnError: false,
  displayMode: false,
});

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

  // Axis labels (no grid per Tufte).
  ctx.fillStyle = COL.muted;
  for (let x = xMin; x <= xMax; x++) {
    const px = xToPx(x);
    ctx.textAlign = "center";
    ctx.fillText(`10${sup(x)}`, px, pad.t + plotH + 16);
  }
  for (let y = yMin; y <= yMax; y++) {
    const py = yToPx(y);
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
    const isActive = row.infoset === activeInfoset;

    // Active-infoset band: ties this row to the lit DAG node and table card.
    if (isActive) {
      ctx.fillStyle = COL.accent;
      ctx.globalAlpha = 0.1;
      ctx.fillRect(4, cy - rowH / 2, W - 8, rowH);
      ctx.globalAlpha = 1;
    }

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
    ctx.fillStyle = isActive ? COL.accent : COL.muted;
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
// Infoset currently "in play" at the table — the same index highlights its DAG
// node and its strategy-bar row, so one decision is legible across all panels.
let activeInfoset: number | null = null;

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
    const isActive = n.id === activeInfoset;

    if (isActive && !isSel) {
      ctx.fillStyle = COL.accent;
      ctx.strokeStyle = COL.accent;
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.roundRect(x - 44, y - 20, 88, 40, 8);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = isSel ? COL.accent : COL.panel;
    ctx.strokeStyle = isSel || isActive ? COL.accent : COL.line;
    ctx.lineWidth = isActive ? 2.5 : 2;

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

// --- Table UI: one legible sample hand, connected to the other panels --------
const CARD_MAP = ["J", "Q", "K"];
let cardUid = 0;

// A suitless, rank-only card — honest to Kuhn's three-card deck. `rank === null`
// draws a hatched face-down back (the pre-deal placeholder).
function cardSVG(rank: string | null, active = false): string {
  const stroke = active ? COL.accent : COL.line;
  const sw = active ? 3 : 1.5;
  if (rank === null) {
    const pid = `cardback-${++cardUid}`;
    return `<svg viewBox="0 0 130 180" role="img" aria-label="face-down card">
      <defs><pattern id="${pid}" width="12" height="12" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="12" stroke="${COL.accent}" stroke-width="5" opacity="0.16"/></pattern></defs>
      <rect x="4" y="4" width="122" height="172" rx="12" fill="${COL.panel}" stroke="${stroke}" stroke-width="${sw}"/>
      <rect x="14" y="14" width="102" height="152" rx="7" fill="url(#${pid})" stroke="${COL.line}" stroke-width="1"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 130 180" role="img" aria-label="card ${rank}">
    <rect x="4" y="4" width="122" height="172" rx="12" fill="${COL.panel}" stroke="${stroke}" stroke-width="${sw}"/>
    <text x="18" y="34" style="font:600 26px var(--sans)" fill="${COL.ink}">${rank}</text>
    <text x="112" y="146" style="font:600 26px var(--sans)" fill="${COL.ink}" text-anchor="end" transform="rotate(180 112 138)">${rank}</text>
    <text x="65" y="112" style="font:500 78px var(--sans)" fill="${COL.ink}" text-anchor="middle">${rank}</text>
  </svg>`;
}

function renderCard(slot: HTMLElement, rank: string | null, active = false): void {
  slot.innerHTML = cardSVG(rank, active);
}

// Dim the player who is not on turn; `0` un-dims both (deal / showdown).
function setActor(player: 0 | 1 | 2): void {
  seatP1.classList.toggle("dim", player === 2);
  seatP2.classList.toggle("dim", player === 1);
}

renderCard(tP1Card, null);
renderCard(tP2Card, null);

let handState = 0;
let handContext = { c1: 0, c2: 0, a1: -1, a2: -1, a3: -1 };
const btnNextStep = el<HTMLButtonElement>("btn-next-step");

function advanceHand(): void {
  const avg = trainer.average_strategy();

  if (handState === 0) {
    // Deal: shuffle and reveal both cards (this is a teaching view, not a match).
    const cards = [0, 1, 2];
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    handContext = { c1: cards[0], c2: cards[1], a1: -1, a2: -1, a3: -1 };

    renderCard(tP1Card, CARD_MAP[handContext.c1]);
    renderCard(tP2Card, CARD_MAP[handContext.c2]);
    tP1Action.classList.remove("visible");
    tP2Action.classList.remove("visible");
    tP1Thought.classList.remove("visible");
    tP2Thought.classList.remove("visible");
    tResult.classList.remove("visible");
    tPot.textContent = "2";
    activeInfoset = null;
    setActor(0);

    handState = 1;
    btnNextStep.textContent = "P1 acts →";
  } else if (handState === 1) {
    const idx1 = handContext.c1 * 4; // "open" infoset for this card
    activeInfoset = idx1;
    setActor(1);
    renderCard(tP1Card, CARD_MAP[handContext.c1], true);
    renderCard(tP2Card, CARD_MAP[handContext.c2], false);
    const pr = { p0: avg[idx1 * 2] ?? 0, p1: avg[idx1 * 2 + 1] ?? 0 };
    handContext.a1 = Math.random() < pr.p0 ? 0 : 1;

    tP1Action.textContent = handContext.a1 === 0 ? "check" : "bet";
    tP1Action.classList.add("visible");
    tP1Thought.textContent = `${Math.round(pr.p0 * 100)}% check · ${Math.round(pr.p1 * 100)}% bet`;
    tP1Thought.classList.add("visible");
    if (handContext.a1 === 1) tPot.textContent = "3";

    handState = 2;
    btnNextStep.textContent = "P2 acts →";
  } else if (handState === 2) {
    const { a1, c2 } = handContext;
    const idx2 = a1 === 0 ? c2 * 4 + 1 : c2 * 4 + 2; // "vs check" or "vs bet"
    activeInfoset = idx2;
    setActor(2);
    renderCard(tP1Card, CARD_MAP[handContext.c1], false);
    renderCard(tP2Card, CARD_MAP[c2], true);
    const pr = { p0: avg[idx2 * 2] ?? 0, p1: avg[idx2 * 2 + 1] ?? 0 };
    handContext.a2 = Math.random() < pr.p0 ? 0 : 1;

    const passLbl = a1 === 0 ? "check" : "fold";
    const betLbl = a1 === 0 ? "bet" : "call";
    tP2Action.textContent = handContext.a2 === 0 ? passLbl : betLbl;
    tP2Action.classList.add("visible");
    tP2Thought.textContent = `${Math.round(pr.p0 * 100)}% ${passLbl} · ${Math.round(pr.p1 * 100)}% ${betLbl}`;
    tP2Thought.classList.add("visible");
    if (handContext.a2 === 1) tPot.textContent = a1 === 0 ? "3" : "4";

    if (a1 === 0 && handContext.a2 === 1) {
      handState = 3;
      btnNextStep.textContent = "P1 responds →";
    } else {
      handState = 4;
      btnNextStep.textContent = "Show result →";
    }
  } else if (handState === 3) {
    const idx3 = handContext.c1 * 4 + 3; // "check-then-bet" infoset
    activeInfoset = idx3;
    setActor(1);
    renderCard(tP1Card, CARD_MAP[handContext.c1], true);
    renderCard(tP2Card, CARD_MAP[handContext.c2], false);
    const pr = { p0: avg[idx3 * 2] ?? 0, p1: avg[idx3 * 2 + 1] ?? 0 };
    handContext.a3 = Math.random() < pr.p0 ? 0 : 1;

    tP1Action.textContent = handContext.a3 === 0 ? "fold" : "call";
    tP1Action.classList.add("visible");
    tP1Thought.textContent = `${Math.round(pr.p0 * 100)}% fold · ${Math.round(pr.p1 * 100)}% call`;
    tP1Thought.classList.add("visible");
    if (handContext.a3 === 1) tPot.textContent = "4";

    handState = 4;
    btnNextStep.textContent = "Show result →";
  } else {
    const { c1, c2, a1, a2, a3 } = handContext;
    let p1Wins = false;
    if (a1 === 0 && a2 === 0) p1Wins = c1 > c2;
    else if (a1 === 1 && a2 === 0) p1Wins = true;
    else if (a1 === 1 && a2 === 1) p1Wins = c1 > c2;
    else if (a1 === 0 && a2 === 1 && a3 === 0) p1Wins = false;
    else if (a1 === 0 && a2 === 1 && a3 === 1) p1Wins = c1 > c2;

    activeInfoset = null;
    setActor(0);
    renderCard(tP1Card, CARD_MAP[c1], false);
    renderCard(tP2Card, CARD_MAP[c2], false);
    const folded = (a1 === 1 && a2 === 0) || (a1 === 0 && a2 === 1 && a3 === 0);
    tResult.textContent = folded
      ? `${p1Wins ? "P2" : "P1"} folds — ${p1Wins ? "P1" : "P2"} wins`
      : `Showdown — ${p1Wins ? "P1" : "P2"} wins`;
    tResult.classList.add("visible");

    handState = 0;
    btnNextStep.textContent = "New hand →";
  }
  render();
}

btnNextStep.addEventListener("click", advanceHand);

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
  setPlaying(true);
}

void main();
