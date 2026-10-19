import type { MetadataRoute } from "next";

// Makes Aangan installable from the browser ("Add to Home screen"), the launch channel in ADR 0009.
// Icons come from scripts/generate-icons.mjs. No service worker yet: pages hold live money data,
// so nothing is cached offline.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/home",
    name: "Aangan: your society, in one place",
    short_name: "Aangan",
    description: "Complaints, notices and maintenance dues for your apartment society.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAFAF9",
    theme_color: "#0F766E",
    categories: ["lifestyle", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Raise a complaint", url: "/complaints/new" },
      { name: "My dues", url: "/dues" },
    ],
  };
}
