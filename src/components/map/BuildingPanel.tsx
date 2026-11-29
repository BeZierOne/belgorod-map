"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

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

  // upload form state
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [year, setYear] = useState("");
  const [visibility, setVisibility] = useState<"public" | "team_only">("public");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  // suggest form
  const [suggestText, setSuggestText] = useState("");
  const [suggestContact, setSuggestContact] = useState("");
  const [suggestFile, setSuggestFile] = useState<File | null>(null);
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

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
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
      setFile(null);
      setCaption("");
      setYear("");
      setSelectedTags([]);
      setVisibility("public");
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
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
      setSuggestFile(null);
    } else {
      setSuggestMsg("Не удалось отправить");
    }
  }

  function tagLabel(slug: string) {
    return tags.find((t) => t.slug === slug)?.nameRu ?? slug;
  }

  return (
    <aside className="pointer-events-auto absolute right-0 top-0 z-20 flex h-full w-full max-w-md flex-col border-l border-[#2c2416]/15 bg-[#f7f1e6]/97 shadow-xl backdrop-blur">
      <div className="flex items-start justify-between gap-3 border-b border-[#2c2416]/10 px-4 py-3">
        <div>
          <h2 className="font-serif text-xl text-[#2c2416]">
            {data?.name || data?.address || "Здание"}
          </h2>
          {data?.address && data?.name && (
            <p className="text-sm text-[#5c4f3a]">{data.address}</p>
          )}
          {data?.year && (
            <p className="text-xs text-[#8b7355]">Год: {data.year}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-2 py-1 text-sm text-[#5c4f3a] hover:bg-[#2c2416]/10"
        >
          Закрыть
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {loading && <p className="text-sm text-[#5c4f3a]">Загрузка…</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}

        {data && (
          <>
            <section className="mb-4">
              <h3 className="mb-2 text-sm font-medium uppercase tracking-wide text-[#8b7355]">
                Фото ({data.photos.length})
              </h3>
              {data.photos.length === 0 && (
                <p className="text-sm text-[#5c4f3a]">Пока нет снимков.</p>
              )}
              <ul className="space-y-3">
                {data.photos.map((p) => (
                  <li
                    key={p.id}
                    className="overflow-hidden rounded border border-[#2c2416]/10 bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.url}
                      alt={p.caption || "Фото"}
                      className="max-h-56 w-full object-cover"
                    />
                    <div className="space-y-1 p-2 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        {p.visibility === "team_only" && (
                          <span className="rounded bg-[#2c2416] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[#f3e9d7]">
                            секретно
                          </span>
                        )}
                        {p.year && (
                          <span className="text-xs text-[#8b7355]">{p.year}</span>
                        )}
                      </div>
                      {p.caption && <p>{p.caption}</p>}
                      <div className="flex flex-wrap gap-1">
                        {p.tags.map((t) => (
                          <span
                            key={t.id}
                            className="rounded bg-[#e8dcc8] px-1.5 py-0.5 text-[11px]"
                          >
                            {t.nameRu}
                          </span>
                        ))}
                      </div>
                      {isTeam && (
                        <button
                          type="button"
                          onClick={() => void toggleVisibility(p)}
                          className="text-xs text-[#8b4513] underline"
                        >
                          {p.visibility === "public"
                            ? "Скрыть (только команда)"
                            : "Опубликовать"}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {isTeam && (
              <section className="mb-4 rounded border border-dashed border-[#8b4513]/40 bg-white/60 p-3">
                <h3 className="mb-2 text-sm font-medium text-[#2c2416]">
                  Добавить фото
                </h3>
                <form onSubmit={onUpload} className="space-y-2 text-sm">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="w-full text-xs"
                  />
                  <input
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Подпись"
                    className="w-full rounded border border-[#2c2416]/20 bg-white px-2 py-1.5"
                  />
                  <input
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="Год"
                    inputMode="numeric"
                    className="w-full rounded border border-[#2c2416]/20 bg-white px-2 py-1.5"
                  />
                  <label className="flex items-center gap-2">
                    <span>Видимость:</span>
                    <select
                      value={visibility}
                      onChange={(e) =>
                        setVisibility(e.target.value as "public" | "team_only")
                      }
                      className="rounded border border-[#2c2416]/20 bg-white px-2 py-1"
                    >
                      <option value="public">публичное</option>
                      <option value="team_only">только команда</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {TAG_OPTIONS.map((slug) => {
                      const on = selectedTags.includes(slug);
                      return (
                        <button
                          key={slug}
                          type="button"
                          onClick={() =>
                            setSelectedTags((prev) =>
                              on
                                ? prev.filter((s) => s !== slug)
                                : [...prev, slug],
                            )
                          }
                          className={`rounded px-2 py-0.5 text-[11px] ${
                            on
                              ? "bg-[#8b4513] text-white"
                              : "bg-[#e8dcc8] text-[#2c2416]"
                          }`}
                        >
                          {tagLabel(slug)}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="submit"
                    disabled={!file || uploading}
                    className="w-full rounded bg-[#2c2416] px-3 py-2 text-sm text-[#f3e9d7] disabled:opacity-50"
                  >
                    {uploading ? "Загрузка…" : "Сохранить фото"}
                  </button>
                </form>
              </section>
            )}

            <section className="rounded border border-[#2c2416]/10 bg-white/50 p-3">
              <button
                type="button"
                onClick={() => setShowSuggest((v) => !v)}
                className="text-sm font-medium text-[#8b4513]"
              >
                {showSuggest ? "Скрыть форму" : "Предложить правку / фото"}
              </button>
              {showSuggest && (
                <form onSubmit={submitSuggest} className="mt-2 space-y-2 text-sm">
                  <textarea
                    required
                    value={suggestText}
                    onChange={(e) => setSuggestText(e.target.value)}
                    placeholder="Опишите правку или что на снимке…"
                    rows={3}
                    className="w-full rounded border border-[#2c2416]/20 bg-white px-2 py-1.5"
                  />
                  <input
                    value={suggestContact}
                    onChange={(e) => setSuggestContact(e.target.value)}
                    placeholder="Контакт (необязательно)"
                    className="w-full rounded border border-[#2c2416]/20 bg-white px-2 py-1.5"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setSuggestFile(e.target.files?.[0] ?? null)}
                    className="w-full text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#8b4513] px-3 py-1.5 text-white"
                  >
                    Отправить заявку
                  </button>
                  {suggestMsg && (
                    <p className="text-xs text-[#5c4f3a]">{suggestMsg}</p>
                  )}
                </form>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
