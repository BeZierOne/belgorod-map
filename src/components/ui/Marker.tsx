import { cn } from "./cn";

export type MarkerProps = {
  /** Photo count badge (Figma 24:981). Ignored when `src` is set. */
  count?: number | string;
  /** Cover photo URL — circular thumbnail marker (Guest Map 33:3144). */
  src?: string | null;
  /** Selected / active state — blue focus ring. */
  selected?: boolean;
  className?: string;
  size?: number;
  alt?: string;
};

/**
 * Map pin: count badge (kit 24:981) or circular photo thumbnail
 * matching Guest Map markers (33:3144) with selected glow.
 */
export function Marker({
  count = 1,
  src,
  selected = false,
  className,
  size = 48,
  alt = "",
}: MarkerProps) {
  if (src) {
    return (
      <span
        className={cn("inline-flex shrink-0", className)}
        style={{ width: size, height: size }}
      >
        <span
          className={cn(
            "block size-full overflow-hidden rounded-full bg-[#dbdbdb] shadow-popup transition-transform duration-200 ease-out hover:scale-110",
            selected
              ? "outline outline-[3px] outline-[#1b71f2] outline-offset-0 ring-4 ring-[rgba(27,113,242,0.35)]"
              : "outline outline-[2px] outline-white outline-offset-0",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            width={size}
            height={size}
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
            draggable={false}
          />
        </span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "font-bbkv inline-flex items-center justify-center rounded-full bg-[#100f0e] text-[14px] font-medium text-white shadow-popup",
        selected &&
          "outline outline-[3px] outline-[#1b71f2] ring-4 ring-[rgba(27,113,242,0.35)]",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {count}
    </span>
  );
}
