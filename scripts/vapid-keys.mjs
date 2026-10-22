// Prints a new pair of VAPID keys for web push (milestone 3, slice 3). Run once, then put the values in the site's
// environment (Netlify → Site configuration → Environment variables) and apps/web/.env.local. Never commit them.
//   node scripts/vapid-keys.mjs
import { createRequire } from "node:module";

const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const webpush = require("web-push");
const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log("VAPID_SUBJECT=mailto:<your email>");
