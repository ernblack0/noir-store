"use client";

import { useEffect, useRef } from "react";

/**
 * Lightweight 2D canvas version of the NOIR hero wave.
 * Pauses when off-screen, caps at ~30fps and keeps geometry light so the
 * page stays smooth on phones and older laptops.
 */
export function HeroWave() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const state = useRef({ scroll: 0, drag: 0, speed: 0, pointer: null as number | null });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let raf = 0;
    let visible = true;
    let lastFrame = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const FRAME_MS = 1000 / 30;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          visible = entries.some((e) => e.isIntersecting);
        },
        { rootMargin: "80px" }
      );
      io.observe(canvas);
    }

    const onScroll = () => {
      const section = canvas.closest("section");
      if (!section) return;
      const rect = section.getBoundingClientRect();
      state.current.scroll = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height - window.innerHeight)));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    let last = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      if (now - lastFrame < FRAME_MS) return;
      lastFrame = now;
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      const s = state.current;
      s.drag += s.speed;
      s.speed *= 0.94;
      const time = reduce ? 1.2 : now / 1000;

      ctx.clearRect(0, 0, width, height);
      const ribbons = [
        { color: "231,195,155", amp: 0.16, freq: 1.25, speed: 0.42, y: 0.56, phase: 0 },
        { color: "199,124,85", amp: 0.2, freq: 0.95, speed: 0.3, y: 0.42, phase: 2.1 },
        { color: "255,244,230", amp: 0.12, freq: 1.6, speed: 0.55, y: 0.66, phase: 4.2 },
        { color: "138,81,52", amp: 0.14, freq: 1.1, speed: 0.24, y: 0.3, phase: 1.2 },
      ];
      const tilt = 0.18 + s.scroll * 0.5;
      const ampGain = 0.75 + s.scroll * 0.7;
      ctx.lineCap = "round";

      ribbons.forEach((r, idx) => {
        const lines = 10;
        for (let l = 0; l < lines; l++) {
          const t = l / (lines - 1);
          ctx.beginPath();
          const steps = 46;
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const x = u * width;
            const wave =
              Math.sin(u * Math.PI * 2 * r.freq + time * r.speed + r.phase + s.drag * 0.4 + idx) * 0.5 +
              Math.sin(u * Math.PI * 2 * 2.4 + time * r.speed * 0.7 + r.phase * 1.7) * 0.22;
            const spread = (t - 0.5) * height * 0.16;
            const envelope = Math.sin(u * Math.PI * 2 + r.phase) * 0.04 * height;
            const y =
              height * r.y +
              wave * height * r.amp * ampGain +
              Math.sin(u * Math.PI) * (s.scroll - 0.3) * height * tilt * 0.25 +
              spread +
              envelope;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(${r.color},${0.07 + t * 0.22 + (idx === 2 ? 0.1 : 0)})`;
          ctx.lineWidth = 0.8 + t * 1.6;
          ctx.stroke();
        }
      });

      const glow = ctx.createRadialGradient(width * 0.62, height * 0.34, 0, width * 0.62, height * 0.34, Math.max(width, height) * 0.5);
      glow.addColorStop(0, "rgba(255,239,215,0.26)");
      glow.addColorStop(0.5, "rgba(199,124,85,0.08)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    };
    if (reduce) {
      draw(performance.now());
    } else {
      raf = requestAnimationFrame(draw);
    }

    const down = (e: PointerEvent) => {
      state.current.pointer = e.clientX;
    };
    const up = () => {
      state.current.pointer = null;
    };
    const move = (e: PointerEvent) => {
      if (state.current.pointer === null) return;
      state.current.speed = (e.clientX - state.current.pointer) * 0.008;
      state.current.pointer = e.clientX;
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("pointermove", move);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io?.disconnect();
      window.removeEventListener("scroll", onScroll);
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <div className="wave" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
