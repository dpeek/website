import { defineConfig } from "void/config";

export default defineConfig({
  target: "cloudflare",
  cloudflare: {
    name: "dpeek-site",
    account_id: "2b609a00c5274938a790ba00b5a9c873",
    compatibility_date: "2026-11-09",
    workers_dev: false,
    preview_urls: false,
    routes: [{ pattern: "dpeek.com", custom_domain: true }],
  },
  inference: { appType: "void" },
  routing: { notFound: "404-page" },
});
