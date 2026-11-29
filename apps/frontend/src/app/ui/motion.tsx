"use client";

import { animate, motion, useInView, type Variants } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToMotionPreference(callback: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
}

const ease = [0.22, 1, 0.36, 1] as const;
const transition = { duration: 0.48, ease };
export const motionPresets = {
  fade: { opacity: [0.94, 1] },
  up: { opacity: [0.94, 1], y: [12, 0] },
  down: { opacity: [0.94, 1], y: [-8, 0] },
  image: { opacity: [0.85, 1], scale: [0.985, 1] },
  scale: { opacity: [0.8, 1], scale: [0.98, 1] },
};

const stagger: Variants = {
  enter: { transition: { staggerChildren: 0.065 } },
};
const entrance: Variants = {
  enter: { ...motionPresets.up, transition },
};

export function Reveal({ children, preset = "up", className }: { children: ReactNode; preset?: keyof typeof motionPresets; className?: string }) {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={false} whileInView={reduced ? undefined : motionPresets[preset]} viewport={{ once: true, amount: 0.18 }} transition={transition}>{children}</motion.div>;
}

export function HeroEntrance({ children }: { children: ReactNode[] }) {
  const reduced = useReducedMotion();
  return <motion.div initial={false} animate={reduced ? undefined : "enter"} variants={stagger}>
    {children.map((child, index) => <motion.div key={index} variants={entrance}>{child}</motion.div>)}
  </motion.div>;
}

export function VerifiedCount({ count }: { count: number }) {
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(count);
  useEffect(() => {
    if (reduced || !visible) return;
    const animation = animate(0, count, { ...transition, onUpdate: value => setDisplay(Math.round(value)), onComplete: () => setDisplay(count) });
    return () => animation.stop();
  }, [count, reduced, visible]);
  return <strong ref={ref} className="verified-count"><span className="sr-only">{count.toLocaleString("en-IN")}</span><span aria-hidden="true">{(reduced ? count : display).toLocaleString("en-IN")}</span></strong>;
}
