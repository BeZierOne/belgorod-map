"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "./cn";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { CloseButton } from "./CloseButton";

export type ModalProps = {
  open?: boolean;
  onClose?: () => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  /**
   * When false, renders as a non-blocking popup (Figma «попап»):
   * no modal semantics — map/chrome stay interactive behind it.
   */
  modal?: boolean;
  /** Dark object-card chrome (Figma 5624:2576) — default stays light for UI kit. */
  tone?: "light" | "dark";
};

/** Shell: white card + Shadow-popup + 12px radius (Figma попап). */
export function Modal({
  open = true,
  onClose,
  className,
  style,
  children,
  modal = true,
  tone = "light",
}: ModalProps) {
  if (!open) return null;
  const dark = tone === "dark";
  return (
    <div
      role="dialog"
      aria-modal={modal ? "true" : "false"}
      style={style}
      className={cn(
        "relative flex w-full flex-col items-start overflow-hidden rounded-[12px]",
        dark
          ? "map-chrome-dark max-w-[600px] shadow-none"
          : "shadow-popup max-w-[500px] bg-white",
        className,
      )}
    >
      {children}
      {onClose ? (
        <span className="sr-only">
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </span>
      ) : null}
    </div>
  );
}

export type ModalHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose?: () => void;
  className?: string;
};

/** Figma `up` header variants (27:1467 / 27:1492). */
export function ModalHeader({
  title,
  subtitle,
  onClose,
  className,
}: ModalHeaderProps) {
  return (
    <div
      className={cn(
        "flex w-full items-start gap-3 border-b border-[rgba(42,38,33,0.1)] px-6 pt-6",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 pb-4">
        {subtitle ? (
          <p className="font-bbkv text-[16px] font-light leading-normal text-[#73767d]">
            {subtitle}
          </p>
        ) : null}
        <div className="font-bbkv w-full text-[24px] font-bold leading-normal text-[#100f0e]">
          {title}
        </div>
      </div>
      {onClose ? <CloseButton onClick={onClose} /> : null}
    </div>
  );
}

export type ModalActionsProps = {
  primaryLabel?: string;
  secondaryLabel?: string;
  onPrimary?: () => void;
  onSecondary?: () => void;
  className?: string;
};

/** Figma Кнопки footer (27:1426). */
export function ModalActions({
  primaryLabel = "Добавить фото",
  secondaryLabel,
  onPrimary,
  onSecondary,
  className,
}: ModalActionsProps) {
  return (
    <div
      className={cn(
        "flex w-full items-start gap-2 border-b border-[rgba(42,38,33,0.1)] p-[18px]",
        className,
      )}
    >
      {primaryLabel ? (
        <Button variant="primary" size="m" onClick={onPrimary}>
          {primaryLabel}
        </Button>
      ) : null}
      {secondaryLabel ? (
        <Button variant="secondary" size="m" onClick={onSecondary}>
          {secondaryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export type ModalBodyProps = {
  description?: ReactNode;
  tags?: string[];
  className?: string;
  children?: ReactNode;
};

export function ModalBody({
  description,
  tags,
  className,
  children,
}: ModalBodyProps) {
  return (
    <div className={cn("flex w-full flex-col items-start px-6 py-2", className)}>
      {description ? (
        <div className="font-bbkv py-2 text-[16px] leading-normal text-[#100f0e]">
          {description}
        </div>
      ) : null}
      {tags?.length ? (
        <div className="flex flex-wrap content-center items-center gap-1 py-2">
          {tags.map((t) => (
            <Chip key={t} chipStyle="secondary" active={false} interactive={false}>
              {t}
            </Chip>
          ))}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export type YearBadgeProps = {
  year: string | number;
  className?: string;
};

/** Figma Год badge (33:4369) — frosted pill over media. */
export function YearBadge({ year, className }: YearBadgeProps) {
  return (
    <span
      className={cn(
        "font-bbkv inline-flex h-8 items-center justify-center rounded-[12px] bg-white/15 px-3 text-[12px] leading-normal text-white backdrop-blur-[7px]",
        className,
      )}
    >
      {year} год
    </span>
  );
}
