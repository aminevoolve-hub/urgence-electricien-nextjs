import type { Metadata, Viewport } from "next";
import { Anton, Caveat_Brush, Jost, Readex_Pro, Special_Elite } from "next/font/google";
import { getBrand } from "@/lib/brand";
import "./globals.css";

// Quince type system (quince.ma): Anton for display, Jost for text, Special Elite for
// small typewriter labels, Caveat Brush for hand-written tags, Readex Pro for Arabic.
const body = Jost({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const heading = Anton({ weight: "400", subsets: ["latin"], variable: "--font-heading", display: "swap" });
const type = Special_Elite({ weight: "400", subsets: ["latin"], variable: "--font-typewriter", display: "swap" });
const hand = Caveat_Brush({ weight: "400", subsets: ["latin"], variable: "--font-handwritten", display: "swap" });
const arabic = Readex_Pro({ subsets: ["arabic", "latin"], variable: "--font-arabic", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrand();
  return {
    title: { default: brand.appName, template: `%s · ${brand.appName}` },
    robots: { index: false, follow: false },
    icons: { icon: "/brand/symbole.svg" },
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#640A35" };

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Text colour that stays readable on a brand colour (WCAG relative luminance). */
function onColor(hex: string, dark = "#2A0414", light = "#FFFFFF") {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? dark : light;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = await getBrand();
  // Values come from a CHECK-constrained column, re-validated here before injection.
  const primary = HEX.test(brand.primary) ? brand.primary : "#640A35";
  const accent = HEX.test(brand.accent) ? brand.accent : "#F2C14E";
  const bg = HEX.test(brand.background) ? brand.background : "#F7F3E0";
  const css = `:root{--brand:${primary};--brand-accent:${accent};--brand-bg:${bg};--on-brand:${onColor(primary, "#2A0414", "#F7F3E0")};--on-accent:${onColor(accent)}}`;
  return (
    <html lang="fr" className={`${body.variable} ${heading.variable} ${type.variable} ${hand.variable} ${arabic.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
