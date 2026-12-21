import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { getBrand } from "@/lib/brand";
import "./globals.css";

const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const heading = Playfair_Display({ subsets: ["latin"], variable: "--font-heading", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrand();
  return { title: { default: brand.appName, template: `%s · ${brand.appName}` }, robots: { index: false, follow: false } };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2F2A24" };

const HEX = /^#[0-9A-Fa-f]{6}$/;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = await getBrand();
  // Values come from a CHECK-constrained column, re-validated here before injection.
  const css = `:root{--brand:${HEX.test(brand.primary) ? brand.primary : "#2F2A24"};--brand-accent:${HEX.test(brand.accent) ? brand.accent : "#B08D57"};--brand-bg:${HEX.test(brand.background) ? brand.background : "#F6F1EA"}}`;
  return (
    <html lang="fr" className={`${body.variable} ${heading.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
