import type { Metadata, Viewport } from "next";
import { Comfortaa, Dancing_Script, Geologica, Manrope, Nunito, Rubik } from "next/font/google";
import { PipProvider } from "@/components/assistant/PipProvider";
import { AdaptiveBackground } from "@/components/shell/AdaptiveBackground";
import { BugReportProvider } from "@/components/feedback/BugReport";
import { LanguageRoot } from "@/components/shell/LanguageRoot";
import "./globals.css";

// Each theme picks its pairing in globals.css (--font-heading / --font-body).
// Every face includes Cyrillic, because the app is in Bulgarian.
// Blossom (default): Comfortaa + Manrope. Honeycomb: Rubik + Nunito. Grove: Geologica + Manrope.
const comfortaa = Comfortaa({ variable: "--font-comfortaa", subsets: ["latin", "cyrillic"] });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"] });
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin", "cyrillic"], preload: false });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin", "cyrillic"], preload: false });
const geologica = Geologica({ variable: "--font-geologica", subsets: ["latin", "cyrillic"], preload: false });
// The BeeReady logo script (brand only, Latin "BeeReady", same in every theme).
const script = Dancing_Script({ variable: "--font-script", subsets: ["latin"], weight: ["700"] });

export const metadata: Metadata = {
  title: "BeeReady — Готова, когато си готова",
  description: "Гласов асистент, който планира времето ти за приготвяне и те държи спокойно в график.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#16131f" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Runs before first paint so theme and atmosphere never flash.
const preflight = `(function(){try{var d=document.documentElement,h=new Date().getHours(),s={};try{s=(JSON.parse(localStorage.getItem('beeready:v1')||'{}').settings)||{}}catch(e){}
var dark=s.theme==='dark';
d.dataset.theme=dark?'dark':'light';d.dataset.palette=/^[a-z-]+$/.test(s.palette||'')?s.palette:'blossom';d.dataset.atmosphere=h>=5&&h<12?'morning':h<17&&h>=12?'afternoon':h>=17&&h<22?'evening':'night';}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="bg"
      data-theme="light"
      data-palette="blossom"
      data-atmosphere="morning"
      suppressHydrationWarning
      className={`${comfortaa.variable} ${manrope.variable} ${rubik.variable} ${nunito.variable} ${geologica.variable} ${script.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: preflight }} />
      </head>
      <body className="relative min-h-full">
        <AdaptiveBackground />
        <LanguageRoot>
          <PipProvider>
            <BugReportProvider>
              <div className="relative z-[2] min-h-dvh">{children}</div>
            </BugReportProvider>
          </PipProvider>
        </LanguageRoot>
      </body>
    </html>
  );
}
