import { ArenaTarget, WhipSimulation, WhipVfxTheme } from './whipPhysics';

export interface WhipRenderOptions {
  showPath: boolean;
  vfxIntensity: number; // 0..1.5
  isOverlayMode?: boolean;
  whipModeActive: boolean;
  vfxTheme?: WhipVfxTheme;
}

export function renderWhipScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sim: WhipSimulation,
  targets: ArenaTarget[],
  opts: WhipRenderOptions
): void {
  ctx.clearRect(0, 0, width, height);

  ctx.save();

  // Apply arena-local camera shake (only when inside arena, never shakes webpage)
  if (!opts.isOverlayMode && sim.cameraShake > 0.15) {
    const sx = (Math.random() - 0.5) * sim.cameraShake * 2;
    const sy = (Math.random() - 0.5) * sim.cameraShake * 2;
    ctx.translate(sx, sy);
  }

  // 1. Arena Backdrop & Perspective Floor (skip in transparent site-wide overlay mode)
  if (!opts.isOverlayMode) {
    drawArenaBackdrop(ctx, width, height, sim);
    drawArenaTargets(ctx, targets);
  }

  // 2. Last Strike Path History (if toggled)
  if (opts.showPath && sim.lastStrikePath.length > 2) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sim.lastStrikePath[0].x, sim.lastStrikePath[0].y);
    for (let i = 1; i < sim.lastStrikePath.length; i++) {
      ctx.lineTo(sim.lastStrikePath[i].x, sim.lastStrikePath[i].y);
    }
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Motion Blur & Luminous Velocity Trail
  if (opts.vfxIntensity > 0.05 && sim.tipTrail.length > 1) {
    drawWhipTrail(ctx, sim, opts.vfxIntensity, opts.vfxTheme ?? 'classic');
  }

  // 4. Motion Blur Ghost Whip (when tip moves at high speed)
  const tip = sim.nodes[sim.nodes.length - 1];
  const tipSpeed = tip ? Math.hypot(tip.x - tip.prevX, tip.y - tip.prevY) : 0;
  if (opts.vfxIntensity > 0.2 && tipSpeed > 11) {
    drawMotionBlurGhost(ctx, sim, Math.min(0.32, (tipSpeed - 10) * 0.015 * opts.vfxIntensity));
  }

  // 5. Realistic 3D-Shaded Leather Whip + Handle
  drawRealisticLeatherWhip(ctx, sim, opts.isOverlayMode ?? false, opts.whipModeActive);

  // 6. Shockwaves & Sonic Cones
  if (opts.vfxIntensity > 0.05) {
    drawShockwaves(ctx, sim);
    drawParticles(ctx, sim);
  }

  ctx.restore();
}

function drawArenaBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sim: WhipSimulation
): void {
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.35, 40, w * 0.5, h * 0.5, w * 0.78);
  bgGrad.addColorStop(0, '#161324');
  bgGrad.addColorStop(0.55, '#0B0B11');
  bgGrad.addColorStop(1, '#060609');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient red/purple lighting reacts gently to whip charge
  if (sim.isCharging && sim.chargeAmount > 0.05) {
    const aura = ctx.createRadialGradient(
      sim.handleX,
      sim.handleY,
      10,
      sim.handleX,
      sim.handleY,
      180 + sim.chargeAmount * 140
    );
    aura.addColorStop(0, `rgba(220, 38, 38, ${0.18 * sim.chargeAmount})`);
    aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);
  }

  // Architectural floor plane at bottom 16%
  const floorY = h - 56;
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, '#12121A');
  floorGrad.addColorStop(1, '#07070A');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  // Perspective grid lines on floor
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  const cols = 14;
  for (let i = 0; i <= cols; i++) {
    const tx = (i / cols) * w;
    const bx = w * 0.5 + (tx - w * 0.5) * 1.45;
    ctx.moveTo(tx, floorY);
    ctx.lineTo(bx, h);
  }
  ctx.stroke();
}

function drawArenaTargets(ctx: CanvasRenderingContext2D, targets: ArenaTarget[]): void {
  for (const t of targets) {
    ctx.save();

    // Draw pendulum chain for gong
    if (t.kind === 'gong' && t.anchorX !== undefined && t.anchorY !== undefined) {
      ctx.strokeStyle = '#52525B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(t.anchorX, t.anchorY);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();

      ctx.fillStyle = '#A1A1AA';
      ctx.beginPath();
      ctx.arc(t.anchorX, t.anchorY, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cast floor shadow
    if (t.kind !== 'gong') {
      const distToFloor = Math.max(0, t.restY - t.y);
      const shadowScale = Math.max(0.35, 1 - distToFloor / 220);
      ctx.fillStyle = `rgba(0,0,0,${0.45 * shadowScale})`;
      ctx.beginPath();
      ctx.ellipse(
        t.x,
        t.restY + t.radius * 0.9,
        t.radius * 1.05 * shadowScale,
        t.radius * 0.25 * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);

    if (t.kind === 'crate') {
      const r = t.radius;
      const g = ctx.createLinearGradient(-r, -r, r, r);
      g.addColorStop(0, t.hitFlash > 0.2 ? '#7F1D1D' : '#3F2716');
      g.addColorStop(1, '#1C110A');
      ctx.fillStyle = g;
      ctx.strokeStyle = t.hitFlash > 0.2 ? '#EF4444' : '#784826';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r, -r, r * 2, r * 2, 5);
      ctx.fill();
      ctx.stroke();

      // Cross brace detail
      ctx.strokeStyle = 'rgba(200, 149, 75, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r + 5, -r + 5);
      ctx.lineTo(r - 5, r - 5);
      ctx.moveTo(r - 5, -r + 5);
      ctx.lineTo(-r + 5, r - 5);
      ctx.stroke();
    } else if (t.kind === 'orb') {
      const r = t.radius;
      const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.65);
      aura.addColorStop(0, t.hitFlash > 0.2 ? 'rgba(239,68,68,0.55)' : 'rgba(56,189,248,0.35)');
      aura.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
      ctx.fill();

      const sphere = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
      sphere.addColorStop(0, '#E0F2FE');
      sphere.addColorStop(0.45, t.hitFlash > 0.2 ? '#EF4444' : '#0284C7');
      sphere.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (t.kind === 'gong') {
      const r = t.radius;
      const brass = ctx.createRadialGradient(-r * 0.28, -r * 0.28, 3, 0, 0, r);
      brass.addColorStop(0, '#FDE68A');
      brass.addColorStop(0.55, t.hitFlash > 0.2 ? '#EF4444' : '#B45309');
      brass.addColorStop(1, '#451A03');
      ctx.fillStyle = brass;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Pillar target
      const r = t.radius;
      ctx.fillStyle = t.hitFlash > 0.2 ? '#450A0A' : '#18181F';
      ctx.strokeStyle = t.hitFlash > 0.2 ? '#EF4444' : '#3F3F46';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.65, -r * 1.4, r * 1.3, r * 2.8, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, -r * 0.5, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawWhipTrail(
  ctx: CanvasRenderingContext2D,
  sim: WhipSimulation,
  vfxIntensity: number,
  vfxTheme: WhipVfxTheme
): void {
  const pts = sim.tipTrail;
  if (pts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const alpha = Math.max(0, b.life) * 0.62 * Math.min(1.2, vfxIntensity);
    const speed = Math.hypot(b.vx, b.vy);
    const width = Math.min(10, 1.8 + speed * 0.24);

    if (vfxTheme === 'fire') {
      ctx.strokeStyle = speed > 16 ? `rgba(251, 146, 60, ${alpha})` : `rgba(220, 38, 38, ${alpha * 0.8})`;
    } else if (vfxTheme === 'lightning') {
      ctx.strokeStyle = speed > 16 ? `rgba(224, 242, 254, ${alpha})` : `rgba(56, 189, 248, ${alpha * 0.85})`;
    } else if (vfxTheme === 'shadow') {
      ctx.strokeStyle = speed > 16 ? `rgba(168, 85, 247, ${alpha})` : `rgba(88, 28, 135, ${alpha * 0.85})`;
    } else if (vfxTheme === 'ice') {
      ctx.strokeStyle = speed > 16 ? `rgba(224, 247, 250, ${alpha})` : `rgba(103, 232, 249, ${alpha * 0.85})`;
    } else {
      ctx.strokeStyle =
        speed > 18
          ? `rgba(239, 68, 68, ${alpha})`
          : `rgba(168, 85, 247, ${alpha * 0.75})`;
    }

    ctx.lineWidth = width;
    ctx.beginPath();
    if (vfxTheme === 'lightning' && speed > 12) {
      const mx = (a.x + b.x) * 0.5 + (Math.random() - 0.5) * 8;
      const my = (a.y + b.y) * 0.5 + (Math.random() - 0.5) * 8;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(mx, my);
      ctx.lineTo(b.x, b.y);
    } else {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawMotionBlurGhost(
  ctx: CanvasRenderingContext2D,
  sim: WhipSimulation,
  opacity: number
): void {
  const nodes = sim.nodes;
  if (nodes.length < 4) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = '#7C4223';
  ctx.lineCap = 'round';

  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1];
    const b = nodes[i];
    ctx.lineWidth = a.radius * 1.8;
    ctx.beginPath();
    ctx.moveTo(a.prevX, a.prevY);
    ctx.lineTo(b.prevX, b.prevY);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRealisticLeatherWhip(
  ctx: CanvasRenderingContext2D,
  sim: WhipSimulation,
  isOverlayMode: boolean,
  whipModeActive: boolean
): void {
  const nodes = sim.nodes;
  const n = nodes.length;
  if (n < 3) return;

  // 1. Soft Cast Drop Shadow
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isOverlayMode ? 'rgba(0, 0, 0, 0.35)' : 'rgba(0, 0, 0, 0.48)';
  const shadowOffsetX = 6;
  const shadowOffsetY = 10;
  for (let i = 0; i < n - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    ctx.lineWidth = Math.max(1.5, (a.radius + b.radius) * 0.95);
    ctx.beginPath();
    ctx.moveTo(a.x + shadowOffsetX, a.y + shadowOffsetY);
    ctx.lineTo(b.x + shadowOffsetX, b.y + shadowOffsetY);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Dark Leather Outer Crevice Base
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < n - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const t = i / (n - 1);
    const w = (a.radius + b.radius);

    // Base dark espresso leather
    ctx.strokeStyle = t > 0.9 ? '#7F1D1D' : '#1E0D06';
    ctx.lineWidth = w + 1.2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Rich saddle-brown body
    ctx.strokeStyle = t > 0.9 ? '#DC2626' : '#532813';
    ctx.lineWidth = w * 0.86;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Braided leather highlight stitch pattern (alternating diagonal specular ridges)
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const lightBias = Math.max(0, -(nx * 0.7 + ny * 0.7));

    if (t <= 0.9) {
      const braidHighlight = i % 2 === 0 ? '#8B4F2B' : '#6A371B';
      ctx.strokeStyle = braidHighlight;
      ctx.lineWidth = Math.max(0.8, w * (0.38 + lightBias * 0.25));
      ctx.beginPath();
      ctx.moveTo(a.x + nx * a.radius * 0.28, a.y + ny * a.radius * 0.28);
      ctx.lineTo(b.x - nx * b.radius * 0.15, b.y - ny * b.radius * 0.15);
      ctx.stroke();
    } else {
      // Crimson rawhide cracker tip highlight
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = Math.max(0.8, w * 0.4);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. Detailed Stitched Dark-Brown Leather Handle at Mouse Root (nodes[0] -> nodes[1])
  const h0 = nodes[0];
  const h1 = nodes[1];
  const hAngle = Math.atan2(h1.y - h0.y, h1.x - h0.x);

  ctx.save();
  ctx.translate(h0.x, h0.y);
  ctx.rotate(hAngle);

  // Handle extends slightly behind the pointer grip (-18px) to +14px along first segment
  const handleBack = -18;
  const handleFront = 14;
  const handleLen = handleFront - handleBack;

  // Wrist loop cord at butt end
  ctx.strokeStyle = '#4A2311';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(handleBack - 5, 0, 6, 4.2, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Leather grip cylinder with 3D vertical shading
  const gripGrad = ctx.createLinearGradient(0, -6.5, 0, 6.5);
  gripGrad.addColorStop(0, '#854B2A');
  gripGrad.addColorStop(0.45, '#4A2311');
  gripGrad.addColorStop(1, '#1A0A04');
  ctx.fillStyle = gripGrad;
  ctx.strokeStyle = '#140803';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(handleBack, -5.8, handleLen, 11.6, 3);
  ctx.fill();
  ctx.stroke();

  // Hand-stitched diagonal leather grip ribs
  ctx.strokeStyle = 'rgba(200, 149, 75, 0.48)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let gx = handleBack + 5; gx < handleFront - 4; gx += 5) {
    ctx.moveTo(gx, -4.5);
    ctx.lineTo(gx + 2.5, 4.5);
  }
  ctx.stroke();

  // Brushed Bronze Butt-Cap
  const bronzeGrad = ctx.createLinearGradient(0, -6.5, 0, 6.5);
  bronzeGrad.addColorStop(0, '#FDE68A');
  bronzeGrad.addColorStop(0.4, '#B45309');
  bronzeGrad.addColorStop(1, '#451A03');
  ctx.fillStyle = bronzeGrad;
  ctx.beginPath();
  ctx.roundRect(handleBack - 3, -6.2, 5.5, 12.4, 2);
  ctx.fill();

  // Brushed Bronze Ferrule Collar at lash junction
  ctx.beginPath();
  ctx.roundRect(handleFront - 2, -5.6, 6.5, 11.2, 2);
  ctx.fill();

  ctx.restore();

  // 4. WHIP MODE Charge Ring & Directional Aim Vector around Handle
  if (whipModeActive && sim.isCharging) {
    ctx.save();
    const chargeR = 22 + sim.chargeAmount * 14;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(h0.x, h0.y, chargeR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(h0.x, h0.y, chargeR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sim.chargeAmount);
    ctx.stroke();

    // Aim vector line from charge origin to current cursor
    const dx = sim.handleX - sim.chargeOriginX;
    const dy = sim.handleY - sim.chargeOriginY;
    if (Math.hypot(dx, dy) > 10) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sim.chargeOriginX, sim.chargeOriginY);
      ctx.lineTo(sim.handleX + dx * 0.7, sim.handleY + dy * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawShockwaves(ctx: CanvasRenderingContext2D, sim: WhipSimulation): void {
  for (const sw of sim.shockwaves) {
    ctx.save();
    const alpha = Math.max(0, sw.life);

    // Expanding circular air shockwave
    ctx.strokeStyle = sw.color;
    ctx.globalAlpha = alpha * 0.75;
    ctx.lineWidth = 2.5 * alpha + 0.8;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Supersonic air-cone arc aligned with crack direction
    ctx.globalAlpha = alpha * 0.6;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius * 0.72, sw.angle - 0.75, sw.angle + 0.75);
    ctx.stroke();

    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, sim: WhipSimulation): void {
  for (const pt of sim.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
