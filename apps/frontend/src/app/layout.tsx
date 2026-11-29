import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./portal-workspace.css";
import "../features/neet/neet.css";
import { PredictionProvider } from "../features/neet/state";

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-megas-inter",
  weight: "100 900",
  display: "swap",
});
const jakarta = localFont({
  src: "../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  variable: "--font-megas-jakarta",
  weight: "200 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MEGA'S Education | Admission Counselling",
  description: "Personalised medical and engineering admission counselling for NEET, JEE and MHT-CET aspirants.",
  metadataBase: new URL("https://example.com"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${inter.variable} ${jakarta.variable}`}><body><PredictionProvider>{children}</PredictionProvider></body></html>;
}
