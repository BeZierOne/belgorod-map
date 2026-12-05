"use client";

import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui";

/**
 * Temporary hide for map chrome (Стиль / Заявки / Команда / Выйти).
 * Set to `true` to restore without rewriting the JSX below.
 */
const SHOW_TEAM_ADMIN_CHROME = false;

export function MapHeader({
  isTeam,
  status,
}: {
  isTeam: boolean;
  status?: string;
}) {
  const router = useRouter();

  return (
    <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-start gap-3">
      {/* Dark logo block — Figma 5624:2518 / Guest Map 5605:3279 */}
      <div
        className="map-chrome-dark pointer-events-auto flex w-[379px] shrink-0 items-start justify-between rounded-[12px] px-[18px] py-4"
        style={{ boxShadow: "var(--map-chrome-shadow-dark)" }}
        data-node-id="5624:2518"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/privet-iz-belgoroda-white.svg"
          alt="Привѣтъ изъ Бѣлгорода"
          width={139}
          height={76}
          className="h-[76px] w-[139px] shrink-0"
        />
        <div className="flex flex-col items-start gap-[13px]">
          <p className="font-bbkv whitespace-nowrap text-base leading-4 text-[#fafafa]">
            Интерактивная карта
            <br />
            c архивными фото
          </p>
          <Button variant="darkMuted" size="m" type="button">
            Почитать о проекте
          </Button>
        </div>
      </div>

      <div className="pointer-events-auto flex flex-wrap items-center gap-2 pt-1 text-sm">
        {status ? (
          <span className="font-bbkv rounded-lg bg-white/80 px-2 py-1 text-xs text-[#515151] shadow-sm backdrop-blur">
            {status}
          </span>
        ) : null}
        {isTeam ? (
          SHOW_TEAM_ADMIN_CHROME ? (
            <>
              <Button
                variant="secondary"
                size="m"
                type="button"
                onClick={() => router.push("/style")}
              >
                Стиль
              </Button>
              <Button
                variant="secondary"
                size="m"
                type="button"
                onClick={() => router.push("/corrections")}
              >
                Заявки
              </Button>
              <span className="font-bbkv rounded-lg bg-ink px-2.5 py-1 text-[11px] text-cream">
                команда
              </span>
              <Button
                variant="secondary"
                size="m"
                type="button"
                onClick={() => void signOut({ callbackUrl: "/" })}
              >
                Выйти
              </Button>
            </>
          ) : null
        ) : (
          <Button
            variant="primary"
            size="m"
            type="button"
            onClick={() => router.push("/login")}
          >
            Вход команды
          </Button>
        )}
      </div>
    </div>
  );
}
