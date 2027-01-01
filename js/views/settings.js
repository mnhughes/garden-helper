// Placeholder screen. Replaced by the real one.
import { h, mount } from '../ui.js';

export function render(root) {
  mount(root, h('h1', { class: 'page-title' }, 'settings'), h('p', { class: 'page-lede' }, 'Coming soon.'));
}
