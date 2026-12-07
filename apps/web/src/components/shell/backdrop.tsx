"use client";

/**
 * Animated backdrop, used only on the sign-in page: three aurora blobs drifting slowly behind a faint grid, with soft
 * bokeh orbs rising through them. Deterministic positions (derived from the index) keep the
 * server and client markup identical. Decorative only; motion stops under reduced-motion.
 */
const ORBS = Array.from({ length: 14 }, (_, i) => {
  const seed = (i * 7919 + 104729) % 233280;
  const r = (n: number) => ((seed * (n + 1)) % 1000) / 1000;
  return {
    left: `${Math.round(r(1) * 100)}%`,
    size: 40 + Math.round(r(2) * 160),
    duration: 22 + Math.round(r(3) * 26),
    delay: -Math.round(r(4) * 40),
    opacity: 0.06 + r(5) * 0.16,
    sway: 20 + Math.round(r(6) * 60),
  };
});

export function Backdrop({ fixed = false }: { fixed?: boolean }) {
  return (
    <div aria-hidden className={`pointer-events-none ${fixed ? "fixed" : "absolute"} inset-0 -z-10 overflow-hidden`}>
      <div className="login-grid absolute inset-0" />
      <div className="login-aurora login-aurora-a absolute" />
      <div className="login-aurora login-aurora-b absolute" />
      <div className="login-aurora login-aurora-c absolute" />
      {ORBS.map((o, i) => (
        <span
          key={i}
          className="login-orb absolute bottom-[-20%] block rounded-full"
          style={
            {
              left: o.left,
              width: o.size,
              height: o.size,
              opacity: o.opacity,
              animationDuration: `${o.duration}s`,
              animationDelay: `${o.delay}s`,
              "--sway": `${o.sway}px`,
            } as React.CSSProperties
          }
        />
      ))}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,color-mix(in_oklab,var(--background)_80%,transparent)_100%)]" />
    </div>
  );
}
