"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
        className="w-full max-w-sm space-y-4 rounded-xl bg-[#f7f1e6] p-6 shadow-xl"
      >
        <div>
          <h1 className="font-serif text-2xl text-[#2c2416]">Вход команды</h1>
          <p className="mt-1 text-sm text-[#5c4f3a]">
            Доступ только по whitelist email (`TEAM_EMAILS`)
          </p>
        </div>
        <label className="block text-sm">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded border border-[#2c2416]/20 bg-white px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Пароль
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-[#2c2416]/20 bg-white px-3 py-2"
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded bg-[#2c2416] px-3 py-2.5 text-[#f3e9d7] disabled:opacity-50"
        >
          {loading ? "Вход…" : "Войти"}
        </button>
        <Link href="/" className="block text-center text-sm text-[#8b4513]">
          ← На карту
        </Link>
      </form>
    </main>
  );
}
