import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DineAI",
    short_name: "DineAI",
    description: "An AI dining concierge for nights you actually want.",
    start_url: "/app",
    display: "standalone",
    background_color: "#FFF9F4",
    theme_color: "#321B35",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
