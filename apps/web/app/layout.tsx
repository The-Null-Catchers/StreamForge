import { DM_Sans, Manrope } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

// Self-hosted at build time: no runtime requests to Google and nothing to add
// to the Content Security Policy.
const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
});
const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
});

export const metadata = {
  title: "StreamForge · Media infrastructure",
  description: "Upload, process, and deliver video from one workspace.",
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  // proxy.ts issues a per-request CSP nonce. Next.js can only stamp it on its
  // scripts when the page is rendered per request; a prerendered page has no
  // nonce and every script would be blocked by 'strict-dynamic'.
  await connection();
  return (
    <html lang="en" className={`${dmSans.variable} ${manrope.variable}`}>
      <body>{children}</body>
    </html>
  );
}
