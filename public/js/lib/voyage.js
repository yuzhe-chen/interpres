import { el } from './dom.js';
import { STOPS } from '../data/photos.js';
import { t } from './i18n.js';

/**
 * The voyage (DESIGN.md, Pictures): every page is a stop of Aeneas's journey, with a photograph of the place.
 *
 *   - harbour(page): the page's photograph, to stand beside its title, with the place's Latin name, its book of the
 *     Aeneid, and the photographer's credit;
 *   - voyage(page): the whole journey at the foot of the page, six stops along one line of sea, the current one marked;
 *   - tint(node, page): the page's band takes the photograph's own mean colour, as --tint.
 *
 * Where the files come from: the site's own files on GitHub Pages and the local server; jsDelivr's copy of the public
 * repository everywhere else (the Apps Script page and the Firebase copy serve no files of their own). Written without
 * a double slash, which Apps Script cuts served script text at, and without the literal asset folder name, which the
 * Apps Script build refuses to leave in the page.
 */
const CDN = 'https:' + '/' + '/cdn.jsdelivr.net/gh/interpres-latin/interpres-latin.github.io@main/public/' + 'assets/photos/';
const OWN = '/' + 'assets/photos/';
const OWN_FILES = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/;

const stopOf = (page) => STOPS.find((stop) => stop.page === page) || STOPS[0];

export function photoUrl(name, small = false) {
  const file = `${name}${small ? '-600' : ''}.webp`;
  return (OWN_FILES.test(window.location.hostname) ? OWN : CDN) + file;
}

function picture(stop, { sizes, eager = false } = {}) {
  return el('img', {
    src: photoUrl(stop.name, true),
    srcset: `${photoUrl(stop.name, true)} 600w, ${photoUrl(stop.name)} 1200w`,
    sizes,
    alt: stop.alt,
    width: stop.width,
    height: stop.height,
    loading: eager ? 'eager' : 'lazy',
    decoding: 'async',
  });
}

/** The page's photograph with its place, its book and its credit. */
export function harbour(page) {
  const stop = stopOf(page);
  return el('figure', { class: 'harbour' },
    picture(stop, { sizes: '(max-width: 860px) 100vw, 40vw', eager: true }),
    el('figcaption', { class: 'harbour__caption' },
      el('span', { class: 'harbour__place', lang: 'la' }, stop.place),
      el('span', { class: 'harbour__book' }, t('voyage.book', { n: stop.book })),
      el('a', { class: 'harbour__credit', href: stop.source, target: '_blank', rel: 'noopener' },
        `${stop.author}, ${stop.licence}`)));
}

/** Colour a node with its page's photograph, as --tint. */
export function tint(node, page) {
  node.style.setProperty('--tint', `rgb(${stopOf(page).color.join(' ')})`);
  return node;
}

/** The whole journey: six stops in Aeneas's order, each a link to its page, the current one marked. */
export function voyage(page) {
  const stops = STOPS.map((stop) => el('li', {},
    el('a', {
      class: `voyage__stop${stop.page === page ? ' is-here' : ''}`,
      href: stop.path,
      'data-link': '',
      'aria-current': stop.page === page ? 'page' : null,
    },
    picture(stop, { sizes: '200px' }),
    el('span', { class: 'voyage__place', lang: 'la' }, stop.place),
    el('span', { class: 'voyage__page' }, t(`voyage.${stop.page}`)),
    el('span', { class: 'voyage__book' }, t('voyage.book', { n: stop.book })))));
  return el('nav', { class: 'voyage', 'aria-label': t('voyage.title') },
    el('div', { class: 'shell' },
      el('h2', { class: 'voyage__title' }, t('voyage.title')),
      el('ol', { class: 'voyage__route' }, ...stops)));
}
