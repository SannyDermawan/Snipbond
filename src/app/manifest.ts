import type { MetadataRoute } from "next";

/** Lets phones and computers put Snipbond on the home screen, where it opens without a browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Snipbond",
    short_name: "Snipbond",
    description: "Pay from your bond savings. Runs on Stellar testnet.",
    id: "/app",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#e9eef8",
    theme_color: "#e9eef8",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/mask.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
