import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:{default:"School Results | Academic Management",template:"%s | School Results"},description:"Academic results, assessment and report approval management."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
