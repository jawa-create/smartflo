import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { InstallAppPrompt } from "@/components/install-app-prompt";

const inter = localFont({
  src: "../public/fonts/workspace/inter.woff2",
  weight: "100 900",
  variable: "--font-workspace-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SmartFlo",
  description: "SmartFlo inventory, sales, and shipments workspace",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "SmartFlo" },
  icons: {
    icon: "/icon.svg",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#163b65",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        {children}
        <InstallAppPrompt />
      </body>
    </html>
  );
}
