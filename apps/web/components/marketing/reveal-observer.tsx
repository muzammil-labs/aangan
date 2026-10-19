"use client";

import { useEffect } from "react";

/**
 * Scroll reveal for browsers without CSS scroll-driven animations (Safari, Firefox): adds `is-visible`
 * to each `.reveal` as it enters the screen. Content is never hidden unless this script runs, and
 * nothing moves for visitors who prefer reduced motion.
 */
export function RevealObserver() {
  useEffect(() => {
    if (CSS.supports("animation-timeline: view()")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("reveal-js");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      root.classList.remove("reveal-js");
    };
  }, []);
  return null;
}
