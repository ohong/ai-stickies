import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Agentation } from "./agentation";
import { getAppUrl } from "@/src/lib/config";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_NAME = "AI Stickies";
const SITE_DESCRIPTION =
  "Turn your selfie into a pack of 10 cute, personalized LINE stickers in minutes. Choose from 5 unique artistic styles and start expressing yourself!";
const APP_URL = getAppUrl();

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} - Make Your Own LINE Stickers`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  metadataBase: new URL(APP_URL),
  keywords: [
    "LINE stickers",
    "AI stickers",
    "custom stickers",
    "personalized stickers",
    "sticker maker",
    "LINE creator",
  ],
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: `${SITE_NAME} - Make Your Own LINE Stickers`,
    description:
      "Turn your selfie into a pack of 10 cute, personalized LINE stickers in minutes.",
    type: "website",
    locale: "en_US",
    siteName: SITE_NAME,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "AI Stickies - Create Personalized LINE Stickers",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} - Make Your Own LINE Stickers`,
    description:
      "Turn your selfie into a pack of 10 cute, personalized LINE stickers in minutes.",
    images: ["/opengraph-image"],
  },
  icons: {
    icon: "/icon.svg",
    apple: "/apple-touch-icon.png",
  },
  other: {
    "theme-color": "#0CC755",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  applicationCategory: "DesignApplication",
  description: SITE_DESCRIPTION,
  url: APP_URL,
  operatingSystem: "Web",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
        <Analytics />
        <Agentation />
      </body>
    </html>
  );
}
