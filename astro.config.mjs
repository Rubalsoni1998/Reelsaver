import { defineConfig } from "astro/config";

// Static site for Cloudflare Pages.
// - format "file" writes /video.html (served as /video), so the URLs match the old site.
// - inlineStylesheets "always" keeps the CSS inside each page, as before.
export default defineConfig({
  site: "https://reelsaver.mxcalculator.com",
  trailingSlash: "never",
  build: { format: "file", inlineStylesheets: "always" },
});
