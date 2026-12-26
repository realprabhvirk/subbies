/**
 * A compliance bar that fills from empty to its value when it appears. The bar
 * is always full length and slides in under a rounded track, so only a
 * transform moves and its end stays round at any value. The figure it stands
 * for is always written beside it: this is never the only way to read it.
 */
export function FillBar({ percent, color, track = "bg-line", className = "" }: {
  /** 0 to 100. */
  percent: number;
  /** Background class of the filled part. */
  color: string;
  track?: string;
  className?: string;
}) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className={`h-2 overflow-hidden rounded-full ${track} ${className}`}>
      <div className={`fill-in h-full w-full rounded-full ${color}`} style={{ transform: `translateX(${p - 100}%)` }} />
    </div>
  );
}
