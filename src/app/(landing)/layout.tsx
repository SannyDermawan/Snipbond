import type { Metadata } from "next";
import "../fonts.css";
import "./landing.css";

export const metadata: Metadata = {
  title: "Snipbond: pay from your bond savings",
  description:
    "Snipbond lets you pay straight from tokenized government bonds. Only the amount you spend is sold. The rest keeps earning.",
  icons: { icon: "/icons/192.png", apple: "/icons/apple.png" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
