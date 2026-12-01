"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Chip, Loader } from "@/components/ui";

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

const FILTERS = [
  { id: "pending", label: "Ожидают" },
  { id: "approved", label: "Приняты" },
  { id: "rejected", label: "Отклонены" },
  { id: "all", label: "Все" },
] as const;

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
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-bbkv text-2xl font-bold">Заявки на правки</h1>
          <Link href="/" className="font-bbkv text-sm text-[#d4b896]">
            ← На карту
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((s) => (
            <Chip
              key={s.id}
              chipStyle="secondary"
              active={filter === s.id}
              onClick={() => setFilter(s.id)}
            >
              {s.label}
            </Chip>
          ))}
        </div>
        {error && <p className="font-bbkv text-[#f7010d]">{error}</p>}
        <ul className="space-y-3">
          {items.length === 0 && (
            <li className="font-bbkv text-sm text-[#b8a48a]">Пусто</li>
          )}
          {items.map((item) => (
            <li
              key={item.id}
              className="shadow-popup rounded-[12px] border border-[#f3e9d7]/15 bg-[#2c2416] p-4"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-[#b8a48a]">
                <Chip chipStyle="secondary" active={false} interactive={false}>
                  {item.type}
                </Chip>
                <span className="font-bbkv">{item.status}</span>
                <span className="font-bbkv">
                  {new Date(item.createdAt).toLocaleString("ru-RU")}
                </span>
              </div>
              <p className="font-bbkv whitespace-pre-wrap text-sm">{item.text}</p>
              {item.building && (
                <p className="font-bbkv mt-1 text-xs text-[#d4b896]">
                  Здание:{" "}
                  {item.building.name ||
                    item.building.address ||
                    item.building.id}
                </p>
              )}
              {item.contact && (
                <p className="font-bbkv text-xs text-[#b8a48a]">
                  Контакт: {item.contact}
                </p>
              )}
              {item.attachmentUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.attachmentUrl}
                  alt="Вложение"
                  loading="lazy"
                  decoding="async"
                  className="mt-2 max-h-40 rounded-[8px]"
                />
              )}
              {item.status === "pending" && (
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="m"
                    onClick={() => void setStatus(item.id, "approved")}
                  >
                    Принять
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="m"
                    onClick={() => void setStatus(item.id, "rejected")}
                  >
                    Отклонить
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
