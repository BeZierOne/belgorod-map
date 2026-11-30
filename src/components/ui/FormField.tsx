import type { ReactNode } from "react";
import { cn } from "./cn";

export type FormFieldProps = {
  label: string;
  children: ReactNode;
  className?: string;
  /** Align label with single-line controls */
  labelClassName?: string;
};

/** Label + control row used inside Figma Форма (33:3085). */
export function FormField({
  label,
  children,
  className,
  labelClassName,
}: FormFieldProps) {
  return (
    <div
      className={cn(
        "flex w-full items-start gap-[58px]",
        className,
      )}
    >
      <div
        className={cn(
          "font-bbkv flex h-[38px] w-[72px] shrink-0 items-start pt-[13px] text-[16px] leading-normal text-[#100f0e]",
          labelClassName,
        )}
      >
        {label}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start">{children}</div>
    </div>
  );
}
