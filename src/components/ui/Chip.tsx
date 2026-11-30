"use client";

import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type ChipStyle = "default" | "secondary";

type ChipShared = {
  active?: boolean;
  chipStyle?: ChipStyle;
  /**
   * When false, render as a static label (no button semantics, no hover/focus/active).
   * Use for tags inside building cards/popups.
   */
  interactive?: boolean;
  className?: string;
  children?: ReactNode;
};

export type ChipProps = ChipShared &
  (
    | ({ interactive?: true } & ButtonHTMLAttributes<HTMLButtonElement>)
    | ({ interactive: false } & HTMLAttributes<HTMLSpanElement>)
  );

/**
 * Figma Chip set (21:574).
 * default style: active = ink fill; idle = transparent (map bar).
 * secondary style: active = ink; idle = #dbdbdb (popup / form tags).
 */
export function Chip({
  active = false,
  chipStyle = "default",
  interactive = true,
  className,
  children,
  ...rest
}: ChipProps) {
  const secondary = chipStyle === "secondary";
  const classes = cn(
    /* Figma chip text at y=5,h=17 inside 29px chip */
    "font-bbkv inline-flex shrink-0 flex-col items-start rounded-[8px] px-3 pb-[7px] pt-[5px] text-[14px] font-medium leading-[17px]",
    active && "bg-[#100f0e] text-white",
    !active && secondary && "bg-[#dbdbdb] text-[#100f0e]",
    !active && !secondary && "bg-transparent text-[#100f0e]",
    interactive && "outline-none transition-colors",
    interactive &&
      !active &&
      secondary &&
      "hover:bg-[#cecece] focus-visible:border-2 focus-visible:border-[rgba(84,92,100,0.4)]",
    interactive &&
      !active &&
      !secondary &&
      "hover:bg-[#dbdbdb] focus-visible:bg-[#dbdbdb] focus-visible:border-2 focus-visible:border-[rgba(84,92,100,0.4)]",
    !interactive && "pointer-events-none select-none",
    className,
  );

  if (!interactive) {
    const spanProps = rest as HTMLAttributes<HTMLSpanElement>;
    return (
      <span className={classes} {...spanProps}>
        {children}
      </span>
    );
  }

  const {
    type = "button",
    ...buttonRest
  } = rest as ButtonHTMLAttributes<HTMLButtonElement>;

  return (
    <button
      type={type}
      aria-pressed={active}
      className={classes}
      {...buttonRest}
    >
      {children}
    </button>
  );
}
