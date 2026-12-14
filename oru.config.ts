import { defineConfig } from "@orumai/devtools";

export default defineConfig({
  // This site uses Void directly on Cloudflare.
  void: false,
  files: [
    "public/deck-position.js",
    "public/deck.js",
    "public/resume.js",
    "public/site-chrome.js",
    "public/ribbon",
    "routes",
    "scripts",
    "test",
    "media-worker.js",
    "oru.config.ts",
    "vite.config.ts",
    "void.config.ts",
    "package.json",
    "tsconfig.json",
  ],
  scripts: { test: "test" },
  verify: { append: ["build", "check:site"] },
});
