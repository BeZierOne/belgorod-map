"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_MAP_STYLE } from "@/lib/default-style";

export default function StyleEditorPage() {
  const { data: session, status } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);
  const router = useRouter();
  const [name, setName] = useState("Белгород — исторический");
  const [jsonText, setJsonText] = useState(
    JSON.stringify(DEFAULT_MAP_STYLE, null, 2),
  );
  const [styleId, setStyleId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    void fetch("/api/styles")
      .then((r) => r.json())
      .then((data) => {
        if (data?.styleJson) {
          setJsonText(JSON.stringify(data.styleJson, null, 2));
          setName(data.name ?? name);
          if (data.id && data.id !== "default") setStyleId(data.id);
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(asActive: boolean) {
    setError(null);
    setMsg(null);
    let styleJson: unknown;
    try {
      styleJson = JSON.parse(jsonText);
    } catch {
      setError("Невалидный JSON");
      return;
    }
    const res = await fetch("/api/styles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: styleId ?? undefined,
        name,
        styleJson,
        isActive: asActive,
        isDraft: !asActive,
      }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error || "Ошибка сохранения");
      return;
    }
    const saved = await res.json();
    setStyleId(saved.id);
    setMsg(asActive ? "Активный стиль сохранён" : "Черновик сохранён");
  }

  if (status === "loading") {
    return <p className="p-8 text-[#f3e9d7]">Загрузка…</p>;
  }
  if (!isTeam) {
    return (
      <main className="p-8 text-[#f3e9d7]">
        Нужен вход команды. <Link href="/login">Войти</Link>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-[#1a1610] text-[#f3e9d7]">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-serif text-2xl">Редактор стиля MapLibre</h1>
          <Link href="/" className="text-sm text-[#d4b896]">
            ← На карту
          </Link>
        </div>
        <p className="text-sm text-[#b8a48a]">
          Пресет «исторический» — OSM-растр с приглушёнными тонами. Сохраните
          JSON как активный стиль — карта подхватит его при следующей загрузке.
        </p>
        <label className="block text-sm">
          Название
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded border border-[#f3e9d7]/20 bg-[#2c2416] px-3 py-2"
          />
        </label>
        <textarea
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          spellCheck={false}
          rows={24}
          className="w-full rounded border border-[#f3e9d7]/20 bg-[#2c2416] p-3 font-mono text-xs leading-relaxed"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void save(true)}
            className="rounded bg-[#8b4513] px-4 py-2 text-sm"
          >
            Сохранить как активный
          </button>
          <button
            type="button"
            onClick={() => void save(false)}
            className="rounded border border-[#f3e9d7]/30 px-4 py-2 text-sm"
          >
            Сохранить черновик
          </button>
          <button
            type="button"
            onClick={() =>
              setJsonText(JSON.stringify(DEFAULT_MAP_STYLE, null, 2))
            }
            className="rounded px-4 py-2 text-sm text-[#d4b896]"
          >
            Сбросить к пресету
          </button>
        </div>
        {msg && <p className="text-sm text-green-300">{msg}</p>}
        {error && <p className="text-sm text-red-300">{error}</p>}
      </div>
    </main>
  );
}
