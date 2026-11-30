import type { ReactNode } from "react";
import { cn } from "./cn";

export type FormFieldProps = {
  label: string;
  children: ReactNode;
  className?: string;
  /** Align label with single-line controls */
  labelClassName?: string;
  /**
   * Row cross-axis alignment.
   * Figma Форма: most rows `start`; Видимость uses `center`.
   */
  align?: "start" | "center";
};

/**
 * Label + control row — Figma Form (33:2890) / Форма (33:3085).
 *
 * Label text is inset 13px from the top of the row so its baseline matches
 * the first line of text inside the control (Text-field content at y≈9,
 * year input pt 8, upload py 8, chips wrap pt 6). Figma uses
 * text-box-trim/cap-alphabetic on the label (height 11 at 16px).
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
    >
      <div
        className={cn(
          /* Figma label frame is always 72×38 with text at y=13 (h=11 trimmed).
             Fixed height matters for align=center (Видимость): centering the
             38px frame against the radio row lifts the pt-13 text onto the
             radio label baseline. */
          "font-bbkv box-border flex h-[38px] w-[72px] shrink-0 items-start pt-[13px] text-[16px] leading-none text-[#100f0e]",
          "[text-box-trim:trim-both] [text-box-edge:cap_alphabetic]",
          labelClassName,
        )}
      >
        {label}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start">{children}</div>
    </div>
  );
}
