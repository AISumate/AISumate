import { useEffect, useRef } from "react";

/**
 * The hero background: matrix-style falling glyphs, white on black in both
 * themes. Decorative only (aria-hidden).
 *
 * Kind to the device: ~20 frames a second, paused when off screen or when the
 * tab is hidden, and a single still frame for visitors who ask for reduced motion.
 */

const CELL_W = 15;
const CELL_H = 22;
const TICK_MS = 55;
const INK = "#ffffff";
const PAPER = "#000000";
const GLYPHS =
  "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎ0123456789<>/=+*:.";

function randomGlyph(): string {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
}

export function MatrixRain({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const fontFamily =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--font-mono")
        .trim() || "ui-monospace, monospace";

    let cols = 0;
    let rows = 0;
    let chars: string[] = [];
    let alpha = new Float32Array(0);
    let heads = new Float32Array(0); // per column: current head row (float)
    let speeds = new Float32Array(0);

    const scatterStill = () => {
      for (let i = 0; i < alpha.length; i++) {
        alpha[i] = Math.random() < 0.28 ? 0.25 + Math.random() * 0.6 : 0;
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.max(1, Math.floor(rect.width / CELL_W));
      rows = Math.max(1, Math.floor(rect.height / CELL_H));
      chars = Array.from({ length: cols * rows }, randomGlyph);
      alpha = new Float32Array(cols * rows);
      heads = new Float32Array(cols);
      speeds = new Float32Array(cols);
      for (let c = 0; c < cols; c++) {
        heads[c] = Math.random() * rows * 2 - rows;
        speeds[c] = 0.35 + Math.random() * 0.75;
      }
    };

    const step = () => {
      for (let i = 0; i < alpha.length; i++) alpha[i] *= 0.945;
      for (let c = 0; c < cols; c++) {
        heads[c] += speeds[c];
        const r = Math.floor(heads[c]);
        if (r >= 0 && r < rows) {
          const i = r * cols + c;
          chars[i] = randomGlyph();
          alpha[i] = 1;
        }
        if (heads[c] > rows + 6) {
          heads[c] = -Math.random() * rows;
          speeds[c] = 0.35 + Math.random() * 0.75;
        }
      }
    };

    const draw = () => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `500 14px ${fontFamily}`;
      ctx.fillStyle = INK;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const a = alpha[r * cols + c];
          if (a < 0.04) continue;
          // The head of each stream is full strength; the trail falls away fast.
          ctx.globalAlpha = a > 0.9 ? 1 : a * 0.62;
          ctx.fillText(
            chars[r * cols + c],
            c * CELL_W + CELL_W / 2,
            r * CELL_H + CELL_H / 2
          );
        }
      }
      ctx.globalAlpha = 1;
    };

    resize();
    if (reduceMotion) {
      scatterStill();
    } else {
      for (let i = 0; i < 40; i++) step(); // start mid-flow, not on an empty frame
    }
    draw();

    let raf = 0;
    let last = 0;
    let visible = true;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden || now - last < TICK_MS) return;
      last = now;
      step();
      draw();
    };
    if (!reduceMotion) raf = requestAnimationFrame(loop);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(canvas);

    const ro = new ResizeObserver(() => {
      resize();
      if (reduceMotion) scatterStill();
      draw();
    });
    ro.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
