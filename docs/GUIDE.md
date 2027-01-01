# User guide

## Ways to use it

**In the browser.** Open https://kindarusty.github.io/app/ in Chrome, Edge, or Safari 26 and later. Nothing to install. Projects stay in that browser only: save important ones as project files, and keep the page open and in front while a video is exported.

| Way | How to open it | Where projects are kept |
|---|---|---|
| Windows app, installed | `dist\TravelAnimator-Setup.exe`, then the Start menu | the folder chosen in the installer |
| Windows app, without installing | `dist\TravelAnimator\TravelAnimator.exe` | `projects` in this folder. If the app is copied to another computer: `Documents\Travel Animator` |
| Page on this computer | `open-studio.cmd` or `npm start`, then http://127.0.0.1:5178 | `projects` in this folder |
| Android app | install `dist\TravelAnimator.apk` | in the app's own storage on the phone |

**The Windows app** contains everything it needs; other computers do not need Node. Give others the single file `TravelAnimator-Setup.exe`. Exporting a video needs Chrome or Edge on the computer.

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

The list of languages (in the menu, on phones at the top right, and at the top right of the editor) switches the page between Vietnamese, English, Japanese and Chinese. The first time, the page follows the browser language; after that it remembers your choice. You can switch at any moment, even while playing, uploading or exporting.

The page language is separate from the text in the video. Places can be searched in any of the four languages, whatever the language of the page.

## Look of the app

Under Settings, **App look** changes the background (light, dark, or like the device), corners, edges and the accent color. The video keeps its own look.

## Languages of the video

Open Settings (the button with two sliders) and choose **Video language**: Vietnamese, English, Japanese or Chinese. The video then shows only that language.

Choose a **Second language** to make the same video in two languages:

- The two buttons beside **Play** switch the text of the video and the fields you type in.
- One export makes two videos.
- Where a text is missing in one language, the other one is shown. The **Export** tab says how many texts are missing.

Removing a language keeps the text already typed. The choice is saved with the project and becomes the default of new ones. The list of places has Vietnamese and English names for all, and Japanese and Chinese ones for most larger towns. Where one is missing, the English name is shown; type another in the place dialog.

## The pages

The menu is at the left, on phones at the bottom:

- **Home**: go on with the project you edited last, begin a trip in one of three ways, and see how many countries, places and kilometres your trips add up to. **See a sample trip** makes a finished trip with drawn pictures to try things on; delete it when you like.
- **Projects**: all projects, to open, duplicate, save as a file or delete. From five projects on there is a search box, for names of projects and places, and a choice of order. The star on a picture keeps the project on top. Two more tabs lead to **Exported videos**, those of all projects, and to the **Trash**.
- **My map**: every trip on one map.
- **Guide**: every function with a moving picture and a search box. **Show me** opens the right place and puts a light on the button to press; where something is missing first, such as a photo, it shows where to add it. In the editor, the guide is also under Settings.
- **What's new**: what came with each version. After an update the app shows the news once by itself. **Try it** opens the place where the new thing is.

## Make a video

1. **New project**: name it and choose the starting place. Style, fonts and music can be copied from an older project.
2. **Add a leg**: type the destination, with or without diacritics, or click a town name on the map. For a small place without a name, zoom in and click to drop a pin, or paste coordinates.
3. **Drop photos and videos** onto the leg, at most 6 per place. Photos: JPG, PNG, WebP, HEIC. Videos: MP4, MOV, M4V, at most 500 MB and 10 minutes. For a video, **Trim clip** picks 1 to 8 seconds and turns its sound on or off. **Crop, blur** crops the frame or hides private areas; it works for photos and videos.
4. Press **Play** to preview.
5. Legs not travelled by plane have a **Shape the route** button: drag the line to add a point, drag a point to move it.
6. Open **Export**, choose the format (tall 9:16, post 4:5 or wide 16:9) and the quality, then export. Videos are saved in `projects/<project>/exports`.

On a wide screen, press **7:3**, **6:4** or **5:5**, or drag the middle bar, to share the space between the preview and the panel. Double-click a slider to return it to its default.

## Start from photos

**From photos** on the first page (or on the **Trip** tab of an open project) makes the legs for you:

1. Choose the photos and videos of the trip, all at once.
2. The app reads the place and time stored in each file, puts photos taken near each other into one stop, and picks the best 2, 4 or 6 of each. Blurred, very dark or repeated photos are left out.
3. Check the proposal: change a place, switch a stop off, join it with the one before, change the vehicle. Then create the legs.

Photos sent through chat apps often lost their place. They are sorted by day instead, and you choose the places. Everything happens on your device.

When you add more photos to a stop than fit, the app offers to pick the best ones in the same way.

## Write your plan

**Write your plan** on the first page (or on the **Trip** tab while the start is selected) makes the legs from a note such as:

> 12 March Hanoi to Hue by train, then a bus to Da Nang for 2 nights, fly home

Write it as you like, one line or many, in Vietnamese, English, Japanese or Chinese. The app looks for places, dates, nights and vehicles, and shows the legs below while you type. Check them: every place, vehicle and date can be changed there. It also reads trips that count their days ("Day 1", "Day 3"; it then asks which day is day 1), "tomorrow", "Friday" and "Friday next week". It is not a chat program and does not understand everything: names that look like a place but are not in the list are shown as buttons, press one to find it on the map. The text never leaves your device.

### Past trips from Google Maps

If you keep a Timeline in Google Maps, **Open a Timeline file** in the same window finds the trips you have already made. First export the file on your phone:

- Android: the phone's **Settings, Location, Location services, Timeline, Export Timeline data**.
- iPhone: in Google Maps, **your picture, Your Timeline, the three dots, Location and privacy settings, Export Timeline data**.

Files of Google Takeout from before 2024 work too, one month each. The names of these menus may change.

The app works out where you lived in each month. Every time you were more than 30 km from there is one trip, with its places, days and vehicles; tick one or several in the list, several become one video in the order of their days, and correct the legs as above. A place near home where you go more than once a week is not a trip. Stays of less than three hours count as changes of trains, and waiting at an airport is left out; a day out of an hour or more from the town where you stayed is kept. Places without a visit in the file are found from the recorded points. A drive faster than any road allows is taken for a train. The file is read on your device and not kept.

## What the app proposes

- **Titles**, on the **Text** tab: up to five, made from the countries, places, days and kilometres of the trip. One press fills the title in every language of the video.
- **Style from my photos**, on the **Style** tab: looks at the light and colours of the photos and picks a theme, frame, entrance, marker, stamp and tune that go together. Press again for the next idea, or undo. Your own song stays.

## Faces, length, colors, cover, poster

- **Suggest a crop** (under **Crop, blur**) frames the part of a photo that stands out. It is a suggestion: drag the frame to adjust it.
- **Find faces** (under **Crop, blur**) covers the faces the system finds. It can miss some or cover something else: check the photo and drag over what was missed.
- **Fit to** 15, 30 or 60 seconds, on the **Export** tab, changes how long the video stays at each place. **Automatic** goes back.
- **Colours from my photos**, on the **Style** tab, takes the colors of the route and countries from your photos.
- **Save cover picture**, on the **Export** tab, saves the frame you see as a JPEG of the size of the video.
- **Poster of the whole trip**, on the **Export** tab, draws the map, the route, the places in order and the numbers as one picture in the colours of the theme: A4 at 300 dots per inch, or 2160 × 3840 for a screen.
- **Copy as text**, on the **Export** tab, puts the plan on the clipboard, one line per leg, to paste into a chat. **Write your plan** can read it again.
- The phone button beside **Play** marks the areas that apps for short videos cover with their own buttons and texts. They are for tall videos. The areas are approximate, differ between apps, and are never part of the video.

- **Suggest the best part** (under **Trim clip**) looks through a video and moves the chosen length to where it is sharp, well lit and steady.

## My map

**My map** in the menu joins all projects on this device into one map: the countries, places and trips, and the kilometres of all of them. Choose a theme and a year, leave out trips you do not want, and save the picture for A4 or for a screen. The year of a trip is that of its first date. **Share** opens the share menu of the device, where it has one; nothing is sent before you pick someone there.

## Recorded routes and captions

- **Shape the route, Use a GPX or KML file** draws the way a watch, phone or map service recorded, for a leg on the ground or by ship. The file is read on your device and reduced to at most 20 points. It must pass both places of the leg; the direction does not matter.
- **Text, Write the missing captions** writes "Morning in Suzhou" under the first photo of each part of the day and the time under the others, in every language of the video. It needs the time in the photo. Captions you wrote are never changed.

## Timeline

- Press and drag left or right anywhere, even on the blocks, to scrub. A click without dragging selects a leg; a click on the ruler or an empty spot jumps there. Dragging to the edge scrolls the timeline.
- To reorder legs, hover over a block (or select it) and drag the handle in its top corner. The leg panel also has "Move earlier" and "Move later".
- On a touch screen, dragging the ruler or the needle scrubs, dragging elsewhere scrolls.
- Keyboard: the arrow keys move by 0.1 s, with Shift by 1 s; Home and End go to the start and the end, Page Up and Page Down to the leg before and after. The space bar plays and stops, N adds a leg, 1 to 5 open the tabs. Press **?** to see all of them.

Drag the photos in the panel to change their order.

## Themes, photo frames, entrances, markers, stamps

The **Style** tab starts with rows of cards. Sections with an arrow fold away and show the present choice; the app remembers which are open.

- **Theme**: Pink Night, Real Earth, Postcard, Paper Map, Bright Sea. A theme changes the shading of the globe, the colours, the photo frame and the entrance. Colours, frame, entrance, ending background and sounds you chose yourself are kept. "Reset colours" returns to those of the current theme.
- **Real Earth** shades the map like the view from space: mountains with a sunny and a shady side, water that mirrors the sun, clouds and air. Exporting it takes about a third longer on a phone.
- **Colour filter** changes the colours of the map in any theme, as in films and games: Cinema, Cold frontier, Golden hour, Vivid, Black and white. Photos, texts and lines keep theirs.
- **Light**, for the themes Pink Night and Real Earth: always bright, **Day and night**, or **Night with town lights**. With day and night the sun follows the trip: a night passes on the way when the date changes, and the hour of arrival comes from the photos when they have one.
- **Photo frame**: Polaroid, Thin border, Rounded, Stamp, Film strip, Taped print, Torn paper, Full screen. With Full screen, each photo fills the picture in turn; one that would lose more than half of itself, such as a tall photo in a wide video, is shown whole on a blurred copy of itself. Places with many photos or videos last longer and the counters are hidden meanwhile. On the ending screen, photos still appear in small frames. One photo or video can have a frame of its own: select it on the **Trip** tab and choose under **Frame of this photo**. Full screen ones then cover the cards of the same place for a moment. A button under the shared frames removes all own frames again.
- **Photo entrance**: Pop, Drop, Flip, Fade. Press the chosen one again to replay it.
- **Destination marker**: what stands on a place of the map: a dot, a pin, the flag of the country or a heart.
- **Even out the light of photos**: dark photos get lighter and dull ones get more contrast, with one careful curve per photo. Night views stay dark, videos and the files themselves are not changed.
- **My styles** keeps the present colours, frame, font, marker and stamp on this device under a name, for other projects.
- **Passport stamp**: on arrival, a stamp with the country, the place and the date of the leg comes down in the top corner. Three shapes and three inks. Its sound can be switched off on the **Music** tab. New projects have no stamps.

## Ending screen

On the **Style** tab, while the ending screen is switched on, there is an **Ending screen** section: its own title and closing words, a length of 3 to 10 seconds, a switch for each part (map, total distance, counters, photos, closing words), the background (default, one colour, two colours, a trip photo) and up to 6 photos in the order you choose. If the background photo is removed, the default background returns.

## Sound

- **Music** tab: four generated tunes (built-in, Calm, Lo-fi, Sunny), free to use in your videos, or your own file.
- **Photos appear on the beat**, below your own song (or Lo-fi): the app finds the tempo and moves arrivals and photos to the nearest beat. The video may become a little shorter or longer. It needs a song with a steady rhythm.
- **Music** tab: choose the sound for photos and arrivals, and switch the vehicle and ending sounds on or off. Press a sound to hear it. Three sliders set the volume of the music, of the effects and ambience, and of the sound in videos. Move them while the preview plays: it goes on, and you hear the change at once.
- **Trip** tab, "Sound at this place": add an ambient sound for that place (waves, rain, birdsong, wind, night crickets, busy street, campfire) or a file of your own, with its own volume.
- The effects are generated by this software and taken from nobody, so they can be used in personal and commercial videos.

## Saving and getting work back

- The page saves after every edit. `Ctrl+Z` undoes, `Ctrl+Y` redoes.
- Click "Saved on this device" in the top bar to open one of the 10 latest copies. Copies are at least 3 minutes apart.
- Deleted projects wait in the **Trash** (page **Projects**), with their photos and exported videos, until you press **Delete for good**. **Restore** brings one back. On Windows they are in `projects/.trash`.
- **Back up all**, on the page **Projects**, puts every project with its photos, clips and sounds into one `.trips.zip`; above 4 GB it makes several. Exported videos, kept styles and settings are not in it. **Open a project file** adds all of them again, beside the projects there are.

Photos, projects and videos stay on this computer. The page can be opened only from this computer.

Projects made before the names in the code became English (December 2026) still open: they are converted when they are read (`web/upgrade.js`).

## Project files

**Save as file**, on a project card, puts the project with its photos, clips and sounds into one `.trip.zip`. **Open a project file** adds it as a new project, on this device or another one: this is how a project moves between the phone and the computer. On Android the file is in Download/Travel Animator.

## Current limits

- Vehicles: plane, train, car, bus, motorbike, ship and walking. You bend the routes yourself; they do not follow real roads.
- Close-up maps are sharp in Asia from Singapore and Myanmar to Japan, in Europe up to southern Scandinavia, and near both coasts of the United States. Other places work, but close views are blurry.
- Photos are on the beat of the built-in, Calm and Sunny music by themselves. For Lo-fi and your own song switch **Photos appear on the beat** on; a song whose tempo changes will drift off it.

## Fonts, music and licences

The 8 built-in fonts can be used for personal and commercial work. For fonts and music you add, you need the right to use them. Sources are listed at the bottom of the first page, under "Data sources and licences".
