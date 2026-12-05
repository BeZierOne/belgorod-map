"use client";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

export type CloseButtonVariant = "filled" | "ghost" | "dark";

export type CloseButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: CloseButtonVariant;
  size?: 32 | 12;
};

/** Figma Button Close — filled / ghost / dark (object card 5555:3120). */
export function CloseButton({
  variant = "filled",
  size = 32,
  className,
  type = "button",
  "aria-label": ariaLabel = "Закрыть",
  ...rest
}: CloseButtonProps) {
  const small = size === 12;
  const iconSrc = small
    ? "/ui-kit/close-small.svg"
    : variant === "dark"
      ? "/ui-kit/object-card/close-x-light.svg"
      : "/ui-kit/close-x.svg";
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      className={cn(
        /* No position here — callers pass absolute for overlays; `relative` fought that via cn(). */
        "inline-flex shrink-0 items-center justify-center overflow-hidden outline-none transition-colors",
        small ? "size-3 rounded" : "size-8 rounded-[12px]",
        variant === "filled" &&
          "bg-[#d2d2d2] hover:bg-[#c7c7c7] focus-visible:border-2 focus-visible:border-[#bbbec1]",
        variant === "ghost" &&
          "bg-transparent hover:bg-[#dbdbdb] focus-visible:border-2 focus-visible:border-black",
        variant === "dark" &&
          "bg-[#444] hover:bg-[#555] focus-visible:border-2 focus-visible:border-[#bbbec1]",
        className,
      )}
      {...rest}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={iconSrc}
        alt=""
        width={small ? 12 : 24}
        height={small ? 12 : 24}
        className="pointer-events-none"
        aria-hidden
      />
    </button>
  );
}
