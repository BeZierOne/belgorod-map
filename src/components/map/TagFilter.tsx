"use client";

type Tag = { id: string; slug: string; nameRu: string };

export function TagFilter({
  tags,
  active,
  onChange,
}: {
  tags: Tag[];
  active: string | null;
  onChange: (slug: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onChange(null)}
        className={`rounded px-2.5 py-1 text-xs transition ${
          active === null
            ? "bg-[#2c2416] text-[#f3e9d7]"
            : "bg-white/90 text-[#2c2416] hover:bg-white"
        }`}
      >
        Все теги
      </button>
      {tags.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(active === t.slug ? null : t.slug)}
          className={`rounded px-2.5 py-1 text-xs transition ${
            active === t.slug
              ? "bg-[#8b4513] text-white"
              : "bg-white/90 text-[#2c2416] hover:bg-white"
          }`}
        >
          {t.nameRu}
        </button>
      ))}
    </div>
  );
}
