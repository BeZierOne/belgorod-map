import { cn } from "./cn";

export type LoaderProps = {
  className?: string;
  size?: number;
  /** Accessible label */
  label?: string;
};

/**
 * Figma loader (33:1918) — 8 radial spokes with staggered opacity cycle.
 * Motion from get_motion_context: 2s keyframe trail, linear infinite;
 * CSS uses 1s per full highlight rotation (matching 8-step trail).
 */
export function Loader({
  className,
  size = 12,
  label = "Загрузка",
}: LoaderProps) {
  const spokes = Array.from({ length: 8 }, (_, i) => i);
  return (
    <span
      role="status"
      aria-label={label}
      className={cn("relative inline-block shrink-0", className)}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 12 12"
        width={size}
        height={size}
        className="block overflow-visible"
        aria-hidden
      >
        {spokes.map((i) => {
          const angle = i * 45;
          return (
            <line
              key={i}
              x1="6"
              y1="1.2"
              x2="6"
              y2="3.2"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              className="ui-loader-spoke"
              style={{
                transformOrigin: "6px 6px",
                transform: `rotate(${angle}deg)`,
                animationDelay: `${(-i * 0.125).toFixed(3)}s`,
              }}
            />
          );
        })}
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
