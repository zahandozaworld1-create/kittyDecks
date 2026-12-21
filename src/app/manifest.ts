import type { MetadataRoute } from "next";

// Lets phones add KittyDecks to the home screen and open it like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KittyDecks",
    short_name: "KittyDecks",
    description: "Open Buddyfight packs, collect cards, build decks and play.",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
