// My plants tab: her own plants, the plant library, plant pages and the planting calendar.
// Each page lives in js/views/plants/; this file picks the page from the address.

import { renderHome } from './plants/home.js';
import { renderLibrary, resetLibrary } from './plants/library.js';
import { renderDetail } from './plants/detail.js';
import { renderMine } from './plants/mine.js';
import { renderCalendar } from './plants/calendar.js';
import { mount } from '../ui.js';
import { notFound } from './plants/shared.js';

export function render(root, ctx) {
  const cleanup = pick(root, ctx);
  return () => {
    // If she swipes back with a sheet open, close it: Escape is how every sheet listens for that.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    if (cleanup) cleanup();
  };
}

function pick(root, ctx) {
  const [name, id] = ctx.route.params;
  if (!name) {
    resetLibrary();
    return renderHome(root, ctx);
  }
  if (name === 'library') return id ? renderDetail(root, ctx) : renderLibrary(root, ctx);
  if (name === 'mine' && id) return renderMine(root, ctx);
  if (name === 'seed-starting') return renderCalendar(root, ctx);
  mount(root, notFound('#/plants', 'My plants'));
  return null;
}
