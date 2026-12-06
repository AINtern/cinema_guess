import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const manrope = localFont({
  src: "./fonts/manrope/Manrope-Variable.woff2",
  weight: "400 800",
  variable: "--font-manrope",
  display: "optional",
});

const inter = localFont({
  src: "./fonts/inter/Inter-Variable.woff2",
  weight: "400 600",
  variable: "--font-inter",
  display: "optional",
});

const ibmPlexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono/IBMPlexMono-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono/IBMPlexMono-Medium.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-ibm-plex-mono",
  display: "optional",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "CinemaGuesser",
  description: "Угадайте, на какой минуте фильма сделан этот кадр.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${manrope.variable} ${inter.variable} ${ibmPlexMono.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
