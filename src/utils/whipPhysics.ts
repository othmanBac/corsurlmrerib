/**
 * Realistic Leather Whip Physics Engine (Verlet Integration + Angular Stiffness + Wave Impulse)
 * Models tapered mass distribution from stitched handle down to supersonic rawhide cracker tip.
 */

export interface WhipNode {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  mass: number;
  radius: number;
}

export interface WhipConfig {
  nodeCount: number;      // e.g. 26..42
  segmentLength: number;  // px per link (e.g. 8..16)
  gravity: number;        // downward pull
  damping: number;        // air drag (0.94..0.99)
  stiffness: number;      // bending rigidity near handle (0..1)
  powerMultiplier: number;// strike velocity multiplier
}

export interface WhipTrailPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface WhipShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  angle: number;
  color: string;
}

export interface WhipParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravityScale: number;
}

export interface ArenaTarget {
  id: string;
  kind: 'crate' | 'orb' | 'gong' | 'pillar';
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  radius: number;
  anchorX?: number; // for pendulum gong
  anchorY?: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  restY: number;
}

export type WhipVfxTheme = 'classic' | 'fire' | 'lightning' | 'shadow' | 'ice';

export interface WhipStepResult {
  tipX: number;
  tipY: number;
  tipSpeed: number;
  cracked: boolean;
  crackAngle: number;
  hits: { target: ArenaTarget; impactX: number; impactY: number; speed: number }[];
}

export class WhipSimulation {
  nodes: WhipNode[] = [];
  config: WhipConfig;
  handleX = 320;
  handleY = 220;
  prevHandleX = 320;
  prevHandleY = 220;
  handleAngle = Math.PI * 0.25;

  // Whip attack charge state
  isCharging = false;
  chargeAmount = 0; // 0..1
  chargeOriginX = 320;
  chargeOriginY = 220;
  recoilTimer = 0;
  crackCooldown = 0;

  // Visual trails & VFX
  tipTrail: WhipTrailPoint[] = [];
  lastStrikePath: { x: number; y: number }[] = [];
  recordingStrikePath = false;
  shockwaves: WhipShockwave[] = [];
  particles: WhipParticle[] = [];
  cameraShake = 0;

  constructor(config: WhipConfig, startX = 320, startY = 220) {
    this.config = { ...config };
    this.handleX = startX;
    this.handleY = startY;
    this.prevHandleX = startX;
    this.prevHandleY = startY;
    this.rebuildChain(startX, startY);
  }

  rebuildChain(anchorX = this.handleX, anchorY = this.handleY): void {
    const count = Math.max(16, Math.min(48, Math.round(this.config.nodeCount)));
    const len = this.config.segmentLength;
    this.nodes = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      // Realistic whip tapers sharply in mass & radius from handle belly to cracker tip
      const radius = 5.4 * Math.pow(1 - t, 0.72) + 1.1;
      const mass = 2.4 * Math.pow(1 - t, 1.35) + 0.12;
      const nx = anchorX + i * len * 0.72;
      const ny = anchorY + i * len * 0.68;
      this.nodes.push({
        x: nx,
        y: ny,
        prevX: nx,
        prevY: ny,
        mass,
        radius,
      });
    }
  }

  updateConfig(partial: Partial<WhipConfig>): void {
    const needsRebuild =
      partial.nodeCount !== undefined && partial.nodeCount !== this.config.nodeCount;
    this.config = { ...this.config, ...partial };
    if (needsRebuild) {
      this.rebuildChain(this.handleX, this.handleY);
    }
  }

  setPointerPosition(x: number, y: number): void {
    this.handleX = x;
    this.handleY = y;
  }

  beginCharge(): void {
    this.isCharging = true;
    this.chargeAmount = 0;
    this.chargeOriginX = this.handleX;
    this.chargeOriginY = this.handleY;
  }

  releaseStrike(aimDx?: number, aimDy?: number): boolean {
    if (!this.isCharging) return false;
    this.isCharging = false;

    const power = (0.45 + this.chargeAmount * 0.95) * this.config.powerMultiplier;
    this.chargeAmount = 0;

    // Determine strike vector: either pointer motion since windup or current forward angle
    let dx = aimDx ?? this.handleX - this.chargeOriginX;
    let dy = aimDy ?? this.handleY - this.chargeOriginY;
    let mag = Math.hypot(dx, dy);

    if (mag < 12) {
      // Fallback: strike forward along handle orientation (top-left/forward snap)
      dx = -Math.cos(this.handleAngle) * 120;
      dy = -Math.sin(this.handleAngle) * 120;
      mag = Math.hypot(dx, dy);
    }

    const ux = dx / (mag || 1);
    const uy = dy / (mag || 1);

    // Inject progressive traveling wave down the whip spine (creates genuine whip-crack whip-wave!)
    const n = this.nodes.length;
    for (let i = 1; i < n; i++) {
      const t = i / (n - 1);
      // Belly receives directional lash impulse; tip whips forward with velocity amplification
      const waveAmp = (18 + 38 * t * t) * power;
      const arcPerp = Math.sin(t * Math.PI) * 12 * power;
      const px = -uy;
      const py = ux;

      this.nodes[i].prevX = this.nodes[i].x - (ux * waveAmp + px * arcPerp) * 0.42;
      this.nodes[i].prevY = this.nodes[i].y - (uy * waveAmp + py * arcPerp) * 0.42;
    }

    this.recordingStrikePath = true;
    this.lastStrikePath = [];
    this.recoilTimer = 14;
    this.crackCooldown = 0;
    return true;
  }

  step(
    dtScale: number,
    arenaWidth: number,
    arenaHeight: number,
    targets: ArenaTarget[],
    vfxScale = 1,
    vfxTheme: WhipVfxTheme = 'classic'
  ): WhipStepResult {
    const dt = Math.min(1.6, Math.max(0.5, dtScale));
    const n = this.nodes.length;
    if (n < 4) {
      return { tipX: this.handleX, tipY: this.handleY, tipSpeed: 0, cracked: false, crackAngle: 0, hits: [] };
    }

    // Smooth handle orientation tracking mouse velocity
    const hVx = this.handleX - this.prevHandleX;
    const hVy = this.handleY - this.prevHandleY;
    this.prevHandleX = this.handleX;
    this.prevHandleY = this.handleY;

    if (Math.hypot(hVx, hVy) > 1.2) {
      const targetAngle = Math.atan2(-hVy, -hVx) + Math.PI;
      const diff = Math.atan2(
        Math.sin(targetAngle - this.handleAngle),
        Math.cos(targetAngle - this.handleAngle)
      );
      this.handleAngle += diff * 0.24;
    } else {
      // Gentle return toward classic 42-degree ergonomic grip angle
      const restAngle = Math.PI * 0.24;
      const diff = Math.atan2(
        Math.sin(restAngle - this.handleAngle),
        Math.cos(restAngle - this.handleAngle)
      );
      this.handleAngle += diff * 0.05;
    }

    // Charge buildup
    if (this.isCharging) {
      this.chargeAmount = Math.min(1, this.chargeAmount + 0.032 * dt);
    }
    if (this.recoilTimer > 0) this.recoilTimer = Math.max(0, this.recoilTimer - dt);
    if (this.crackCooldown > 0) this.crackCooldown = Math.max(0, this.crackCooldown - dt);

    // Pin root node to mouse handle
    this.nodes[0].x = this.handleX;
    this.nodes[0].y = this.handleY;
    this.nodes[0].prevX = this.handleX;
    this.nodes[0].prevY = this.handleY;

    // Second node preserves rigid handle shaft orientation
    const handleShaftLen = this.config.segmentLength * 1.1;
    const rigidTargetX = this.handleX + Math.cos(this.handleAngle) * handleShaftLen;
    const rigidTargetY = this.handleY + Math.sin(this.handleAngle) * handleShaftLen;

    // Verlet integration on all free nodes
    const damping = this.config.damping;
    const gravity = this.config.gravity * dt * dt;

    for (let i = 1; i < n; i++) {
      const node = this.nodes[i];
      const t = i / (n - 1);
      const vx = (node.x - node.prevX) * damping;
      const vy = (node.y - node.prevY) * damping;

      node.prevX = node.x;
      node.prevY = node.y;

      // Apply gravity (lighter at tip during fast whip motion, heavier when resting)
      node.x += vx;
      node.y += vy + gravity * (0.45 + 0.55 * t);

      // Coiling pullback force during WHIP MODE windup
      if (this.isCharging) {
        const coilAngle = this.handleAngle + t * Math.PI * 1.35 * this.chargeAmount;
        const coilRadius = (1 - t * 0.55) * (24 + 28 * this.chargeAmount);
        const cx = this.handleX + Math.cos(coilAngle) * coilRadius;
        const cy = this.handleY + Math.sin(coilAngle) * coilRadius;
        node.x += (cx - node.x) * 0.14 * dt;
        node.y += (cy - node.y) * 0.14 * dt;
      }
    }

    // Handle stiffness blend on node 1 & 2
    const stiff = this.config.stiffness;
    this.nodes[1].x += (rigidTargetX - this.nodes[1].x) * (0.55 + stiff * 0.4);
    this.nodes[1].y += (rigidTargetY - this.nodes[1].y) * (0.55 + stiff * 0.4);

    // Distance constraints + bending stiffness (12 iterations for crisp inextensible leather)
    const segLen = this.config.segmentLength;
    const iterations = 12;
    for (let iter = 0; iter < iterations; iter++) {
      this.nodes[0].x = this.handleX;
      this.nodes[0].y = this.handleY;

      for (let i = 0; i < n - 1; i++) {
        const a = this.nodes[i];
        const b = this.nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - segLen) / dist;

        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          const totalMass = a.mass + b.mass;
          const wa = b.mass / totalMass;
          const wb = a.mass / totalMass;
          a.x += dx * diff * wa;
          a.y += dy * diff * wa;
          b.x -= dx * diff * wb;
          b.y -= dy * diff * wb;
        }
      }

      // Angular bending stiffness (strong near leather handle/belly, supple near tip)
      if (stiff > 0.02) {
        for (let i = 1; i < n - 1; i++) {
          const t = i / (n - 1);
          const localStiff = stiff * Math.pow(1 - t, 1.5) * 0.25;
          if (localStiff < 0.005) continue;
          const prev = this.nodes[i - 1];
          const curr = this.nodes[i];
          const next = this.nodes[i + 1];
          const midX = (prev.x + next.x) * 0.5;
          const midY = (prev.y + next.y) * 0.5;
          curr.x += (midX - curr.x) * localStiff;
          curr.y += (midY - curr.y) * localStiff;
        }
      }

      // Soft floor / wall containment inside arena
      for (let i = 1; i < n; i++) {
        const node = this.nodes[i];
        if (node.y > arenaHeight - 10) {
          node.y = arenaHeight - 10;
        }
        if (node.x < 8) node.x = 8;
        if (node.x > arenaWidth - 8) node.x = arenaWidth - 8;
      }
    }

    // Evaluate tip velocity & supersonic crack detection
    const tip = this.nodes[n - 1];
    const prevNode = this.nodes[n - 2];
    const tipVx = tip.x - tip.prevX;
    const tipVy = tip.y - tip.prevY;
    const tipSpeed = Math.hypot(tipVx, tipVy);
    const crackAngle = Math.atan2(tip.y - prevNode.y, tip.x - prevNode.x);

    if (this.recordingStrikePath) {
      this.lastStrikePath.push({ x: tip.x, y: tip.y });
      if (this.lastStrikePath.length > 44) {
        this.recordingStrikePath = false;
      }
    }

    // Trail emission during fast whip movement
    if (tipSpeed > 5.5) {
      this.tipTrail.push({
        x: tip.x,
        y: tip.y,
        vx: tipVx,
        vy: tipVy,
        life: 1,
        maxLife: 1,
      });
      if (this.tipTrail.length > 28) this.tipTrail.shift();
    }

    // Ambient elemental sparks emitted along fast-moving whip tip
    if (vfxScale > 0.1 && vfxTheme !== 'classic' && tipSpeed > 7) {
      const themeColors: Record<WhipVfxTheme, string[]> = {
        classic: ['#EF4444', '#F97316', '#FDE047'],
        fire: ['#FB923C', '#EF4444', '#FDE047'],
        lightning: ['#38BDF8', '#E0F2FE', '#818CF8'],
        shadow: ['#A855F7', '#581C87', '#18181B'],
        ice: ['#67E8F9', '#BAE6FD', '#FFFFFF'],
      };
      const palette = themeColors[vfxTheme];
      this.particles.push({
        x: tip.x + (Math.random() - 0.5) * 8,
        y: tip.y + (Math.random() - 0.5) * 8,
        vx: -tipVx * 0.15 + (Math.random() - 0.5) * 2.2,
        vy: -tipVy * 0.15 + (vfxTheme === 'fire' ? -1.4 : (Math.random() - 0.5) * 2),
        size: 1.5 + Math.random() * 2.2,
        life: 0.9,
        maxLife: 0.9,
        color: palette[Math.floor(Math.random() * palette.length)],
        gravityScale: vfxTheme === 'fire' ? -0.14 : vfxTheme === 'ice' ? 0.08 : 0.03,
      });
    }

    let cracked = false;
    if (tipSpeed > 23 && this.crackCooldown <= 0 && !this.isCharging) {
      cracked = true;
      this.crackCooldown = 14;
      this.cameraShake = Math.min(14, this.cameraShake + 7.5 * vfxScale);

      // Authentic whip recoil bounce at tip after supersonic crack
      tip.prevX = tip.x + tipVx * 0.35;
      tip.prevY = tip.y + tipVy * 0.35;

      if (vfxScale > 0.05) {
        const crackThemeColor: Record<WhipVfxTheme, string> = {
          classic: '#EF4444',
          fire: '#F97316',
          lightning: '#38BDF8',
          shadow: '#A855F7',
          ice: '#67E8F9',
        };
        const sparkThemePalette: Record<WhipVfxTheme, [string, string, string]> = {
          classic: ['#FDE047', '#EF4444', '#F97316'],
          fire: ['#FEF08A', '#F97316', '#DC2626'],
          lightning: ['#E0F2FE', '#38BDF8', '#6366F1'],
          shadow: ['#E9D5FF', '#9333EA', '#3B0764'],
          ice: ['#FFFFFF', '#67E8F9', '#38BDF8'],
        };
        const [c1, c2, c3] = sparkThemePalette[vfxTheme];

        this.shockwaves.push({
          x: tip.x,
          y: tip.y,
          radius: 4,
          maxRadius: (58 + Math.min(50, tipSpeed * 1.1)) * vfxScale,
          life: 1,
          maxLife: 1,
          angle: crackAngle,
          color: crackThemeColor[vfxTheme],
        });

        // Sonic boom air sparks
        const sparkCount = Math.round(14 * vfxScale);
        for (let s = 0; s < sparkCount; s++) {
          const ang = crackAngle + (Math.random() - 0.5) * 1.8;
          const spd = 2.5 + Math.random() * 8.5;
          this.particles.push({
            x: tip.x,
            y: tip.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size: 1.4 + Math.random() * 2.2,
            life: 1,
            maxLife: 1,
            color: s % 3 === 0 ? c1 : s % 2 === 0 ? c2 : c3,
            gravityScale: vfxTheme === 'fire' ? -0.12 : 0.15,
          });
        }
      }
    }

    // Collisions between outer whip lash (last 40% of nodes) and Arena Targets
    const hits: { target: ArenaTarget; impactX: number; impactY: number; speed: number }[] = [];
    const checkStart = Math.floor(n * 0.55);

    for (const target of targets) {
      if (target.hitFlash > 0) target.hitFlash = Math.max(0, target.hitFlash - 0.08 * dt);

      // Update target physics (pendulum gong vs free rigid body)
      if (target.kind === 'gong' && target.anchorX !== undefined && target.anchorY !== undefined) {
        const dx = target.x - target.anchorX;
        const dy = target.y - target.anchorY;
        const ropeLen = 115;
        const dist = Math.hypot(dx, dy) || 1;
        // Gravity + pendulum constraint
        target.vy += 0.38 * dt;
        target.vx *= 0.985;
        target.vy *= 0.985;
        target.x += target.vx * dt;
        target.y += target.vy * dt;
        const ndx = target.x - target.anchorX;
        const ndy = target.y - target.anchorY;
        const ndist = Math.hypot(ndx, ndy) || 1;
        target.x = target.anchorX + (ndx / ndist) * ropeLen;
        target.y = target.anchorY + (ndy / ndist) * ropeLen;
        target.angle = Math.atan2(ndx, ndy) * 0.6;
        void dist;
      } else if (target.kind !== 'pillar') {
        target.vy += 0.42 * dt;
        target.vx *= 0.975;
        target.angVel *= 0.96;
        target.x += target.vx * dt;
        target.y += target.vy * dt;
        target.angle += target.angVel * dt;

        // Floor bounce
        const floorY = target.restY;
        if (target.y > floorY) {
          target.y = floorY;
          if (Math.abs(target.vy) > 1.5) {
            target.vy = -target.vy * 0.42;
            target.vx *= 0.85;
          } else {
            target.vy = 0;
            target.vx *= 0.82;
          }
          target.angVel *= 0.8;
        }
        // Side wall bounces
        if (target.x < target.radius + 16) {
          target.x = target.radius + 16;
          target.vx = Math.abs(target.vx) * 0.65;
        }
        if (target.x > arenaWidth - target.radius - 16) {
          target.x = arenaWidth - target.radius - 16;
          target.vx = -Math.abs(target.vx) * 0.65;
        }
      }

      // Check collision with whip nodes
      if (target.hitFlash > 0.4) continue; // brief invulnerability frame to prevent multi-frame spam
      for (let i = checkStart; i < n; i++) {
        const wn = this.nodes[i];
        const wVx = wn.x - wn.prevX;
        const wVy = wn.y - wn.prevY;
        const wSpeed = Math.hypot(wVx, wVy);
        if (wSpeed < 4.5) continue;

        const dist = Math.hypot(wn.x - target.x, wn.y - target.y);
        if (dist <= target.radius + wn.radius + 4) {
          const nx = (target.x - wn.x) / (dist || 1);
          const ny = (target.y - wn.y) / (dist || 1);
          const impactForce = Math.min(24, wSpeed * 0.62 * this.config.powerMultiplier);

          target.vx += (wVx * 0.45 + nx * impactForce * 0.55);
          target.vy += (wVy * 0.45 + ny * impactForce * 0.55) - 3.5;
          target.angVel += (wVx * 0.025);
          target.hitFlash = 1;
          target.hp = Math.max(0, target.hp - Math.round(wSpeed));

          // Whip rebounds slightly off solid hit
          wn.prevX = wn.x + wVx * 0.4;
          wn.prevY = wn.y + wVy * 0.4;

          this.cameraShake = Math.min(15, this.cameraShake + 5.5 * vfxScale);

          if (vfxScale > 0.05) {
            this.shockwaves.push({
              x: wn.x,
              y: wn.y,
              radius: 4,
              maxRadius: 48 * vfxScale,
              life: 1,
              maxLife: 1,
              angle: Math.atan2(wVy, wVx),
              color: target.kind === 'orb' ? '#38BDF8' : '#FACC15',
            });

            const count = Math.round(16 * vfxScale);
            for (let p = 0; p < count; p++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 2 + Math.random() * 8;
              this.particles.push({
                x: wn.x,
                y: wn.y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 2,
                size: 1.5 + Math.random() * 2.5,
                life: 1,
                maxLife: 1,
                color:
                  target.kind === 'orb'
                    ? p % 2 === 0
                      ? '#38BDF8'
                      : '#A855F7'
                    : p % 2 === 0
                    ? '#FACC15'
                    : '#EF4444',
                gravityScale: 0.25,
              });
            }
          }

          hits.push({ target, impactX: wn.x, impactY: wn.y, speed: wSpeed });
          break;
        }
      }
    }

    // Advance VFX lifetimes
    this.cameraShake *= 0.84;
    if (this.cameraShake < 0.1) this.cameraShake = 0;

    for (let i = this.tipTrail.length - 1; i >= 0; i--) {
      this.tipTrail[i].life -= 0.075 * dt;
      if (this.tipTrail[i].life <= 0) this.tipTrail.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= 0.075 * dt;
      sw.radius = lerp(4, sw.maxRadius, 1 - sw.life * sw.life);
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= 0.036 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravityScale * dt;
      pt.vx *= 0.97;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    return { tipX: tip.x, tipY: tip.y, tipSpeed, cracked, crackAngle, hits };
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
