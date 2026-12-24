import type { Metadata, Viewport } from "next";
import "../fonts.css";
import "./app.css";

export const metadata: Metadata = {
  title: "Snipbond",
  description: "Pay from your bond savings. Runs on Stellar testnet.",
  icons: { icon: "/icons/192.png", apple: "/icons/apple.png" },
  appleWebApp: { capable: true, title: "Snipbond", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e9eef8",
  interactiveWidget: "resizes-content",
};
// Runs before the first paint, so a saved dark choice never flashes white. The key is the one in wallet/store.ts.
const theme = `try{if(localStorage.getItem("snipbond.theme")==='"dark"')document.documentElement.dataset.theme="dark"}catch{}`;
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
