"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Before / after comparison with a draggable divider. The divider is a native range input stretched
 * over the panels, so it works with touch, mouse, keyboard (arrow keys) and screen readers.
 */
export function CompareSlider({
  before,
  after,
  beforeLabel,
  afterLabel,
}: {
  before: React.ReactNode;
  after: React.ReactNode;
  beforeLabel: string;
  afterLabel: string;
}) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  // The first time it scrolls into view, nudge the divider so people see it can be dragged.
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const step = (now: number) => {
          if (touched.current) return;
          const t = Math.min(1, (now - start) / 1400);
          setPos(Math.round(50 - 16 * Math.sin(t * Math.PI)));
          if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={box} className="relative h-[440px] select-none overflow-hidden rounded-2xl border bg-card shadow-[0_30px_60px_-34px_rgb(0_0_0/0.45)] sm:h-[400px]">
      <div className="absolute inset-0">{before}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
        {after}
      </div>

      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground/70" style={{ left: `${pos}%` }}>
        <span className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-foreground text-background shadow-lg">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 6-6 6 6 6M15 6l6 6-6 6" />
          </svg>
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => {
          touched.current = true;
          setPos(Number(e.target.value));
        }}
        aria-label={`Compare: ${beforeLabel} on the left, ${afterLabel} on the right`}
        aria-valuetext={`${pos}% ${beforeLabel}`}
        className="absolute inset-0 z-10 h-full w-full cursor-ew-resize appearance-none bg-transparent opacity-0 focus-visible:opacity-0"
      />
      <span className="pointer-events-none absolute inset-0 z-20 rounded-2xl ring-ring/60 [input:focus-visible~&]:ring-4" aria-hidden="true" />
    </div>
  );
}
