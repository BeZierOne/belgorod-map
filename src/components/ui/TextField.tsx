"use client";

import type { TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

export type TextFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Multi-line text field — Figma Text-field (33:2846): default/filled/typing/hover. */
export function TextField({ className, ...rest }: TextFieldProps) {
  return (
    <textarea
      className={cn(
        /* Figma Text-field filled: text at y=9,h=19 → py 8 + leading 19 */
        "font-bbkv box-border min-h-[94px] w-full resize-y rounded-[8px] border border-solid border-[#979797] bg-transparent px-3 py-2 text-[16px] leading-[19px] text-[#100f0e] outline-none transition-colors",
        "hover:border-black focus:border-black",
        "placeholder:text-[#777]",
        className,
      )}
      {...rest}
    />
  );
}
