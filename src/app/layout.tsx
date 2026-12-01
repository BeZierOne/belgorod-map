import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import { belgorodBootTileUrls } from "@/lib/default-style";
import "./globals.css";
import "@/components/ui/tokens.css";

export const metadata: Metadata = {
  title: "Привѣтъ изъ Бѣлгорода — карта",
  description:
    "Интерактивная карта Белгорода с контурами зданий и архивными фото по тегам",
};

const BOOT_TILES = belgorodBootTileUrls();

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      {/* Local BBKV + CSS serif stack — no next/font/google (hosted builds
          often cannot reach fonts.googleapis.com and fail npm run build). */}
      {/* Warm OSM tiles + MapLibre worker before client JS boots. */}
      <link
        rel="preconnect"
        href="https://tile.openstreetmap.org"
        crossOrigin="anonymous"
      />
      <link rel="dns-prefetch" href="https://tile.openstreetmap.org" />
      <link rel="preload" href="/maplibre-gl-worker.mjs" as="script" />
      {BOOT_TILES.map((href) => (
        <link key={href} rel="preload" as="image" href={href} />
      ))}
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
