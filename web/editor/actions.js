// What the buttons of the side panel do, by the tab they are on. A button names its action in `data-act`.
import { exportActs } from '/web/editor/actions/export.js';
import { soundActs } from '/web/editor/actions/sound.js';
import { styleActs } from '/web/editor/actions/style.js';
import { textActs } from '/web/editor/actions/text.js';
import { tripActs } from '/web/editor/actions/trip.js';
import { watchActs } from '/web/editor/watch.js';
import { $, guard } from '/web/studio/base.js';

export const acts = { ...tripActs, ...styleActs, ...textActs, ...soundActs, ...exportActs, ...watchActs };
$('#panel').onclick = guard(e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) return acts[b.dataset.act]?.(b.dataset.v);
});
