import { Cormorant_Garamond, Inter, JetBrains_Mono } from "next/font/google";

/**
 * The PropertyLedger type system.
 *
 * Cormorant Garamond — institutional voice. Trust Score numerals, project
 * names, certificate titles, section headers. Always tight letter-spacing
 * (negative) and tight line-height. "Loose Cormorant looks weak; tight
 * Cormorant looks ancient and confident." (brand doc)
 *
 * Inter — body voice. UI labels, paragraphs, table cells.
 *
 * JetBrains Mono — system voice. Eyebrows, monospaced badges, identifiers
 * (ULPIN, RERA numbers, transaction hashes), build/version info.
 */

export const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-cormorant",
});

export const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-inter",
});

export const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-jetbrains-mono",
});

/** Convenience: spread on `<html>` to make all three CSS variables available. */
export const fontVariableClassName = `${cormorant.variable} ${inter.variable} ${jetbrainsMono.variable}`;
