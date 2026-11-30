import type { Metadata } from "next";
import { Source_Serif_4 } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";
import "@/components/ui/tokens.css";

const sourceSerif = Source_Serif_4({
  subsets: ["latin", "cyrillic"],
  variable: "--font-serif",
  display: "swap",
});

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
      <body className={`${sourceSerif.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
