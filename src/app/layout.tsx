import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";
import "@/components/ui/tokens.css";

export const metadata: Metadata = {
  title: "Привѣтъ изъ Бѣлгорода — карта",
  description:
    "Интерактивная карта Белгорода с контурами зданий и архивными фото по тегам",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      {/* Local BBKV + CSS serif stack — no next/font/google (hosted builds
          often cannot reach fonts.googleapis.com and fail npm run build). */}
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
