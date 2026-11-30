import type { Metadata, Viewport } from "next";
import { Geist, Inter, Poppins } from "next/font/google";

import { ThemeProvider } from "@/components/shared/theme-provider";
import { PwaRegister } from "@/components/pwa/pwa-register";
import "./globals.css";
import { getLang } from "@/lib/i18n/server";
import { LangProvider } from "@/components/i18n/lang-provider";

// Figma uses Poppins for the shell/landing, Inter for QCM setup, and Geist
// for the QCM session/results screens.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-geist",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bimaristan — Medical Education Platform",
  description:
    "Master your medical career with Bimaristan. Courses, QCM bank, flashcards and an AI assistant for Algerian medical students.",
  applicationName: "Bimaristan",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/icons/apple-touch-icon-120.png", sizes: "120x120", type: "image/png" },
      { url: "/icons/apple-touch-icon-152.png", sizes: "152x152", type: "image/png" },
      { url: "/icons/apple-touch-icon-167.png", sizes: "167x167", type: "image/png" },
      { url: "/icons/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
  other: { "msapplication-TileImage": "/icons/mstile-150.png", "msapplication-TileColor": "#f5f5f5" },
  appleWebApp: { capable: true, title: "Bimaristan", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1424" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang} suppressHydrationWarning>
      <body className={`${poppins.variable} ${inter.variable} ${geist.variable} font-sans`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <LangProvider lang={lang}>{children}</LangProvider>
          <PwaRegister />
        </ThemeProvider>
      </body>
    </html>
  );
}
