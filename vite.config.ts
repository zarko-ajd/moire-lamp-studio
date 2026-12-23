import { defineConfig } from "vite";

// base: "./" keeps the build portable: it works at a domain root or in a
// sub-folder such as sutra.club/moire/ without changes.
export default defineConfig({
  base: "./",
  server: { port: 5173 },
});
