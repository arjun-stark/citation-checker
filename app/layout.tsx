import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Citation Checker — Protective Order Pilot",
  description: "Staff-facing citation checker for protective order filings (pilot demo).",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
