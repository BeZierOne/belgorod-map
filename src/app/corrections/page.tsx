"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Item = {
  id: string;
  type: string;
  text: string;
  contact: string | null;
  status: string;
  attachmentUrl: string | null;
  createdAt: string;
  building: { id: string; name: string | null; address: string | null } | null;
};

export default function CorrectionsPage() {
  const { data: session, status } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState("pending");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/corrections?status=${filter}`);
    if (!res.ok) {
      setError("Не удалось загрузить");
      return;
    }
    setItems(await res.json());
  }, [filter]);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (isTeam) void load();
  }, [isTeam, load]);

  async function setStatus(id: string, next: "approved" | "rejected") {
    await fetch(`/api/corrections/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    await load();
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
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-serif text-2xl">Заявки на правки</h1>
          <Link href="/" className="text-sm text-[#d4b896]">
            ← На карту
          </Link>
        </div>
        <div className="flex gap-2 text-sm">
          {(["pending", "approved", "rejected", "all"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={`rounded px-3 py-1 ${
                filter === s ? "bg-[#8b4513]" : "bg-[#2c2416]"
              }`}
            >
              {s === "pending"
                ? "Ожидают"
                : s === "approved"
                  ? "Приняты"
                  : s === "rejected"
                    ? "Отклонены"
                    : "Все"}
            </button>
          ))}
        </div>
        {error && <p className="text-red-300">{error}</p>}
        <ul className="space-y-3">
          {items.length === 0 && (
            <li className="text-sm text-[#b8a48a]">Пусто</li>
          )}
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-[#f3e9d7]/15 bg-[#2c2416] p-4"
            >
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-[#b8a48a]">
                <span className="rounded bg-[#1a1610] px-1.5 py-0.5">
                  {item.type}
                </span>
                <span>{item.status}</span>
                <span>{new Date(item.createdAt).toLocaleString("ru-RU")}</span>
              </div>
              <p className="whitespace-pre-wrap text-sm">{item.text}</p>
              {item.building && (
                <p className="mt-1 text-xs text-[#d4b896]">
                  Здание: {item.building.name || item.building.address || item.building.id}
                </p>
              )}
              {item.contact && (
                <p className="text-xs text-[#b8a48a]">Контакт: {item.contact}</p>
              )}
              {item.attachmentUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.attachmentUrl}
                  alt="Вложение"
                  className="mt-2 max-h-40 rounded"
                />
              )}
              {item.status === "pending" && (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void setStatus(item.id, "approved")}
                    className="rounded bg-green-800 px-3 py-1 text-sm"
                  >
                    Принять
                  </button>
                  <button
                    type="button"
                    onClick={() => void setStatus(item.id, "rejected")}
                    className="rounded bg-red-900 px-3 py-1 text-sm"
                  >
                    Отклонить
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
