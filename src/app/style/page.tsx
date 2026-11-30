"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_MAP_STYLE } from "@/lib/default-style";
import { Button, Input, Loader, TextField } from "@/components/ui";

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
    return (
      <div className="flex items-center gap-2 p-8 text-cream">
        <Loader size={16} className="text-cream" />
        <span className="font-bbkv">Загрузка…</span>
      </div>
    );
  }
  if (!isTeam) {
    return (
      <main className="p-8 text-cream">
        Нужен вход команды. <Link href="/login">Войти</Link>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-[#1a1610] text-cream">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-bbkv text-2xl font-bold">
            Редактор стиля MapLibre
          </h1>
          <Link href="/" className="font-bbkv text-sm text-[#d4b896]">
            ← На карту
          </Link>
        </div>
        <p className="font-bbkv text-sm text-[#b8a48a]">
          Пресет «исторический» — OSM-растр с приглушёнными тонами. Сохраните
          JSON как активный стиль — карта подхватит его при следующей загрузке.
        </p>
        <label className="font-bbkv block text-sm">
          Название
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 border-[#f3e9d7]/20 bg-[#2c2416] text-cream placeholder:text-[#b8a48a]"
          />
        </label>
        <TextField
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          spellCheck={false}
          rows={24}
          className="min-h-[24rem] border-[#f3e9d7]/20 bg-[#2c2416] font-mono text-xs leading-relaxed text-cream"
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            size="m"
            onClick={() => void save(true)}
          >
            Сохранить как активный
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="m"
            onClick={() => void save(false)}
          >
            Сохранить черновик
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="m"
            onClick={() =>
              setJsonText(JSON.stringify(DEFAULT_MAP_STYLE, null, 2))
            }
          >
            Сбросить к пресету
          </Button>
        </div>
        {msg && <p className="font-bbkv text-sm text-green-300">{msg}</p>}
        {error && (
          <p className="font-bbkv text-sm text-[#f7010d]">{error}</p>
        )}
      </div>
    </main>
  );
}
