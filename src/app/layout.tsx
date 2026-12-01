import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "LegitScan — Instant Lease Red-Flag Scanner",
  description:
    "Drop in a residential lease PDF to spot junk fees, auto-renewal traps, repair liability shifts, and missing tenant protections. Zero-storage privacy.",
  metadataBase: new URL("https://legitscan.app"),
  openGraph: {
    title: "LegitScan — Instant Lease Red-Flag Scanner",
    description:
      "Spot hidden fees, auto-renewal traps, and unusual liabilities in your lease before you sign. Processed in memory—never stored.",
    url: "https://legitscan.app",
    siteName: "LegitScan",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
