"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Button,
  Chip,
  CloseButton,
  FormField,
  Input,
  Loader,
  Modal,
  RadioGroup,
  TextField,
  Upload,
  YearBadge,
  fileKindFromName,
  type UploadFile,
} from "@/components/ui";

type Tag = { id: string; slug: string; nameRu: string };
type Photo = {
  id: string;
  url: string;
  caption: string | null;
  year: number | null;
  visibility: "public" | "team_only";
  tags: Tag[];
};

type BuildingDetail = {
  id: string;
  name: string | null;
  address: string | null;
  note: string | null;
  year: number | null;
  centroidLat: number;
  centroidLng: number;
  photos: Photo[];
  isTeam: boolean;
};

const TAG_OPTIONS = [
  "dver",
  "dvor",
  "detal",
  "interier",
  "krysha",
  "lestnica",
  "obshchiy",
  "okno",
  "porog",
  "fasad",
];

const TELEGRAM_URL =
  process.env.NEXT_PUBLIC_TELEGRAM_URL?.trim() || "https://t.me/";

function formatMeta(data: BuildingDetail) {
  const coords = `${data.centroidLat.toFixed(6)}, ${data.centroidLng.toFixed(6)}`;
  if (data.address) return `${data.address} · ${coords}`;
  return coords;
}

export function BuildingPanel({
  buildingId,
  tags,
  onClose,
  onChanged,
}: {
  buildingId: string;
  tags: Tag[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data: session } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);
  const [data, setData] = useState<BuildingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Team-only: view card vs add/edit form (Figma 27:1513). */
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [uploading, setUploading] = useState(false);

  const [uploadMeta, setUploadMeta] = useState<UploadFile[]>([]);
  const [uploadFiles, setUploadFiles] = useState<Record<string, File>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [year, setYear] = useState("");
  const [visibility, setVisibility] = useState<"public" | "team_only">(
    "team_only",
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/buildings/${buildingId}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Не удалось загрузить");
      const json = (await res.json()) as BuildingDetail;
      setData(json);
      return json;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка");
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setMode("view");
    setUploadMeta([]);
    setUploadFiles({});
    setUploadError(null);
    setCaption("");
    setYear("");
    setSelectedTags([]);
    setVisibility("team_only");
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (mode === "edit" && isTeam) setMode("view");
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, mode, isTeam]);

  function appendUploads(picked: File[]) {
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
    const nextMeta: UploadFile[] = picked.map((f, i) => ({
      id: `${f.name}-${Date.now()}-${i}`,
      name: f.name,
      kind: fileKindFromName(f.name),
      status: "ready" as const,
    }));
    setUploadMeta((prev) => [...prev, ...nextMeta]);
    setUploadFiles((prev) => {
      const copy = { ...prev };
      nextMeta.forEach((m, i) => {
        copy[m.id] = picked[i];
      });
      return copy;
    });
  }

  function openEdit() {
    if (!data) return;
    const cover = data.photos[0];
    setCaption(cover?.caption ?? data.note ?? "");
    setYear(
      cover?.year != null
        ? String(cover.year)
        : data.year != null
          ? String(data.year)
          : "",
    );
    setVisibility(cover?.visibility ?? "team_only");
    setSelectedTags(cover?.tags.map((t) => t.slug) ?? []);
    setUploadMeta([]);
    setUploadFiles({});
    setUploadError(null);
    setMode("edit");
  }

  function openGuestSuggest() {
    window.open(TELEGRAM_URL, "_blank", "noopener,noreferrer");
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isTeam) return;
    const entries = uploadMeta
      .map((m) => ({ meta: m, file: uploadFiles[m.id] }))
      .filter((x): x is { meta: UploadFile; file: File } => Boolean(x.file));

    setUploading(true);
    setError(null);
    try {
      if (entries.length === 0 && !data?.photos.length) {
        setUploadError("Добавьте фото");
        setUploading(false);
        return;
      }

      for (const { meta, file } of entries) {
        setUploadMeta((prev) =>
          prev.map((f) =>
            f.id === meta.id ? { ...f, status: "loading" } : f,
          ),
        );
        const fd = new FormData();
        fd.append("file", file);
        fd.append("caption", caption);
        if (year) fd.append("year", year);
        fd.append("visibility", visibility);
        fd.append("tags", selectedTags.join(","));
        const res = await fetch(`/api/buildings/${buildingId}/photos`, {
          method: "POST",
          body: fd,
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          setUploadMeta((prev) =>
            prev.map((f) =>
              f.id === meta.id ? { ...f, status: "error" } : f,
            ),
          );
          throw new Error(j.error || "Ошибка загрузки");
        }
        setUploadMeta((prev) =>
          prev.map((f) =>
            f.id === meta.id ? { ...f, status: "ready" } : f,
          ),
        );
      }

      // Year may live on the building; never copy photo caption into public note
      // (team_only captions must not leak via GET /api/buildings/[id]).
      const parsedYear = year ? parseInt(year, 10) : NaN;
      if (Number.isFinite(parsedYear)) {
        await fetch(`/api/buildings/${buildingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ year: parsedYear }),
        });
      }

      setUploadMeta([]);
      setUploadFiles({});
      setUploadError(null);
      setCaption("");
      setYear("");
      setSelectedTags([]);
      setVisibility("team_only");
      // Return to view and reload building/photos so the popup shows fresh state
      setMode("view");
      const refreshed = await load();
      if (!refreshed) {
        throw new Error("Не удалось обновить карточку");
      }
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setUploading(false);
    }
  }

  function tagLabel(slug: string) {
    return tags.find((t) => t.slug === slug)?.nameRu ?? slug;
  }

  const cover = data?.photos[0] ?? null;
  const title = data?.name || data?.address || "Здание";
  const meta = data ? formatMeta(data) : "";
  const description = cover?.caption || data?.note || null;
  const displayYear = cover?.year ?? data?.year ?? null;
  const displayTags = useMemo(() => {
    if (!data) return [] as Tag[];
    const map = new Map<string, Tag>();
    for (const p of data.photos) {
      for (const t of p.tags) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [data]);

  const showPhotoCard = Boolean(cover) && mode === "view";

  // Non-blocking popup — Figma Guest Map 24:1088: 16px inset, попап top-right
  // (x=908 in 1408 content → flush to right of 16px pad). Use flex end, not
  // absolute on the card: Modal base has `relative`, and cn() does not merge
  // Tailwind conflicts, so `absolute` was losing and the card sat on the left.
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-start justify-end p-4">
      <Modal
        open
        modal={false}
        onClose={onClose}
        className="pointer-events-auto max-h-[calc(100dvh-2rem)] w-full shrink-0 overflow-y-auto"
      >
        {loading && (
          <div className="flex w-full items-center gap-2 px-6 py-8 text-sm text-[#515151]">
            <Loader size={16} className="text-ink" />
            <span className="font-bbkv">Загрузка…</span>
          </div>
        )}

        {error && !loading && !data && (
          <div className="flex w-full flex-col gap-3 px-6 py-6">
            <p className="font-bbkv text-sm text-[#f7010d]">{error}</p>
            <Button type="button" variant="secondary" size="m" onClick={onClose}>
              Закрыть
            </Button>
          </div>
        )}

        {data && !loading && mode === "edit" && isTeam && (
          <>
            <div className="flex w-full items-start gap-3 border-b border-[rgba(42,38,33,0.1)] px-6 pt-6">
              <div className="flex min-w-0 flex-1 flex-col items-start pb-4">
                <div className="font-bbkv w-full text-[24px] font-bold leading-normal text-[#100f0e]">
                  {title}
                </div>
              </div>
              <CloseButton onClick={onClose} />
            </div>

            <form
              onSubmit={onSave}
              className="font-bbkv flex w-full flex-col items-start gap-6 px-6 pb-6 pt-3"
            >
              {error && <p className="text-sm text-[#f7010d]">{error}</p>}
              <FormField label="Описание">
                <TextField
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Подпись к фото"
                  maxLength={300}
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
                  files={uploadMeta}
                  error={uploadError}
                  onFilesSelected={appendUploads}
                  onRemove={(id) => {
                    setUploadMeta((prev) => prev.filter((f) => f.id !== id));
                    setUploadFiles((prev) => {
                      const next = { ...prev };
                      delete next[id];
                      return next;
                    });
                  }}
                />
              </FormField>
              <FormField label="Тэги">
                <div className="flex flex-wrap content-start items-center gap-1 pt-[6px]">
                  {TAG_OPTIONS.map((slug) => {
                    const on = selectedTags.includes(slug);
                    return (
                      <Chip
                        key={slug}
                        chipStyle="secondary"
                        active={on}
                        onClick={() =>
                          setSelectedTags((prev) =>
                            on
                              ? prev.filter((s) => s !== slug)
                              : [...prev, slug],
                          )
                        }
                      >
                        {tagLabel(slug)}
                      </Chip>
                    );
                  })}
                </div>
              </FormField>
              <FormField label="Видимость" align="center">
                <RadioGroup
                  name="photo-visibility"
                  value={visibility}
                  onChange={(v) =>
                    setVisibility(v as "public" | "team_only")
                  }
                  options={[
                    { value: "public", label: "Публичное" },
                    { value: "team_only", label: "Только для своих" },
                  ]}
                />
              </FormField>
              <div className="h-px w-full bg-[#ccc]" />
              <Button
                type="submit"
                variant="primary"
                size="L"
                disabled={uploading}
                className="disabled:opacity-50"
              >
                {uploading ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader size={12} className="text-cream" />
                    Сохранение…
                  </span>
                ) : (
                  "Сохранить"
                )}
              </Button>
            </form>
          </>
        )}

        {data && !loading && mode === "view" && (
          <>
            {showPhotoCard ? (
              <div className="flex w-full flex-col items-start border-b border-[rgba(42,38,33,0.1)]">
                <div className="relative h-[259px] w-full shrink-0 overflow-hidden rounded-t-[12px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover!.url}
                    alt={cover!.caption || title}
                    className="size-full object-cover"
                  />
                  <CloseButton
                    onClick={onClose}
                    className="absolute right-3 top-3"
                  />
                  {displayYear != null && (
                    <YearBadge
                      year={displayYear}
                      className="absolute left-3 top-3"
                    />
                  )}
                </div>
                <div className="flex w-full flex-col items-start px-6 pt-4">
                  <p className="font-bbkv text-[16px] font-light leading-normal text-[#73767d]">
                    {meta}
                  </p>
                  <h2 className="font-bbkv w-full text-[24px] font-bold leading-normal text-[#100f0e]">
                    {title}
                  </h2>
                  {description && (
                    <div className="font-bbkv w-full py-2 text-[16px] leading-normal text-[#100f0e]">
                      {description}
                    </div>
                  )}
                  {displayTags.length > 0 && (
                    <div className="flex w-full flex-wrap content-center items-center gap-1 py-2">
                      {displayTags.map((t) => (
                        <Chip
                          key={t.id}
                          chipStyle="secondary"
                          active={false}
                        >
                          {t.nameRu}
                        </Chip>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex w-full items-start gap-3 border-b border-[rgba(42,38,33,0.1)] px-6 pt-6">
                <div className="flex min-w-0 flex-1 flex-col items-start pb-4">
                  <p className="font-bbkv text-[16px] font-light leading-normal text-[#73767d]">
                    {meta}
                  </p>
                  <div className="font-bbkv w-full text-[24px] font-bold leading-normal text-[#100f0e]">
                    {title}
                  </div>
                </div>
                <CloseButton onClick={onClose} />
              </div>
            )}

            <div className="flex w-full items-start gap-2 border-b border-[rgba(42,38,33,0.1)] px-6 pb-[18px] pt-6">
              {isTeam ? (
                <Button
                  type="button"
                  variant="primary"
                  size="L"
                  onClick={openEdit}
                >
                  {cover ? "Изменить" : "Дополнить"}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="L"
                  onClick={openGuestSuggest}
                >
                  Дополнить или поправить
                </Button>
              )}
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
