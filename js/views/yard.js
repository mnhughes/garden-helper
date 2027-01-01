// The Yard tab: a map where she marks her own beds, and a page for each bed.

import { renderMapPage } from './yard/map-page.js';
import { renderBedPage } from './yard/bed-page.js';

export function render(root, ctx) {
  const [section, id] = ctx.route.params;
  return section === 'bed' && id ? renderBedPage(root, ctx, id) : renderMapPage(root, ctx);
}
