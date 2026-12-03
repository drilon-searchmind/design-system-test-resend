import {
  Fraunces,
  Geist,
  Geist_Mono,
  Inter,
  Instrument_Serif,
  JetBrains_Mono,
} from "next/font/google";

import { AppProviders } from "@/components/providers/app-providers";
import { BRAND_LOGO_SRC } from "@/components/layout/brand-logo";
import { themeInitScriptInnerHtml } from "@/components/theme/theme-init-script";
import { site } from "@/config/site";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

/** Tally / Hallmark marketing — Geist + Instrument Serif italic accent */
const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist-mono",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-instrument-serif",
  style: ["normal", "italic"],
  weight: ["400"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains",
});

/**
 * DESIGN.md uses Domaine Display for display serif — not on Google Fonts.
 * Fraunces gives a similar editorial / luxury feel until you add Domaine via `next/font/local`.
 */
const displaySerif = Fraunces({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display-serif",
});

export const metadata = {
  title: "Searchmind 1337 OS",
  description: site.description,
  icons: {
    icon: BRAND_LOGO_SRC,
    shortcut: BRAND_LOGO_SRC,
    apple: BRAND_LOGO_SRC,
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${displaySerif.variable} ${jetbrainsMono.variable} ${geist.variable} ${geistMono.variable} ${instrumentSerif.variable}`}
      data-theme="dark"
      data-density="compact"
      suppressHydrationWarning
    >
      <body
        data-surface="marketing-tally"
        className={`${inter.className} relative flex min-h-screen flex-col font-sans text-fg antialiased`}
        suppressHydrationWarning
      >
        <script
          dangerouslySetInnerHTML={{ __html: themeInitScriptInnerHtml() }}
          suppressHydrationWarning
        />
        {/* Fixed canvas layer — painted behind UI; theme circle captures whole page */}
        <div className="theme-bg-layer" aria-hidden />
        <AppProviders>
          <div className="theme-ui-layer flex min-h-0 flex-1 flex-col">
            {children}
          </div>
        </AppProviders>
      </body>
    </html>
  );
}
