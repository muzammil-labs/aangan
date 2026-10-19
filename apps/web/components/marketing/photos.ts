// Marketing photos from Unsplash (Unsplash Licence: free for commercial use, no attribution required).
// They load through next/image (next.config.ts allows images.unsplash.com), so visitors only ever
// fetch optimised copies from our own origin. Replace with real Hyderabad society photos when we have them.
export const unsplash = (id: string, w = 1920) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`;

export const PHOTOS = {
  electrician: "1621905251189-08b45d6a269e", // electrician in a hard hat fixing a panel
  repair: "1558618666-fcd25c85cd64", // technician repairing with tools
  phone: "1512941937669-90a1b58e7e9c", // phone in hand
  neighbours: "1529156069898-49953e39b3ac", // friends sitting together
} as const;
