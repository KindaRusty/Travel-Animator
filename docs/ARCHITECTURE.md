# How it is built

For people who change the code. The page is plain JavaScript modules: no framework, no bundler, no build step while working. `npm start`, change a file, reload.

## The parts

```text
            web/index.html + web/app.js        the page
                 |                 |
   web/home/ + web/editor/     web/studio/     pages, panels    dialogs and tools
                 |                 |
                 +---- web/engine.js + web/engine/     draws any moment of the video on a canvas
                 |
           /api, /projects                      the same questions and answers everywhere
          /                \
   server/ (Windows)     web/local/ (website, Android)
   Node, FFmpeg          service worker, WebCodecs, browser storage
          \                /
     web/server-rules.js + web/rules/           what both must do in the same way
```

- **One drawing for everything.** `engine.renderAt(t)` draws the moment `t` and nothing else. The preview calls it with the clock, the export with frame numbers, the cover with one time. A picture depends only on the project and `t`; never on what was drawn before.
- **One map scale for every format.** `web/engine/stage.js` says where texts, cards and the ending stand in each format; the tall one must keep its picture.
- **Two servers, one behaviour.** The page asks `/api/...` and does not know who answers. `tests/parity.test.js` asks both the same questions and compares the answers.
- **One mixer.** `web/mix.js` makes music, effects and the mix in a worker of the page or of Node. The preview gets music, effects and videos as separate layers, so that `web/editor/mixer.js` can change their volumes while it plays.
- **The preview rests.** Its globe and photos take half a gigabyte. After three minutes without a change, after 20 seconds out of sight and while an export draws, `rest()` in `web/editor/preview.js` ends the engine; the canvas keeps its last picture. So `state.engine` can be null at any time: `show()`, `wake()` and `work()` start it again. A lost graphics context takes the same way.
- **The preview may be coarser, the export never.** Shortcuts for speed ask for `preview` (lines with fewer strokes, one glow for all, smaller photos, 30 pictures per second); without it every picture stays the same to the pixel, which `tests/reference.test.js` checks.
- **Trying something out.** `web/studio/trying.js` is one switch in the settings, off at first. What it guards now: "Watch now" (`web/editor/watch.js`), "Guess where" (`show.guess`), holding the video (`web/editor/hold.js`), one video of several trips (`web/studio/trip/year-video.js`; its legs carry `part`, the number of their trip, and the project `joined`, so My map does not count it), and photos that go to the stops of a trip planned before (`web/studio/photos/to-plan.js`).
- **Two ways to export.** The website and Android encode with WebCodecs (`web/local/export.js`, `web/encoder.js`). Windows does the same inside the app's own window (`web/export-page.js`), or in a hidden Chrome when the window cannot, and joins picture and sound with FFmpeg (`server/render.js`).

## Which folder may use which

| Folder | May import | Must not |
|---|---|---|
| `web/rules/` | `web/lang/` | touch the page (it also runs in Node) |
| `web/engine/` | `web/rules/` | know the editor |
| `web/studio/` | `web/rules/`, `web/engine/` | know the editor; gets what it needs as arguments |
| `web/editor/` | all of the above | |
| `web/home/` | all of the above; the pages outside the editor: first page, projects, guide, news, exported videos, trash. `home.js` holds the menu and the addresses | |
| `web/local/`, `server/` | `web/rules/`, `web/server-rules.js`, `web/trip-text.js`, `web/places.js`; `web/local/` also small tools of `web/studio/` | know the editor |

`web/studio/` has three groups: `photos/` (photos and videos: reading, choosing, cropping, sending), `trip/` (places, routes, plans, titles) and `files/` (saving and project files). What all of them use, such as `base.js`, is beside them.

## A project

One JSON file, `project.json`, with its photos beside it. `web/rules/project.js` checks every project that is read or saved; a new field needs a check there. **An absent field means the old behaviour**: projects of earlier versions must keep their picture. A change of the format itself is made when reading, in `web/upgrade.js`.

The server refuses a save made from an older copy (`rev`), so two open windows do not overwrite each other.

## Adding something

| To add | Do this |
|---|---|
| a choice of style | name in `web/rules/style.js`, check in `web/rules/project.js`, drawing in `web/engine/`, buttons in `web/editor/style-panel.js`, what they do in `web/editor/actions/style.js`, words in the four files of `web/lang/` |
| a tool that proposes something | a module in `web/studio/photos/` or `web/studio/trip/` with a function that only calculates (tested in Node) and a small one that touches the page |
| a question to the server | `server/http.js` **and** `web/local/server.js`; shared rules in `web/server-rules.js`; a line in `tests/parity.test.js` |
| a format of the video | size in `web/rules/style.js`, places in `web/engine/stage.js` |
| a vehicle | `web/rules/ways.js`, its drawing in `web/engine/vehicles.js` |
| a language | a file in `web/lang/`, its words in `web/lang/video.js`, the list in `web/i18n.js` |
| a page of the menu | a line in `PAGES` of `web/home/home.js`, a link in `web/index.html`, its function in `web/home/` |
| a function to the guide | an entry in `web/lang/guide.js` in four languages, with the place of its button; a moving picture of the same name in `web/home/demos/` |
| news of a version | `web/lang/news.js`; a moving picture is a drawing in `web/home/demos/` with its movement in `demos.css` |
| a key | a line in `KEYS` of `web/editor/shortcuts.js`; the list on screen is made from it |
| an icon | `tools/brand/icons.js`, then `node tools/brand.mjs` |
| map data or a library | its licence in `THIRD-PARTY-NOTICES.md`; the lists in `desktop/pack.mjs` and `tools/web-files.mjs` |

## Tools that propose

All are small calculations on the device. Nothing is sent, and there is no trained model.

| File | What it does |
|---|---|
| `web/trip-text.js` | finds places, dates and vehicles in a typed plan |
| `web/studio/trip/past-trips.js` | trips out of a Timeline file of Google Maps |
| `web/studio/photos/photo-pick.js`, `clip-pick.js` | the best photos of many, the best part of a video |
| `web/studio/photos/focus.js` | a crop around what stands out |
| `web/studio/photos/mood.js`, `palette.js` | a style, or colours, from the photos |
| `web/engine/real-earth.js`, `web/engine/grade.js` | the shading of the theme Real Earth, whose pictures `tools/relief.py` makes, and the colour filters |
| `web/engine/tone.js` | even light for photos |
| `web/studio/beats.js` | tempo and first beat of a song |
| `web/studio/trip/titles.js`, `web/studio/photos/captions.js` | titles and captions |

## Tests

`npm test` runs everything and needs the map data and Chrome, and the sample project of the owner for the picture comparison; without that sample, the comparison is skipped. `npm run test:quick` needs only `npm install`. `tests/parity.test.js` also needs `node tools/build-www.mjs build/www`.

Speed matters most on phones. Before adding something that is drawn in every frame, measure the preview on one.
