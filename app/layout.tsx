import type { Metadata } from "next";
import { Archivo, Caveat } from "next/font/google";
import "./globals.css";
import { THEME_BOOT_SCRIPT } from "@/lib/client/theme";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

// Handwriting face for the typed signature on the letter only (everything else is Archivo).
const signature = Caveat({
  subsets: ["latin"],
  variable: "--font-signature",
  display: "swap",
});

export const metadata: Metadata = {
  title: "idealo Wertcheck · Möbliert-Check",
  description: "A concept for idealo: is your furniture surcharge fair?",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${signature.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
