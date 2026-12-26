"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { prefersReducedMotion } from "@/lib/motion/reduced";

/*
 * Marketing motion, no dependencies. CSS (marketing.css) does the animating;
 * these components only flip data attributes.
 * Content is never hidden without JS or with reduced motion: the hidden
 * start state only applies under `scripting: enabled` and no-preference.
 */

type Anim = "up" | "left" | "right" | "stagger";

/**
 * Fades and slides its children in the first time a fifth of it is on screen.
 * "stagger" brings its direct children in one after another.
 */
export function InView({
  children,
  anim = "up",
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  anim?: Anim;
  /** ms, for staggering siblings. */
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      el.dataset.in = "";
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.in = "";
          io.disconnect();
        }
      },
      // A fifth of the block, or of the screen when the block is taller than it.
      { threshold: Math.min(0.2, (window.innerHeight * 0.2) / Math.max(1, el.offsetHeight)) },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} data-anim={anim} style={{ "--anim-delay": `${delay}ms` } as CSSProperties} className={className}>
      {children}
    </div>
  );
}

/** Stops the idle float inside it while it is off screen. */
export function PauseOffscreen({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => el.toggleAttribute("data-offscreen", !e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

const MAX_TILT = 4;

/** Leans towards the mouse, four degrees at most. Mouse only: a phone stays straight. */
export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const lean = (x: number, y: number) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      if (ref.current) ref.current.style.transform = x || y ? `rotateX(${-y * MAX_TILT}deg) rotateY(${x * MAX_TILT}deg)` : "";
    });
  };
  return (
    <div
      className={`[perspective:1200px] ${className}`}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || prefersReducedMotion()) return;
        const r = e.currentTarget.getBoundingClientRect();
        lean(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
      }}
      onPointerLeave={() => lean(0, 0)}
    >
      <div ref={ref} className="transition-transform duration-300 ease-out motion-reduce:transition-none">
        {children}
      </div>
    </div>
  );
}

/**
 * Counts up to `to` the first time it is seen. The real number is what the
 * server sends and what screen readers and search engines get; the count only
 * runs for a figure that starts off screen, so nothing visible jumps back to 0.
 */
export function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !("IntersectionObserver" in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    let raf = 0;
    const show = (n: number) => (el.textContent = `${n}${suffix}`);
    show(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 900);
        show(Math.round(to * (1 - (1 - t) ** 3)));
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      show(to);
    };
  }, [to, suffix]);
  return (
    <>
      <span className="sr-only">
        {to}
        {suffix}
      </span>
      <span ref={ref} aria-hidden className="tabular-nums">
        {to}
        {suffix}
      </span>
    </>
  );
}

export interface StoryStep {
  title: string;
  body: ReactNode;
  visual: ReactNode;
}

/**
 * Pinned scroll story. On desktop the visual sits in a sticky stage and
 * swaps as each step reaches the middle of the screen; the step text
 * scrolls past beside it. On a phone each step simply shows its own visual.
 */
export function StoryScroller({ steps }: { steps: StoryStep[] }) {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    for (const el of items.current) if (el) io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-20">
      <div aria-hidden className="hidden lg:block">
        <div className="sticky top-24 h-[min(36rem,calc(100svh-8rem))]">
          <div
            className="relative isolate h-full overflow-hidden rounded-[28px] sky-panel"
          >
            {steps.map((s, i) => (
              <div
                key={s.title}
                data-state={i === active ? "on" : i < active ? "past" : "next"}
                className="story-frame absolute inset-0 flex items-center justify-center p-8"
              >
                <div className="w-full max-w-md">{s.visual}</div>
              </div>
            ))}
            <div className="absolute bottom-6 left-6 flex items-center gap-1.5">
              {steps.map((s, i) => (
                <span
                  key={s.title}
                  className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? "w-8 bg-brand" : "w-3 bg-brand/20"}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <ol>
        {steps.map((s, i) => (
          <li
            key={s.title}
            data-step={i}
            ref={(el) => {
              items.current[i] = el;
            }}
            className="flex flex-col justify-center py-10 first:pt-6 lg:min-h-[70svh] lg:py-0"
          >
            <div
              className={`relative border-l-[3px] pl-6 transition-[opacity,border-color] duration-500 sm:pl-8 ${
                i === active ? "border-brand" : "border-line lg:opacity-40"
              }`}
            >
              <span
                className={`inline-flex h-11 w-11 items-center justify-center rounded-full text-lg font-semibold transition-colors duration-500 ${
                  i === active ? "bg-brand text-white shadow-md" : "bg-brand-tint text-brand"
                }`}
              >
                {i + 1}
              </span>
              <h3 className="mt-4 text-[1.75rem] leading-tight sm:text-[2.25rem]">{s.title}</h3>
              <div className="mt-3 max-w-[36ch] text-lg text-ink-muted">{s.body}</div>
            </div>
            <InView className="mt-8 lg:hidden">
              <div aria-hidden className="sky-panel relative isolate overflow-hidden rounded-[24px] px-5 py-8">
                <div className="mx-auto w-full max-w-sm">{s.visual}</div>
              </div>
            </InView>
          </li>
        ))}
      </ol>
    </div>
  );
}
