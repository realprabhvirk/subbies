import { Check } from "lucide-react";

import { buttonClasses, type ButtonSize, type ButtonVariant } from "./button-styles";

/**
 * A button that becomes its own progress bar, then a tick, then a button again.
 * Same size and place throughout, so nothing around it moves.
 *
 * - `progress`: the job is running. The fill sits at `percent`; `label` says
 *   what is happening. Only pass a percent that something real has reached.
 *   `showPercent` writes the number too (a true byte count, not a stage).
 * - `done`: the job is confirmed. Full bar, tick, `done` as the label. The
 *   button can already be pressed again.
 *
 * The filled part is a second copy of the label in the opposite colours, slid
 * over the first: the outer layer moves one way and its content the other, so
 * the words stay still and stay readable on both sides of the edge.
 */
export function ProgressButton({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className = "",
  progress = null,
  showPercent = false,
  done = null,
  disabled,
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "children"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  progress?: { percent: number; label: string } | null;
  showPercent?: boolean;
  done?: string | null;
  children: React.ReactNode;
}) {
  const active = progress !== null || done !== null;
  const percent = progress ? Math.max(0, Math.min(100, progress.percent)) : 100;
  const content = progress ? (
    <>
      {progress.label}
      {showPercent && <span className="font-mono tabular-nums">{Math.round(percent)}%</span>}
    </>
  ) : (
    <>
      <Check className="arrive h-5 w-5" strokeWidth={2.5} aria-hidden />
      {done}
    </>
  );

  return (
    <>
      {/* Before the button, so spacing between siblings still sees it as last. */}
      {progress && (
        <span
          role="progressbar"
          className="sr-only"
          aria-label={progress.label}
          aria-valuemin={0}
          aria-valuemax={100}
          {...(showPercent ? { "aria-valuenow": Math.round(percent) } : { "aria-valuetext": progress.label })}
        />
      )}
      {/* Says each stage and the result once; never every percent. */}
      <span className="sr-only" aria-live="polite">
        {progress?.label ?? done}
      </span>
      <button
        {...props}
        disabled={disabled || progress !== null}
        aria-busy={progress !== null || undefined}
        className={buttonClasses(
          variant,
          size,
          `relative ${fullWidth ? "w-full" : ""} ${active ? "border-brand! bg-brand-tint! text-brand! opacity-100!" : ""} ${className}`,
        )}
      >
        {active ? content : children}
        {active && (
          <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
            <span
              className="progress-layer absolute inset-0 overflow-hidden bg-brand text-white"
              style={{ transform: `translateX(${percent - 100}%)` }}
            >
              <span
                className="progress-layer absolute inset-0 flex items-center justify-center gap-[inherit]"
                style={{ transform: `translateX(${100 - percent}%)` }}
              >
                <span className="inline-flex items-center gap-2">{content}</span>
              </span>
            </span>
          </span>
        )}
      </button>
    </>
  );
}
