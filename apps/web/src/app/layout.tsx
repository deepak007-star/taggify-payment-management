import type { Metadata, Viewport } from "next";
import { Google_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

// Google Sans variable font (weights 400–700), self-hosted by next/font.
// One face for everything: amounts, IDs and dates use it too, with tabular
// figures (see .font-mono in globals.css). latin-ext carries the ₹ sign.
const googleSans = Google_Sans({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: "Taggify Payments", template: "%s · Taggify Payments" },
  description: "Agencies, pages, campaigns and incoming payments.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${googleSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
