import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "./globals.css";
export const metadata: Metadata = { title:"MEGA'S Education | Admission Counselling", description:"Personalised medical and engineering admission counselling for NEET, JEE and MHT-CET aspirants.", metadataBase:new URL("https://example.com") };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html> }
