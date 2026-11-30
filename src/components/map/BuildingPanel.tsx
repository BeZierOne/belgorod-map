"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Button,
  Chip,
  FormField,
  Input,
  Loader,
  Modal,
  ModalBody,
  ModalHeader,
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
  photos: Photo[];
  isTeam: boolean;
};

const TAG_OPTIONS = [
  "porog",
  "lestnica",
  "krysha",
  "fasad",
  "dvor",
  "okno",
  "dver",
  "interier",
  "detal",
  "obshchiy",
];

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
  const [showSuggest, setShowSuggest] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [uploadMeta, setUploadMeta] = useState<UploadFile[]>([]);
  const [uploadFiles, setUploadFiles] = useState<Record<string, File>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [year, setYear] = useState("");
  const [visibility, setVisibility] = useState<"public" | "team_only">("public");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const [suggestText, setSuggestText] = useState("");
  const [suggestContact, setSuggestContact] = useState("");
  const [suggestMeta, setSuggestMeta] = useState<UploadFile[]>([]);
  const [suggestFiles, setSuggestFiles] = useState<Record<string, File>>({});
  const [suggestMsg, setSuggestMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/buildings/${buildingId}`);
      if (!res.ok) throw new Error("Не удалось загрузить");
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function appendUploads(
    picked: File[],
    setMeta: React.Dispatch<React.SetStateAction<UploadFile[]>>,
    setFiles: React.Dispatch<React.SetStateAction<Record<string, File>>>,
    setErr?: React.Dispatch<React.SetStateAction<string | null>>,
  ) {
    const bad = picked.find(
      (f) =>
        !/\.(jpe?g|png)$/i.test(f.name) &&
        !["image/jpeg", "image/png"].includes(f.type),
    );
    if (bad) {
      setErr?.(`.${bad.name.split(".").pop()} не поддерживается`);
      return;
    }
    setErr?.(null);
    const nextMeta: UploadFile[] = picked.map((f, i) => ({
      id: `${f.name}-${Date.now()}-${i}`,
      name: f.name,
      kind: fileKindFromName(f.name),
      status: "ready" as const,
    }));
    setMeta((prev) => [...prev, ...nextMeta]);
    setFiles((prev) => {
      const copy = { ...prev };
      nextMeta.forEach((m, i) => {
        copy[m.id] = picked[i];
      });
      return copy;
    });
  }

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    const firstId = uploadMeta[0]?.id;
    const file = firstId ? uploadFiles[firstId] : null;
    if (!file) return;
    setUploading(true);
    setUploadMeta((prev) =>
      prev.map((f, i) => (i === 0 ? { ...f, status: "loading" } : f)),
    );
    try {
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
        throw new Error(j.error || "Ошибка загрузки");
      }
      setUploadMeta([]);
      setUploadFiles({});
      setUploadError(null);
      setCaption("");
      setYear("");
      setSelectedTags([]);
      setVisibility("public");
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
      setUploadMeta((prev) =>
        prev.map((f, i) => (i === 0 ? { ...f, status: "error" } : f)),
      );
    } finally {
      setUploading(false);
    }
  }

  async function toggleVisibility(photo: Photo) {
    const next = photo.visibility === "public" ? "team_only" : "public";
    await fetch(`/api/photos/${photo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility: next }),
    });
    await load();
    onChanged();
  }

  async function submitSuggest(e: React.FormEvent) {
    e.preventDefault();
    const firstId = suggestMeta[0]?.id;
    const suggestFile = firstId ? suggestFiles[firstId] : null;
    const fd = new FormData();
    fd.append("text", suggestText);
    fd.append("contact", suggestContact);
    fd.append("buildingId", buildingId);
    fd.append("type", "photo");
    if (suggestFile) fd.append("file", suggestFile);
    const res = await fetch("/api/corrections", { method: "POST", body: fd });
    if (res.ok) {
      setSuggestMsg("Заявка отправлена. Спасибо!");
      setSuggestText("");
      setSuggestContact("");
      setSuggestMeta([]);
      setSuggestFiles({});
    } else {
      setSuggestMsg("Не удалось отправить");
    }
  }

  function tagLabel(slug: string) {
    return tags.find((t) => t.slug === slug)?.nameRu ?? slug;
  }

  const title = data?.name || data?.address || "Здание";
  const subtitle =
    data?.address && data?.name
      ? data.address
      : data?.year
        ? `Год: ${data.year}`
        : undefined;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-stretch justify-end p-3 sm:p-4">
      <div
        className="pointer-events-auto absolute inset-0 bg-black/20"
        aria-hidden
        onClick={onClose}
      />
      <Modal
        open
        onClose={onClose}
        className="pointer-events-auto relative z-[1] my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto sm:max-h-[calc(100dvh-2rem)]"
      >
        <ModalHeader
          title={title}
          subtitle={subtitle}
          onClose={onClose}
        />

        <ModalBody className="gap-4 pb-6">
          {loading && (
            <div className="flex items-center gap-2 py-4 text-sm text-[#515151]">
              <Loader size={16} className="text-ink" />
              <span className="font-bbkv">Загрузка…</span>
            </div>
          )}
          {error && (
            <p className="font-bbkv text-sm text-[#f7010d]">{error}</p>
          )}

          {data && (
            <>
              <section className="w-full">
                <h3 className="font-bbkv mb-2 text-sm font-medium uppercase tracking-wide text-[#73767d]">
                  Фото ({data.photos.length})
                </h3>
                {data.photos.length === 0 && (
                  <p className="font-bbkv text-sm text-[#515151]">
                    Пока нет снимков.
                  </p>
                )}
                <ul className="space-y-3">
                  {data.photos.map((p) => (
                    <li
                      key={p.id}
                      className="relative overflow-hidden rounded-[12px] border border-[rgba(42,38,33,0.1)] bg-white"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.url}
                        alt={p.caption || "Фото"}
                        className="max-h-56 w-full object-cover"
                      />
                      {p.year ? (
                        <YearBadge
                          year={p.year}
                          className="absolute left-3 top-3"
                        />
                      ) : null}
                      <div className="space-y-2 p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          {p.visibility === "team_only" && (
                            <span className="font-bbkv rounded bg-ink px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-cream">
                              секретно
                            </span>
                          )}
                        </div>
                        {p.caption && (
                          <p className="font-bbkv text-ink">{p.caption}</p>
                        )}
                        <div className="flex flex-wrap gap-1">
                          {p.tags.map((t) => (
                            <Chip key={t.id} chipStyle="secondary" active={false}>
                              {t.nameRu}
                            </Chip>
                          ))}
                        </div>
                        {isTeam && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="m"
                            onClick={() => void toggleVisibility(p)}
                          >
                            {p.visibility === "public"
                              ? "Скрыть (только команда)"
                              : "Опубликовать"}
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              {isTeam && (
                <section className="w-full rounded-[12px] border border-dashed border-[rgba(0,0,0,0.4)] bg-cream/40 p-3">
                  <h3 className="font-bbkv mb-3 text-sm font-medium text-ink">
                    Добавить фото
                  </h3>
                  <form
                    onSubmit={onUpload}
                    className="font-bbkv flex w-full flex-col items-start gap-4"
                  >
                    <FormField label="Описание">
                      <TextField
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        placeholder="Подпись"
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
                        multiple={false}
                        files={uploadMeta}
                        error={uploadError}
                        onFilesSelected={(picked) =>
                          appendUploads(
                            picked,
                            setUploadMeta,
                            setUploadFiles,
                            setUploadError,
                          )
                        }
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
                          {
                            value: "team_only",
                            label: "Только для своих",
                          },
                        ]}
                      />
                    </FormField>
                    <Button
                      type="submit"
                      variant="primary"
                      size="m"
                      disabled={!uploadMeta.length || uploading}
                      className="disabled:opacity-50"
                    >
                      {uploading ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader size={12} className="text-cream" />
                          Загрузка…
                        </span>
                      ) : (
                        "Сохранить фото"
                      )}
                    </Button>
                  </form>
                </section>
              )}

              <section className="w-full rounded-[12px] border border-[rgba(42,38,33,0.1)] bg-cream/30 p-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="m"
                  onClick={() => setShowSuggest((v) => !v)}
                >
                  {showSuggest ? "Скрыть форму" : "Предложить правку / фото"}
                </Button>
                {showSuggest && (
                  <form
                    onSubmit={submitSuggest}
                    className="font-bbkv mt-3 flex w-full flex-col items-start gap-4"
                  >
                    <FormField label="Описание">
                      <TextField
                        required
                        value={suggestText}
                        onChange={(e) => setSuggestText(e.target.value)}
                        placeholder="Опишите правку или что на снимке…"
                        rows={3}
                      />
                    </FormField>
                    <FormField label="Контакт">
                      <Input
                        value={suggestContact}
                        onChange={(e) => setSuggestContact(e.target.value)}
                        placeholder="Необязательно"
                      />
                    </FormField>
                    <FormField label="Фото">
                      <Upload
                        multiple={false}
                        files={suggestMeta}
                        onFilesSelected={(picked) =>
                          appendUploads(picked, setSuggestMeta, setSuggestFiles)
                        }
                        onRemove={(id) => {
                          setSuggestMeta((prev) =>
                            prev.filter((f) => f.id !== id),
                          );
                          setSuggestFiles((prev) => {
                            const next = { ...prev };
                            delete next[id];
                            return next;
                          });
                        }}
                      />
                    </FormField>
                    <Button type="submit" variant="primary" size="m">
                      Отправить заявку
                    </Button>
                    {suggestMsg && (
                      <p className="text-xs text-[#515151]">{suggestMsg}</p>
                    )}
                  </form>
                )}
              </section>
            </>
          )}
        </ModalBody>
      </Modal>
    </div>
  );
}
