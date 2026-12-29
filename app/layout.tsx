import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Status from "@/components/Status";
import PageMotion from "@/components/PageMotion";
import PushRegister from "@/components/PushRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kanji, lock a pledge and finish the book",
  description: "Bet on yourself. Rebuild your reading habit with the Yeti.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icon-512.png", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Kanji, lock a pledge and finish the book",
    description: "Bet on yourself. Rebuild your reading habit with the Yeti.",
    images: [{ url: "/assets/share-yeti.jpg", width: 1200, height: 630, alt: "Lofi the Yeti reading by lantern light" }],
  },
  appleWebApp: { capable: true, title: "Kanji", statusBarStyle: "black-translucent" },
  twitter: { card: "summary_large_image", images: ["/assets/share-yeti.jpg"] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#08061a" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600&family=EB+Garamond:ital,wght@0,400;0,600;1,400&display=swap" /></head>
      <body><PageMotion>{children}</PageMotion><Status /><PushRegister /></body>
    </html>
  );
}
