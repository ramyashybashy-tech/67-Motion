// Software 3D renderer for 3D shape effects. Maps the layer image as a texture
// onto real 3D meshes (cube, cylinder, sphere, torus, pyramid, extrude, ...)
// using triangle affine texture mapping on a 2D canvas.
import { TAU, clamp, mk, lerp } from './fxutil.js';

function uvPoint(rect, u, v) {
  return [lerp(rect[0], rect[2], u), lerp(rect[1], rect[3], v)];
}

function addTri(tris, a, b, c, uva, uvb, uvc) {
  tris.push({ p: [a, b, c], uv: [uva, uvb, uvc] });
}

// Adds a quad P = [p00, p10, p11, p01] (u right, v down), subdivided sub x sub.
function addQuad(tris, P, sub = 1, rect = [0, 0, 1, 1]) {
  const at = (i, j) => [
    lerp(lerp(P[0][0], P[1][0], i), lerp(P[3][0], P[2][0], i), j),
    lerp(lerp(P[0][1], P[1][1], i), lerp(P[3][1], P[2][1], i), j),
    lerp(lerp(P[0][2], P[1][2], i), lerp(P[3][2], P[2][2], i), j)
  ];
  for (let j = 0; j < sub; j++) {
    for (let i = 0; i < sub; i++) {
      const u0 = i / sub, u1 = (i + 1) / sub, v0 = j / sub, v1 = (j + 1) / sub;
      const p00 = at(u0, v0), p10 = at(u1, v0), p11 = at(u1, v1), p01 = at(u0, v1);
      const t00 = uvPoint(rect, u0, v0), t10 = uvPoint(rect, u1, v0), t11 = uvPoint(rect, u1, v1), t01 = uvPoint(rect, u0, v1);
      addTri(tris, p00, p10, p11, t00, t10, t11);
      addTri(tris, p00, p11, p01, t00, t11, t01);
    }
  }
}

const CUBE_FACES = [
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]],
  [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]
];

function addBox(tris, sx, sy, sz, cx = 0, cy = 0, cz = 0, sub = 1) {
  for (const f of CUBE_FACES) {
    addQuad(tris, f.map((v) => [cx + v[0] * sx, cy + v[1] * sy, cz + v[2] * sz]), sub);
  }
}

function buildMesh(shape) {
  const tris = [];
  let wire = null;
  const spin = shape.spin || 0;
  if (shape.shape === 'cube' || shape.shape === 'hollowBox') {
    addBox(tris, 1, 1, 1, 0, 0, 0, 2);
    if (shape.shape === 'hollowBox') {
      wire = [];
      const c = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b]) => wire.push([c[a], c[b]]));
    }
  } else if (shape.shape === 'plus' || shape.shape === 'cross') {
    const bars = shape.shape === 'plus'
      ? [[1, 0.36, 0.36], [0.36, 1, 0.36], [0.36, 0.36, 1]]
      : [[1.1, 0.2, 0.2], [0.2, 1.1, 0.2], [0.2, 0.2, 1.1]];
    for (const [sx, sy, sz] of bars) addBox(tris, sx, sy, sz, 0, 0, 0, 1);
  } else if (shape.shape === 'extrude') {
    const d = 0.42;
    addQuad(tris, [[-1, -1, d], [1, -1, d], [1, 1, d], [-1, 1, d]], 2);
    addQuad(tris, [[1, -1, -d], [-1, -1, -d], [-1, 1, -d], [1, 1, -d]], 1);
    addQuad(tris, [[1, -1, d], [1, -1, -d], [1, 1, -d], [1, 1, d]], 1, [0.85, 0, 1, 1]);
    addQuad(tris, [[-1, -1, -d], [-1, -1, d], [-1, 1, d], [-1, 1, -d]], 1, [0, 0, 0.15, 1]);
    addQuad(tris, [[-1, -1, d], [-1, -1, -d], [1, -1, -d], [1, -1, d]], 1, [0, 0, 1, 0.15]);
    addQuad(tris, [[-1, 1, -d], [-1, 1, d], [1, 1, d], [1, 1, -d]], 1, [0, 0.85, 1, 1]);
  } else if (shape.shape === 'card') {
    const s = 1.32;
    addQuad(tris, [[-s, -s * 0.72, 0], [s, -s * 0.72, 0], [s, s * 0.72, 0], [-s, s * 0.72, 0]], 4);
  } else if (shape.shape === 'pyramid') {
    const base = [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]];
    const apex = [0, -1.1, 0];
    for (let i = 0; i < 4; i++) {
      const a = base[i], b = base[(i + 1) % 4];
      addTri(tris, a, b, apex, [0, 1], [1, 1], [0.5, 0]);
    }
    addQuad(tris, [base[3], base[2], base[1], base[0]].map((p) => [p[0], p[1], p[2]]), 1);
  } else if (shape.shape === 'octahedron') {
    const top = [0, -1.1, 0], bot = [0, 1.1, 0];
    const ring = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]];
    for (let i = 0; i < 4; i++) {
      const a = ring[i], b = ring[(i + 1) % 4];
      addTri(tris, a, b, top, [0, 0], [1, 0], [0.5, 1]);
      addTri(tris, b, a, bot, [0, 0], [1, 0], [0.5, 1]);
    }
  } else if (shape.shape === 'star') {
    const t = (1 + Math.sqrt(5)) / 2;
    const raw = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const L = Math.hypot(1, t);
    const V = raw.map((v) => [v[0] / L, v[1] / L, v[2] / L]);
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (const f of F) {
      const p = f.map((i) => V[i]);
      const uv = p.map((v) => [clamp(0.5 + v[0] * 0.55, 0, 1), clamp(0.5 + v[1] * 0.55, 0, 1)]);
      addTri(tris, p[0], p[1], p[2], uv[0], uv[1], uv[2]);
    }
  } else if (shape.shape === 'cylinder') {
    const seg = 16;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
      const x0 = Math.cos(a0), z0 = Math.sin(a0), x1 = Math.cos(a1), z1 = Math.sin(a1);
      addQuad(tris, [[x0, -1, z0], [x1, -1, z1], [x1, 1, z1], [x0, 1, z0]], 1, [i / seg, 0, (i + 1) / seg, 1]);
      const uc = (a) => 0.5 + 0.5 * Math.cos(a), vc = (a) => 0.5 + 0.5 * Math.sin(a);
      addTri(tris, [0, -1, 0], [x0, -1, z0], [x1, -1, z1], [0.5, 0.5], [uc(a0), vc(a0)], [uc(a1), vc(a1)]);
      addTri(tris, [0, 1, 0], [x1, 1, z1], [x0, 1, z0], [0.5, 0.5], [uc(a1), vc(a1)], [uc(a0), vc(a0)]);
    }
  } else if (shape.shape === 'sphere' || shape.shape === 'ellipsoid') {
    const lon = 14, lat = 8;
    const P = (i, j) => {
      const phi = (i / lat) * Math.PI, th = (j / lon) * TAU;
      const rx = shape.shape === 'ellipsoid' ? 1.25 : 1;
      return [Math.sin(phi) * Math.cos(th) * rx, -Math.cos(phi) * 1.05, Math.sin(phi) * Math.sin(th)];
    };
    for (let i = 0; i < lat; i++) {
      for (let j = 0; j < lon; j++) {
        const p00 = P(i, j), p10 = P(i, j + 1), p11 = P(i + 1, j + 1), p01 = P(i + 1, j);
        const t00 = [j / lon, i / lat], t10 = [(j + 1) / lon, i / lat], t11 = [(j + 1) / lon, (i + 1) / lat], t01 = [j / lon, (i + 1) / lat];
        addTri(tris, p00, p10, p11, t00, t10, t11);
        addTri(tris, p00, p11, p01, t00, t11, t01);
      }
    }
  } else if (shape.shape === 'torus') {
    const su = 16, sv = 9, R = 0.74, r = 0.3;
    const P = (u, v) => {
      const a = (u / su) * TAU, b = (v / sv) * TAU;
      return [(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)];
    };
    for (let u = 0; u < su; u++) {
      for (let v = 0; v < sv; v++) {
        const p00 = P(u, v), p10 = P(u + 1, v), p11 = P(u + 1, v + 1), p01 = P(u, v + 1);
        const t00 = [u / su, v / sv], t10 = [(u + 1) / su, v / sv], t11 = [(u + 1) / su, (v + 1) / sv], t01 = [u / su, (v + 1) / sv];
        addTri(tris, p00, p10, p11, t00, t10, t11);
        addTri(tris, p00, p11, p01, t00, t11, t01);
      }
    }
  } else if (shape.shape === 'tileScatter') {
    const cols = 3, rows = 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c;
        const cx = (c - (cols - 1) / 2) * 1.08;
        const cy = (r - (rows - 1) / 2) * 1.08;
        const z = Math.sin(k * 2.1) * 0.22;
        const hw = 0.46, hh = 0.34;
        const tilt = Math.sin(k * 1.3) * 0.22;
        const ct = Math.cos(tilt), st = Math.sin(tilt);
        const pt = (dx, dy) => [cx + dx * ct, cy + dy, z + dx * st];
        addQuad(tris, [pt(-hw, -hh), pt(hw, -hh), pt(hw, hh), pt(-hw, hh)], 1, [0, 0, 1, 1]);
      }
    }
  } else {
    addBox(tris, 1, 1, 1, 0, 0, 0, 2);
  }
  return { tris, wire, spin };
}

function rotatePoint(v, rx, ry, rz) {
  let [x, y, z] = v;
  let c = Math.cos(rx), s = Math.sin(rx);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ry); s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rz); s = Math.sin(rz);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}

export function renderShape(src, rec, p, time, opts = {}) {
  const SW = src.width, SH = src.height;
  const shape = buildMesh(rec);
  const spin = (p.spin ?? 1) * (shape.spin || 1);
  const size = (p.size ?? 85) / 85;
  // Work at a capped resolution for speed, then stretch back to full canvas.
  const RW = Math.max(2, Math.round(SW * Math.min(1, 560 / SW)));
  const RH = Math.max(2, Math.round(SH * RW / SW));
  const out = mk(RW, RH);
  const ctx = out.getContext('2d');
  const texScale = Math.min(1, 640 / SW);
  let tex = src;
  if (texScale < 1) {
    tex = mk(SW * texScale, SH * texScale);
    tex.getContext('2d').drawImage(src, 0, 0, tex.width, tex.height);
  }
  const texW = tex.width, texH = tex.height;

  let rx = 0.34, ry = 0.65 + time * spin * 0.5, rz = 0;
  if (rec.flip) { ry = Math.sin(time * spin * 1.6) * 1.25; rx = 0.1; }
  else if (rec.dance) { ry = Math.sin(time * spin * 2) * 0.8; rx = Math.sin(time * spin * 2.6) * 0.4; rz = Math.sin(time * spin * 1.7) * 0.25; }
  else if (rec.face) { ry = rec.shape === 'cylinder' ? 0 : 0.62; rx = 0.3; }
  else if (rec.shape === 'card') { ry = 0.42 + Math.sin(time * spin) * 0.28; rx = 0.1 + Math.sin(time * 0.7) * 0.05; }
  else if (rec.shape === 'extrude') { ry = 0.52 + Math.sin(time * spin) * 0.22; rx = 0.26; }
  else if (rec.shape === 'tileScatter') { ry = 0.35 + Math.sin(time * spin * 0.8) * 0.18; rx = 0.18 + Math.sin(time * 0.6) * 0.06; }
  else { rx = 0.34 + Math.sin(time * spin * 0.5) * 0.12; }
  if (rec.rx != null) rx = rec.rx;
  if (rec.ry != null) ry = rec.ry;

  const dist = 4.6, fl = 3.5;
  const S = Math.min(RW, RH) * (rec.face ? 0.46 : 0.36) * size;
  const cx = RW / 2, cy = RH / 2;
  const light = (() => { const l = [-0.35, -0.55, 0.76]; const n = Math.hypot(l[0], l[1], l[2]); return [l[0] / n, l[1] / n, l[2] / n]; })();

  const items = [];
  for (const t of shape.tris) {
    const rv = t.p.map((v) => rotatePoint(v, rx, ry, rz));
    const zAvg = (rv[0][2] + rv[1][2] + rv[2][2]) / 3;
    // face normal for shading
    const ax = rv[1][0] - rv[0][0], ay = rv[1][1] - rv[0][1], az = rv[1][2] - rv[0][2];
    const bx = rv[2][0] - rv[0][0], by = rv[2][1] - rv[0][1], bz = rv[2][2] - rv[0][2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const shade = clamp(0.82 + 0.42 * (nx * light[0] + ny * light[1] + nz * light[2]), 0.58, 1.28);
    const pts = rv.map((v) => {
      const q = fl / Math.max(0.5, dist - v[2]);
      return [cx + v[0] * q * S, cy + v[1] * q * S];
    });
    items.push({ z: zAvg, pts, uv: t.uv, shade });
  }
  items.sort((a, b) => a.z - b.z);

  const expand = 0.008;
  for (const it of items) {
    const [A, B, C] = it.pts;
    const mx = (A[0] + B[0] + C[0]) / 3, my = (A[1] + B[1] + C[1]) / 3;
    const ex = (p) => [mx + (p[0] - mx) * (1 + expand), my + (p[1] - my) * (1 + expand)];
    const a = ex(A), b = ex(B), c = ex(C);
    if (Math.max(a[0], b[0], c[0]) < -10 || Math.min(a[0], b[0], c[0]) > RW + 10) continue;
    const U = it.uv.map((u) => [u[0] * texW, u[1] * texH]);
    const den = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]);
    if (Math.abs(den) < 1e-6) continue;
    const m11 = ((b[0] - a[0]) * (U[2][1] - U[0][1]) - (c[0] - a[0]) * (U[1][1] - U[0][1])) / den;
    const m12 = ((c[0] - a[0]) * (U[1][0] - U[0][0]) - (b[0] - a[0]) * (U[2][0] - U[0][0])) / den;
    const m21 = ((b[1] - a[1]) * (U[2][1] - U[0][1]) - (c[1] - a[1]) * (U[1][1] - U[0][1])) / den;
    const m22 = ((c[1] - a[1]) * (U[1][0] - U[0][0]) - (b[1] - a[1]) * (U[2][0] - U[0][0])) / den;
    const dx = a[0] - m11 * U[0][0] - m12 * U[0][1];
    const dy = a[1] - m21 * U[0][0] - m22 * U[0][1];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    ctx.clip();
    ctx.transform(m11, m21, m12, m22, dx, dy);
    ctx.drawImage(tex, 0, 0);
    ctx.restore();
    if (Math.abs(it.shade - 1) > 0.02) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = it.shade < 1 ? `rgba(0,0,0,${(1 - it.shade).toFixed(3)})` : `rgba(255,255,255,${((it.shade - 1) * 0.75).toFixed(3)})`;
      ctx.fillRect(Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.abs(Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0])), Math.abs(Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1])));
      ctx.restore();
    }
  }

  if (shape.wire) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1.2, Math.min(RW, RH) * 0.01);
    for (const [p0, p1] of shape.wire) {
      const a = rotatePoint(p0, rx, ry, rz), b = rotatePoint(p1, rx, ry, rz);
      const qa = fl / Math.max(0.5, dist - a[2]), qb = fl / Math.max(0.5, dist - b[2]);
      ctx.beginPath();
      ctx.moveTo(cx + a[0] * qa * S, cy + a[1] * qa * S);
      ctx.lineTo(cx + b[0] * qb * S, cy + b[1] * qb * S);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (rec.reflect) {
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.translate(0, RH * 1.02);
    ctx.scale(1, -1);
    ctx.drawImage(out, 0, RH * 0.42, RW, RH * 0.58, 0, RH * 0.42, RW, RH * 0.58);
    ctx.restore();
  }
  return out;
}
