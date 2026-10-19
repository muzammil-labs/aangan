"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@aangan/ui";
import { unsplash } from "./photos";

// Background photos for the landing hero. Swap for photos of real Hyderabad societies when we have them.
const HERO_PHOTOS = ["1545324418-cc1a3fa10c00", "1516156008625-3a9d6067fab5", "1519494026892-80bbd2d6fd0d", "1497366216548-37526070297c"];

const EVERY_MS = 6500;

/**
 * Crossfading background photos with a slow zoom. Pauses on hover or keyboard focus on its controls,
 * skips while the tab is hidden, and never moves for visitors who ask for reduced motion.
 */
export function HeroSlider() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (paused || reduced) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setActive((n) => (n + 1) % HERO_PHOTOS.length);
    }, EVERY_MS);
    return () => window.clearInterval(t);
  }, [paused, reduced]);

  const stopped = paused || reduced;

  return (
    <>
      <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
        {HERO_PHOTOS.map((id, i) => (
          <div key={id} className={cn("absolute inset-0 transition-opacity duration-[1400ms] ease-out", i === active ? "opacity-100" : "opacity-0")}>
            <Image
              src={unsplash(id)}
              alt=""
              fill
              priority={i === 0}
              sizes="100vw"
              className={cn(
                "object-cover transition-transform duration-[8000ms] ease-out motion-reduce:transition-none",
                i === active && !reduced ? "scale-[1.07]" : "scale-100",
              )}
            />
          </div>
        ))}
        <div className="hero-scrim absolute inset-0" />
      </div>

      <div
        className="absolute end-4 bottom-4 z-20 flex items-center gap-1 rounded-full border bg-card/85 p-1 shadow-sm backdrop-blur sm:end-6"
        onMouseEnter={() => setPaused(true)}
        onFocus={() => setPaused(true)}
      >
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={stopped ? "Play background photos" : "Pause background photos"}
          aria-pressed={stopped}
          className="inline-flex size-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
        >
          {stopped ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
        </button>
        {HERO_PHOTOS.map((id, i) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setActive(i);
              setPaused(true);
            }}
            aria-label={`Show photo ${i + 1} of ${HERO_PHOTOS.length}`}
            aria-current={i === active}
            className="group inline-flex size-11 items-center justify-center rounded-full"
          >
            <span
              className={cn(
                "block h-2 rounded-full transition-all duration-300",
                i === active ? "w-6 bg-brand" : "w-2 bg-foreground/30 group-hover:bg-foreground/60",
              )}
            />
          </button>
        ))}
      </div>
    </>
  );
}
