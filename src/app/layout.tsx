import type { Metadata, Viewport } from "next";
import { Baloo_2, Hind } from "next/font/google";
import "leaflet/dist/leaflet.css";
import { LoginPopup } from "@/components/LoginPopup";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const baloo = Baloo_2({ variable: "--font-baloo", subsets: ["latin"], weight: ["600", "700", "800"] });
const hind = Hind({ variable: "--font-hind", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Pilani Eats",
  description: "Order food from campus kitchens in Pilani and follow it to your hostel.",
};

export const viewport: Viewport = { themeColor: "#00105b", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${baloo.variable} ${hind.variable} antialiased`}>
      <body className="font-sans text-base">
        <SessionProvider>{children}</SessionProvider>
        <LoginPopup />
        <footer className="px-5 pb-28 pt-6 text-center text-sm"><a href="/owner" className="mr-6 inline-block py-2 underline">Restaurant sign in</a><a href="/privacy" className="inline-block py-2 underline">Privacy</a></footer>
      </body>
    </html>
  );
}
