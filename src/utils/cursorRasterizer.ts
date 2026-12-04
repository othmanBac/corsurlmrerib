/**
 * Parametric Analytic Anti-Aliased Software Rasterizer v2
 * Renders 28 silhouettes, 14 surface/energy motifs, and all 5 Windows cursor states
 * (normal, pointer, text, loading, precision) in canonical 64x64 space scaled to any DPI.
 */

import {
  applyVisualStyleToSpec,
  BUILTIN_CURSORS,
  CursorDesign,
  CursorStateKind,
  CursorVisualSpec,
  CursorVisualStyleId,
} from '../data/cursors';

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function hex(h: string, alpha = 255): RGBA {
  const clean = h.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return { r, g, b, a: alpha };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixColor(c1: RGBA, c2: RGBA, t: number): RGBA {
  const k = clamp(t, 0, 1);
  return {
    r: Math.round(lerp(c1.r, c2.r, k)),
    g: Math.round(lerp(c1.g, c2.g, k)),
    b: Math.round(lerp(c1.b, c2.b, k)),
    a: Math.round(lerp(c1.a, c2.a, k)),
  };
}

class PixelSurface {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly data: Uint8ClampedArray;

  constructor(size: number) {
    this.width = size;
    this.height = size;
    this.scale = size / 64;
    this.data = new Uint8ClampedArray(size * size * 4);
  }

  blendPixel(px: number, py: number, color: RGBA, coverage = 1): void {
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) return;
    const sa = (color.a / 255) * clamp(coverage, 0, 1);
    if (sa <= 0.002) return;

    const idx = (py * this.width + px) * 4;
    const da = this.data[idx + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0.0001) return;

    const invOutA = 1 / outA;
    this.data[idx] = Math.round((color.r * sa + this.data[idx] * da * (1 - sa)) * invOutA);
    this.data[idx + 1] = Math.round((color.g * sa + this.data[idx + 1] * da * (1 - sa)) * invOutA);
    this.data[idx + 2] = Math.round((color.b * sa + this.data[idx + 2] * da * (1 - sa)) * invOutA);
    this.data[idx + 3] = Math.round(outA * 255);
  }

  fillCircle(cx: number, cy: number, r: number, color: RGBA): void {
    const s = this.scale;
    const scx = cx * s;
    const scy = cy * s;
    const sr = r * s;
    const minX = Math.max(0, Math.floor(scx - sr - 2));
    const maxX = Math.min(this.width - 1, Math.ceil(scx + sr + 2));
    const minY = Math.max(0, Math.floor(scy - sr - 2));
    const maxY = Math.min(this.height - 1, Math.ceil(scy + sr + 2));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d = Math.hypot(x + 0.5 - scx, y + 0.5 - scy) - sr;
        const cov = clamp(0.5 - d, 0, 1);
        if (cov > 0) this.blendPixel(x, y, color, cov);
      }
    }
  }

  strokeCircle(cx: number, cy: number, r: number, strokeW: number, color: RGBA): void {
    const s = this.scale;
    const scx = cx * s;
    const scy = cy * s;
    const sr = r * s;
    const halfW = (strokeW * s) / 2;
    const minX = Math.max(0, Math.floor(scx - sr - halfW - 2));
    const maxX = Math.min(this.width - 1, Math.ceil(scx + sr + halfW + 2));
    const minY = Math.max(0, Math.floor(scy - sr - halfW - 2));
    const maxY = Math.min(this.height - 1, Math.ceil(scy + sr + halfW + 2));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dist = Math.abs(Math.hypot(x + 0.5 - scx, y + 0.5 - scy) - sr) - halfW;
        const cov = clamp(0.5 - dist, 0, 1);
        if (cov > 0) this.blendPixel(x, y, color, cov);
      }
    }
  }

  fillRect(x: number, y: number, w: number, h: number, color: RGBA): void {
    this.fillPolygon(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      color
    );
  }

  fillTaperedSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    r1: number,
    r2: number,
    colorOrShader: RGBA | ((u: number, sideSigned: number) => RGBA)
  ): void {
    const s = this.scale;
    const sx1 = x1 * s;
    const sy1 = y1 * s;
    const sx2 = x2 * s;
    const sy2 = y2 * s;
    const sr1 = r1 * s;
    const sr2 = r2 * s;

    const maxR = Math.max(sr1, sr2) + 2;
    const minX = Math.max(0, Math.floor(Math.min(sx1, sx2) - maxR));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(sx1, sx2) + maxR));
    const minY = Math.max(0, Math.floor(Math.min(sy1, sy2) - maxR));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(sy1, sy2) + maxR));

    const vx = sx2 - sx1;
    const vy = sy2 - sy1;
    const lenSq = vx * vx + vy * vy;
    const len = Math.sqrt(lenSq) || 1;
    const nx = -vy / len;
    const ny = vx / len;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5 - sx1;
        const py = y + 0.5 - sy1;
        const t = lenSq > 0 ? clamp((px * vx + py * vy) / lenSq, 0, 1) : 0;
        const projX = vx * t;
        const projY = vy * t;
        const dx = px - projX;
        const dy = py - projY;
        const dist = Math.hypot(dx, dy);
        const radius = lerp(sr1, sr2, t);
        const cov = clamp(0.5 - (dist - radius), 0, 1);
        if (cov > 0) {
          if (typeof colorOrShader === 'function') {
            const side = (dx * nx + dy * ny) / Math.max(0.5, radius);
            this.blendPixel(x, y, colorOrShader(t, side), cov);
          } else {
            this.blendPixel(x, y, colorOrShader, cov);
          }
        }
      }
    }
  }

  fillPolygon(
    pts: [number, number][],
    fill: RGBA | ((cx: number, cy: number) => RGBA)
  ): void {
    if (pts.length < 3) return;
    const s = this.scale;
    const scaled = pts.map(([x, y]) => [x * s, y * s] as [number, number]);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of scaled) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const x0 = Math.max(0, Math.floor(minX - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(maxX + 1));
    const y0 = Math.max(0, Math.floor(minY - 1));
    const y1 = Math.min(this.height - 1, Math.ceil(maxY + 1));

    const sub = 4;
    const invSubSq = 1 / (sub * sub);

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        let hits = 0;
        for (let sy = 0; sy < sub; sy++) {
          const sampleY = py + (sy + 0.5) / sub;
          for (let sx = 0; sx < sub; sx++) {
            const sampleX = px + (sx + 0.5) / sub;
            if (pointInPoly(sampleX, sampleY, scaled)) hits++;
          }
        }
        if (hits > 0) {
          const color =
            typeof fill === 'function' ? fill((px + 0.5) / s, (py + 0.5) / s) : fill;
          this.blendPixel(px, py, color, hits * invSubSq);
        }
      }
    }
  }

  strokePolyline(pts: [number, number][], width: number, color: RGBA, closed = false): void {
    const count = closed ? pts.length : pts.length - 1;
    const r = width / 2;
    for (let i = 0; i < count; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      this.fillTaperedSegment(x1, y1, x2, y2, r, r, color);
    }
  }

  applyDropShadow(offsetX = 1.4, offsetY = 1.9, blurPx = 1.4, opacity = 0.5): void {
    const w = this.width;
    const h = this.height;
    const ox = Math.round(offsetX * this.scale);
    const oy = Math.round(offsetY * this.scale);
    const r = Math.max(1, Math.round(blurPx * this.scale));

    const alphaMap = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = x - ox;
        const sy = y - oy;
        if (sx >= 0 && sy >= 0 && sx < w && sy < h) {
          alphaMap[y * w + x] = this.data[(sy * w + sx) * 4 + 3] / 255;
        }
      }
    }

    const tmp = new Float32Array(w * h);
    const kSize = r * 2 + 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          sum += alphaMap[y * w + clamp(x + k, 0, w - 1)];
        }
        tmp[y * w + x] = sum / kSize;
      }
    }
    const blurred = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          sum += tmp[clamp(y + k, 0, h - 1) * w + x];
        }
        blurred[y * w + x] = sum / kSize;
      }
    }

    for (let i = 0; i < w * h; i++) {
      const fgA = this.data[i * 4 + 3] / 255;
      const shA = clamp(blurred[i] * opacity, 0, 1);
      const outA = fgA + shA * (1 - fgA);
      if (outA <= 0.001) continue;
      const factor = fgA / outA;
      this.data[i * 4] = Math.round(this.data[i * 4] * factor);
      this.data[i * 4 + 1] = Math.round(this.data[i * 4 + 1] * factor);
      this.data[i * 4 + 2] = Math.round(this.data[i * 4 + 2] * factor);
      this.data[i * 4 + 3] = Math.round(outA * 255);
    }
  }
}

function pointInPoly(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function cubicPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number
): [number, number] {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return [
    mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0],
    mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1],
  ];
}

// ============================================================================
// SIGNATURE LONG LEATHER WHIP RENDERER
// ============================================================================
function drawWhip(
  s: PixelSurface,
  spec: CursorVisualSpec,
  frame: number,
  totalFrames: number
): void {
  const phase = totalFrames > 1 ? (frame / totalFrames) * Math.PI * 2 : 0;
  const wave = Math.sin(phase) * 0.8;
  const shimmerPos = totalFrames > 1 ? frame / totalFrames : 0.35;

  const isRoyalDark = spec.primaryHex.toLowerCase() !== '#5c2e17';
  const darkCrevice = isRoyalDark ? hex('#140826') : hex('#1C0B05');
  const midLeather = hex(spec.primaryHex);
  const warmLeather = isRoyalDark ? hex(spec.accentHex) : hex('#7C4223');
  const specLeather = isRoyalDark ? hex('#E9D5FF') : hex('#A8633C');
  const tipCol = hex(spec.accentHex);
  const metalHex = spec.auraHex ? hex(spec.auraHex) : hex('#C8954B');

  // Wrist loop
  s.strokeCircle(58.5, 57.5, 3.2, 1.3, darkCrevice);
  s.strokeCircle(58.3, 57.3, 3.2, 0.7, midLeather);

  const p0: [number, number] = [46.0, 45.0];
  const p1: [number, number] = [34.0 + wave * 0.5, 35.5 - wave * 0.4];
  const p2: [number, number] = [21.5 - wave * 0.8, 17.5 + wave * 0.7];
  const p3: [number, number] = [3.2, 3.2];

  const segments = 32;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a = cubicPoint(p0, p1, p2, p3, t0);
    const b = cubicPoint(p0, p1, p2, p3, t1);
    const r0 = lerp(2.25, 0.52, Math.pow(t0, 0.82));
    const r1 = lerp(2.25, 0.52, Math.pow(t1, 0.82));

    s.fillTaperedSegment(a[0], a[1], b[0], b[1], r0, r1, (u, side) => {
      const arcT = lerp(t0, t1, u);
      const braidFreq = 36;
      const braidA = Math.sin((arcT * braidFreq + side * 1.4) * Math.PI);
      const braidB = Math.sin((arcT * braidFreq - side * 1.4) * Math.PI);
      const braid = 0.5 + 0.5 * (braidA * braidB);
      const light = clamp(0.55 - side * 0.48, 0, 1);

      let col = mixColor(darkCrevice, midLeather, 0.35 + braid * 0.65);
      col = mixColor(col, warmLeather, light * (0.42 + braid * 0.38));

      const sheenDist = Math.abs(arcT - shimmerPos);
      if (sheenDist < 0.14 && light > 0.5) {
        col = mixColor(col, specLeather, (1 - sheenDist / 0.14) * 0.55);
      }

      if (arcT > 0.91) {
        col = mixColor(col, tipCol, clamp((arcT - 0.91) / 0.09, 0, 1) * 0.85);
      }
      return col;
    });
  }

  s.fillCircle(3.0, 3.0, 0.85, tipCol);
  s.fillCircle(2.9, 2.9, 0.42, hex('#FFFFFF'));

  // Handle
  s.fillTaperedSegment(46.2, 45.2, 56.8, 55.8, 3.0, 3.25, (u, side) => {
    const light = clamp(0.5 - side * 0.45, 0, 1);
    const ridge = Math.sin(u * Math.PI * 10) > 0.75 ? 0.25 : 0.75;
    let col = mixColor(darkCrevice, midLeather, ridge);
    col = mixColor(col, warmLeather, light * 0.55);
    if (Math.abs(side) < 0.18 && Math.sin(u * Math.PI * 12) > 0.3) {
      col = mixColor(col, specLeather, 0.6);
    }
    return col;
  });

  // Ferrule collar & butt cap
  s.fillTaperedSegment(44.8, 43.8, 47.0, 46.0, 2.7, 3.15, (_u, side) =>
    mixColor(hex('#3E2813'), metalHex, clamp(0.55 - side * 0.5, 0, 1))
  );
  s.fillTaperedSegment(56.0, 55.0, 57.8, 56.8, 3.2, 2.8, (_u, side) =>
    mixColor(hex('#3E2813'), metalHex, clamp(0.55 - side * 0.5, 0, 1))
  );
}

// ============================================================================
// MOTIF AURA OVERLAYS
// ============================================================================
function drawMotifOverlay(
  s: PixelSurface,
  spec: CursorVisualSpec,
  pulse: number,
  phase: number
): void {
  const aura = hex(spec.auraHex ?? spec.accentHex, Math.round(lerp(85, 180, pulse)));
  const softAura = hex(spec.auraHex ?? spec.accentHex, Math.round(lerp(35, 85, pulse)));
  const accent = hex(spec.accentHex);
  const brightWhite = hex('#FFFFFF', Math.round(lerp(90, 175, pulse)));

  switch (spec.motif) {
    case 'infinity-rings': {
      s.fillCircle(26, 26, lerp(16, 20, pulse), softAura);
      s.strokeCircle(26, 26, lerp(11, 14, pulse), 1.6, aura);
      s.strokeCircle(26, 26, lerp(16, 19, 1 - pulse), 1.1, hex(spec.secondaryHex, 140));
      s.fillCircle(26 + Math.cos(phase) * 13, 26 + Math.sin(phase) * 13, 1.8, brightWhite);
      break;
    }
    case 'lightning': {
      const jitter = Math.sin(phase * 2) * 2.4;
      s.fillCircle(22, 24, 15, softAura);
      s.strokePolyline(
        [
          [8, 18],
          [16 + jitter, 14],
          [14, 24],
          [24 - jitter, 20],
        ],
        2.4,
        aura
      );
      s.strokePolyline(
        [
          [8, 18],
          [16 + jitter, 14],
          [14, 24],
          [24 - jitter, 20],
        ],
        1.0,
        brightWhite
      );
      s.strokePolyline(
        [
          [24, 34],
          [32 + jitter, 30],
          [29, 41],
          [39 - jitter, 37],
        ],
        1.4,
        accent
      );
      break;
    }
    case 'flame': {
      s.fillCircle(24, 26, 17, softAura);
      for (let i = 0; i < 6; i++) {
        const t = (i / 6 + phase / (Math.PI * 2)) % 1;
        const fx = lerp(10, 42, t);
        const fy = lerp(12, 42, t) - Math.sin(t * Math.PI * 2 + phase) * 5.5;
        s.fillCircle(fx, fy, lerp(4.2, 1.4, t), aura);
        s.fillCircle(fx - 0.6, fy - 0.6, lerp(1.9, 0.7, t), brightWhite);
      }
      break;
    }
    case 'cursed-slash': {
      s.fillTaperedSegment(11, 35, 43, 9, 0.5, 2.2, aura);
      s.fillTaperedSegment(12, 34, 42, 10, 0.3, 1.0, accent);
      s.fillTaperedSegment(18, 43, 47, 17, 0.4, 1.5, aura);
      break;
    }
    case 'shadow-mist': {
      s.fillCircle(28, 28, lerp(15, 20, pulse), hex(spec.secondaryHex, 95));
      s.fillCircle(20, 20, lerp(10, 14, 1 - pulse), aura);
      s.fillCircle(34, 34, lerp(6, 9, pulse), hex('#09090B', 135));
      break;
    }
    case 'neon-glow': {
      s.fillCircle(24, 24, lerp(16, 21, pulse), softAura);
      s.fillCircle(20, 20, lerp(10, 14, pulse), aura);
      break;
    }
    case 'holo': {
      s.fillCircle(24, 24, lerp(14, 19, pulse), softAura);
      s.fillCircle(18 + Math.cos(phase) * 8, 22 + Math.sin(phase) * 8, 2.2, brightWhite);
      break;
    }
    case 'runes': {
      const rx = 26;
      const ry = 26;
      s.strokeCircle(rx, ry, 15, 1.1, softAura);
      for (let i = 0; i < 4; i++) {
        const a = phase + (i * Math.PI) / 2;
        s.fillCircle(rx + Math.cos(a) * 15, ry + Math.sin(a) * 15, 1.6, accent);
      }
      break;
    }
    case 'pixel-grid': {
      const pCol = hex(spec.accentHex, 150);
      s.fillRect(36, 12, 3.2, 3.2, pCol);
      s.fillRect(42, 18, 2.6, 2.6, aura);
      s.fillRect(14, 40, 2.8, 2.8, pCol);
      break;
    }
    case 'blood-drip': {
      s.fillTaperedSegment(12, 16, 12, 26 + pulse * 3, 0.8, 1.9, accent);
      s.fillCircle(12, 26 + pulse * 3, 1.4, brightWhite);
      s.fillTaperedSegment(22, 26, 22, 34 + (1 - pulse) * 3, 0.6, 1.6, accent);
      break;
    }
    default:
      break;
  }
}

// ============================================================================
// NORMAL SILHOUETTE DISPATCHER
// ============================================================================
function drawNormalSilhouette(
  s: PixelSurface,
  spec: CursorVisualSpec,
  frame: number,
  totalFrames: number
): void {
  const phase = totalFrames > 1 ? (frame / totalFrames) * Math.PI * 2 : 0;
  const pulse = 0.5 + 0.5 * Math.sin(phase);

  const pCol = hex(spec.primaryHex);
  const sCol = hex(spec.secondaryHex);
  const aCol = hex(spec.accentHex);
  const oCol = hex(spec.outlineHex ?? '#09090B');
  const specWhite = hex('#FFFFFF', 185);
  const specRim = mixColor(pCol, hex('#FFFFFF'), 0.55);

  // Background aura behind silhouette for glowing/fantasy/anime themes
  if (
    spec.motif === 'infinity-rings' ||
    spec.motif === 'shadow-mist' ||
    spec.motif === 'neon-glow' ||
    spec.motif === 'flame' ||
    spec.motif === 'holo' ||
    spec.motif === 'runes' ||
    spec.motif === 'pixel-grid'
  ) {
    drawMotifOverlay(s, spec, pulse, phase);
  }

  switch (spec.silhouette) {
    case 'whip': {
      drawWhip(s, spec, frame, totalFrames);
      break;
    }

    case 'arrow':
    case 'needle': {
      const isNeedle = spec.silhouette === 'needle';
      const outer: [number, number][] = isNeedle
        ? [
            [5, 4],
            [15, 44],
            [23, 27],
            [40, 20],
          ]
        : [
            [5, 4],
            [5, 48],
            [17, 37],
            [25, 53],
            [32, 50],
            [24, 34],
            [40, 34],
          ];
      const inner: [number, number][] = isNeedle
        ? [
            [7.5, 7.2],
            [15.8, 40.0],
            [22.4, 25.4],
            [36.5, 19.6],
          ]
        : [
            [7.4, 8.6],
            [7.4, 43.2],
            [17.4, 33.8],
            [25.4, 49.8],
            [29.4, 48.0],
            [21.4, 32.0],
            [35.2, 32.0],
          ];
      s.fillPolygon(outer, spec.motif === 'neon-glow' ? aCol : oCol);
      s.fillPolygon(inner, (x, y) => {
        // Directional 3D metallic facet + specular sheen sweep
        const bevel = clamp(0.5 + (x - y) * 0.045, 0, 1);
        const sheen = Math.exp(-Math.pow((x + y) / 64 - (0.35 + pulse * 0.45), 2) * 18) * 0.45;
        let base = mixColor(pCol, sCol, bevel);
        if (spec.motif === 'holo') {
          base = mixColor(base, aCol, 0.5 + 0.5 * Math.sin((x + y) * 0.16 + phase));
        } else if (spec.motif === 'damascus') {
          base = mixColor(base, sCol, 0.5 + 0.5 * Math.sin((x - y) * 0.7));
        }
        return mixColor(base, specWhite, sheen);
      });
      // Crisp 3D rim reflection along leading edge + bright precision tip gem
      s.fillTaperedSegment(7.8, 8.8, 7.8, 39, 0.95, 0.45, specRim);
      s.fillTaperedSegment(8.2, 8.8, isNeedle ? 34 : 33, isNeedle ? 19.5 : 31.8, 0.85, 0.4, aCol);
      s.fillCircle(9.0, 10.8, 1.6, aCol);
      s.fillCircle(8.4, 9.8, 0.85, specWhite);
      break;
    }

    case 'crystal3d': {
      const leftFace: [number, number][] = [
        [4, 4],
        [15, 46],
        [24, 28],
      ];
      const rightFace: [number, number][] = [
        [4, 4],
        [24, 28],
        [44, 19],
      ];
      const bottomFace: [number, number][] = [
        [15, 46],
        [34, 49],
        [24, 28],
      ];
      const farFace: [number, number][] = [
        [24, 28],
        [34, 49],
        [44, 19],
      ];
      s.fillPolygon(leftFace, (_x, y) => mixColor(specRim, pCol, clamp((y - 4) / 42, 0, 1)));
      s.fillPolygon(rightFace, (x, _y) => mixColor(pCol, sCol, clamp((x - 4) / 40, 0, 1)));
      s.fillPolygon(bottomFace, mixColor(pCol, aCol, 0.45 + pulse * 0.25));
      s.fillPolygon(farFace, mixColor(sCol, oCol, 0.35));
      s.strokePolyline(
        [
          [4, 4],
          [15, 46],
          [34, 49],
          [44, 19],
        ],
        1.4,
        aCol,
        true
      );
      s.fillTaperedSegment(4, 4, 24, 28, 1.0, 0.6, specWhite);
      s.fillCircle(24, 28, 3.0, aCol);
      s.fillCircle(23.5, 27.2, 1.4, specWhite);
      break;
    }

    case 'katana': {
      const blade: [number, number][] = [
        [4, 4],
        [34, 40],
        [40, 34],
        [10, 5],
      ];
      s.fillPolygon(blade, (x, y) => {
        const ridge = x < y ? 0.22 : 0.78;
        const sheen = Math.exp(-Math.pow((x + y) / 70 - (0.3 + pulse * 0.5), 2) * 14) * 0.55;
        let base =
          spec.motif === 'damascus'
            ? mixColor(pCol, sCol, 0.5 + 0.5 * Math.sin((x + y) * 1.4))
            : mixColor(pCol, sCol, ridge);
        return mixColor(base, specWhite, sheen);
      });
      s.strokePolyline(blade, 1.0, aCol, true);
      s.fillTaperedSegment(5.5, 5.2, 37, 36.5, 0.55, 0.35, specWhite);
      // Tsuba guard & diamond tsuka-ito wrapped hilt
      s.fillTaperedSegment(32, 43, 43, 32, 2.5, 2.5, (_u, side) =>
        mixColor(oCol, aCol, clamp(0.55 - side * 0.5, 0, 1))
      );
      s.fillTaperedSegment(38, 38, 55, 55, 2.6, 2.8, (u, side) => {
        const wrap = Math.sin(u * Math.PI * 10) > 0 ? aCol : pCol;
        return mixColor(oCol, wrap, clamp(0.65 - side * 0.4, 0, 1));
      });
      s.fillCircle(55.5, 55.5, 2.5, aCol);
      break;
    }

    case 'broadsword': {
      const leftH: [number, number][] = [
        [4, 4],
        [31, 37],
        [36, 36],
      ];
      const rightH: [number, number][] = [
        [4, 4],
        [36, 36],
        [37, 31],
      ];
      s.fillPolygon(leftH, (_x, y) => mixColor(specRim, pCol, clamp(y / 40, 0, 1)));
      s.fillPolygon(rightH, (x, _y) => mixColor(sCol, oCol, clamp(x / 55, 0, 0.55)));
      // Fuller groove reflection down center
      s.fillTaperedSegment(6, 6, 34, 34, 0.9, 0.7, specWhite);
      s.strokePolyline(
        [
          [4, 4],
          [31, 37],
          [37, 31],
        ],
        1.2,
        oCol,
        true
      );
      s.fillTaperedSegment(26, 46, 46, 26, 2.5, 2.5, (_u, side) =>
        mixColor(oCol, aCol, clamp(0.6 - side * 0.5, 0, 1))
      );
      s.fillTaperedSegment(36, 36, 52, 52, 2.3, 2.4, pCol);
      s.fillCircle(54, 54, 4.0, aCol);
      s.fillCircle(53, 53, 1.5, specWhite);
      break;
    }

    case 'kunai': {
      s.strokeCircle(51, 51, 5.2, 2.0, oCol);
      s.strokeCircle(51, 51, 5.0, 1.1, sCol);
      s.fillTaperedSegment(33, 33, 47, 47, 2.2, 2.4, (u) =>
        Math.sin(u * Math.PI * 8) > 0 ? aCol : pCol
      );
      s.fillPolygon(
        [
          [4, 4],
          [20, 32],
          [34, 34],
        ],
        pCol
      );
      s.fillPolygon(
        [
          [4, 4],
          [34, 34],
          [32, 20],
        ],
        sCol
      );
      s.strokePolyline(
        [
          [4, 4],
          [20, 32],
          [34, 34],
          [32, 20],
        ],
        1.3,
        aCol,
        true
      );
      break;
    }

    case 'dagger': {
      const dag: [number, number][] = [
        [4, 4],
        [18, 35],
        [27, 27],
        [35, 18],
      ];
      s.fillPolygon(dag, (x, y) => (x < y ? pCol : sCol));
      s.strokePolyline(dag, 1.3, aCol, true);
      s.fillTaperedSegment(19, 37, 37, 19, 1.9, 1.9, aCol);
      s.fillTaperedSegment(28, 28, 49, 49, 2.2, 2.5, pCol);
      s.fillCircle(51, 51, 3.3, aCol);
      break;
    }

    case 'spear':
    case 'trident': {
      s.fillTaperedSegment(16, 16, 55, 55, 1.9, 2.2, pCol);
      const head: [number, number][] = [
        [4, 4],
        [14, 28],
        [21, 21],
        [28, 14],
      ];
      s.fillPolygon(head, sCol);
      s.strokePolyline(head, 1.2, aCol, true);
      if (spec.silhouette === 'trident') {
        s.fillTaperedSegment(8, 22, 20, 32, 1.5, 1.0, aCol);
        s.fillTaperedSegment(22, 8, 32, 20, 1.5, 1.0, aCol);
      }
      s.fillCircle(21, 21, 2.4, aCol);
      break;
    }

    case 'axe': {
      s.fillTaperedSegment(14, 14, 55, 55, 2.2, 2.5, pCol);
      const axeBlade: [number, number][] = [
        [5, 5],
        [26, 10],
        [34, 24],
        [20, 32],
      ];
      s.fillPolygon(axeBlade, sCol);
      s.strokePolyline(axeBlade, 1.4, aCol, true);
      break;
    }

    case 'scythe': {
      s.fillTaperedSegment(18, 18, 55, 55, 2.1, 2.5, pCol);
      const scytheCurve: [number, number][] = [
        [4, 5],
        [24, 7],
        [41, 18],
        [24, 19],
        [14, 14],
      ];
      s.fillPolygon(scytheCurve, sCol);
      s.strokePolyline(scytheCurve, 1.3, aCol, true);
      break;
    }

    case 'chainsaw': {
      // Saw bar
      s.fillTaperedSegment(6, 6, 38, 38, 4.2, 5.2, pCol);
      // Toothed chain edge
      for (let i = 0; i < 8; i++) {
        const t = i / 8;
        const tx = lerp(7, 36, t);
        const ty = lerp(7, 36, t);
        const jitter = (i + frame) % 2 === 0 ? 1.4 : 0.6;
        s.fillCircle(tx + 3.2 * jitter, ty - 2.2 * jitter, 1.4, aCol);
        s.fillCircle(tx - 2.2 * jitter, ty + 3.2 * jitter, 1.4, aCol);
      }
      // Orange motor housing + ripcord ring
      s.fillCircle(42, 42, 7.5, sCol);
      s.strokeCircle(53, 53, 4.0, 1.6, aCol);
      break;
    }

    case 'pickaxe': {
      // Voxel pickaxe handle
      for (let i = 3; i < 14; i++) {
        const p = i * 3.8;
        s.fillRect(p, p, 4.2, 4.2, sCol);
      }
      // Diamond/voxel curved pick head
      const blocks: [number, number][] = [
        [4, 4],
        [8, 4],
        [12, 4],
        [16, 4],
        [20, 6],
        [24, 9],
        [4, 8],
        [4, 12],
        [4, 16],
        [6, 20],
        [9, 24],
        [8, 8],
        [12, 8],
        [8, 12],
      ];
      for (const [bx, by] of blocks) {
        s.fillRect(bx, by, 4.4, 4.4, pCol);
        s.fillRect(bx + 0.8, by + 0.8, 2.2, 2.2, aCol);
      }
      break;
    }

    case 'karambit': {
      s.strokeCircle(49, 49, 6.2, 2.6, aCol);
      const pts: [number, number][] = [
        [5, 4],
        [15, 22],
        [29, 36],
        [44, 45],
        [47, 41],
        [33, 28],
        [19, 14],
      ];
      s.fillPolygon(pts, (x, y) =>
        mixColor(pCol, sCol, clamp((x - y + 10) / 20, 0, 1))
      );
      s.strokePolyline(pts, 1.2, aCol, true);
      break;
    }

    case 'bow': {
      s.fillTaperedSegment(4, 4, 48, 48, 0.8, 1.5, sCol);
      s.fillPolygon(
        [
          [4, 4],
          [11, 20],
          [20, 11],
        ],
        aCol
      );
      s.strokePolyline(
        [
          [12, 34],
          [24, 24],
          [34, 12],
        ],
        2.2,
        pCol
      );
      break;
    }

    case 'feather':
    case 'quill': {
      for (let i = 0; i < 18; i++) {
        const t = i / 18;
        const x = lerp(5, 50, t);
        const y = lerp(4, 51, t) + Math.sin(t * Math.PI) * -4;
        const r = lerp(0.8, 5.2, Math.sin(t * Math.PI * 0.85));
        s.fillCircle(x, y, r, mixColor(sCol, pCol, t));
      }
      s.fillTaperedSegment(5, 4, 54, 55, 0.7, 1.2, aCol);
      break;
    }

    case 'claw':
    case 'fang': {
      const p0: [number, number] = [4, 4];
      const p1: [number, number] = [14, 28];
      const p2: [number, number] = [28, 42];
      const p3: [number, number] = [48, 52];
      for (let i = 0; i < 20; i++) {
        const t0 = i / 20;
        const t1 = (i + 1) / 20;
        const a = cubicPoint(p0, p1, p2, p3, t0);
        const b = cubicPoint(p0, p1, p2, p3, t1);
        const r0 = lerp(0.7, 5.2, Math.pow(t0, 0.9));
        const r1 = lerp(0.7, 5.2, Math.pow(t1, 0.9));
        s.fillTaperedSegment(a[0], a[1], b[0], b[1], r0, r1, (u, side) => {
          const t = lerp(t0, t1, u);
          if (t < 0.25) return aCol;
          return mixColor(sCol, pCol, clamp(0.5 - side * 0.45, 0, 1));
        });
      }
      break;
    }

    case 'eye': {
      const eyeOuter: [number, number][] = [
        [5, 5],
        [24, 12],
        [44, 34],
        [14, 38],
      ];
      s.fillPolygon(eyeOuter, pCol);
      s.strokePolyline(eyeOuter, 1.5, sCol, true);
      s.fillCircle(23, 24, 7.5, sCol);
      s.fillTaperedSegment(23, 17, 23, 31, 1.4, 1.4, aCol);
      break;
    }

    case 'skull': {
      s.fillCircle(22, 22, 13, pCol);
      s.fillRect(15, 28, 14, 10, pCol);
      s.strokeCircle(22, 22, 13, 1.4, sCol);
      s.fillCircle(17, 21, 3.2, aCol);
      s.fillCircle(27, 21, 3.2, aCol);
      // Pointing fang tip top-left
      s.fillPolygon(
        [
          [4, 4],
          [11, 20],
          [20, 11],
        ],
        sCol
      );
      break;
    }

    case 'lightning': {
      const bolt: [number, number][] = [
        [4, 4],
        [20, 26],
        [14, 30],
        [34, 48],
        [26, 28],
        [33, 24],
      ];
      s.fillPolygon(bolt, sCol);
      s.strokePolyline(bolt, 1.4, aCol, true);
      break;
    }

    case 'ring': {
      s.strokeCircle(32, 32, 16, 2.4, pCol);
      s.strokeCircle(32, 32, 16, 1.2, sCol);
      s.fillTaperedSegment(32, 8, 32, 20, 1.3, 0.9, sCol);
      s.fillTaperedSegment(32, 44, 32, 56, 0.9, 1.3, sCol);
      s.fillTaperedSegment(8, 32, 20, 32, 1.3, 0.9, sCol);
      s.fillTaperedSegment(44, 32, 56, 32, 0.9, 1.3, sCol);
      s.fillCircle(32, 32, 3.0, aCol);
      break;
    }

    case 'gauntlet': {
      const fist: [number, number][] = [
        [5, 5],
        [14, 38],
        [30, 44],
        [46, 34],
        [38, 16],
      ];
      s.fillPolygon(fist, pCol);
      s.strokePolyline(fist, 1.6, sCol, true);
      s.fillCircle(11, 11, 3.0, aCol);
      s.fillTaperedSegment(24, 34, 50, 52, 3.5, 4.0, sCol);
      break;
    }

    case 'orb': {
      const spearTip: [number, number][] = [
        [4, 4],
        [14, 28],
        [28, 14],
      ];
      s.fillPolygon(spearTip, sCol);
      s.strokePolyline(spearTip, 1.2, aCol, true);
      s.fillCircle(28, 28, 10.5, pCol);
      s.strokeCircle(28, 28, 10.5, 1.6, sCol);
      s.fillCircle(28, 28, lerp(4.0, 5.8, pulse), aCol);
      break;
    }

    case 'wing': {
      const w1: [number, number][] = [
        [5, 4],
        [18, 44],
        [29, 34],
        [22, 21],
      ];
      const w2: [number, number][] = [
        [5, 4],
        [22, 21],
        [39, 27],
        [46, 17],
      ];
      s.fillPolygon(w1, pCol);
      s.fillPolygon(w2, sCol);
      s.strokePolyline(w1, 1.3, aCol, true);
      s.strokePolyline(w2, 1.3, aCol, true);
      break;
    }

    case 'staff': {
      s.fillTaperedSegment(16, 16, 54, 54, 2.0, 2.5, pCol);
      s.fillTaperedSegment(14, 14, 21, 21, 3.0, 2.6, sCol);
      const gem: [number, number][] = [
        [4, 4],
        [10, 20],
        [18, 18],
        [20, 10],
      ];
      s.fillPolygon(gem, aCol);
      s.strokePolyline(gem, 1.2, sCol, true);
      break;
    }
  }

  // Add subtle front motif detail (lightning / runes / blood-drip)
  if (
    spec.motif === 'lightning' ||
    spec.motif === 'cursed-slash' ||
    spec.motif === 'blood-drip'
  ) {
    drawMotifOverlay(s, spec, pulse, phase);
  }
}

// ============================================================================
// OTHER 14 POINTER STATES (ALL 15 WINDOWS CURSOR ROLES)
// ============================================================================
function drawSmallArrowHelper(
  s: PixelSurface,
  pCol: RGBA,
  sCol: RGBA,
  aCol: RGBA,
  oCol: RGBA,
  scale = 0.62,
  ox = 0,
  oy = 0
): void {
  const pts: [number, number][] = [
    [5, 4],
    [5, 42],
    [15, 32],
    [22, 46],
    [28, 43],
    [21, 29],
    [34, 29],
  ].map(([x, y]) => [ox + x * scale, oy + y * scale] as [number, number]);

  const inner: [number, number][] = [
    [7.2, 8.2],
    [7.2, 37.5],
    [15.4, 29.5],
    [22.2, 43.2],
    [25.6, 41.6],
    [18.8, 27.6],
    [30.0, 27.6],
  ].map(([x, y]) => [ox + x * scale, oy + y * scale] as [number, number]);

  s.fillPolygon(pts, oCol);
  s.fillPolygon(inner, (x, y) => mixColor(pCol, sCol, clamp(0.45 + (x - y) * 0.04, 0, 1)));
  s.fillCircle(ox + 8.5 * scale, oy + 10 * scale, Math.max(0.8, 1.4 * scale), aCol);
}

function drawDoubleHeadArrow(
  s: PixelSurface,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pCol: RGBA,
  sCol: RGBA,
  aCol: RGBA,
  oCol: RGBA,
  pulse: number
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  // Outline shaft + heads
  s.fillTaperedSegment(x1 + ux * 6, y1 + uy * 6, x2 - ux * 6, y2 - uy * 6, 3.0, 3.0, oCol);
  const headSize = 8.5;
  const wing = 6.8;

  const h1: [number, number][] = [
    [x1, y1],
    [x1 + ux * headSize + nx * wing, y1 + uy * headSize + ny * wing],
    [x1 + ux * headSize - nx * wing, y1 + uy * headSize - ny * wing],
  ];
  const h2: [number, number][] = [
    [x2, y2],
    [x2 - ux * headSize + nx * wing, y2 - uy * headSize + ny * wing],
    [x2 - ux * headSize - nx * wing, y2 - uy * headSize - ny * wing],
  ];
  s.strokePolyline(h1, 2.6, oCol, true);
  s.strokePolyline(h2, 2.6, oCol, true);

  // Inner metallic shaft + heads
  s.fillTaperedSegment(x1 + ux * 6, y1 + uy * 6, x2 - ux * 6, y2 - uy * 6, 1.7, 1.7, (_u, side) =>
    mixColor(pCol, sCol, clamp(0.5 - side * 0.45, 0, 1))
  );
  s.fillPolygon(h1, mixColor(pCol, sCol, 0.35));
  s.fillPolygon(h2, mixColor(pCol, sCol, 0.65));
  s.strokePolyline(h1, 1.0, aCol, true);
  s.strokePolyline(h2, 1.0, aCol, true);

  // Center glowing jewel
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  s.fillCircle(cx, cy, lerp(2.6, 3.6, pulse), aCol);
  s.fillCircle(cx - 0.5, cy - 0.5, 1.1, hex('#FFFFFF', 220));
}

function drawCuteSparkleAccent(s: PixelSurface, x: number, y: number, col: RGBA, size = 2.6): void {
  s.fillTaperedSegment(x - size, y, x + size, y, 0.4, 0.4, col);
  s.fillTaperedSegment(x, y - size, x, y + size, 0.4, 0.4, col);
  s.fillCircle(x, y, size * 0.38, hex('#FFFFFF', 220));
}

function drawStateVariant(
  s: PixelSurface,
  spec: CursorVisualSpec,
  stateKind: CursorStateKind,
  frame: number,
  totalFrames: number,
  styleId?: CursorVisualStyleId
): void {
  const phase = totalFrames > 1 ? (frame / totalFrames) * Math.PI * 2 : 0;
  const pulse = 0.5 + 0.5 * Math.sin(phase);
  const pCol = hex(spec.primaryHex);
  const sCol = hex(spec.secondaryHex);
  const aCol = hex(spec.accentHex);
  const oCol = hex(spec.outlineHex ?? '#09090B');
  const aura = hex(spec.auraHex ?? spec.accentHex, Math.round(lerp(95, 165, pulse)));
  const isCute = styleId === 'cute' || spec.primaryHex.toLowerCase() === '#f9a8d4';

  if (stateKind === 'pointer') {
    const handOutline: [number, number][] = [
      [15, 4],
      [21, 4],
      [22, 21],
      [29, 19],
      [34, 22],
      [40, 23],
      [45, 27],
      [44, 47],
      [37, 54],
      [20, 54],
      [11, 38],
      [14, 31],
      [15, 31],
    ];
    s.fillPolygon(handOutline, (x, y) =>
      mixColor(pCol, oCol, clamp((x + y) / 96, 0.18, 0.78))
    );
    s.strokePolyline(handOutline, 1.5, sCol, true);
    s.fillTaperedSegment(18, 7, 18, 28, 2.4, 2.4, (_u, side) =>
      mixColor(pCol, aCol, clamp(0.4 - side * 0.4, 0, 1))
    );
    s.fillCircle(30, 36, 9, pCol);
    s.fillCircle(28, 34, 4.5, hex('#FFFFFF', 65));
    s.fillCircle(18, 6.5, lerp(4.2, 5.6, pulse), aura);
    s.fillCircle(18, 6.5, 2.5, aCol);
    s.fillCircle(17.5, 6.0, 1.0, hex('#FFFFFF', 220));
    if (isCute) drawCuteSparkleAccent(s, 46, 15, hex('#FDE047'), 3.2);
    return;
  }

  if (stateKind === 'text') {
    // Practical, crisp, thin and readable I-Beam at (32, 32)
    s.fillTaperedSegment(22, 10, 42, 10, 2.0, 2.0, oCol);
    s.fillTaperedSegment(22, 54, 42, 54, 2.0, 2.0, oCol);
    s.fillTaperedSegment(32, 10, 32, 54, 2.1, 2.1, oCol);

    s.fillTaperedSegment(23, 10, 41, 10, 1.15, 1.15, sCol);
    s.fillTaperedSegment(23, 54, 41, 54, 1.15, 1.15, sCol);
    s.fillTaperedSegment(32, 11, 32, 53, 1.1, 1.1, pCol);
    s.fillCircle(32, 32, 2.2, aCol);
    s.fillCircle(32, 32, 0.9, hex('#FFFFFF', 210));
    return;
  }

  if (stateKind === 'working') {
    // Working in Background: crisp mini arrow (6,5) + rotating orbital badge (39, 39)
    drawSmallArrowHelper(s, pCol, sCol, aCol, oCol, 0.72, 1, 1);
    const rx = 41;
    const ry = 41;
    s.fillCircle(rx, ry, 14, hex(spec.auraHex ?? spec.accentHex, 42));
    s.strokeCircle(rx, ry, 11.5, 3.0, oCol);
    s.strokeCircle(rx, ry, 11.5, 1.6, hex(spec.primaryHex, 200));
    for (let i = 0; i < 5; i++) {
      const ang = phase + (i / 5) * Math.PI * 1.45;
      s.fillCircle(
        rx + Math.cos(ang) * 11.5,
        ry + Math.sin(ang) * 11.5,
        lerp(1.2, 2.7, i / 4),
        i === 4 ? aCol : sCol
      );
    }
    s.fillCircle(rx, ry, 2.4, aCol);
    return;
  }

  if (stateKind === 'loading') {
    // Busy / Loading: 8-frame Animated Orbital Ring, sparks & glowing core
    s.fillCircle(32, 32, lerp(20, 23, pulse), hex(spec.auraHex ?? spec.accentHex, 36));
    s.strokeCircle(32, 32, 19, 4.2, hex('#09090B', 200));
    s.strokeCircle(32, 32, 19, 2.2, hex(spec.primaryHex, 190));
    for (let i = 0; i < 6; i++) {
      const ang = phase + (i / 6) * Math.PI * 1.45;
      const x = 32 + Math.cos(ang) * 19;
      const y = 32 + Math.sin(ang) * 19;
      const r = lerp(1.6, 3.8, i / 5);
      s.fillCircle(x, y, r, i === 5 ? aCol : sCol);
    }
    s.fillCircle(32, 32, lerp(4.4, 7.0, pulse), aura);
    s.fillCircle(32, 32, 3.1, aCol);
    s.fillCircle(31.2, 31.2, 1.2, hex('#FFFFFF', 230));
    if (isCute) drawCuteSparkleAccent(s, 32, 32, hex('#FFFFFF'), 4.2);
    return;
  }

  if (stateKind === 'precision') {
    // Precision Crosshair Reticle with clear open center at (32, 32)
    s.strokeCircle(32, 32, 17.5, 2.8, oCol);
    s.strokeCircle(32, 32, 17.5, 1.35, sCol);
    s.fillTaperedSegment(32, 6, 32, 23, 1.6, 0.9, sCol);
    s.fillTaperedSegment(32, 41, 32, 58, 0.9, 1.6, sCol);
    s.fillTaperedSegment(6, 32, 23, 32, 1.6, 0.9, sCol);
    s.fillTaperedSegment(41, 32, 58, 32, 0.9, 1.6, sCol);
    s.fillCircle(32, 32, 3.6, aura);
    s.fillCircle(32, 32, 1.6, aCol);
    s.fillCircle(32, 32, 0.7, hex('#FFFFFF', 240));
    return;
  }

  if (stateKind === 'help') {
    drawSmallArrowHelper(s, pCol, sCol, aCol, oCol, 0.72, 1, 1);
    const cx = 42;
    const cy = 40;
    s.fillCircle(cx, cy, 13.5, hex(spec.auraHex ?? spec.accentHex, 44));
    s.fillCircle(cx, cy, 10.5, oCol);
    s.strokeCircle(cx, cy, 10.5, 1.4, aCol);
    // Stylized '?' glyph
    s.strokePolyline(
      [
        [cx - 3.6, cy - 3.8],
        [cx - 1.5, cy - 6.2],
        [cx + 2.2, cy - 6.0],
        [cx + 3.8, cy - 3.2],
        [cx + 0.4, cy + 0.4],
        [cx + 0.2, cy + 2.6],
      ],
      2.1,
      hex('#FFFFFF', 240)
    );
    s.fillCircle(cx + 0.2, cy + 6.2, 1.35, aCol);
    return;
  }

  if (stateKind === 'move') {
    s.fillCircle(32, 32, 11, hex(spec.auraHex ?? spec.accentHex, 42));
    drawDoubleHeadArrow(s, 32, 8, 32, 56, pCol, sCol, aCol, oCol, pulse);
    drawDoubleHeadArrow(s, 8, 32, 56, 32, pCol, sCol, aCol, oCol, pulse);
    s.fillCircle(32, 32, 4.2, aCol);
    s.fillCircle(31.5, 31.5, 1.5, hex('#FFFFFF', 225));
    return;
  }

  if (stateKind === 'vert') {
    s.fillCircle(32, 32, 10, hex(spec.auraHex ?? spec.accentHex, 36));
    drawDoubleHeadArrow(s, 32, 8, 32, 56, pCol, sCol, aCol, oCol, pulse);
    return;
  }

  if (stateKind === 'horz') {
    s.fillCircle(32, 32, 10, hex(spec.auraHex ?? spec.accentHex, 36));
    drawDoubleHeadArrow(s, 8, 32, 56, 32, pCol, sCol, aCol, oCol, pulse);
    return;
  }

  if (stateKind === 'dgn1') {
    s.fillCircle(32, 32, 10, hex(spec.auraHex ?? spec.accentHex, 36));
    drawDoubleHeadArrow(s, 11, 11, 53, 53, pCol, sCol, aCol, oCol, pulse);
    return;
  }

  if (stateKind === 'dgn2') {
    s.fillCircle(32, 32, 10, hex(spec.auraHex ?? spec.accentHex, 36));
    drawDoubleHeadArrow(s, 53, 11, 11, 53, pCol, sCol, aCol, oCol, pulse);
    return;
  }

  if (stateKind === 'universal') {
    // 8-point Omni-Directional Universal Resize Compass
    s.fillCircle(32, 32, 16, hex(spec.auraHex ?? spec.accentHex, 38));
    s.strokeCircle(32, 32, 12.5, 2.2, oCol);
    s.strokeCircle(32, 32, 12.5, 1.2, aCol);
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const dist = i % 2 === 0 ? 23 : 19;
      const tx = 32 + Math.cos(ang) * dist;
      const ty = 32 + Math.sin(ang) * dist;
      const bx = 32 + Math.cos(ang) * 11;
      const by = 32 + Math.sin(ang) * 11;
      s.fillTaperedSegment(bx, by, tx, ty, 2.4, 0.7, i % 2 === 0 ? sCol : aCol);
    }
    s.fillCircle(32, 32, 4.5, pCol);
    s.fillCircle(32, 32, 2.2, aCol);
    return;
  }

  if (stateKind === 'alternate') {
    // Alternate Upward Arrow with hotspot at (32, 5)
    const outer: [number, number][] = [
      [32, 5],
      [15, 28],
      [25, 28],
      [25, 56],
      [39, 56],
      [39, 28],
      [49, 28],
    ];
    const inner: [number, number][] = [
      [32, 9],
      [19, 25.5],
      [27.5, 25.5],
      [27.5, 53.5],
      [36.5, 53.5],
      [36.5, 25.5],
      [45, 25.5],
    ];
    s.fillPolygon(outer, oCol);
    s.fillPolygon(inner, (x, _y) => mixColor(pCol, sCol, clamp((x - 19) / 26, 0, 1)));
    s.fillTaperedSegment(32, 10, 32, 51, 1.1, 1.1, aCol);
    s.fillCircle(32, 12, 1.6, hex('#FFFFFF', 220));
    return;
  }

  if (stateKind === 'unavailable') {
    // Unavailable Prohibition Shield with subtle red/dark aura
    const redGlow = hex('#EF4444', Math.round(lerp(55, 100, pulse)));
    s.fillCircle(32, 32, 21, redGlow);
    s.strokeCircle(32, 32, 17, 5.4, oCol);
    s.strokeCircle(32, 32, 17, 3.2, mixColor(hex('#DC2626'), aCol, 0.35));
    s.fillTaperedSegment(20, 20, 44, 44, 2.8, 2.8, oCol);
    s.fillTaperedSegment(20, 20, 44, 44, 1.7, 1.7, mixColor(hex('#EF4444'), sCol, 0.3));
    if (isCute) drawCuteSparkleAccent(s, 46, 17, hex('#F9A8D4'), 2.8);
  }
}

// ============================================================================
// PUBLIC RENDER ENTRYPOINT
// ============================================================================
export function renderCursorFrame(
  cursorOrId: string | CursorDesign | CursorVisualSpec,
  size: number,
  frameIndex = 0,
  totalFrames = 1,
  stateKind: CursorStateKind = 'normal',
  styleId?: CursorVisualStyleId
): Uint8ClampedArray {
  let rawSpec: CursorVisualSpec;

  if (typeof cursorOrId === 'string') {
    const found = BUILTIN_CURSORS.find((c) => c.id === cursorOrId);
    rawSpec = found?.visual ?? {
      silhouette: 'arrow',
      primaryHex: '#27272A',
      secondaryHex: '#09090B',
      accentHex: '#DC2626',
      motif: 'none',
    };
  } else if ('visual' in cursorOrId) {
    rawSpec = cursorOrId.visual;
  } else {
    rawSpec = cursorOrId;
  }

  const spec = applyVisualStyleToSpec(rawSpec, styleId);
  const s = new PixelSurface(size);
  if (stateKind === 'normal') {
    drawNormalSilhouette(s, spec, frameIndex, totalFrames);
    if (styleId === 'cute') {
      drawCuteSparkleAccent(s, 44, 18, hex('#FDE047'), 3.4);
      drawCuteSparkleAccent(s, 18, 48, hex('#F9A8D4'), 2.6);
    }
  } else {
    drawStateVariant(s, spec, stateKind, frameIndex, totalFrames, styleId);
  }
  s.applyDropShadow(1.4, 2.0, 1.4, 0.52);
  return s.data;
}
