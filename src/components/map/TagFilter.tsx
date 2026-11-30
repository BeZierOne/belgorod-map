"use client";

type Tag = { id: string; slug: string; nameRu: string };

const SHADOW_POPUP =
  "0px 3px 7px 0px rgba(63,71,90,0.1), 0px 14px 14px 0px rgba(63,71,90,0.09), 0px 30px 18px 0px rgba(63,71,90,0.05), 0px 54px 22px 0px rgba(63,71,90,0.01), 0px 85px 24px 0px rgba(63,71,90,0)";

export function TagFilter({
  tags,
  selected,
  onChange,
}: {
  tags: Tag[];
  selected: string[];
  onChange: (slugs: string[]) => void;
}) {
  const noneSelected = selected.length === 0;

  const toggleTag = (slug: string) => {
    if (selected.includes(slug)) {
      onChange(selected.filter((s) => s !== slug));
    } else {
      onChange([...selected, slug]);
    }
  };

  return (
    <div
      className="pointer-events-auto relative w-[478px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-white p-2.5"
      style={{ boxShadow: SHADOW_POPUP }}
    >
      <div className="flex items-center overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => onChange([])}
          className={`shrink-0 rounded-lg px-3 pb-[7px] pt-[5px] font-bbkv text-sm font-medium leading-normal ${
            noneSelected
              ? "bg-[#100f0e] text-white"
              : "bg-transparent text-[#100f0e]"
          }`}
        >
          Все теги
        </button>
        {tags.map((t) => {
          const active = selected.includes(t.slug);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => toggleTag(t.slug)}
              className={`shrink-0 rounded-lg px-3 pb-[7px] pt-[5px] font-bbkv text-sm font-medium leading-normal ${
                active
                  ? "bg-[#100f0e] text-white"
                  : "bg-transparent text-[#100f0e]"
              }`}
            >
              {t.nameRu.charAt(0).toUpperCase() + t.nameRu.slice(1)}
            </button>
          );
        })}
      </div>
      <div
        className="pointer-events-none absolute right-0 top-1/2 h-[49px] w-[22px] -translate-y-1/2 bg-gradient-to-l from-white to-transparent"
        aria-hidden
      />
    </div>
  );
}
