import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import AppHeader from "@/components/AppHeader";

export const metadata: Metadata = {
  title: "Foto Collage Studio",
  description: "Profesionali nuotraukų koliažų kūrimo, redagavimo ir fono šalinimo aplinka.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="lt">
      <body className="flex h-screen flex-col overflow-hidden bg-neutral-900 text-neutral-100 antialiased">
        <AppHeader />
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </body>
    </html>
  );
}
