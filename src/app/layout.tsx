import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono, Sofia_Sans_Semi_Condensed } from "next/font/google";
import "./globals.css";
import { siteUrl } from "./site";

// Reading text.
const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

// Lettering: headings, labels, buttons, team names.
const sofia = Sofia_Sans_Semi_Condensed({
  variable: "--font-sofia",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

// Numbers: odds, seeds, records on the board.
const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["500", "700"],
});

export const metadata: Metadata = {
  // Share images need an absolute address: SITE_URL, else Netlify's (a deploy preview's own, or the site's).
  metadataBase: siteUrl(),
  title: "Mathematically Alive",
  description: "Every path to the playoff, for every team.",
  // Every page's share image shows wide in X and other apps that read Twitter cards.
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${dmSans.variable} ${sofia.variable} ${jetbrains.variable} antialiased`}>{children}</body>
    </html>
  );
}
