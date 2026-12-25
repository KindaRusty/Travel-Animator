// Small moving pictures of what the app does, for the guide and the news. They are drawn, not filmed: a few lines each,
// in the colours of the interface and in its language. The movement is in web/home/demos.css; without it every picture
// stands still and complete.
import app from './app.js';
import film from './film.js';
import look from './look.js';
import start from './start.js';
import trip from './trip.js';

const DEMOS = { ...app, ...start, ...trip, ...look, ...film };
export const demo = name => DEMOS[name]();
export const DEMO_NAMES = Object.keys(DEMOS);
