import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./noir-additions.css";
import "./admin.css";
import "./noir-polish.css";
import "./noir-account.css";
import "./noir-modern.css";
import "./noir-stage.css";
import { ShopProvider } from "@/components/ShopProvider";
import { getSiteData } from "@/lib/data";

export const dynamic = "force-dynamic";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const FONT_URL =
  "https://fonts.googleapis.com/css2?family=Manrope:wght@400..800&family=Syne:wght@600..800&family=Vazirmatn:wght@300..800&display=swap";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "NOIR | پوشاک مردانه مینیمال",
    template: "%s | NOIR",
  },
  description:
    "NOIR؛ فروشگاه آنلاین پوشاک مردانه با طراحی مینیمال، جنس خوب و دوخت دقیق. کاپشن، تیشرت و شلوار با ارسال به سراسر کشور.",
  keywords: ["NOIR", "پوشاک مردانه", "کاپشن چرم", "تیشرت", "شلوار", "فروشگاه آنلاین لباس"],
  openGraph: {
    title: "NOIR | پوشاک مردانه مینیمال",
    description: "جنس خوب. دوخت دقیق. ماندگار. کالکشن مردانه NOIR را ببینید.",
    type: "website",
    locale: "fa_IR",
    siteName: "NOIR",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F6F2EC",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { products, categories, settings } = await getSiteData();
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Fonts load without blocking the first paint; the page shows system fonts for a moment, then swaps. */}
        <link rel="preload" as="style" href={FONT_URL} />
        <link id="noir-fonts" rel="stylesheet" href={FONT_URL} media="print" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){var l=document.getElementById('noir-fonts');if(!l)return;function go(){l.media='all'}if(l.sheet){go()}else{l.addEventListener('load',go);setTimeout(go,1500)}})();",
          }}
        />
        <noscript>
          <link rel="stylesheet" href={FONT_URL} />
        </noscript>
      </head>
      <body>
        <div id="root">
          <ShopProvider products={products} categories={categories} settings={settings}>
            {children}
          </ShopProvider>
        </div>
      </body>
    </html>
  );
}
