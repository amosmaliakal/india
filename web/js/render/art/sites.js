// Sites on hexes: wonder tiles, protected land around natural sites, and wonder plaques.
// All original art drawn in code; painted once per (kind, size bucket) into sprites (render/art/sprites.js) and
// stamped into the CACHED static map by ext/layers/ (never per frame).
//
//   prepareCellSet(w, cells) → {path: Path2D, edges: Path2D, bbox}   hex area and its outer boundary, world km
//   drawProtected(ctx, set, vp, o)                               protected land: soft green wash + dotted boundary
//   WONDER_KINDS, MOTIF_LABELS, drawWonder(ctx, kind, x, y, size, {rank, motif, variant})
//   drawPlaque(ctx, text, x, y, {kind, sub, scale})              screen-space name plate (css px)
import { bucketPx, deviceScale, getSprite, drawSprite } from "./sprites.js";

const TAU = Math.PI * 2;

function stamp(ctx, key, x, y, size, box, paint) {
  const k = size / 2;
  const upx = bucketPx(deviceScale(ctx) * k, { min: 3, max: 220 });
  const spr = getSprite(key, upx, box, paint);
  drawSprite(ctx, spr, x, y, k);
}

function ink(g, upx, wPx = 1.1, col = "rgba(28,20,10,.92)") {
  g.lineWidth = wPx / upx;
  g.strokeStyle = col;
  g.stroke();
}

function groundShadow(g, y = 0.72, rx = 0.95, ry = 0.24, a = 0.3) {
  g.fillStyle = `rgba(18,12,4,${a})`;
  g.beginPath();
  g.ellipse(0, y, rx, ry, 0, 0, TAU);
  g.fill();
}

function star(g, x, y, r, n = 5, inner = 0.45, rot = -Math.PI / 2) {
  for (let k = 0; k < n * 2; k++) {
    const a = rot + (k * Math.PI) / n;
    const rr = k % 2 ? r * inner : r;
    k ? g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)) : g.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  g.closePath();
}

// --- protected land -------------------------------------------------------------------------------------------

/** A set of hexes as a fill path and its outer boundary (edges whose neighbour is outside the set), world km. */
export function prepareCellSet(w, cells) {
  const { grid } = w;
  const set = new Set(cells);
  const path = new Path2D(), edges = new Path2D();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const C = grid.corners;
  for (const i of set) {
    const x = grid.cx(i), y = grid.cy(i);
    path.moveTo(x + C[0][0], y + C[0][1]);
    for (let k = 1; k < 6; k++) path.lineTo(x + C[k][0], y + C[k][1]);
    path.closePath();
    for (let d = 0; d < 6; d++) {
      const j = grid.neighbour(i, d);
      if (j >= 0 && set.has(j)) continue;
      // edge d runs from corner d to corner d+1
      edges.moveTo(x + C[d][0], y + C[d][1]);
      edges.lineTo(x + C[(d + 1) % 6][0], y + C[(d + 1) % 6][1]);
    }
    x0 = Math.min(x0, x - grid.R); y0 = Math.min(y0, y - grid.R);
    x1 = Math.max(x1, x + grid.R); y1 = Math.max(y1, y + grid.R);
  }
  return { path, edges, bbox: [x0, y0, x1, y1], cells: set };
}

const inView = (b, vp, pad) => !(b[2] < vp.x0 - pad || b[0] > vp.x1 + pad || b[3] < vp.y0 - pad || b[1] > vp.y1 + pad);

/** Protected land (big national parks): a soft green wash and a dotted pale-green boundary. */
export function drawProtected(ctx, sets, vp, o) {
  const s = vp.s;
  const pad = 2 * (o.Rpx / s);
  const vis = sets.filter((st) => inView(st.bbox, vp, pad));
  if (!vis.length) return;
  ctx.fillStyle = "rgba(90,170,90,.14)";
  for (const st of vis) ctx.fill(st.path);
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(10,40,10,.35)";
  ctx.lineWidth = Math.max(1.4, Math.min(3, o.Rpx * 0.09)) / s;
  for (const st of vis) ctx.stroke(st.edges);
  ctx.strokeStyle = "rgba(170,230,150,.9)";
  ctx.lineWidth = Math.max(1, Math.min(2.2, o.Rpx * 0.06)) / s;
  ctx.setLineDash([0.1 / s, 4 / s]);
  ctx.lineWidth = Math.max(1.8, Math.min(3.2, o.Rpx * 0.08)) / s;
  for (const st of vis) ctx.stroke(st.edges);
  ctx.setLineDash([]);
}

// --- wonders --------------------------------------------------------------------------------------------------------

export const WONDER_KINDS = {
  natural: { name: "Natural wonder", ring: "#8fd07a", base: "#3f6a34", icon: "w-park" },
  university: { name: "Great university", ring: "#8fb8ec", base: "#2c4a78", icon: "w-university" },
  landmark: { name: "Landmark", ring: "#ecc46a", base: "#6a4a1c", icon: "w-landmark" },
};

/** What stands on a wonder's plinth; each wonder names its motif (wonders.json). */
export const MOTIF_LABELS = {
  taj: "Marble tomb", fort: "Fort", temple: "Temple", gopuram: "Temple gateway", stupa: "Stupa", minar: "Tower", cave: "Rock-cut cave", railway: "Mountain railway",
  peak: "Snow peak", canyon: "Canyon", forest: "Forest", 
  obelisk: "Obelisk", hall: "Domed hall", redhall: "Domed hall (red)",
  spire: "Bell tower", mission: "Mission", mound: "Earth mound", 
  brickhall: "Brick hall", rotunda: "Rotunda", quarter: "Old quarter",
  memorial: "Memorial arch",
};
const FALLBACK = { natural: ["peak", "forest", "canyon"], university: ["hall", "redhall", "spire"], landmark: ["obelisk", "memorial", "rotunda"] };

/**
 * A wonder tile: a raised round plinth with a gold rim (the wonder "seal"), and the wonder itself on top, drawn from
 * its `motif` (see WONDER_MOTIFS). Without a motif, `variant` picks one of three generic ones for the kind.
 */
export function drawWonder(ctx, kind, x, y, size, { variant = 0, rank = null, motif = null } = {}) {
  const fb = FALLBACK[kind] || FALLBACK.landmark;
  const mo = motif && MOTIF_LABELS[motif] ? motif : fb[((variant % 3) + 3) % 3];
  const top = rank != null && rank <= 3 ? 1 : 0;
  stamp(ctx, `site:wonder:${kind}:${mo}:${top}`, x, y, size, { x0: -1.2, y0: -1.45, x1: 1.2, y1: 1.1 }, (g, upx) => paintWonder(g, upx, kind, mo, top));
}

function plinth(g, upx, pal, top) {
  groundShadow(g, 0.66, 1.05, 0.3, 0.35);
  // drum
  g.fillStyle = "#5a4a32";
  g.beginPath();
  g.ellipse(0, 0.5, 0.98, 0.34, 0, 0, Math.PI);
  g.lineTo(-0.98, 0.36);
  g.ellipse(0, 0.36, 0.98, 0.34, 0, Math.PI, 0, true);
  g.closePath();
  g.fill();
  ink(g, upx, 1);
  g.beginPath();
  g.ellipse(0, 0.36, 0.98, 0.34, 0, 0, TAU);
  g.fillStyle = pal.base;
  g.fill();
  g.lineWidth = Math.max(1.6 / upx, top ? 0.09 : 0.06);
  g.strokeStyle = top ? "#f2d27a" : "#c9a45c";
  g.stroke();
  ink(g, upx, 0.7, "rgba(40,26,6,.8)");
}

function paintWonder(g, upx, kind, motif, top) {
  const pal = WONDER_KINDS[kind] || WONDER_KINDS.landmark;
  plinth(g, upx, pal, top);
  (MOTIF_PAINT[motif] || MOTIF_PAINT.obelisk)(g, upx);
  if (top) {
    // a small gold star for the top three of a rule
    g.beginPath();
    star(g, 0.82, -1.18, 0.2, 5, 0.45);
    g.fillStyle = "#f2d27a";
    g.fill();
    ink(g, upx, 0.8, "rgba(60,40,6,.9)");
  }
}

function pine(g, upx, x, y, h, col = "#2f5a32") {
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x, y - h); g.lineTo(x + h * 0.32, y - h * 0.35); g.lineTo(x + h * 0.18, y - h * 0.35); g.lineTo(x + h * 0.38, y);
  g.lineTo(x - h * 0.38, y); g.lineTo(x - h * 0.18, y - h * 0.35); g.lineTo(x - h * 0.32, y - h * 0.35); g.closePath();
  g.fill();
  ink(g, upx, 0.8);
}

function paintPeak(g, upx) {
  // mountain
  g.fillStyle = "#7a8494";
  g.beginPath();
  g.moveTo(-0.92, 0.36); g.lineTo(-0.3, -0.85); g.lineTo(-0.05, -0.45); g.lineTo(0.2, -1.05); g.lineTo(0.92, 0.36); g.closePath();
  g.fill();
  ink(g, upx, 1.1);
  // shaded flank
  g.fillStyle = "rgba(0,0,0,.18)";
  g.beginPath();
  g.moveTo(0.2, -1.05); g.lineTo(0.92, 0.36); g.lineTo(0.3, 0.36); g.lineTo(0.35, -0.4); g.closePath();
  g.fill();
  // snow caps
  g.fillStyle = "#f4f6fa";
  g.beginPath();
  g.moveTo(0.2, -1.05); g.lineTo(0.42, -0.62); g.lineTo(0.3, -0.68); g.lineTo(0.18, -0.58); g.lineTo(0.06, -0.7); g.closePath();
  g.moveTo(-0.3, -0.85); g.lineTo(-0.16, -0.58); g.lineTo(-0.28, -0.63); g.lineTo(-0.4, -0.62); g.closePath();
  g.fill();
  // waterfall
  g.fillStyle = "#cfe8f6";
  g.beginPath();
  g.moveTo(-0.08, -0.35); g.lineTo(0.06, -0.35); g.lineTo(0.12, 0.3); g.lineTo(-0.12, 0.3); g.closePath();
  g.fill();
  g.fillStyle = "#5fa8d8";
  g.beginPath();
  g.ellipse(0, 0.36, 0.32, 0.1, 0, 0, TAU);
  g.fill();
  // pines
  pine(g, upx, -0.62, 0.42, 0.52);
  pine(g, upx, -0.38, 0.48, 0.4, "#3a6a3a");
  pine(g, upx, 0.6, 0.44, 0.5);
}

function paintUniversity(g, upx, v) {
  const stone = "#e8dcc2", shade = "#c8b894", roof = v === 1 ? "#8a3a2a" : v === 2 ? "#4a7650" : "#3e6a8a";
  // main hall
  g.fillStyle = stone;
  g.beginPath();
  g.rect(-0.82, -0.2, 1.3, 0.56);
  g.fill();
  ink(g, upx, 1);
  // portico columns
  g.fillStyle = shade;
  for (let c = 0; c < 5; c++) g.fillRect(-0.68 + c * 0.24, -0.08, 0.08, 0.42);
  // pediment
  g.fillStyle = stone;
  g.beginPath();
  g.moveTo(-0.9, -0.18); g.lineTo(-0.17, -0.52); g.lineTo(0.56, -0.18); g.closePath();
  g.fill();
  ink(g, upx, 1);
  // dome
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(-0.48, -0.42); g.bezierCurveTo(-0.46, -0.95, 0.12, -0.95, 0.14, -0.42); g.closePath();
  g.fill();
  ink(g, upx, 1);
  g.fillStyle = "#f2d27a";
  g.beginPath(); g.arc(-0.17, -0.86, 0.06, 0, TAU); g.fill();
  // bell tower
  g.fillStyle = stone;
  g.beginPath();
  g.rect(0.52, -0.82, 0.3, 1.18);
  g.fill();
  ink(g, upx, 1);
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(0.48, -0.8); g.lineTo(0.67, -1.22); g.lineTo(0.86, -0.8); g.closePath();
  g.fill();
  ink(g, upx, 1);
  g.beginPath(); g.arc(0.67, -0.6, 0.09, 0, TAU);
  g.fillStyle = "#fbf4e0"; g.fill(); ink(g, upx, 0.8);
  g.fillStyle = "#3a2e20";
  g.fillRect(0.62, -0.38, 0.1, 0.16);
  // steps
  g.fillStyle = "#d4c6a6";
  g.fillRect(-0.86, 0.32, 1.38, 0.08);
}

function paintLandmark(g, upx, v) {
  const stone = "#ece2cc";
  if (v === 1) {
    // a tall memorial arch
    g.fillStyle = stone;
    g.beginPath();
    g.moveTo(-0.7, 0.36); g.lineTo(-0.7, -0.72); g.lineTo(0.7, -0.72); g.lineTo(0.7, 0.36);
    g.lineTo(0.3, 0.36); g.lineTo(0.3, -0.1); g.bezierCurveTo(0.3, -0.46, -0.3, -0.46, -0.3, -0.1); g.lineTo(-0.3, 0.36);
    g.closePath();
    g.fill();
    ink(g, upx, 1.1);
    g.fillStyle = "#d6c8a8";
    g.fillRect(-0.76, -0.86, 1.52, 0.16);
    g.strokeStyle = "rgba(28,20,10,.9)";
    g.lineWidth = 1 / upx;
    g.strokeRect(-0.76, -0.86, 1.52, 0.16);
  } else if (v === 2) {
    // a domed rotunda memorial
    g.fillStyle = stone;
    g.beginPath();
    g.rect(-0.72, -0.25, 1.44, 0.6);
    g.fill();
    ink(g, upx, 1);
    g.fillStyle = "#cfc0a0";
    for (let c = 0; c < 6; c++) g.fillRect(-0.62 + c * 0.24, -0.18, 0.08, 0.5);
    g.fillStyle = "#e2d6bc";
    g.beginPath();
    g.moveTo(-0.62, -0.25); g.bezierCurveTo(-0.6, -1.0, 0.6, -1.0, 0.62, -0.25); g.closePath();
    g.fill();
    ink(g, upx, 1);
  } else {
    // an obelisk in front of a low colonnade
    g.fillStyle = "#d8ccb0";
    g.beginPath();
    g.rect(-0.85, -0.05, 1.7, 0.4);
    g.fill();
    ink(g, upx, 0.9);
    g.fillStyle = "#c4b694";
    for (let c = 0; c < 7; c++) g.fillRect(-0.78 + c * 0.24, 0.02, 0.07, 0.3);
    g.fillStyle = stone;
    g.beginPath();
    g.moveTo(-0.14, 0.36); g.lineTo(-0.09, -0.98); g.lineTo(0, -1.12); g.lineTo(0.09, -0.98); g.lineTo(0.14, 0.36); g.closePath();
    g.fill();
    ink(g, upx, 1.1);
    g.fillStyle = "rgba(0,0,0,.14)";
    g.beginPath();
    g.moveTo(0, -1.12); g.lineTo(0.09, -0.98); g.lineTo(0.14, 0.36); g.lineTo(0.02, 0.36); g.closePath();
    g.fill();
  }
}

// --- wonder motifs (all in plinth units: ground at y ≈ 0.36, the top of the box at y = -1.45) -----------------------

function poly(g, pts) {
  g.beginPath();
  for (let k = 0; k < pts.length; k += 2) (k ? g.lineTo : g.moveTo).call(g, pts[k], pts[k + 1]);
  g.closePath();
}
function fillInk(g, upx, fill, w = 1) {
  g.fillStyle = fill;
  g.fill();
  ink(g, upx, w);
}
function roundTree(g, upx, x, y, r, col = "#4f7a3a") {
  g.fillStyle = "#5a3e24";
  g.fillRect(x - r * 0.12, y - r * 0.9, r * 0.24, r * 0.9);
  g.beginPath();
  g.arc(x, y - r * 1.2, r * 0.7, 0, TAU);
  fillInk(g, upx, col, 0.8);
}
function water(g, upx, y0 = 0.2) {
  g.beginPath();
  g.ellipse(0, 0.36, 0.96, 0.33, 0, 0, TAU);
  g.save();
  g.clip();
  g.fillStyle = "#4f9ccc";
  g.fillRect(-1, y0, 2, 1);
  g.strokeStyle = "rgba(230,245,255,.75)";
  g.lineWidth = 0.9 / upx;
  g.beginPath();
  for (const [x, y] of [[-0.6, y0 + 0.14], [0.1, y0 + 0.24], [0.5, y0 + 0.12], [-0.25, y0 + 0.32]]) {
    g.moveTo(x - 0.14, y); g.quadraticCurveTo(x - 0.07, y - 0.05, x, y); g.quadraticCurveTo(x + 0.07, y + 0.05, x + 0.14, y);
  }
  g.stroke();
  g.restore();
}

function paintCanyon(g, upx) {
  // far butte, then two mesas with a gorge and a river between
  poly(g, [-0.2, 0.1, -0.14, -0.86, 0.12, -0.92, 0.18, 0.1]);
  fillInk(g, upx, "#c98256", 0.9);
  const left = [-0.94, 0.36, -0.94, -0.3, -0.84, -0.44, -0.4, -0.44, -0.3, -0.3, -0.24, -0.1, -0.12, 0.36];
  const right = [0.06, 0.36, 0.16, -0.5, 0.26, -0.66, 0.84, -0.66, 0.94, -0.5, 0.94, 0.36];
  for (const pts of [left, right]) {
    poly(g, pts);
    g.fillStyle = "#b85a34";
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = "rgba(255,214,160,.6)";
    g.lineWidth = Math.max(1 / upx, 0.05);
    g.beginPath();
    for (const y of [-0.42, -0.24, -0.04, 0.16]) { g.moveTo(-1, y); g.lineTo(1, y + 0.03); }
    g.stroke();
    g.fillStyle = "rgba(60,20,6,.22)";
    g.fillRect(pts === left ? -0.4 : 0.6, -1, 0.4, 2);
    g.restore();
    poly(g, pts);
    ink(g, upx, 1.1);
  }
  // gorge shadow and river
  poly(g, [-0.12, 0.36, -0.2, -0.05, 0.12, -0.05, 0.06, 0.36]);
  g.fillStyle = "#6a2e18";
  g.fill();
  poly(g, [-0.06, 0.36, -0.03, 0.02, 0.02, 0.02, 0.04, 0.36]);
  g.fillStyle = "#5fa8d8";
  g.fill();
}

function paintForest(g, upx) {
  // a blue-green ridge in the haze, then a valley of pines and broadleaf trees
  g.beginPath();
  g.moveTo(-0.95, 0.3); g.bezierCurveTo(-0.7, -0.6, -0.35, -0.75, -0.05, -0.45); g.bezierCurveTo(0.2, -0.85, 0.65, -0.7, 0.95, 0.1);
  g.lineTo(0.95, 0.36); g.lineTo(-0.95, 0.36); g.closePath();
  fillInk(g, upx, "#5d7f86", 1);
  g.fillStyle = "rgba(236,242,246,.55)";
  g.beginPath(); g.ellipse(0, -0.12, 0.92, 0.13, 0, 0, TAU); g.fill();
  g.beginPath();
  g.moveTo(-0.95, 0.36); g.bezierCurveTo(-0.6, -0.05, -0.2, 0.0, 0.1, 0.08); g.bezierCurveTo(0.45, -0.08, 0.75, -0.02, 0.95, 0.2); g.lineTo(0.95, 0.4); g.lineTo(-0.95, 0.4);
  g.closePath();
  fillInk(g, upx, "#4d7a3c", 0.9);
  roundTree(g, upx, -0.2, 0.36, 0.34, "#c8742e");
  pine(g, upx, -0.66, 0.44, 0.62);
  pine(g, upx, -0.44, 0.48, 0.5, "#3a6a3a");
  roundTree(g, upx, 0.3, 0.42, 0.3, "#5f8f3e");
  pine(g, upx, 0.64, 0.42, 0.66);
  pine(g, upx, 0.06, 0.5, 0.42, "#2a5230");
}

function paintMission(g, upx) {
  const stone = "#e6d6b2";
  g.beginPath();
  g.moveTo(-0.8, 0.36); g.lineTo(-0.8, -0.3); g.lineTo(-0.3, -0.3);
  g.bezierCurveTo(-0.28, -0.6, -0.14, -0.66, -0.12, -0.84); g.quadraticCurveTo(0, -0.96, 0.12, -0.84);
  g.bezierCurveTo(0.14, -0.66, 0.28, -0.6, 0.3, -0.3); g.lineTo(0.8, -0.3); g.lineTo(0.8, 0.36); g.closePath();
  fillInk(g, upx, stone, 1.1);
  g.fillStyle = "rgba(120,90,50,.18)";
  g.fillRect(0.4, -0.3, 0.4, 0.66);
  // cornice
  g.fillStyle = "#cdbb94";
  g.fillRect(-0.84, -0.34, 1.68, 0.07);
  // arched door
  g.beginPath(); g.moveTo(-0.16, 0.36); g.lineTo(-0.16, 0.0); g.arc(0, 0.0, 0.16, Math.PI, 0); g.lineTo(0.16, 0.36); g.closePath();
  fillInk(g, upx, "#4a3420", 0.9);
  // niches and windows
  g.fillStyle = "#8a7656";
  for (const x of [-0.5, 0.5]) {
    g.beginPath(); g.moveTo(x - 0.07, 0.12); g.lineTo(x - 0.07, -0.08); g.arc(x, -0.08, 0.07, Math.PI, 0); g.lineTo(x + 0.07, 0.12); g.closePath(); g.fill();
  }
  g.beginPath(); g.arc(0, -0.5, 0.07, 0, TAU); g.fill();
  // columns either side of the door
  g.fillStyle = "#d4c29c";
  for (const x of [-0.3, -0.24, 0.2, 0.26]) g.fillRect(x, -0.22, 0.04, 0.58);
}

function paintMound(g, upx) {
  // a flat-topped earthen platform mound with a stair and a thatched temple house
  poly(g, [-0.92, 0.36, -0.52, -0.38, 0.52, -0.38, 0.92, 0.36]);
  fillInk(g, upx, "#7f9048", 1.1);
  g.fillStyle = "rgba(40,50,10,.18)";
  poly(g, [0.52, -0.38, 0.92, 0.36, 0.5, 0.36]);
  g.fill();
  poly(g, [-0.1, 0.36, -0.06, -0.38, 0.06, -0.38, 0.1, 0.36]);
  g.fillStyle = "#b89a62";
  g.fill();
  g.strokeStyle = "rgba(80,60,30,.6)";
  g.lineWidth = 0.7 / upx;
  g.beginPath();
  for (let y = -0.28; y < 0.36; y += 0.12) { g.moveTo(-0.1, y); g.lineTo(0.1, y); }
  g.stroke();
  g.beginPath(); g.rect(-0.3, -0.66, 0.6, 0.28);
  fillInk(g, upx, "#b0844e", 0.9);
  poly(g, [-0.42, -0.62, 0, -1.0, 0.42, -0.62]);
  fillInk(g, upx, "#c9a860", 0.9);
  g.fillStyle = "#3a2a18";
  g.fillRect(-0.06, -0.56, 0.12, 0.18);
}

function paintBrickHall(g, upx) {
  const brick = "#a5503a";
  g.beginPath(); g.rect(-0.9, -0.24, 1.8, 0.6);
  fillInk(g, upx, brick, 1);
  g.fillStyle = "#f4efe2";
  for (const x of [-0.78, -0.58, -0.38, 0.28, 0.48, 0.68]) { g.fillRect(x, -0.14, 0.1, 0.14); g.fillRect(x, 0.12, 0.1, 0.14); }
  // tower
  g.beginPath(); g.rect(-0.18, -0.62, 0.36, 0.98);
  fillInk(g, upx, brick, 1);
  g.beginPath(); g.moveTo(-0.08, 0.36); g.lineTo(-0.08, 0.14); g.arc(0, 0.14, 0.08, Math.PI, 0); g.lineTo(0.08, 0.36); g.closePath();
  g.fillStyle = "#3a2418"; g.fill();
  g.fillStyle = "#f4efe2";
  g.fillRect(-0.05, -0.44, 0.1, 0.18);
  // white belfry and spire
  g.beginPath(); g.rect(-0.14, -0.9, 0.28, 0.28);
  fillInk(g, upx, "#f4f1ea", 0.9);
  g.beginPath(); g.arc(0, -0.76, 0.06, 0, TAU); g.fillStyle = "#3a3430"; g.fill();
  g.beginPath(); g.rect(-0.1, -1.06, 0.2, 0.16);
  fillInk(g, upx, "#f4f1ea", 0.9);
  poly(g, [-0.08, -1.06, 0, -1.4, 0.08, -1.06]);
  fillInk(g, upx, "#f4f1ea", 0.9);
  // roof line
  g.fillStyle = "#5a3a2e";
  g.fillRect(-0.92, -0.3, 0.74, 0.07);
  g.fillRect(0.18, -0.3, 0.74, 0.07);
}

function paintQuarter(g, upx) {
  // a cathedral front (stone towers, slate spires, crosses) behind a row of balconied townhouses
  g.beginPath(); g.rect(-0.46, -0.62, 0.92, 0.4);
  fillInk(g, upx, "#d9ccb2", 0.9); // nave front
  for (const [x, w, top] of [[-0.46, 0.22, -0.86], [0.24, 0.22, -0.86], [-0.12, 0.24, -0.98]]) {
    g.beginPath(); g.rect(x, top, w, -top - 0.22);
    fillInk(g, upx, "#e4d8c0", 0.9); // stone tower
    g.fillStyle = "#3e3a36";
    g.fillRect(x + w * 0.32, top + 0.1, w * 0.36, 0.14); // belfry opening
    const tip = top - (x === -0.12 ? 0.42 : 0.34);
    poly(g, [x - 0.02, top, x + w / 2, tip, x + w + 0.02, top]);
    fillInk(g, upx, "#4c5866", 0.9); // slate spire
    g.strokeStyle = "#2a2622";
    g.lineWidth = Math.max(1.1 / upx, 0.04);
    g.beginPath(); // cross finial
    g.moveTo(x + w / 2, tip); g.lineTo(x + w / 2, tip - 0.16);
    g.moveTo(x + w / 2 - 0.05, tip - 0.1); g.lineTo(x + w / 2 + 0.05, tip - 0.1);
    g.stroke();
  }
  const houses = [[-0.9, "#e8b96a"], [-0.3, "#8fb8a8"], [0.3, "#d88a7a"]];
  for (const [x, col] of houses) {
    g.beginPath(); g.rect(x, -0.3, 0.6, 0.66);
    fillInk(g, upx, col, 1);
    g.fillStyle = "#2f4a3a";
    for (const dx of [0.08, 0.34]) { g.fillRect(x + dx, -0.22, 0.18, 0.18); g.fillRect(x + dx, 0.08, 0.18, 0.24); }
    // iron balcony
    g.strokeStyle = "#1c1a18";
    g.lineWidth = Math.max(1 / upx, 0.035);
    g.beginPath();
    g.moveTo(x + 0.02, 0.0); g.lineTo(x + 0.58, 0.0); g.moveTo(x + 0.02, -0.08); g.lineTo(x + 0.58, -0.08);
    for (let k = 0; k <= 8; k++) { g.moveTo(x + 0.04 + k * 0.065, -0.08); g.lineTo(x + 0.04 + k * 0.065, 0.0); }
    g.stroke();
    g.fillStyle = "#4a3a2e";
    g.fillRect(x - 0.02, -0.34, 0.64, 0.06);
  }
}

function paintRailway(g, upx) {
  // a small steam engine on a hill line
  g.beginPath(); g.moveTo(-0.95, 0.36); g.bezierCurveTo(-0.5, -0.12, 0.5, -0.12, 0.95, 0.36); g.closePath();
  fillInk(g, upx, "#6f9a52", 1);
  // ties and rails, a little perspective
  g.fillStyle = "#6a4a2c";
  for (let k = -4; k <= 4; k++) g.fillRect(k * 0.19 - 0.03, 0.02, 0.06, 0.18);
  g.strokeStyle = "#2e2c2a";
  g.lineWidth = Math.max(1.2 / upx, 0.045);
  g.beginPath(); g.moveTo(-0.86, 0.06); g.lineTo(0.86, 0.06); g.moveTo(-0.86, 0.16); g.lineTo(0.86, 0.16); g.stroke();
  // locomotive on the left, facing the spike
  g.beginPath(); g.rect(-0.86, -0.3, 0.34, 0.32);
  fillInk(g, upx, "#3a2e2a", 1); // cab
  g.beginPath(); g.rect(-0.54, -0.2, 0.36, 0.22);
  fillInk(g, upx, "#2a2a30", 1); // boiler
  poly(g, [-0.36, -0.2, -0.4, -0.5, -0.24, -0.5, -0.28, -0.2]);
  fillInk(g, upx, "#2a2a30", 1); // funnel stack
  poly(g, [-0.18, -0.04, -0.06, 0.06, -0.18, 0.06]);
  fillInk(g, upx, "#b8433a", 0.9); // cow-catcher
  g.fillStyle = "#c9a45c";
  g.fillRect(-0.82, -0.26, 0.12, 0.1); // cab window glint
}

// --- Indian monuments ----------------------------------------------------------------------------------------------
function dome(g, upx, x, y, r, col) { // an onion dome standing on y, with a finial
  g.beginPath(); g.moveTo(x - r * 0.8, y); g.bezierCurveTo(x - r * 1.35, y - r * 0.7, x - r * 0.75, y - r * 1.35, x, y - r * 1.9);
  g.bezierCurveTo(x + r * 0.75, y - r * 1.35, x + r * 1.35, y - r * 0.7, x + r * 0.8, y); g.closePath(); fillInk(g, upx, col, 1);
  g.beginPath(); g.moveTo(x, y - r * 1.85); g.lineTo(x, y - r * 2.4); g.strokeStyle = "#c9962c"; g.lineWidth = Math.max(1 / upx, 0.035); g.stroke();
}
function arch(g, upx, x, y, w, h, col = "#4a4038") {
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h * 0.6); g.quadraticCurveTo(x - w * 0.35, y - h * 0.9, x, y - h); g.quadraticCurveTo(x + w * 0.35, y - h * 0.9, x + w / 2, y - h * 0.6); g.lineTo(x + w / 2, y); g.closePath();
  g.fillStyle = col; g.fill();
}
const box = (g, upx, x, y, w, h, col, k = 1) => { g.beginPath(); g.rect(x, y, w, h); fillInk(g, upx, col, k); };

function paintTaj(g, upx) {
  const m = "#f6f1e6", s = "#ddd5c4";
  box(g, upx, -0.88, 0.2, 1.76, 0.16, s);
  for (const x of [-0.8, 0.8]) { box(g, upx, x - 0.05, -0.62, 0.1, 0.82, m, 0.9); dome(g, upx, x, -0.62, 0.075, m); }
  box(g, upx, -0.5, -0.28, 1.0, 0.48, m);
  for (const x of [-0.34, 0.34]) { arch(g, upx, x, 0.2, 0.16, 0.2, "#8d8474"); arch(g, upx, x, -0.04, 0.16, 0.18, "#8d8474"); dome(g, upx, x, -0.28, 0.1, m); }
  box(g, upx, -0.19, -0.36, 0.38, 0.56, m); arch(g, upx, 0, 0.2, 0.25, 0.46, "#6f675b");
  box(g, upx, -0.2, -0.46, 0.4, 0.1, s); dome(g, upx, 0, -0.44, 0.25, m);
}
function paintIndianFort(g, upx) {
  const c = "#b4553a", d = "#8f3f2a";
  box(g, upx, -0.88, -0.2, 1.76, 0.56, c);
  for (let x = -0.86; x < 0.84; x += 0.16) box(g, upx, x, -0.3, 0.09, 0.1, c, 0.7);
  for (const x of [-0.72, 0.72]) { box(g, upx, x - 0.17, -0.42, 0.34, 0.78, c); box(g, upx, x - 0.2, -0.46, 0.4, 0.07, d, 0.8); dome(g, upx, x, -0.46, 0.13, "#efe4d0"); }
  for (const x of [-0.27, 0.27]) { box(g, upx, x - 0.09, -0.62, 0.18, 0.98, c); dome(g, upx, x, -0.62, 0.1, "#efe4d0"); }
  box(g, upx, -0.18, -0.46, 0.36, 0.82, d); arch(g, upx, 0, 0.36, 0.22, 0.5, "#2e1a12");
}
function paintTemple(g, upx) { // a northern temple: curved spire (shikhara) and porch
  const c = "#d2a878", d = "#a87c50";
  box(g, upx, -0.86, 0.18, 1.72, 0.18, d);
  poly(g, [-0.8, 0.18, -0.8, -0.1, -0.52, -0.42, -0.24, -0.1, -0.24, 0.18]); fillInk(g, upx, c); arch(g, upx, -0.52, 0.18, 0.2, 0.28, "#3e2a1a");
  g.beginPath(); g.moveTo(-0.24, 0.18); g.bezierCurveTo(-0.26, -0.5, -0.02, -0.95, 0.12, -1.02); g.lineTo(0.3, -1.02); g.bezierCurveTo(0.44, -0.95, 0.68, -0.5, 0.66, 0.18); g.closePath(); fillInk(g, upx, c, 1.1);
  g.strokeStyle = "rgba(80,45,15,.55)"; g.lineWidth = 0.8 / upx; g.beginPath();
  for (let k = 0; k < 6; k++) { const y = 0.02 - k * 0.17, w = 0.43 - k * k * 0.0125; g.moveTo(0.21 - w, y); g.lineTo(0.21 + w, y); }
  g.moveTo(0.21, 0.18); g.lineTo(0.21, -1); g.stroke();
  g.beginPath(); g.ellipse(0.21, -1.05, 0.15, 0.06, 0, 0, TAU); fillInk(g, upx, d, 0.9);
  g.beginPath(); g.moveTo(0.21, -1.1); g.lineTo(0.21, -1.34); g.strokeStyle = "#5a3a1a"; g.lineWidth = Math.max(1 / upx, 0.03); g.stroke();
  poly(g, [0.21, -1.34, 0.44, -1.27, 0.21, -1.2]); fillInk(g, upx, "#e07a1e", 0.7);
}
function paintGopuram(g, upx) { // a southern gate tower: stacked, brightly painted storeys
  const cols = ["#d9a05a", "#5f9aa8", "#cf6a4a", "#d8bd5a", "#7a9a5a"];
  box(g, upx, -0.6, -0.12, 1.2, 0.48, "#b8a084"); arch(g, upx, 0, 0.36, 0.3, 0.42, "#2e2016");
  for (let k = 0; k < 5; k++) {
    const y = -0.12 - k * 0.18, w = 0.56 - k * 0.075;
    poly(g, [-w, y, -w + 0.05, y - 0.18, w - 0.05, y - 0.18, w, y]); fillInk(g, upx, cols[k], 0.9);
    g.fillStyle = "rgba(50,25,10,.45)"; for (let x = -w + 0.12; x < w - 0.08; x += 0.15) g.fillRect(x, y - 0.13, 0.05, 0.09);
  }
  g.beginPath(); g.moveTo(-0.24, -1.02); g.quadraticCurveTo(-0.24, -1.2, 0, -1.2); g.quadraticCurveTo(0.24, -1.2, 0.24, -1.02); g.closePath(); fillInk(g, upx, "#d9a05a", 1);
  for (const x of [-0.14, 0, 0.14]) { g.beginPath(); g.arc(x, -1.23, 0.035, 0, TAU); fillInk(g, upx, "#f0c848", 0.6); }
}
function paintStupa(g, upx) {
  const c = "#d8c49c", d = "#b39c70";
  box(g, upx, -0.84, 0.12, 1.68, 0.22, d);
  g.beginPath(); g.moveTo(-0.7, 0.12); g.bezierCurveTo(-0.76, -0.72, 0.76, -0.72, 0.7, 0.12); g.closePath(); fillInk(g, upx, c, 1.1);
  box(g, upx, -0.15, -0.68, 0.3, 0.17, d, 0.9);
  g.beginPath(); g.moveTo(0, -0.68); g.lineTo(0, -1.05); g.strokeStyle = "#4a3820"; g.lineWidth = Math.max(1 / upx, 0.04); g.stroke();
  for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(0, -0.76 - k * 0.11, 0.17 - k * 0.045, 0.035, 0, 0, TAU); fillInk(g, upx, c, 0.7); }
  for (const x of [-0.24, 0.17]) box(g, upx, x, -0.2, 0.07, 0.56, "#c98a4a", 0.8); // the carved gateway
  for (const y of [-0.26, -0.14]) box(g, upx, -0.36, y, 0.72, 0.06, "#c98a4a", 0.8);
}
function paintMinar(g, upx) {
  const cs = ["#b8593a", "#c4683f", "#b8593a", "#e6d6bc", "#c4683f"]; let y = 0.3, w = 0.27;
  box(g, upx, -0.62, 0.14, 1.24, 0.2, "#9a8468");
  for (let k = 0; k < 5; k++) {
    const h = [0.5, 0.36, 0.28, 0.22, 0.18][k], w2 = w - 0.034;
    poly(g, [-w, y, -w2, y - h, w2, y - h, w, y]); fillInk(g, upx, cs[k], 0.9);
    g.strokeStyle = "rgba(60,20,8,.4)"; g.lineWidth = 0.7 / upx; g.beginPath(); for (const f of [-0.5, 0, 0.5]) { g.moveTo(f * w, y); g.lineTo(f * w2, y - h); } g.stroke();
    box(g, upx, -w2 - 0.045, y - h - 0.03, 2 * w2 + 0.09, 0.05, "#e0c8a0", 0.7); y -= h + 0.03; w = w2 - 0.012;
  }
  dome(g, upx, 0, y, 0.07, "#e6d6bc");
}
function paintCave(g, upx) { // a rock-cut hall: pillars and a horseshoe window in a cliff
  poly(g, [-0.92, 0.36, -0.8, -0.5, -0.4, -0.84, 0.15, -0.72, 0.6, -0.9, 0.86, -0.4, 0.92, 0.36]); fillInk(g, upx, "#8d7560", 1.1);
  g.fillStyle = "rgba(255,240,215,.18)"; poly(g, [-0.8, -0.5, -0.4, -0.84, 0.15, -0.72, -0.1, -0.55, -0.6, -0.4]); g.fill();
  arch(g, upx, 0, -0.12, 0.4, 0.42, "#2a1e16");
  g.beginPath(); g.rect(-0.62, -0.08, 1.24, 0.44); g.fillStyle = "#2a1e16"; g.fill(); ink(g, upx, 0.9);
  for (let k = 0; k < 6; k++) box(g, upx, -0.6 + k * 0.224, -0.08, 0.08, 0.44, "#c2a684", 0.8);
  box(g, upx, -0.68, -0.14, 1.36, 0.08, "#c2a684", 0.8);
}

const MOTIF_PAINT = {
  taj: paintTaj, fort: paintIndianFort, temple: paintTemple, gopuram: paintGopuram, stupa: paintStupa, minar: paintMinar, cave: paintCave, railway: paintRailway,
  peak: paintPeak,
  canyon: paintCanyon, forest: paintForest, 
  
  obelisk: (g, upx) => paintLandmark(g, upx, 0),
  memorial: (g, upx) => paintLandmark(g, upx, 1),
  rotunda: (g, upx) => paintLandmark(g, upx, 2),
  hall: (g, upx) => paintUniversity(g, upx, 0),
  redhall: (g, upx) => paintUniversity(g, upx, 1),
  spire: (g, upx) => paintUniversity(g, upx, 2),
  mission: paintMission, mound: paintMound, 
  brickhall: paintBrickHall, quarter: paintQuarter, 
  
};

// --- plaques --------------------------------------------------------------------------------------------------------

const PLAQUE_FONT = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

/**
 * A name plate centred under (x, y) in screen css px (call with a screen transform): dark bronze plate, gold rim, the
 * name in small caps-ish serif and an optional second line (sub). `kind` tints the rim (wonder kinds).
 * Returns the plate's box [x0, y0, x1, y1] (css px) for decluttering.
 */
export function drawPlaque(ctx, text, x, y, { kind = "landmark", sub = "", scale = 1, measureOnly = false } = {}) {
  const fs = 10.5 * scale, fs2 = 9 * scale;
  ctx.font = `600 ${fs.toFixed(1)}px ${PLAQUE_FONT}`;
  const tw = ctx.measureText(text).width;
  let sw = 0;
  if (sub) {
    ctx.font = `${fs2.toFixed(1)}px -apple-system, system-ui, sans-serif`;
    sw = ctx.measureText(sub).width;
  }
  const w = Math.max(tw, sw) + 14 * scale, h = (sub ? 27 : 16) * scale;
  const x0 = x - w / 2, y0 = y;
  if (measureOnly) return [x0, y0, x0 + w, y0 + h];
  const rim = WONDER_KINDS[kind]?.ring || "#c9a45c";
  const r = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0); ctx.lineTo(x0 + w - r, y0); ctx.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  ctx.lineTo(x0 + w, y0 + h - r); ctx.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  ctx.lineTo(x0 + r, y0 + h); ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, y0, 0, y0 + h);
  grad.addColorStop(0, "rgba(46,34,20,.95)");
  grad.addColorStop(1, "rgba(22,16,8,.95)");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${fs.toFixed(1)}px ${PLAQUE_FONT}`;
  ctx.fillStyle = "#f6e7bf";
  ctx.fillText(text, x, y0 + 8.4 * scale);
  if (sub) {
    ctx.font = `${fs2.toFixed(1)}px -apple-system, system-ui, sans-serif`;
    ctx.fillStyle = "#c9b98f";
    ctx.fillText(sub, x, y0 + 19.6 * scale);
  }
  return [x0, y0, x0 + w, y0 + h];
}
