import type { Metadata } from "next";
import { Blinker } from "next/font/google";
import "./globals.css";
import { ClipboardGuard } from "@/components/ClipboardGuard";
import { GlobalNav } from "@/components/GlobalNav";

const blinker = Blinker({
  subsets: ["latin"],
  weight: ["400", "600", "700", "900"],
  display: "swap",
  variable: "--font-blinker",
});

export const metadata: Metadata = {
  title: "Scalextric GP",
  description: "Gestor de Competiciones",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${blinker.variable} dark font-sans`}>
      <body className="bg-neutral-950 min-h-screen flex flex-col">
        <ClipboardGuard />
        <GlobalNav />
        <main className="flex-1 pt-14">
          {children}
        </main>
      </body>
    </html>
  );
}
