"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

const containerId = "GTM-K5TF32N2";
const indexablePublicPages = new Set(["/", "/en", "/download", "/en/download", "/demo", "/en/demo"]);

/** Load Google Tag Manager only on the public, indexable marketing and demo pages. */
export default function MarketingAnalytics() {
  const pathname = usePathname();
  const normalizedPathname = pathname.replace(/\/$/, "") || "/";
  const isIndexablePublicPage = indexablePublicPages.has(normalizedPathname);

  if (!isIndexablePublicPage) return null;

  return (
    <>
      <Script id="google-tag-manager" strategy="afterInteractive">
        {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${containerId}');`}
      </Script>
      <noscript>
        <iframe
          src={`https://www.googletagmanager.com/ns.html?id=${containerId}`}
          height="0"
          width="0"
          style={{ display: "none", visibility: "hidden" }}
          title="Google Tag Manager"
        />
      </noscript>
    </>
  );
}
