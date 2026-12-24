# User guide

## Ways to use it

**In the browser.** Open https://kindarusty.github.io/app/ in Chrome, Edge, or Safari 26 and later. Nothing to install. Projects stay in that browser only: save important ones as project files, and keep the page open and in front while a video is exported.

| Way | How to open it | Where projects are kept |
|---|---|---|
| Windows app, installed | `dist\TravelAnimator-Setup.exe`, then the Start menu | the folder chosen in the installer |
| Windows app, without installing | `dist\TravelAnimator\TravelAnimator.exe` | `projects` in this folder. If the app is copied to another computer: `Documents\Travel Animator` |
| Page on this computer | `open-studio.cmd` or `npm start`, then http://127.0.0.1:5178 | `projects` in this folder |
| Android app | install `dist\TravelAnimator.apk` | in the app's own storage on the phone |

**The Windows app** contains everything it needs; other computers do not need Node or Python. Give others the single file `TravelAnimator-Setup.exe`. Exporting a video needs Chrome or Edge on the computer.

- The installer asks for the app folder and the projects folder and needs no administrator rights. When it lies inside this folder it offers the projects already here.
- To uninstall: Windows Settings > Apps > Travel Animator. Projects and videos stay.
- Each time it opens, the app asks GitHub whether there is a newer version and shows a card with "Update", "Later" and "Skip this version". This can be switched off in Settings. Nothing is downloaded before you press "Update", and only files signed by the owner of this project are accepted. See `docs/RELEASING.md`.

**The Android app** needs Android 10 or later and works without the Internet:

- Copy the APK to the phone and tap it to install. Android asks for permission to install apps from this source.
- Tap the video to enlarge it, tap again to shrink it.
- The page language and the text language of the video are under the Settings button.
- Each time it opens, the app looks for a newer version on GitHub, like the Windows app. Press "Update" to download it. The first time, Android asks you to allow Travel Animator to install updates; then confirm, and open the app again when it is done. Projects are kept. The check can be switched off in Settings.
- Finished videos go to the gallery, under Movies/Travel Animator; **Share** beside a video opens the share menu of the phone. Keep the app open while it exports.
- Uninstalling the app deletes the projects on the phone. Save them as project files first (see "Project files").

## Page language

The menu in the top right corner (on the first page and in the editor) switches the page between Vietnamese, English, Japanese and Chinese. The first time, the page follows the browser language; after that it remembers your choice. You can switch at any moment, even while playing, uploading or exporting.

The page language is separate from the text in the video. When the page is in Japanese or Chinese, type place names in Latin letters to search.

## Look of the app

Under Settings, **App look** changes the background (light, dark, or like the device), corners, edges and the accent color. The video keeps its own look.

## Languages of the video

Open Settings (the button with two sliders) and choose **Video language**: Vietnamese, English, Japanese or Chinese. The video then shows only that language.

Choose a **Second language** to make the same video in two languages:

- The two buttons beside **Play** switch the text of the video and the fields you type in.
- One export makes two videos.
- Where a text is missing in one language, the other one is shown. The **Export** tab says how many texts are missing.

Removing a language keeps the text already typed. The choice is saved with the project and becomes the default of new ones. City names come from a Vietnamese and English list; for Japanese and Chinese, type them in the place dialog.

## Make a video

1. **Create a project**: name it and choose the starting place. Style, fonts and music can be copied from an older project.
2. **Add a leg**: type the destination, with or without diacritics, or click a town name on the map. For a small place without a name, zoom in and click to drop a pin, or paste coordinates.
3. **Drop photos and videos** onto the leg, at most 6 per place. Photos: JPG, PNG, WebP, HEIC. Videos: MP4, MOV, M4V, at most 500 MB and 10 minutes. For a video, **Trim clip** picks 1 to 8 seconds and turns its sound on or off. **Crop, blur** crops the frame or hides private areas; it works for photos and videos.
4. Press **Play** to preview.
5. Legs not travelled by plane have a **Shape the route** button: drag the line to add a point, drag a point to move it.
6. Open **Export**, choose the quality, then export. Videos are saved in `projects/<project>/exports`.

On a wide screen, press **7:3**, **6:4** or **5:5**, or drag the middle bar, to share the space between the preview and the panel. Double-click a slider to return it to its default.

## Start from photos

**From photos** on the first page (or on the **Trip** tab of an open project) makes the legs for you:

1. Choose the photos and videos of the trip, all at once.
2. The app reads the place and time stored in each file, puts photos taken near each other into one stop, and picks the best 2, 4 or 6 of each. Blurred, very dark or repeated photos are left out.
3. Check the proposal: change a place, switch a stop off, join it with the one before, change the vehicle. Then create the legs.

Photos sent through chat apps often lost their place. They are sorted by day instead, and you choose the places. Everything happens on your device.

When you add more photos to a stop than fit, the app offers to pick the best ones in the same way.

## Faces, length, colors, cover

- **Suggest a crop** (under **Crop, blur**) frames the part of a photo that stands out. It is a suggestion: drag the frame to adjust it.
- **Find faces** (under **Crop, blur**) covers the faces the system finds. It can miss some or cover something else: check the photo and drag over what was missed.
- **Fit to** 15, 30 or 60 seconds, on the **Export** tab, changes how long the video stays at each place. **Automatic** goes back.
- **Colours from my photos**, on the **Style** tab, takes the colors of the route and countries from your photos.
- **Save cover picture**, on the **Export** tab, saves the frame you see as a JPEG of 1080 × 1920.

## Recorded routes and captions

- **Shape the route, Use a GPX or KML file** draws the way a watch, phone or map service recorded, for a leg on the ground or by ship. The file is read on your device and reduced to at most 20 points. It must pass both places of the leg; the direction does not matter.
- **Text, Write the missing captions** writes "Morning in Suzhou" under the first photo of each part of the day and the time under the others, in every language of the video. It needs the time in the photo. Captions you wrote are never changed.

## Timeline

- Press and drag left or right anywhere, even on the blocks, to scrub. A click without dragging selects a leg; a click on the ruler or an empty spot jumps there. Dragging to the edge scrolls the timeline.
- To reorder legs, hover over a block (or select it) and drag the handle in its top corner. The leg panel also has "Move earlier" and "Move later".
- On a touch screen, dragging the ruler or the needle scrubs, dragging elsewhere scrolls.
- Keyboard: select the needle, then use the arrow keys (0.1 s), Shift and an arrow (1 s), Home, End. The space bar plays and stops.

Drag the photos in the panel to change their order.

## Themes, photo frames, entrances

The **Style** tab starts with three rows of cards:

- **Theme**: Pink Night, Postcard, Paper Map, Bright Sea. A theme changes the shading of the globe, the colours, the photo frame and the entrance. Colours, frame, entrance, ending background and sounds you chose yourself are kept. "Reset colours" returns to those of the current theme.
- **Photo frame**: Polaroid, Thin border, Rounded, Stamp, Full screen. With Full screen, each photo fills the picture in turn, so places with many photos or videos last longer and the counters are hidden meanwhile. On the ending screen, photos still appear in small frames. One photo or video can have a frame of its own: select it on the **Trip** tab and choose under **Frame of this photo**. Full screen ones then cover the cards of the same place for a moment. A button under the shared frames removes all own frames again.
- **Photo entrance**: Pop, Drop, Flip, Fade. Press the chosen one again to replay it.

## Ending screen

On the **Style** tab, while the ending screen is switched on, there is an **Ending screen** section: its own title and closing words, a length of 3 to 10 seconds, a switch for each part (map, total distance, counters, photos, closing words), the background (default, one colour, two colours, a trip photo) and up to 6 photos in the order you choose. If the background photo is removed, the default background returns.

## Sound

- **Music** tab: four generated tunes (built-in, Calm, Lo-fi, Sunny), free to use in your videos, or your own file.
- **Music** tab: choose the sound for photos and arrivals, and switch the vehicle and ending sounds on or off. Press a sound to hear it. Three sliders set the volume of the music, of the effects and ambience, and of the sound in videos.
- **Trip** tab, "Sound at this place": add an ambient sound for that place (waves, rain, birdsong, wind, night crickets, busy street, campfire) or a file of your own, with its own volume.
- The effects are generated by this software and taken from nobody, so they can be used in personal and commercial videos.

## Saving and getting work back

- The page saves after every edit. `Ctrl+Z` undoes, `Ctrl+Y` redoes.
- Click "Saved on this device" in the top bar to open one of the 10 latest copies. Copies are at least 3 minutes apart.
- Deleted projects are in `projects/.trash`. To restore one, copy its folder back to `projects` and give it its old name (without the number at the end).
- To back up, copy the whole `projects` folder somewhere else.

Photos, projects and videos stay on this computer. The page can be opened only from this computer.

Projects made before the names in the code became English (December 2026) still open: they are converted when they are read (`web/upgrade.js`).

## Project files

**Save as file**, on a project card on the first page, puts the project with its photos, clips and sounds into one `.trip.zip`. **Open a project file** adds it as a new project, on this device or another one: this is how a project moves between the phone and the computer. On Android the file is in Download/Travel Animator.

## Current limits

- Vehicles: plane, train, car, bus, motorbike, ship and walking. You bend the routes yourself; they do not follow real roads. The only format is vertical 9:16.
- Close-up maps are sharp only from Myanmar to Korea. Other places work, but close views are blurry.
- Photos appear on the beat of the built-in, Calm and Sunny music. With Lo-fi or your own music they may be off the beat.

## Fonts, music and licences

The 8 built-in fonts can be used for personal and commercial work. For fonts and music you add, you need the right to use them. Sources are listed at the bottom of the first page, under "Data sources and licences".
