"use client";

import type { InputHTMLAttributes } from "react";
import { cn } from "./cn";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** Narrow year-style field (Figma input 33:2928) */
  narrow?: boolean;
};

/** Single-line field — Figma input (33:2928) + form year field. */
export function Input({ className, narrow, ...rest }: InputProps) {
  return (
    <input
      className={cn(
        /* Figma input: pt 8 / pb 10 / px 12, h 39 */
        "font-bbkv box-border rounded-[8px] border border-solid border-[#979797] bg-transparent px-3 pb-2.5 pt-2 text-[16px] leading-none text-[#100f0e] outline-none transition-colors",
        "[text-box-trim:trim-both] [text-box-edge:cap_alphabetic]",
        "hover:border-black focus:border-black",
        "placeholder:text-[#777]",
        narrow ? "h-[39px] w-[76px]" : "h-[39px] w-full",
        className,
      )}
      {...rest}
    />
  );
}
