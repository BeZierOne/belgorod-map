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
  YearBadge,
  fileKindFromName,
  type UploadFile,
} from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { PhotoGallery } from "./PhotoGallery";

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

/** Open / close popup motion */
const PANEL_MS = 280;
/** View ↔ edit content crossfade */
const MODE_MS = 260;

function formatMeta(data: BuildingDetail) {
  const coords = `${data.centroidLat.toFixed(6)}, ${data.centroidLng.toFixed(6)}`;
  if (data.address) return `${data.address} · ${coords}`;
  return coords;
}

/** Figma Guest Map cover height — keep loading skeleton + gallery in sync. */
const COVER_H = 259;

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

  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [modeAnimKey, setModeAnimKey] = useState(0);
  /** Active slide in the cover gallery (only meaningful when photos.length > 1). */
  const [photoIndex, setPhotoIndex] = useState(0);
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
      setPhotoIndex(
        focusIdx >= 0
          ? focusIdx
          : json.photos.length
            ? 0
            : 0,
      );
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
      // Return to view and reload building/photos so the popup shows fresh state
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
  // Caption / year / tags follow the active gallery slide (plain cover when 1 photo)
  const description = activePhoto?.caption || data?.note || null;
  const displayYear = activePhoto?.year ?? data?.year ?? null;
  const displayTags = useMemo(() => {
    if (!activePhoto) return [] as Tag[];
    return activePhoto.tags;
  }, [activePhoto]);

  const showPhotoCard = Boolean(cover) && mode === "view";
  const panelOpen = entered && !closing;

  // Non-blocking popup — Figma Guest Map 24:1088: 16px inset, попап top-right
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
          } as CSSProperties
        }
      >
        {loading && (
          <div
            className="flex w-full flex-col items-start"
            aria-busy="true"
            aria-label="Загрузка"
          >
            {coverHint ? (
              <>
                {/* Same 259px cover frame as PhotoGallery — prevents CLS on data arrival. */}
                <div
                  className="relative w-full shrink-0 overflow-hidden rounded-t-[12px] bg-[#dbdbdb]"
                  style={{ height: COVER_H }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverHint}
                    alt=""
                    width={500}
                    height={COVER_H}
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    className="absolute inset-0 size-full object-cover"
                    draggable={false}
                  />
                  <CloseButton
                    onClick={requestClose}
                    className="absolute right-3 top-3 z-[2]"
                  />
                </div>
                <div className="flex w-full flex-col items-start gap-2 border-b border-[rgba(42,38,33,0.1)] px-6 pb-4 pt-4">
                  <div className="h-4 w-[72%] max-w-[280px] rounded bg-[#ececeb]" />
                  <div className="h-7 w-[48%] max-w-[200px] rounded bg-[#e4e3e1]" />
                </div>
              </>
            ) : (
              <div className="flex w-full items-start gap-3 border-b border-[rgba(42,38,33,0.1)] px-6 pt-6">
                <div className="flex min-w-0 flex-1 flex-col items-start gap-2 pb-4">
                  <div className="h-4 w-[70%] max-w-[260px] rounded bg-[#ececeb]" />
                  <div className="h-7 w-[45%] max-w-[180px] rounded bg-[#e4e3e1]" />
                </div>
                <CloseButton onClick={requestClose} />
              </div>
            )}
            <div className="flex w-full items-center gap-2 border-b border-[rgba(42,38,33,0.1)] px-6 pb-[18px] pt-6 text-sm text-[#515151]">
              <Loader size={16} className="text-ink" />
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
            className="building-panel-mode w-full"
            style={{ animationDuration: `${MODE_MS}ms` }}
          >
            {mode === "edit" && isTeam ? (
              <>
                <div className="flex w-full items-start gap-3 border-b border-[rgba(42,38,33,0.1)] px-6 pt-6">
                  <div className="flex min-w-0 flex-1 flex-col items-start pb-4">
                    <div className="font-bbkv w-full text-[24px] font-bold leading-normal text-[#100f0e]">
                      {title}
                    </div>
                  </div>
                  <CloseButton onClick={requestClose} />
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
            ) : (
              <>
                {showPhotoCard ? (
                  <div className="flex w-full flex-col items-start border-b border-[rgba(42,38,33,0.1)]">
                    <PhotoGallery
                      photos={photos}
                      alt={title}
                      index={photoIndex}
                      onIndexChange={setPhotoIndex}
                    >
                      <CloseButton
                        onClick={requestClose}
                        className="absolute right-3 top-3 z-[2]"
                      />
                      {displayYear != null && (
                        <YearBadge
                          year={displayYear}
                          className="absolute left-3 top-3 z-[2]"
                        />
                      )}
                    </PhotoGallery>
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
                              interactive={false}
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
                      {!cover && (
                        <p className="font-bbkv mt-2 text-[16px] leading-normal text-[#73767d]">
                          Архивных фото пока нет — можно открыть любой контур и
                          дополнить здание.
                        </p>
                      )}
                    </div>
                    <CloseButton onClick={requestClose} />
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
