import { cn } from "./cn";

export type MarkerProps = {
  count?: number | string;
  className?: string;
  size?: number;
};

/** Figma Marker (24:981) — circular photo count pin. */
export function Marker({ count = 1, className, size = 36 }: MarkerProps) {
  return (
    <span
      className={cn(
        "font-bbkv inline-flex items-center justify-center rounded-full bg-[#100f0e] text-[14px] font-medium text-white shadow-popup",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {count}
    </span>
  );
}
