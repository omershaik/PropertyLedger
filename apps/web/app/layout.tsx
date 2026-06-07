import type { Metadata } from "next";
import { fontVariableClassName } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "PropertyLedger — Trust Infrastructure for Real Estate",
    template: "%s · PropertyLedger",
  },
  description:
    "Tamper-proof verification of Indian real estate projects. Audited, scored, and permanently recorded.",
  applicationName: "PropertyLedger",
  metadataBase: new URL("https://propertyledger.in"),
  openGraph: {
    type: "website",
    siteName: "PropertyLedger",
    locale: "en_IN",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariableClassName}>
      <body>{children}</body>
    </html>
  );
}
