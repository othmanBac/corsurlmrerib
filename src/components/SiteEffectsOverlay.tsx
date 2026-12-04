import React, { useEffect, useRef } from 'react';
import { whipAudio } from '../utils/whipAudio';

export type BrowserEffectMode =
  | 'none'
  | 'aura'
  | 'fire'
  | 'lightning'
  | 'shadow'
  | 'ice'
  | 'galaxy'
  | 'dragon'
  | 'anime'
  | 'sword'
  | 'neon'
  | 'whip';

export type EffectIntensityPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface CursorVfxConfig {
  preset: EffectIntensityPreset;
  animationSpeed: number; // 0.5..2.0
  glowIntensity: number; // 0..2.0
  particleDensity: number; // 0.25..2.0
  trailLength: number; // 0.25..2.0
  motionBlur: number; // 0..1.5
  soundEnabled: boolean;
  cursorSize: number; // 32 | 48 | 64 | 80
}

export const VFX_PRESETS: Record<
  EffectIntensityPreset,
  Omit<CursorVfxConfig, 'cursorSize' | 'soundEnabled'>
> = {
  low: {
    preset: 'low',
    animationSpeed: 0.85,
    glowIntensity: 0.45,
    particleDensity: 0.4,
    trailLength: 0.45,
    motionBlur: 0.35,
  },
  medium: {
    preset: 'medium',
    animationSpeed: 1.0,
    glowIntensity: 0.85,
    particleDensity: 0.8,
    trailLength: 0.85,
    motionBlur: 0.7,
  },
  high: {
    preset: 'high',
    animationSpeed: 1.15,
    glowIntensity: 1.25,
    particleDensity: 1.2,
    trailLength: 1.25,
    motionBlur: 1.0,
  },
  ultra: {
    preset: 'ultra',
    animationSpeed: 1.35,
    glowIntensity: 1.8,
    particleDensity: 1.75,
    trailLength: 1.75,
    motionBlur: 1.4,
  },
};

interface SiteEffectsOverlayProps {
  mode: BrowserEffectMode;
  config: CursorVfxConfig;
  accentHex?: string;
  secondaryHex?: string;
}

interface EffectParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  decay: number;
  color: string;
  shape: 'circle' | 'diamond' | 'spark' | 'star' | 'smoke';
  angle: number;
}

interface TrailNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hueShift: number;
}

interface LightningArc {
  points: { x: number; y: number }[];
  life: number;
  color: string;
  width: number;
}

interface ClickShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  color: string;
  isSlash?: boolean;
  angle?: number;
}

const INTERACTIVE_SELECTOR = 'a, button, [role="button"], input, select, textarea, article';

/**
 * Non-blocking (`pointer-events: none`) 60 FPS browser VFX overlay supporting
 * 10 thematic visual styles, 4 interaction states (hover, click, drag, fast flick),
 * configurable intensity presets, motion blur trails, and optional synthesized audio.
 */
export const SiteEffectsOverlay: React.FC<SiteEffectsOverlayProps> = ({
  mode,
  config,
  accentHex = '#EF4444',
  secondaryHex = '#A855F7',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ config, accentHex, secondaryHex });
  propsRef.current = { config, accentHex, secondaryHex };

  useEffect(() => {
    if (mode === 'none' || mode === 'whip') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const particles: EffectParticle[] = [];
    const trail: TrailNode[] = [];
    const arcs: LightningArc[] = [];
    const shockwaves: ClickShockwave[] = [];

    let pointerX = window.innerWidth * 0.5;
    let pointerY = window.innerHeight * 0.4;
    let prevX = pointerX;
    let prevY = pointerY;
    let hoveringInteractive = false;
    let hoveredRect: DOMRect | null = null;
    let isDragging = false;
    let activePointer = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      const ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const spawnBolt = (x1: number, y1: number, x2: number, y2: number, color = '#38BDF8', width = 1.8) => {
      const segments = 6;
      const pts: { x: number; y: number }[] = [{ x: x1, y: y1 }];
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const jitter = Math.min(20, Math.max(4, dist * 0.28));
      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        pts.push({
          x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
          y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter,
        });
      }
      pts.push({ x: x2, y: y2 });
      arcs.push({ points: pts, life: 1, color, width });
      if (arcs.length > 34) arcs.shift();
    };

    const emitParticles = (x: number, y: number, rawCount: number, burstSpeed = 1) => {
      const { config: curCfg, accentHex: curAccent, secondaryHex: curSecondary } = propsRef.current;
      const count = Math.max(1, Math.round(rawCount * curCfg.particleDensity));
      const spdScale = curCfg.animationSpeed;
      const maxParticles = Math.round(220 * curCfg.particleDensity + 80);

      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.65 + Math.random() * 2.2) * burstSpeed * spdScale;

        if (mode === 'fire' || mode === 'dragon') {
          const isSmoke = mode === 'fire' && i % 5 === 0;
          particles.push({
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 1.5 * burstSpeed,
            vy: (-1.4 - Math.random() * 2.4) * burstSpeed * spdScale,
            size: isSmoke ? 5 + Math.random() * 4 : 2.3 + Math.random() * 3.4,
            life: 1,
            decay: (isSmoke ? 0.022 : 0.036 + Math.random() * 0.018) * spdScale,
            color: isSmoke
              ? 'rgba(63,63,70,0.45)'
              : mode === 'dragon'
              ? i % 3 === 0
                ? '#FACC15'
                : i % 2 === 0
                ? '#DC2626'
                : '#F97316'
              : i % 3 === 0
              ? '#FDE047'
              : i % 2 === 0
              ? '#F97316'
              : '#EF4444',
            shape: isSmoke ? 'smoke' : mode === 'dragon' && i % 4 === 0 ? 'diamond' : 'circle',
            angle: ang,
          });
        } else if (mode === 'lightning') {
          particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd * 1.75,
            vy: Math.sin(ang) * spd * 1.75,
            size: 1.6 + Math.random() * 2.1,
            life: 1,
            decay: 0.055 * spdScale,
            color: i % 2 === 0 ? '#E0F2FE' : '#38BDF8',
            shape: 'spark',
            angle: ang,
          });
        } else if (mode === 'shadow') {
          particles.push({
            x: x + (Math.random() - 0.5) * 12,
            y: y + (Math.random() - 0.5) * 12,
            vx: Math.cos(ang) * spd * 0.8,
            vy: Math.sin(ang) * spd * 0.8 - 0.4,
            size: 4 + Math.random() * 4.5,
            life: 1,
            decay: 0.026 * spdScale,
            color: i % 3 === 0 ? '#A855F7' : i % 2 === 0 ? '#4C1D95' : '#18181B',
            shape: i % 2 === 0 ? 'smoke' : 'circle',
            angle: ang,
          });
        } else if (mode === 'ice') {
          particles.push({
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 10,
            vx: Math.cos(ang) * spd * 0.85,
            vy: Math.sin(ang) * spd * 0.65 + 0.6,
            size: 2.3 + Math.random() * 3.1,
            life: 1,
            decay: 0.028 * spdScale,
            color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#BAE6FD' : '#22D3EE',
            shape: 'diamond',
            angle: Math.random() * Math.PI,
          });
        } else if (mode === 'galaxy') {
          particles.push({
            x: x + (Math.random() - 0.5) * 14,
            y: y + (Math.random() - 0.5) * 14,
            vx: Math.cos(ang) * spd * 0.7,
            vy: Math.sin(ang) * spd * 0.7,
            size: 2.0 + Math.random() * 3.2,
            life: 1,
            decay: 0.024 * spdScale,
            color: i % 3 === 0 ? '#E0E7FF' : i % 2 === 0 ? '#A855F7' : '#38BDF8',
            shape: i % 2 === 0 ? 'star' : 'circle',
            angle: Math.random() * Math.PI,
          });
        } else if (mode === 'sword') {
          particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd * 1.9,
            vy: Math.sin(ang) * spd * 1.9,
            size: 1.6 + Math.random() * 2.0,
            life: 1,
            decay: 0.06 * spdScale,
            color: i % 2 === 0 ? '#F8FAFC' : curAccent || '#38BDF8',
            shape: 'spark',
            angle: ang,
          });
        } else if (mode === 'neon') {
          const neonColors = ['#EF4444', '#A855F7', '#38BDF8', '#22D3EE', '#EC4899'];
          particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size: 2.0 + Math.random() * 2.5,
            life: 1,
            decay: 0.036 * spdScale,
            color: neonColors[i % neonColors.length],
            shape: 'circle',
            angle: ang,
          });
        } else {
          // Anime / Cursor Aura
          particles.push({
            x: x + (Math.random() - 0.5) * 9,
            y: y + (Math.random() - 0.5) * 9,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size: 2.1 + Math.random() * 2.8,
            life: 1,
            decay: 0.036 * spdScale,
            color: i % 2 === 0 ? curAccent : curSecondary,
            shape: i % 3 === 0 ? 'star' : 'circle',
            angle: ang,
          });
        }
      }
      while (particles.length > maxParticles) particles.shift();
    };

    const getModeAccent = (): string => {
      const { accentHex: curAccent } = propsRef.current;
      switch (mode) {
        case 'fire':
          return '#F97316';
        case 'lightning':
          return '#38BDF8';
        case 'shadow':
          return '#9333EA';
        case 'ice':
          return '#67E8F9';
        case 'galaxy':
          return '#818CF8';
        case 'dragon':
          return '#F59E0B';
        case 'sword':
          return '#E2E8F0';
        case 'neon':
          return '#EC4899';
        default:
          return curAccent;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      activePointer = true;
      prevX = pointerX;
      prevY = pointerY;
      pointerX = e.clientX;
      pointerY = e.clientY;

      const target = e.target as Element | null;
      const interactiveEl = target?.closest?.(INTERACTIVE_SELECTOR) ?? null;
      hoveringInteractive = Boolean(interactiveEl);
      hoveredRect = interactiveEl ? interactiveEl.getBoundingClientRect() : null;

      const vx = pointerX - prevX;
      const vy = pointerY - prevY;
      const speed = Math.hypot(vx, vy);

      const { config: curCfg } = propsRef.current;
      const maxTrail = Math.max(8, Math.round(28 * curCfg.trailLength));
      trail.push({ x: pointerX, y: pointerY, vx, vy, life: 1, hueShift: (Date.now() * 0.1) % 360 });
      while (trail.length > maxTrail) trail.shift();

      const count = isDragging ? 4 : hoveringInteractive ? 3 : speed > 16 ? 3 : 1;
      emitParticles(pointerX, pointerY, count, isDragging ? 1.35 : speed > 16 ? 1.25 : 0.85);

      if ((mode === 'lightning' || mode === 'anime') && (speed > 9 || isDragging || hoveringInteractive)) {
        spawnBolt(
          prevX,
          prevY,
          pointerX + (Math.random() - 0.5) * 16,
          pointerY + (Math.random() - 0.5) * 16,
          getModeAccent(),
          isDragging || hoveringInteractive ? 2.1 : 1.4
        );
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      const { config: curCfg } = propsRef.current;
      emitParticles(e.clientX, e.clientY, 16, 1.9);

      const accent = getModeAccent();
      shockwaves.push({
        x: e.clientX,
        y: e.clientY,
        radius: 6,
        maxRadius: (hoveringInteractive ? 68 : 48) * Math.max(0.7, curCfg.glowIntensity * 0.7),
        life: 1,
        color: accent,
        isSlash: mode === 'sword',
        angle: Math.atan2(pointerY - prevY, pointerX - prevX) || -0.7,
      });
      if (curCfg.preset === 'ultra') {
        shockwaves.push({
          x: e.clientX,
          y: e.clientY,
          radius: 14,
          maxRadius: 92,
          life: 0.9,
          color: propsRef.current.secondaryHex,
        });
      }
      while (shockwaves.length > 14) shockwaves.shift();

      if (mode === 'lightning' || mode === 'dragon') {
        for (let i = 0; i < 4; i++) {
          const ang = (Math.PI * 2 * i) / 4 + Math.random() * 0.8;
          spawnBolt(
            e.clientX,
            e.clientY,
            e.clientX + Math.cos(ang) * 48,
            e.clientY + Math.sin(ang) * 48,
            accent,
            2.2
          );
        }
      }

      if (curCfg.soundEnabled) {
        whipAudio.playImpact('arcane', mode === 'sword' ? 'crate' : 'orb');
      }
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    let rafId = 0;
    let tick = 0;

    const render = () => {
      tick++;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        const { config: curCfg } = propsRef.current;
        const accent = getModeAccent();

        // 1. Velocity Motion-Blur & Glowing Trail Ribbon
        if (trail.length > 1 && curCfg.trailLength > 0.1) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let i = 1; i < trail.length; i++) {
            const a = trail[i - 1];
            const b = trail[i];
            const speed = Math.hypot(b.vx, b.vy);
            const alpha = Math.max(0, b.life) * 0.45 * Math.min(1.5, curCfg.glowIntensity * 0.8);
            ctx.strokeStyle =
              mode === 'neon'
                ? `hsla(${(b.hueShift + i * 12) % 360}, 95%, 62%, ${alpha})`
                : accent;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = Math.max(1.2, (2.2 + speed * 0.12 * curCfg.motionBlur) * b.life);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            b.life -= 0.055 / Math.max(0.35, curCfg.trailLength);
          }
          while (trail.length > 0 && trail[0].life <= 0) trail.shift();
          ctx.restore();
        }

        // 2. Interactive Neon Hover Glow & Drag Ring
        if (activePointer && curCfg.glowIntensity > 0.05) {
          const baseRadius = (hoveringInteractive ? 32 : isDragging ? 28 : 16) * Math.max(0.6, curCfg.glowIntensity * 0.75);
          ctx.save();
          const grad = ctx.createRadialGradient(pointerX, pointerY, 1, pointerX, pointerY, baseRadius);
          grad.addColorStop(0, `${accent}55`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pointerX, pointerY, baseRadius, 0, Math.PI * 2);
          ctx.fill();

          if (hoveringInteractive && hoveredRect && hoveredRect.width < 460 && hoveredRect.height < 140) {
            ctx.strokeStyle = accent;
            ctx.globalAlpha = Math.min(0.85, 0.38 * curCfg.glowIntensity);
            ctx.lineWidth = 1.6;
            ctx.shadowColor = accent;
            ctx.shadowBlur = 16 * curCfg.glowIntensity;
            ctx.beginPath();
            ctx.roundRect(
              hoveredRect.left - 2,
              hoveredRect.top - 2,
              hoveredRect.width + 4,
              hoveredRect.height + 4,
              9
            );
            ctx.stroke();
          }
          ctx.restore();

          if ((hoveringInteractive || isDragging) && tick % 5 === 0) {
            emitParticles(pointerX, pointerY, 1, 0.8);
          }
        }

        // 3. Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.life -= p.decay;
          if (p.life <= 0) {
            particles.splice(i, 1);
            continue;
          }

          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          if (p.shape === 'diamond') {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle + (1 - p.life) * 2);
            const r = p.size * p.life;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r * 0.72, 0);
            ctx.lineTo(0, r);
            ctx.lineTo(-r * 0.72, 0);
            ctx.closePath();
            ctx.fill();
          } else if (p.shape === 'star') {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle + tick * 0.04);
            const r = p.size * p.life * 1.2;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r * 0.25, -r * 0.25);
            ctx.lineTo(r, 0);
            ctx.lineTo(r * 0.25, r * 0.25);
            ctx.lineTo(0, r);
            ctx.lineTo(-r * 0.25, r * 0.25);
            ctx.lineTo(-r, 0);
            ctx.lineTo(-r * 0.25, -r * 0.25);
            ctx.closePath();
            ctx.fill();
          } else if (p.shape === 'spark') {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(0.8, p.size * 0.8);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.vx * (2.4 + curCfg.motionBlur), p.y - p.vy * (2.4 + curCfg.motionBlur));
            ctx.stroke();
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(0.6, p.size * (p.shape === 'smoke' ? 1.3 - p.life * 0.3 : p.life)), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 4. Expanding Click Shockwaves & Sword Slash Arcs
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.life -= 0.062 * curCfg.animationSpeed;
          if (sw.life <= 0) {
            shockwaves.splice(i, 1);
            continue;
          }
          const r = sw.radius + (sw.maxRadius - sw.radius) * (1 - sw.life * sw.life);
          ctx.save();
          ctx.globalAlpha = sw.life * 0.78;
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = Math.max(1, 2.8 * sw.life);
          ctx.beginPath();
          if (sw.isSlash) {
            const a = sw.angle ?? -0.7;
            ctx.arc(sw.x, sw.y, r, a - 0.85, a + 0.85);
          } else {
            ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 5. Lightning Arcs
        for (let i = arcs.length - 1; i >= 0; i--) {
          const arc = arcs[i];
          arc.life -= 0.1 * curCfg.animationSpeed;
          if (arc.life <= 0) {
            arcs.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = arc.life;
          ctx.strokeStyle = arc.color;
          ctx.lineWidth = arc.width;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          arc.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [mode]);

  if (mode === 'none' || mode === 'whip') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-screen w-screen"
    />
  );
};
