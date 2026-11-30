"use client";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary";
export type ButtonSize = "m" | "L";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

/**
 * Figma `button` set (26:1396): type × size × state (default/hover/pressed/focused).
 * Hover/pressed/focused via CSS :hover :active :focus-visible.
 */
export function Button({
  variant = "primary",
  size = "m",
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const isL = size === "L";
  return (
    <button
      type={type}
      className={cn(
        "font-bbkv inline-flex shrink-0 flex-col items-start whitespace-nowrap leading-normal outline-none transition-colors",
        isL
          ? "rounded-[12px] px-4 pb-3 pt-2 text-[18px]"
          : "rounded-[8px] px-3 pb-[7px] pt-[5px] text-[16px]",
        variant === "primary" &&
          "bg-[#100f0e] text-[#fdf8f0] hover:bg-[#222223] active:bg-black focus-visible:bg-black focus-visible:border-2 focus-visible:border-[rgba(27,113,242,0.5)]",
        variant === "secondary" &&
          "bg-[#c9c9c9] text-[#515151] hover:bg-[#b4b4b4] active:bg-[#a2a2a2] focus-visible:bg-[#a2a2a2] focus-visible:border-2 focus-visible:border-[rgba(27,113,242,0.5)]",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
