import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Dancing_Script, DM_Sans, Figtree, Playfair_Display } from "next/font/google";
import { PipProvider } from "@/components/assistant/PipProvider";
import { AdaptiveBackground } from "@/components/shell/AdaptiveBackground";
import { BugReportProvider } from "@/components/feedback/BugReport";
import "./globals.css";

// Each theme picks its pairing in globals.css (--font-heading / --font-body).
// Blossom (default): Playfair Display + DM Sans. Honeycomb: Bricolage + Figtree.
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"] });
const dmSans = DM_Sans({ variable: "--font-dmsans", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["opsz", "wdth"], preload: false });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], preload: false });
// The BeeReady logo script (brand only, same in every theme).
const script = Dancing_Script({ variable: "--font-script", subsets: ["latin"], weight: ["700"] });

export const metadata: Metadata = {
  title: "BeeReady — Ready when you are",
  description: "A voice-first assistant that plans your getting-ready time and keeps you calmly on schedule.",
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
      lang="en"
      data-theme="light"
      data-palette="blossom"
      data-atmosphere="morning"
      suppressHydrationWarning
      className={`${playfair.variable} ${dmSans.variable} ${bricolage.variable} ${figtree.variable} ${script.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: preflight }} />
      </head>
      <body className="relative min-h-full">
        <AdaptiveBackground />
        <PipProvider>
          <BugReportProvider>
            <div className="relative z-[2] min-h-dvh">{children}</div>
          </BugReportProvider>
        </PipProvider>
      </body>
    </html>
  );
}
