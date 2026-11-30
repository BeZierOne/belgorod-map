"use client";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

export type ChipStyle = "default" | "secondary";

export type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  chipStyle?: ChipStyle;
};

/**
 * Figma Chip set (21:574).
 * default style: active = ink fill; idle = transparent (map bar).
 * secondary style: active = ink; idle = #dbdbdb (popup / form tags).
 */
export function Chip({
  active = false,
  chipStyle = "default",
  className,
  type = "button",
  children,
  ...rest
}: ChipProps) {
  const secondary = chipStyle === "secondary";
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        "font-bbkv inline-flex shrink-0 flex-col items-start rounded-[8px] px-3 pb-[7px] pt-[5px] text-[14px] font-medium leading-none outline-none transition-colors",
        "[text-box-trim:trim-both] [text-box-edge:cap_alphabetic]",
        active && "bg-[#100f0e] text-white",
        !active &&
          secondary &&
          "bg-[#dbdbdb] text-[#100f0e] hover:bg-[#cecece] focus-visible:border-2 focus-visible:border-[rgba(84,92,100,0.4)]",
        !active &&
          !secondary &&
          "bg-transparent text-[#100f0e] hover:bg-[#dbdbdb] focus-visible:bg-[#dbdbdb] focus-visible:border-2 focus-visible:border-[rgba(84,92,100,0.4)]",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
