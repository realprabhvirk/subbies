/**
 * Re-mounts on every dashboard navigation (that's what a template is for),
 * so each page fades up gently with the glide easing. Reduced motion: none
 * (the animation lives in a no-preference media query in globals.css).
 */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
