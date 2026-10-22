import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Lets unit tests import app code the way the app does (`@/lib/...`). Nothing else is configured.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
