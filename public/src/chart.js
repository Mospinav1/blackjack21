// Bankroll-curve chart as inline SVG (no dependencies, CSP-safe: presentation attributes and CSS classes only,
// never style="" attributes, which the production CSP blocks).

const NS = 'http://www.w3.org/2000/svg';

/** Line styles per overlay slot, so runs are told apart by dash pattern as well as colour. */
export const SERIES = [
  { cls: 's0', dash: '' },
  { cls: 's1', dash: '8 4' },
  { cls: 's2', dash: '2 3' },
  { cls: 's3', dash: '10 3 2 3' },
  { cls: 's4', dash: '14 5' },
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function niceStep(range, target) {
  const raw = range / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}

export function fmtUnits(v) {
  const a = Math.abs(v);
  const s = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e4 ? (a / 1e3).toFixed(0) + 'k' : a >= 1e3 ? (a / 1e3).toFixed(1) + 'k' : String(Math.round(a * 10) / 10);
  return (v < 0 ? '−' : '') + s;
}
const fmtHands = (v) => (v >= 1e6 ? (v / 1e6).toFixed(v % 1e6 ? 1 : 0) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(v % 1e3 ? 1 : 0) + 'k' : String(v));

/**
 * Points [hands, profit] for a simulator result. Supports `curve` as plain numbers sampled every
 * max(1, floor(hands / 200)) hands (v0.2 engine; first point is hand 0) or as [hand, profit] pairs.
 */
export function curvePoints(res) {
  const c = res.curve || [];
  if (c.length && Array.isArray(c[0])) return c.map(([x, y]) => [x, y]);
  const every = res.curveEvery ?? Math.max(1, Math.floor(res.hands / 200));
  const pts = c.map((y, i) => [i * every, y]);
  const lastX = pts.length ? pts[pts.length - 1][0] : 0;
  if (lastX < res.hands && Number.isFinite(res.net)) pts.push([res.hands, res.net]); // make sure the final result is shown
  return pts;
}

/**
 * Render runs into `host` (replaces its content).
 * @param runs [{ label, points: [[hands, units]...], slot }]
 */
export function renderChart(host, runs, { width = host.clientWidth || 640 } = {}) {
  host.textContent = '';
  if (!runs.length) return;
  const W = Math.max(280, Math.round(width));
  const H = Math.round(Math.max(260, Math.min(360, W * 0.5)));
  const m = { l: W < 420 ? 56 : 70, r: 14, t: 14, b: 42 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;

  let xMax = 1, yMin = 0, yMax = 0;
  for (const r of runs) for (const [x, y] of r.points) { if (x > xMax) xMax = x; if (y < yMin) yMin = y; if (y > yMax) yMax = y; }
  if (yMin === yMax) { yMin -= 1; yMax += 1; }
  const yStep = niceStep(yMax - yMin, ph < 200 ? 4 : 6);
  yMin = Math.floor(yMin / yStep) * yStep;
  yMax = Math.ceil(yMax / yStep) * yStep;
  const X = (v) => m.l + (v / xMax) * pw;
  const Y = (v) => m.t + ((yMax - v) / (yMax - yMin)) * ph;

  const parts = [];
  // Shade the loss region so losses read as clearly as gains (and label both in text, not colour only).
  const y0 = Y(0);
  if (yMax > 0) parts.push(`<rect class="chart-gain" x="${m.l}" y="${m.t}" width="${pw}" height="${y0 - m.t}"/>`);
  if (yMin < 0) parts.push(`<rect class="chart-loss" x="${m.l}" y="${y0}" width="${pw}" height="${m.t + ph - y0}"/>`);
  // Y grid + ticks
  for (let v = yMin; v <= yMax + yStep / 2; v += yStep) {
    const y = Y(v).toFixed(1);
    if (Math.abs(v) > yStep / 1e6) parts.push(`<line class="chart-grid" x1="${m.l}" x2="${m.l + pw}" y1="${y}" y2="${y}"/>`);
    parts.push(`<text class="chart-tick" x="${m.l - 6}" y="${y}" text-anchor="end" dominant-baseline="middle">${Math.abs(v) < yStep / 1e6 ? '0' : fmtUnits(v)}</text>`);
  }
  // X ticks
  const xStep = niceStep(xMax, W < 420 ? 3 : 6);
  for (let v = 0; v <= xMax + 1e-9; v += xStep) {
    const x = X(v).toFixed(1);
    parts.push(`<line class="chart-grid" x1="${x}" x2="${x}" y1="${m.t}" y2="${m.t + ph}"/>`);
    parts.push(`<text class="chart-tick" x="${x}" y="${m.t + ph + 16}" text-anchor="middle">${fmtHands(v)}</text>`);
  }
  parts.push(`<rect class="chart-frame" x="${m.l}" y="${m.t}" width="${pw}" height="${ph}"/>`);
  // Zero line (break-even), drawn above the grid.
  parts.push(`<line class="chart-zero" x1="${m.l}" x2="${m.l + pw}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}"/>`);
  if (yMax > 0) parts.push(`<text class="chart-region" x="${m.l + 6}" y="${m.t + 13}">▲ ahead</text>`);
  if (yMin < 0) parts.push(`<text class="chart-region" x="${m.l + 6}" y="${m.t + ph - 6}">▼ behind</text>`);
  // Series
  for (const r of runs) {
    const s = SERIES[r.slot % SERIES.length];
    const d = r.points.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
    parts.push(`<path class="chart-line ${s.cls}" d="${d}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`);
  }
  // Axis labels
  parts.push(`<text class="chart-axis" x="${m.l + pw / 2}" y="${H - 6}" text-anchor="middle">Hands played</text>`);
  parts.push(`<text class="chart-axis" text-anchor="middle" transform="translate(13 ${m.t + ph / 2}) rotate(-90)">Bankroll (betting units, simulated)</text>`);

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', String(W));
  svg.setAttribute('height', String(H));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', 'chartTitle chartSummary');
  svg.setAttribute('class', 'chart-svg');
  svg.innerHTML = `<title>${esc(runs.map((r) => r.label).join('; '))}</title>` + parts.join('');
  host.append(svg);
}
