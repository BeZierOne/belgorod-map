import type { ReactNode } from "react";
import { cn } from "./cn";

export type FormFieldAlign = "start" | "center";

export type FormFieldProps = {
  label: string;
  children: ReactNode;
  className?: string;
  labelClassName?: string;
  /**
   * Cross-axis alignment of the row — Figma Form default is `start`.
   * Visibility row in Форма overrides to `center` (counterAxisAlignItems).
   */
  align?: FormFieldAlign;
};

/**
 * Figma Form component (33:2890 / board 49:5063).
 *
 * Structure:
 * - horizontal auto-layout, gap 58, hug height
 * - label frame 72×38 with padding-top 13 + CAP_HEIGHT leading trim
 * - right slot for any input (Text-field, Input, Upload, chips, radiogroup, …)
 *
 * Big forms (e.g. PhotoForm / Форма 33:3085) are several of these composed.
 * Baseline alignment comes from the label padding + trim — not per-row hacks.
 */
export function FormField({
  label,
  children,
  className,
  labelClassName,
  align = "start",
}: FormFieldProps) {
  return (
    <div
      className={cn(
        "flex w-full gap-[58px]",
        align === "center" ? "items-center" : "items-start",
        className,
      )}
      data-name="Form"
    >
      {/* Frame 22 — fixed 72×38, padding-top 13 */}
      <div
        className={cn(
          "font-bbkv box-border flex h-[38px] w-[72px] shrink-0 items-start pt-[13px] text-[16px] leading-normal text-[#100f0e]",
          labelClassName,
        )}
      >
        {/*
          Figma leadingTrim CAP_HEIGHT → text-box-trim + cap/alphabetic.
          BBKV VF often ignores trim for layout size in Chrome; height:1cap
          keeps the same layout box Figma uses (11px at 16px) so pt-13 lands
          caps on the control first-line.
        */}
        <span
          className={cn(
            "block h-[1cap] overflow-visible whitespace-nowrap leading-none",
            "[text-box-trim:trim-both] [text-box-edge:cap_alphabetic]",
          )}
        >
          {label}
        </span>
      </div>
      {/* input slot */}
      <div
        className="flex min-w-0 flex-1 flex-col items-start"
        data-name="input"
      >
        {children}
      </div>
    </div>
  );
}
