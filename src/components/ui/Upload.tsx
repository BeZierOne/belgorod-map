"use client";

import {
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { cn } from "./cn";
import { CloseButton } from "./CloseButton";
import { Loader } from "./Loader";

export type UploadFile = {
  id: string;
  name: string;
  kind: "jpg" | "png" | "other";
  status: "ready" | "loading" | "error";
};

export type UploadProps = {
  className?: string;
  accept?: string;
  hint?: string;
  error?: string | null;
  files?: UploadFile[];
  onFilesSelected?: (files: File[]) => void;
  onRemove?: (id: string) => void;
  multiple?: boolean;
};

function kindFromName(name: string): UploadFile["kind"] {
  const lower = name.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "jpg";
  if (lower.endsWith(".png")) return "png";
  return "other";
}

/** Figma Upload (43:4721 / 33:1891) — dropzone + file rows + loader. */
export function Upload({
  className,
  accept = "image/jpeg,image/png,.jpg,.jpeg,.png",
  hint = "Только файлы jpeg и png. Не более 200 Мб",
  error = null,
  files = [],
  onFilesSelected,
  onRemove,
  multiple = true,
}: UploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = useCallback(() => inputRef.current?.click(), []);

  const handleFiles = useCallback(
    (list: FileList | null) => {
      if (!list?.length) return;
      onFilesSelected?.(Array.from(list));
    },
    [onFilesSelected],
  );

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = "";
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className={cn("flex w-full max-w-[334px] flex-col items-start", className)}>
      <button
        type="button"
        onClick={pick}
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          /* Figma upload row: text at y=9,h=19 inside 37px frame */
          "font-bbkv flex w-full items-center justify-between rounded-[8px] border border-dashed border-[rgba(0,0,0,0.4)] px-3 py-2 text-left text-[16px] leading-[19px] text-[#100f0e] outline-none transition-colors",
          dragging && "border-black bg-black/5",
          "focus-visible:border-black",
        )}
      >
        <span className="leading-[19px]">
          Выберите фото{" "}
          <span className="text-[#777]">или перетащите сюда</span>
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ui-kit/upload.svg" alt="" width={18} height={18} aria-hidden />
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={onChange}
      />
      <div className="flex w-full flex-col items-start py-2">
        {error ? (
          <p className="font-bbkv px-3 text-[12px] leading-normal text-[#f7010d]">
            {error}
          </p>
        ) : files.length === 0 ? (
          <p className="font-bbkv px-3 text-[12px] leading-normal text-[#777]">
            {hint}
          </p>
        ) : (
          files.map((f) => (
            <div
              key={f.id}
              className="flex w-full items-center gap-2.5 px-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    f.kind === "png"
                      ? "/ui-kit/file-png.svg"
                      : "/ui-kit/file-jpg.svg"
                  }
                  alt=""
                  width={20}
                  height={20}
                  className="shrink-0"
                  aria-hidden
                />
                <span className="font-bbkv truncate text-[12px] leading-normal text-[#100f0e]">
                  {f.name}
                </span>
              </div>
              {f.status === "loading" ? (
                <Loader size={12} className="text-[#100f0e]" />
              ) : (
                <CloseButton
                  size={12}
                  variant="ghost"
                  aria-label={`Удалить ${f.name}`}
                  onClick={() => onRemove?.(f.id)}
                />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function fileKindFromName(name: string): UploadFile["kind"] {
  return kindFromName(name);
}
