// Video drawing: createEngine(canvas) loads the globe once, setProject() rebuilds for a project, renderAt(t)
// draws one frame. The parts are in web/engine/; they share one object, `film`, that holds the project being
// drawn and the state of the drawing.
import { createCamera } from '/web/engine/camera.js';
import { photoCards } from '/web/engine/cards.js';
import { countryShapes } from '/web/engine/countries.js';
import { drawingTools } from '/web/engine/draw.js';
import { endingScreen } from '/web/engine/ending.js';
import { frameDrawing } from '/web/engine/frame.js';
import { fail } from '/web/engine/files.js';
import { loadWorld } from '/web/engine/geo.js';
import { mapTexts } from '/web/engine/hud.js';
import { clamp, KEEP } from '/web/engine/math.js';
import { pointedAt } from '/web/engine/pointed.js';
import { PAGE, STAGES } from '/web/engine/stage.js';
import { mediaLoader } from '/web/engine/media.js';
import { placeMarkers } from '/web/engine/pins.js';
import { drawPoster } from '/web/engine/poster.js';
import { projectReader } from '/web/engine/project.js';
import { createScene } from '/web/engine/scene.js';
import { passportStamps } from '/web/engine/stamps.js';
import { swatchPictures } from '/web/engine/swatches.js';
import { THEMES } from '/web/engine/themes.js';
import { vehicleDrawings } from '/web/engine/vehicles.js';
import { VIDEO_TEXT } from '/web/lang/video.js';
import { CLIP_SIZES, formatId } from '/web/shared.js';

/** What is drawn; everything about the project is filled in by engine/project.js. */
function emptyFilm(canvas, quality) {
  // Export uses large video frames at 30 per second, the preview uses small ones.
  const detail = quality === 1 ? 'x' : 't';
  return {
    // The project
    trip: null,
    lang: 'vi',
    words: VIDEO_TEXT.vi, // Texts of the video in its language.
    number: null, // Formats numbers in that language.
    font: '"Be Vietnam Pro"',
    show: null, // Which parts of the video are switched on.
    theme: THEMES.night,
    colors: null,
    frameKind: 'polaroid',
    enterKind: 'pop',
    light: 'day', // Or day and night: web/engine/daylight.js.
    filter: '', // Of the colors: web/engine/grade.js.
    hours: [], // Local time at the start and end of each leg, for that.
    pin: 'dot', // Marker of a place on the map.
    outroOptions: {},
    // The trip
    stops: [],
    legs: [],
    empty: true, // Only a start, no leg yet.
    home: '', // Country and place of the start.
    base: '',
    abroad: [],
    places: 0,
    totalKm: 0,
    countries: [], // Shapes of the visited countries.
    islands: [],
    stamps: new Map(), // Pictures of the passport stamps, by leg.
    missing: [], // Photos and videos that could not be loaded.
    // Times in seconds
    introEnd: 1.5,
    tripEnd: 0,
    outroStart: 1e9,
    outroPace: 1, // 1 for an ending of 5 s.
    duration: 3,
    // The ending screen
    thumbs: [],
    bgImage: null,
    // The drawing
    ctx: canvas.getContext('2d', KEEP),
    stage: STAGES.tall, // Format of the video: web/engine/stage.js.
    renderScale: quality,
    distance: 1, // From the camera to the ground.
    detail,
    clipSide: CLIP_SIZES[detail].side,
    clipFps: CLIP_SIZES[detail].fps,
    flags: {},
    photoCache: new Map(),
    onFrame: null, // Called when a video frame arrives.
    still: false, // The picture on `out` is that of the ending, which moves no more.
    lost: false, // The graphics chip has dropped its pictures.
    onLost: null, // Called when that happens.
    // For tests: skips one layer, and tells the heading a vehicle was drawn with.
    hidden: '',
    drawn: null,
  };
}

/**
 * Builds the renderer on canvas `out`; the returned object draws one project frame by frame. `rough` = the first picture
 * does not wait for the sharp maps and the fine borders: for a preview on a phone or on the website. `format` = that
 * of the first project, which spares a change of size.
 */
export async function createEngine(out, { quality = 1, rough = false, format = 'tall' } = {}) {
  let tellLost = null;
  const film = emptyFilm(out, quality);
  film.stage = STAGES[format];
  film.onLost = () => {
    film.lost = true;
    tellLost?.();
  };
  const scene = createScene(film, quality, rough),
    [parts, world, worldFlat] = await Promise.all([
      scene,
      rough ? null : loadWorld('10m'),
      loadWorld('50m'),
    ]).catch(e => {
      scene.then(
        s => s.closeScene(),
        () => {},
      ); // Browsers allow only a few globes.
      throw e;
    });
  Object.assign(film, { world: world || worldFlat, worldFlat });
  // Each part takes what it needs from the ones before it.
  for (const part of [
    countryShapes,
    mediaLoader,
    createCamera,
    drawingTools,
    placeMarkers,
    passportStamps,
    vehicleDrawings,
    photoCards,
    mapTexts,
    endingScreen,
    frameDrawing,
    projectReader,
  ])
    Object.assign(parts, part(film, parts));
  const { gl, draw, playing, keepWindow, superSample, sizeLayer } = parts;

  /** Draws the frame at time `t`. */
  function renderAt(t) {
    if (!film.trip) return;
    // Never a black picture in a video.
    if (film.lost && quality === 1) throw fail('e.encode', { error: 'the graphics chip was reset' });
    t = clamp(t, 0, film.duration);
    draw(t);
    keepWindow(t, playing(t));
  }
  /** Changes the size of the picture: 1 is the size of the video. */
  function setQuality(q) {
    const { width, height } = film.stage,
      fine = superSample() * q;
    film.renderScale = q;
    film.still = false;
    out.width = Math.round(width * q);
    out.height = Math.round(height * q);
    gl.setSize(width * fine, height * fine, false);
    sizeLayer(out.width, out.height);
    parts.lightSize(PAGE * fine);
    parts.frameMap();
  }
  setQuality(quality);
  let bordersCame = null;
  if (rough)
    parts.later(async () => {
      film.world = await loadWorld('10m');
      bordersCame?.();
    });
  const context = gl.getContext(),
    names = context.getExtension('WEBGL_debug_renderer_info');
  return {
    setProject(project, lang) {
      const stage = STAGES[formatId(project)];
      if (stage !== film.stage) {
        film.stage = stage;
        setQuality(film.renderScale);
      }
      return parts.setProject(project, lang);
    },
    renderAt,
    setQuality,
    prepare: parts.prepare,
    poster: kind => drawPoster(film, kind, parts.findCountry),
    swatches: swatchPictures(film, parts),
    onFrame: f => {
      film.onFrame = f;
    },
    /** `f` is called when the pictures of the globe are gone: only a new engine can draw them again. */
    onLost: f => {
      tellLost = f;
      if (film.lost) f(); // Before anybody listened.
    },
    /** Ends this engine and frees its memory. The canvas keeps its last picture. */
    dispose() {
      film.trip = film.onFrame = tellLost = bordersCame = null;
      parts.closeMedia();
      parts.closeScene();
      // The canvas stays in the page, and through its shadows it would hold the photos and the borders.
      for (const k of ['shadowBlur', 'shadowOffsetY']) delete film.ctx[k];
      Object.assign(film, {
        stops: [],
        legs: [],
        countries: [],
        thumbs: [],
        bgImage: null,
        world: null,
        worldFlat: null,
      });
      film.stamps.clear();
    },
    pointed: pointedAt(film),
    /** `f` is called when finer borders are there: they show once the project is set again. */
    onBorders: f => {
      bordersCame = f;
    },
    gpu: [names && context.getParameter(names.UNMASKED_RENDERER_WEBGL), gl.capabilities.maxTextureSize],
    // For tests
    vehicleAt: parts.vehicleAt,
    hide: v => {
      film.hidden = v || '';
      film.still = false;
    },
  };
}
