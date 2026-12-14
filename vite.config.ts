import { defineConfig } from "vite";
import { voidPlugin } from "void";

export default defineConfig({
  plugins: [voidPlugin()],
  // The hand-authored files in /assets have stable URLs, not content hashes.
  build: { assetsDir: "_generated" },
});
