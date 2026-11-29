# ReelSaver (Astro)

Static Astro site for Cloudflare Pages. Same pages, URLs and design as before.

## Run it
    npm install
    npm run dev        # http://localhost:4321  (add ?demo=1 or ?demo=error to preview results without a backend)
    npm run build      # writes the site to dist/

## Cloudflare Pages settings
- Framework preset: Astro
- Build command: npm run build
- Build output directory: dist
- Environment variable: NODE_VERSION = 20

## Where things are
- src/layouts/Base.astro   page shell: head tags, header, footer, loads app.js
- src/components/          Header, Footer, Brand, Tool (the downloader box)
- src/i18n.js              nav items, language list, footer text per language
- src/pages/               one file per page (hi/, es/, pt/, id/, ar/, tr/ are the language homepages)
- src/styles/global.css    all CSS (inlined into each page at build)
- src/scripts/app.js       downloader behaviour; set CONFIG.apiEndpoint here
- public/                  copied as-is: assets/, favicon.ico, robots.txt, sitemap.xml, _headers

The old build.py is no longer needed; Astro does its job.
Page text lives inside each file in src/pages/. Edit the shared parts once in the components.
