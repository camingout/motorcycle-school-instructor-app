"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

const measurementId = process.env.NEXT_PUBLIC_GA_ID;

/** Load Google Analytics only on the public, indexable marketing pages. */
export default function MarketingAnalytics() {
  const pathname = usePathname();
  const isMarketingPage = pathname === "/" || pathname === "/en";

  if (!measurementId || !isMarketingPage) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){window.dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${measurementId}', { anonymize_ip: true });`}
      </Script>
    </>
  );
}
