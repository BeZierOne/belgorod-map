"use client";

import type { InputHTMLAttributes } from "react";
import { cn } from "./cn";

export type RadioProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type"
> & {
  label: string;
};

/** Figma Radio (33:3776) + labeled radio (33:3791). */
export function Radio({ label, className, id, ...rest }: RadioProps) {
  const inputId =
    id ?? (rest.name ? `${rest.name}-${String(rest.value ?? "")}` : undefined);
  return (
    <label
      htmlFor={inputId}
      className={cn(
        "font-bbkv inline-flex cursor-pointer items-center gap-2 rounded-[8px] pb-[7px] pt-[5px] text-[16px] leading-none text-[#100f0e]",
        "[text-box-trim:trim-both] [text-box-edge:cap_alphabetic]",
        className,
      )}
    >
      <input
        id={inputId}
        type="radio"
        className="peer sr-only"
        {...rest}
      />
      <span
        aria-hidden
        className="relative inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-[#100f0e] peer-checked:after:absolute peer-checked:after:inset-1 peer-checked:after:rounded-full peer-checked:after:bg-[#100f0e] peer-focus-visible:ring-2 peer-focus-visible:ring-[rgba(27,113,242,0.5)]"
      />
      <span className="leading-none">{label}</span>
    </label>
  );
}

export type RadioGroupOption = { value: string; label: string };

export type RadioGroupProps = {
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: RadioGroupOption[];
  className?: string;
};

/** Figma radiogroup (33:3850). */
export function RadioGroup({
  name,
  value,
  onChange,
  options,
  className,
}: RadioGroupProps) {
  return (
    <div
      role="radiogroup"
      className={cn("flex flex-wrap items-center gap-3", className)}
    >
      {options.map((opt) => (
        <Radio
          key={opt.value}
          name={name}
          value={opt.value}
          label={opt.label}
          checked={value === opt.value}
          onChange={() => onChange(opt.value)}
        />
      ))}
    </div>
  );
}
