import type { Metadata, Viewport } from "next";
import { DM_Serif_Display, Inter } from "next/font/google";
import { CookieBanner } from "@/components/cookie-banner";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const serif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--font-serif" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: { default: "DineAI — Find the table that fits", template: "%s · DineAI" },
  description:
    "Describe the night you want. DineAI matches it to your taste, checks which tables are open, and books one.",
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  applicationName: "DineAI",
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "DineAI",
    description: "Tell us what kind of night you want. We find the restaurant and a table you can book.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#321B35",
  width: "device-width",
  initialScale: 1,
};

import { I18nProvider } from "@/I18nProvider";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${serif.variable} ${sans.variable}`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="font-sans antialiased" suppressHydrationWarning>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <I18nProvider>
            {children}
            <CookieBanner />
            <script
              dangerouslySetInnerHTML={{
                __html: `if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}))}`,
              }}
            />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
