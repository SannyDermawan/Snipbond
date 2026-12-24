import type { Metadata } from "next";
import "../fonts.css";
import "./app.css";

export const metadata: Metadata = {
  title: "Snipbond",
  description: "Pay from your bond savings. Runs on Stellar testnet.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
