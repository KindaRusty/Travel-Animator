# The website version

The whole studio as plain files. Projects, photos and the export stay in the visitor's browser; the web server only hands out files. It shares all of its code with the Android app (`web/local/`).

## Build and publish

```powershell
npm run web
```

makes `dist/web` for an address ending in `/app/`. To put it straight into the repository of the website next to this folder:

```powershell
node tools/build-web.mjs --to C:\path\to\KindaRusty.github.io\app
```

Commit and push that repository; GitHub Pages does the rest. Other options: `--base /studio/` for another sub-folder (`/` for the root of a site), `--site https://example.com` for the address in the search engine and sharing tags.

The build needs `assets/` (map data, not in git), so it runs on the owner's computer and not in a GitHub Action. It refuses a target folder that holds something other than an earlier build, writes only files that changed, and removes files that are no longer part of the app.

## How it works

| File | Task |
|---|---|
| `tools/build-web.mjs` | copies `build/www`, puts the sub-folder in front of all addresses, writes the manifest, the page head and the list of files with their hashes |
| `tools/map_pictures.py` | map pictures as WebP, for all versions |
| `tools/brand/web/` | icons (made by `tools/brand.mjs`) and the pictures of the install window (`wide-*` 1280 × 800, `narrow-*` 390 × 800 at double size, taken from the English page) |
| `web/local/head.html` | title, description, content security policy |
| `web/local/sw.js` | service worker: hands `/api` and `/projects` to the page, keeps the files of the app under their hash |
| `web/local/web.js` | checks the browser, new versions, sharing, installing |
| `web/studio/web-page.js` | what the page shows only on the website |

- **Size.** About 0.5 MB to open the first page, 2 MB until the first project is on screen, 16 MB with everything (as sent, compressed). Files are downloaded when first needed. The first page comes without the 3D library, and the first preview begins with a small globe picture and coarse borders (`rough` in `web/engine.js`); the sharp ones replace them as they arrive. An export always waits for the sharp ones. **Settings, On this device** downloads the rest for use without a network.
- **New versions.** The page keeps running the version it started with. When a new one is ready it shows a card; the change happens when the person agrees or has closed all tabs. Only changed files are downloaded, and a file that does not match its hash is not kept.
- **Nothing is sent.** The content security policy forbids connections to other sites.
- **Testing on this computer.** Any static server works, if it serves `dist/web` under `/app/`. A service worker needs `https` or `localhost`.

## Browsers

| | Opens | Exports |
|---|---|---|
| Chrome, Edge (computer, Android) | yes | yes, tested in Chrome on Windows |
| Safari 26 and later (Mac, iPhone, iPad) | should work | should work; not tested on a real device yet |
| Firefox | yes | no: it cannot encode AAC sound |

Safari may clear the data of a site that was not visited for 7 days. Adding the page to the Home Screen prevents that, and the first page says so. A project file is the safe copy on every browser.
