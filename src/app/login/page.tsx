"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Loader } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Неверный email или пароль, либо email не в whitelist команды");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[radial-gradient(ellipse_at_top,#3d3224,#1a1610)] px-4">
      <form
        onSubmit={onSubmit}
        className="shadow-popup font-bbkv w-full max-w-sm space-y-5 rounded-[12px] bg-cream p-6"
      >
        <div>
          <h1 className="text-2xl font-bold text-ink">Вход команды</h1>
          <p className="mt-1 text-sm text-[#515151]">
            Доступ только по whitelist email (`TEAM_EMAILS`)
          </p>
        </div>
        <label className="block text-sm text-ink">
          Email
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className="mt-1"
          />
        </label>
        <label className="block text-sm text-ink">
          Пароль
          <Input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="mt-1"
          />
        </label>
        {error && <p className="text-sm text-[#f7010d]">{error}</p>}
        <Button
          type="submit"
          variant="primary"
          size="L"
          disabled={loading}
          className="w-full items-center disabled:opacity-50"
        >
          {loading ? (
            <span className="inline-flex items-center gap-2">
              <Loader size={14} className="text-cream" />
              Вход…
            </span>
          ) : (
            "Войти"
          )}
        </Button>
        <Link
          href="/"
          className="block text-center text-sm text-[#515151] hover:text-ink"
        >
          ← На карту
        </Link>
      </form>
    </main>
  );
}
