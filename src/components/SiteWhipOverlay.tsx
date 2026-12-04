import React, { useEffect, useRef } from 'react';
import { WhipSettings } from './WhipArenaPage';
import { whipAudio } from '../utils/whipAudio';
import { WhipSimulation } from '../utils/whipPhysics';
import { renderWhipScene } from '../utils/whipRenderer';

interface SiteWhipOverlayProps {
  active: boolean;
  settings: WhipSettings;
}

/**
 * Safe Site-Wide Physics Whip Overlay:
 * Uses `pointer-events: none` so native clicking, dragging, scrolling, and forms work 100% undisturbed.
 */
export const SiteWhipOverlay: React.FC<SiteWhipOverlayProps> = ({ active, settings }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<WhipSimulation | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      const ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const sim = new WhipSimulation(
      {
        nodeCount: settingsRef.current.nodeCount,
        segmentLength: settingsRef.current.segmentLength,
        gravity: 0.42,
        damping: 0.968,
        stiffness: settingsRef.current.stiffness,
        powerMultiplier: settingsRef.current.powerMultiplier,
      },
      window.innerWidth * 0.5,
      window.innerHeight * 0.4
    );
    simRef.current = sim;

    const onMove = (e: PointerEvent) => {
      sim.setPointerPosition(e.clientX, e.clientY);
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      sim.setPointerPosition(e.clientX, e.clientY);
      if (settingsRef.current.whipMode) {
        sim.beginCharge();
      }
    };

    const onUp = (e: PointerEvent) => {
      if (sim.isCharging) {
        const fired = sim.releaseStrike();
        if (fired) {
          whipAudio.playCrack(settingsRef.current.soundProfile, 0.8);
        }
      }
      sim.setPointerPosition(e.clientX, e.clientY);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dtScale = (now - lastTime) / 16.667;
      lastTime = now;

      const cur = settingsRef.current;
      const res = sim.step(
        dtScale,
        window.innerWidth,
        window.innerHeight,
        [],
        cur.vfxIntensity,
        cur.vfxTheme ?? 'classic'
      );
      if (res.cracked) {
        whipAudio.playCrack(cur.soundProfile, Math.min(1.05, res.tipSpeed / 26));
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderWhipScene(ctx, window.innerWidth, window.innerHeight, sim, [], {
          showPath: cur.showPath,
          vfxIntensity: cur.vfxIntensity,
          isOverlayMode: true,
          whipModeActive: cur.whipMode,
          vfxTheme: cur.vfxTheme ?? 'classic',
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, [active]);

  useEffect(() => {
    simRef.current?.updateConfig({
      nodeCount: settings.nodeCount,
      segmentLength: settings.segmentLength,
      stiffness: settings.stiffness,
      powerMultiplier: settings.powerMultiplier,
    });
  }, [settings]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-screen w-screen"
    />
  );
};
