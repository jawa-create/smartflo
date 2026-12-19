import localFont from "next/font/local";

const heading = localFont({
  src: "../public/fonts/workspace/jakarta.woff2",
  weight: "200 800",
  variable: "--font-bricolage",
  display: "swap",
});

export const shipmentLogFonts = heading.variable;
