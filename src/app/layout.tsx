import type { Metadata } from "next";
import { Archivo, Spline_Sans_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const mono = Spline_Sans_Mono({ variable: "--font-spline", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Homelab Planner: put your old computers to work",
  description: "List the old computers and devices around your house and see which homelabs you can build with them.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${mono.variable} antialiased`}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
