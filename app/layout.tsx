import type { Metadata } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/oswald";
import "@fontsource-variable/manrope";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./globals.css";
import { settings } from "@/lib/settings";
import { LanguageProvider } from "@/components/language";

export const metadata: Metadata = {
  title: { default: "BANDROOM. — The exam experience, before exam day.", template: "%s | BANDROOM." },
  description: "An independent IELTS Academic practice platform. Four skills, exam simulations and a clearer picture of your band.",
};

export default async function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  const choice=(await cookies()).get("br_lang")?.value;
  const config=await settings();
  const lang=(choice==="ru"||choice==="kk")&&config.languages.includes(choice)?choice:"en";
  return <html lang={lang}><body><LanguageProvider initial={lang} contact={config.contact||null} available={config.languages}>{children}</LanguageProvider></body></html>;
}
