// Guides: a grouped list of how-to articles, and one page per article.
import { h, mount } from '../ui.js';
import { GUIDES, GUIDE_GROUPS } from '../data/guides.js';

export function render(root, { route }) {
  const id = route.params[0];
  if (!id) return renderIndex(root);
  const guide = GUIDES.find((g) => g.id === id);
  if (guide) renderGuide(root, guide);
  else renderMissing(root);
}

function renderIndex(root) {
  mount(root,
    h('h1', { class: 'page-title' }, 'Guides'),
    h('p', { class: 'page-lede' }, 'Short how-to articles for gardening in west-central Indiana.'),
    GUIDE_GROUPS.map((group) => h('section', { class: 'section' },
      h('h2', null, group),
      h('ul', { class: 'guides-list' },
        GUIDES.filter((g) => g.group === group).map((g) => h('li', null,
          h('a', { class: 'card card--link', href: `#/guides/${g.id}` },
            h('h3', null, g.title),
            h('p', { class: 'guides-list__summary' }, g.summary),
            h('p', { class: 'guides-list__time' }, `${g.minutes} minute read`),
          ))),
      ),
    )),
  );
}

function renderGuide(root, guide) {
  mount(root,
    backLink(),
    h('article', { class: 'guides-article' },
      h('header', null,
        h('h1', { class: 'page-title' }, guide.title),
        h('p', { class: 'guides-article__summary' }, guide.summary),
      ),
      guide.sections.map((s) => h('section', { class: 'section' },
        h('h2', null, s.heading),
        (s.body || []).map((text) => h('p', null, text)),
        s.steps && h('ol', { class: 'guides-steps' }, s.steps.map((text) => h('li', null, text))),
        s.tips && h('aside', { class: 'guides-tips' },
          h('h3', null, 'Good to know'),
          h('ul', null, s.tips.map((text) => h('li', null, text))),
        ),
      )),
    ),
    h('div', { class: 'guides-end' }, backLink()),
  );
}

function renderMissing(root) {
  mount(root, h('div', { class: 'empty' },
    h('img', { src: 'icons/plants/_sprout.svg', alt: '' }),
    h('h1', { class: 'page-title' }, 'We could not find that guide'),
    h('p', null, 'The link may be old. All the guides are in one list.'),
    h('a', { class: 'btn btn--primary', href: '#/guides' }, 'See all guides'),
  ));
}

function backLink() {
  return h('a', { class: 'guides-back', href: '#/guides' },
    h('span', { 'aria-hidden': 'true' }, '←'), 'Back to guides');
}
