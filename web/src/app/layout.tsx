import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AquaSense IoT — Monitoring & Prediksi Kualitas Air",
  description:
    "Sistem monitoring kualitas air berbasis IoT per 1 jam selama 30 hari dengan analisis Indeks Kualitas Air (WQI) dan prediksi time-series.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AquaSense",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f766e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
