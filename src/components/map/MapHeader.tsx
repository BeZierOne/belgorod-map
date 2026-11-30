"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";

const SHADOW_POPUP =
  "0px 3px 7px 0px rgba(63,71,90,0.1), 0px 14px 14px 0px rgba(63,71,90,0.09), 0px 30px 18px 0px rgba(63,71,90,0.05), 0px 54px 22px 0px rgba(63,71,90,0.01), 0px 85px 24px 0px rgba(63,71,90,0)";

export function MapHeader({
  isTeam,
  status,
}: {
  isTeam: boolean;
  status?: string;
}) {
  return (
    <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-start gap-3">
      <div
        className="pointer-events-auto flex w-[379px] shrink-0 items-start justify-between rounded-xl bg-[#fdf8f0] px-[18px] pb-3 pt-4"
        style={{ boxShadow: SHADOW_POPUP }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/privet-iz-belgoroda.svg"
          alt="Привѣтъ изъ Бѣлгорода"
          width={139}
          height={76}
          className="h-[76px] w-[139px] shrink-0"
        />
        <div className="flex flex-col items-start gap-[13px]">
          <p className="font-bbkv whitespace-nowrap text-base leading-[13px] text-[#100f0e]">
            Интерактивная карта
            <br />
            c архивными фото
          </p>
          <button
            type="button"
            className="rounded-lg bg-[#c9c9c9] px-3 pb-[7px] pt-[5px] font-bbkv text-base leading-normal text-[#515151]"
          >
            Почитать о проекте
          </button>
        </div>
      </div>

      <div className="pointer-events-auto flex flex-wrap items-center gap-2 pt-1 text-sm">
        {status ? (
          <span className="rounded-lg bg-white/80 px-2 py-1 text-xs text-[#515151] shadow-sm backdrop-blur">
            {status}
          </span>
        ) : null}
        {isTeam ? (
          <>
            <Link
              href="/style"
              className="rounded-lg bg-white/90 px-2.5 py-1 text-[#100f0e] shadow-sm backdrop-blur hover:bg-white"
            >
              Стиль
            </Link>
            <Link
              href="/corrections"
              className="rounded-lg bg-white/90 px-2.5 py-1 text-[#100f0e] shadow-sm backdrop-blur hover:bg-white"
            >
              Заявки
            </Link>
            <span className="rounded-lg bg-[#100f0e] px-2.5 py-1 text-[11px] text-[#fdf8f0]">
              команда
            </span>
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/" })}
              className="rounded-lg bg-white/90 px-2.5 py-1 text-xs text-[#515151] shadow-sm backdrop-blur hover:bg-white"
            >
              Выйти
            </button>
          </>
        ) : (
          <Link
            href="/login"
            className="rounded-lg bg-[#100f0e] px-2.5 py-1 text-[#fdf8f0] shadow-sm"
          >
            Вход команды
          </Link>
        )}
      </div>
    </div>
  );
}
