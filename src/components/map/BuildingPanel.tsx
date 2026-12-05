"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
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
  fileKindFromName,
  type UploadFile,
} from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { ObjectCardTabs } from "./ObjectCardTabs";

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
  status: string | null;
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

/** Open / close popup motion */
const PANEL_MS = 280;
/** View ↔ edit content crossfade */
const MODE_MS = 260;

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
  /** Known cover from map markers — reserves photo frame while detail loads. */
  coverHint = null,
  /** Open gallery on this photo (from map bubble click). */
  focusPhotoId = null,
}: {
  buildingId: string;
  tags: Tag[];
  onClose: () => void;
  onChanged: () => void;
  coverHint?: string | null;
  focusPhotoId?: string | null;
}) {
  const { data: session } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);
  const [data, setData] = useState<BuildingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Team-only: view card vs add/edit form. */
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

  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [modeAnimKey, setModeAnimKey] = useState(0);
  /** Active slide in the cover gallery (only meaningful when photos.length > 1). */
  const [photoIndex, setPhotoIndex] = useState(0);
  const [descExpanded, setDescExpanded] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      const focusIdx = focusPhotoId
        ? json.photos.findIndex((p) => p.id === focusPhotoId)
        : -1;
      setPhotoIndex(focusIdx >= 0 ? focusIdx : json.photos.length ? 0 : 0);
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
    setPhotoIndex(0);
    setDescExpanded(false);
    setModeAnimKey((k) => k + 1);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingId]);

  // Jump gallery when opened from a photo bubble (same or new building).
  useEffect(() => {
    if (!data || !focusPhotoId) return;
    const idx = data.photos.findIndex((p) => p.id === focusPhotoId);
    if (idx >= 0) setPhotoIndex(idx);
  }, [focusPhotoId, data]);

  // Enter animation on mount / building change
  useEffect(() => {
    setEntered(false);
    setClosing(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntered(true));
    });
    return () => cancelAnimationFrame(id);
  }, [buildingId]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  function requestClose() {
    if (closing) return;
    setClosing(true);
    setEntered(false);
    closeTimer.current = setTimeout(() => {
      onClose();
    }, PANEL_MS);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (mode === "edit" && isTeam) {
          setMode("view");
          setModeAnimKey((k) => k + 1);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isTeam, closing]);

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
    const current =
      data.photos[Math.min(photoIndex, Math.max(0, data.photos.length - 1))] ??
      data.photos[0];
    setCaption(current?.caption ?? data.note ?? "");
    setYear(
      current?.year != null
        ? String(current.year)
        : data.year != null
          ? String(data.year)
          : "",
    );
    setVisibility(current?.visibility ?? "team_only");
    setSelectedTags(current?.tags.map((t) => t.slug) ?? []);
    setUploadMeta([]);
    setUploadFiles({});
    setUploadError(null);
    setMode("edit");
    setModeAnimKey((k) => k + 1);
  }

  function openGuestSuggest() {
    window.open(TELEGRAM_URL, "_blank", "noopener,noreferrer");
  }

  async function onSave(e: FormEvent) {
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
      setMode("view");
      setModeAnimKey((k) => k + 1);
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

  const photos = data?.photos ?? [];
  const activePhoto =
    photos[Math.min(photoIndex, Math.max(0, photos.length - 1))] ?? null;
  const cover = photos[0] ?? null;
  const title = data?.name || data?.address || "Здание";
  const meta = data ? formatMeta(data) : "";
  const description = data?.note || activePhoto?.caption || null;
  const nowLabel = data?.status?.trim() || null;
  const displayTags = useMemo(() => {
    if (!activePhoto) return [] as Tag[];
    return activePhoto.tags;
  }, [activePhoto]);

  const panelOpen = entered && !closing;
  const descLong = Boolean(description && description.length > 160);

  // Non-blocking popup — Figma Guest Map 5605:3279 dark object card
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-20 flex items-start justify-end p-4 transition-opacity ease-out",
        panelOpen ? "opacity-100" : "opacity-0",
      )}
      style={{ transitionDuration: `${PANEL_MS}ms` }}
    >
      <Modal
        open
        modal={false}
        tone="dark"
        onClose={requestClose}
        className={cn(
          "pointer-events-auto max-h-[calc(100dvh-2rem)] w-full shrink-0 overflow-y-auto transition-[transform,opacity] ease-[cubic-bezier(0.22,1,0.36,1)]",
          panelOpen
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-[0.97] opacity-0",
        )}
        style={
          {
            transitionDuration: `${PANEL_MS}ms`,
            boxShadow: "var(--map-chrome-shadow-dark)",
          } as CSSProperties
        }
      >
        {loading && (
          <div
            className="flex w-full flex-col items-start"
            aria-busy="true"
            aria-label="Загрузка"
          >
            <div className="relative flex w-full flex-col gap-3 px-6 pb-4 pt-6">
              <CloseButton
                variant="dark"
                onClick={requestClose}
                className="absolute right-6 top-6 z-[2]"
              />
              {coverHint ? (
                <div className="aspect-[552/275] w-full overflow-hidden rounded-[8px] bg-[#141414]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverHint}
                    alt=""
                    className="size-full object-cover opacity-70"
                    draggable={false}
                  />
                </div>
              ) : (
                <>
                  <div className="h-4 w-[70%] max-w-[280px] rounded bg-[#2a2a2a]" />
                  <div className="h-8 w-[55%] max-w-[240px] rounded bg-[#333]" />
                </>
              )}
            </div>
            <div className="flex w-full items-center gap-2 px-6 pb-[18px] pt-2 text-sm text-[#cdcdcd]">
              <Loader size={16} className="text-[#f8f8f7]" />
              <span className="font-bbkv">Загрузка…</span>
            </div>
          </div>
        )}

        {error && !loading && !data && (
          <div className="flex w-full flex-col gap-3 px-6 py-6">
            <p className="font-bbkv text-sm text-[#f7010d]">{error}</p>
            <Button
              type="button"
              variant="secondary"
              size="m"
              onClick={requestClose}
            >
              Закрыть
            </Button>
          </div>
        )}

        {data && !loading && (
          <div
            key={`${mode}-${modeAnimKey}`}
            className="building-panel-mode flex w-full flex-col"
            style={{ animationDuration: `${MODE_MS}ms` }}
          >
            {mode === "edit" && isTeam ? (
              <>
                <div className="relative flex w-full items-start gap-3 px-6 pt-6">
                  <div className="flex min-w-0 flex-1 flex-col items-start pb-4">
                    <div className="font-bbkv w-full text-[24px] font-bold leading-normal text-[#f6f5f5]">
                      {title}
                    </div>
                  </div>
                  <CloseButton variant="dark" onClick={requestClose} />
                </div>

                <form
                  onSubmit={onSave}
                  className="font-bbkv flex w-full flex-col items-start gap-6 px-6 pb-6 pt-3 text-[#f6f5f5]"
                >
                  {error && <p className="text-sm text-[#f7010d]">{error}</p>}
                  <FormField label="Описание" labelClassName="text-[#f6f5f5]">
                    <TextField
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Подпись к фото"
                      maxLength={300}
                    />
                  </FormField>
                  <FormField label="Год" labelClassName="text-[#f6f5f5]">
                    <Input
                      narrow
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      inputMode="numeric"
                      placeholder="1910"
                    />
                  </FormField>
                  <FormField label="Фото" labelClassName="text-[#f6f5f5]">
                    <Upload
                      files={uploadMeta}
                      error={uploadError}
                      onFilesSelected={appendUploads}
                      onRemove={(id) => {
                        setUploadMeta((prev) =>
                          prev.filter((f) => f.id !== id),
                        );
                        setUploadFiles((prev) => {
                          const next = { ...prev };
                          delete next[id];
                          return next;
                        });
                      }}
                    />
                  </FormField>
                  <FormField label="Тэги" labelClassName="text-[#f6f5f5]">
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
                  <FormField
                    label="Видимость"
                    align="center"
                    labelClassName="text-[#f6f5f5]"
                  >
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
                  <div className="h-px w-full bg-[#3c3c3c]" />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="L"
                    disabled={uploading}
                    className="disabled:opacity-50"
                  >
                    {uploading ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader size={12} className="text-[#515151]" />
                        Сохранение…
                      </span>
                    ) : (
                      "Сохранить"
                    )}
                  </Button>
                </form>
              </>
            ) : (
              <>
                <div className="flex w-full flex-col gap-4 px-6 pt-6">
                  <div className="relative flex w-full flex-col gap-3">
                    <div className="flex w-full flex-col gap-2 pr-10">
                      <p className="font-bbkv text-[16px] font-normal leading-normal text-[#f6f5f5]">
                        {meta}
                      </p>
                      <h2 className="font-bbkv w-full text-[32px] font-black leading-normal text-[#f6f5f5]">
                        {title}
                      </h2>
                    </div>
                    <CloseButton
                      variant="dark"
                      onClick={requestClose}
                      className="absolute right-0 top-0"
                    />
                    {nowLabel ? (
                      <p className="font-bbkv text-[16px] leading-normal text-[#727a90]">
                        Сейчас: {nowLabel}
                      </p>
                    ) : null}
                    {description ? (
                      <div
                        className={cn(
                          "relative w-full py-2",
                          !descExpanded && descLong && "max-h-[110px] overflow-hidden",
                        )}
                      >
                        <p className="font-bbkv text-[16px] leading-normal text-[#fbfbfb]">
                          {description}
                        </p>
                        {!descExpanded && descLong ? (
                          <>
                            <div
                              aria-hidden
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-[72px]"
                              style={{
                                background:
                                  "linear-gradient(180deg, rgba(29,29,29,0) 0%, rgba(29,29,29,0.35) 40%, #1d1d1d 78%)",
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => setDescExpanded(true)}
                              className="font-bbkv absolute bottom-0 left-0 z-[1] inline-flex items-center gap-2 pb-[7px] pt-[5px] text-[16px] text-[#f8f8f7]"
                            >
                              Читать полностью
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src="/ui-kit/object-card/arrow-down.svg"
                                alt=""
                                width={16}
                                height={16}
                                className="size-4"
                                aria-hidden
                              />
                            </button>
                          </>
                        ) : null}
                        {descExpanded && descLong ? (
                          <button
                            type="button"
                            onClick={() => setDescExpanded(false)}
                            className="font-bbkv mt-2 inline-flex items-center gap-2 text-[16px] text-[#f8f8f7]"
                          >
                            Свернуть
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/ui-kit/object-card/arrow-down.svg"
                              alt=""
                              width={16}
                              height={16}
                              className="size-4 rotate-180"
                              aria-hidden
                            />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                    {displayTags.length > 0 && (
                      <div className="flex w-full flex-wrap content-center items-center gap-1 py-1">
                        {displayTags.map((t) => (
                          <Chip
                            key={t.id}
                            chipStyle="secondary"
                            active={false}
                            interactive={false}
                          >
                            {t.nameRu}
                          </Chip>
                        ))}
                      </div>
                    )}
                  </div>

                  <ObjectCardTabs
                    photos={photos}
                    alt={title}
                    photoIndex={photoIndex}
                    onPhotoIndexChange={setPhotoIndex}
                    initialTab="photos"
                  />
                </div>

                {/* Same horizontal inset as card body (px-6 / 24px) — Figma Кнопки was 18px and looked broken */}
                <div className="flex w-full items-start gap-2 bg-[#1d1d1d] px-6 py-[18px]">
                  {isTeam ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="L"
                      onClick={openEdit}
                    >
                      {cover ? "Изменить" : "Добавить фото"}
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
          </div>
        )}
      </Modal>

      <style jsx global>{`
        @keyframes building-panel-mode-in {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .building-panel-mode {
          animation: building-panel-mode-in ease-out both;
        }
        @media (prefers-reduced-motion: reduce) {
          .building-panel-mode {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
