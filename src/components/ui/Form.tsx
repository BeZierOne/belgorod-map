"use client";

import { useState } from "react";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { FormField } from "./FormField";
import { Input } from "./Input";
import { RadioGroup } from "./Radio";
import { TextField } from "./TextField";
import { Upload, type UploadFile, fileKindFromName } from "./Upload";
import { cn } from "./cn";

export type PhotoFormValues = {
  description: string;
  year: string;
  tags: string[];
  visibility: "public" | "team";
};

export type PhotoFormProps = {
  className?: string;
  tagOptions?: string[];
  initial?: Partial<PhotoFormValues>;
  onSubmit?: (values: PhotoFormValues, files: UploadFile[]) => void;
};

const DEFAULT_TAGS = [
  "Все теги",
  "Дверь",
  "Двор",
  "Деталь",
  "Интерьер",
  "Крыша",
  "Лестница",
  "Общий вид",
  "Окно",
  "Порог",
  "Фасад",
];

/**
 * Composed Figma Форма (33:3085) — several Form (FormField) rows.
 * Label baselines come from FormField’s padding-top 13; slot content
 * matches Figma (chips Frame 23 pt-6, visibility row items-center).
 */
export function PhotoForm({
  className,
  tagOptions = DEFAULT_TAGS,
  initial,
  onSubmit,
}: PhotoFormProps) {
  const [description, setDescription] = useState(initial?.description ?? "");
  const [year, setYear] = useState(initial?.year ?? "");
  const [tags, setTags] = useState<string[]>(initial?.tags ?? ["Все теги", "Окно"]);
  const [visibility, setVisibility] = useState<"public" | "team">(
    initial?.visibility ?? "team",
  );
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const toggleTag = (name: string) => {
    if (name === "Все теги") {
      setTags(["Все теги"]);
      return;
    }
    setTags((prev) => {
      const withoutAll = prev.filter((t) => t !== "Все теги");
      if (withoutAll.includes(name)) {
        const next = withoutAll.filter((t) => t !== name);
        return next.length ? next : ["Все теги"];
      }
      return [...withoutAll, name];
    });
  };

  return (
    <form
      id="ui-kit-photo-form"
      className={cn(
        "font-bbkv flex w-full max-w-[512px] flex-col items-start gap-6 px-6 pt-3",
        className,
      )}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(
          { description, year, tags, visibility },
          files,
        );
      }}
    >
      <FormField label="Описание">
        <TextField
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
          placeholder="Подпись к фото"
        />
      </FormField>

      <FormField label="Год">
        <Input
          narrow
          value={year}
          onChange={(e) => setYear(e.target.value)}
          inputMode="numeric"
          placeholder="1910"
        />
      </FormField>

      <FormField label="Фото">
        <Upload
          files={files}
          error={uploadError}
          onFilesSelected={(picked) => {
            const bad = picked.find(
              (f) =>
                !/\.(jpe?g|png)$/i.test(f.name) &&
                !["image/jpeg", "image/png"].includes(f.type),
            );
            if (bad) {
              setUploadError(`.${bad.name.split(".").pop()} не поддерживается`);
              return;
            }
            setUploadError(null);
            setFiles((prev) => [
              ...prev,
              ...picked.map((f, i) => ({
                id: `${f.name}-${Date.now()}-${i}`,
                name: f.name,
                kind: fileKindFromName(f.name),
                status: "ready" as const,
              })),
            ]);
          }}
          onRemove={(id) => setFiles((prev) => prev.filter((f) => f.id !== id))}
        />
      </FormField>

      <FormField label="Тэги">
        {/* Figma Frame 23: wrap, gap 4, padding-top 6 */}
        <div className="flex flex-wrap content-start items-center gap-1 pt-[6px]">
          {tagOptions.map((name) => (
            <Chip
              key={name}
              chipStyle="secondary"
              active={tags.includes(name)}
              onClick={() => toggleTag(name)}
            >
              {name}
            </Chip>
          ))}
        </div>
      </FormField>

      {/* Figma visibility Form instance: counterAxisAlignItems CENTER */}
      <FormField label="Видимость" align="center">
        <RadioGroup
          name="visibility"
          value={visibility}
          onChange={(v) => setVisibility(v as "public" | "team")}
          options={[
            { value: "public", label: "Публичное" },
            { value: "team", label: "Только для своих" },
          ]}
        />
      </FormField>

      <div className="h-px w-full bg-[#ccc]" />

      <Button type="submit" variant="primary" size="m">
        Сохранить
      </Button>
    </form>
  );
}
