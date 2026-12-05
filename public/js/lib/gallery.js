import { el } from './dom.js';
import { PHOTOS, PLAN } from '../data/photos.js';

/**
 * The pictures (DESIGN.md, Pictures), placed by PLAN in data/photos.js:
 *
 *   - behind(): the photograph the home page's lookup stands on;
 *   - inline(page): pictures set into a page's own content (between the conjugation tables);
 *   - sections(page): the page's themed section at its foot, in its own layout, tinted with its pictures' mean colour.
 *
 * No captions: the alt text says what each picture is; the Credits page names who took it.
 *
 * Where the files come from: the site's own files on GitHub Pages and the local server; jsDelivr's copy of the public
 * repository everywhere else (the Apps Script page and the Firebase copy serve no files of their own). Written without
 * a double slash, which Apps Script cuts served script text at, and without the asset folder's literal path, which the
 * Apps Script build refuses to leave in the page.
 */
const CDN = 'https:' + '/' + '/cdn.jsdelivr.net/gh/interpres-latin/interpres-latin.github.io@main/public/' + 'assets/photos/';
const OWN = '/' + 'assets/photos/';
const OWN_FILES = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/;

const find = (name) => PHOTOS.find((photo) => photo.name === name) || null;

export function photoUrl(name, small = false) {
  return (OWN_FILES.test(window.location.hostname) ? OWN : CDN) + `${name}${small ? '-600' : ''}.webp`;
}

/** A photograph as an <img>, both sizes offered, loaded when near. */
export function picture(name, { className = '', sizes = '(max-width: 760px) 100vw, 50vw', eager = false } = {}) {
  const photo = find(name);
  if (!photo) return null;
  return el('img', {
    class: className,
    src: photoUrl(name, true),
    srcset: `${photoUrl(name, true)} 600w, ${photoUrl(name)} 1200w`,
    sizes,
    alt: photo.caption,
    width: photo.width,
    height: photo.height,
    // where the subject sits, from the photograph's own data, so any crop keeps it
    style: photo.focus ? { objectPosition: photo.focus } : null,
    // every picture starts loading at once, in the background (no waiting until it is scrolled to)
    loading: 'eager',
    fetchpriority: eager ? 'high' : 'low',
    decoding: 'async',
  });
}

/** Colour a node with the mean of its pictures' colours, as --tint. */
export function tint(node, names) {
  const colors = names.map((name) => find(name)?.color).filter(Boolean);
  if (!colors.length) return node;
  const mean = [0, 1, 2].map((i) => Math.round(colors.reduce((sum, c) => sum + c[i], 0) / colors.length));
  node.style.setProperty('--tint', `rgb(${mean.join(' ')})`);
  node.classList.add('tinted');
  return node;
}

/** The photograph behind the home page's lookup. */
export function behind(className) {
  return picture(PLAN.behind, { className, sizes: '(max-width: 760px) 100vw, 66vw', eager: true });
}

/** The long pictures that separate the parts of a page (the grammar sheets, the books of stages), in order. */
export function strips(page) {
  return (PLAN.strips[page] || []).map((name) => picture(name, { className: 'strip', sizes: '(max-width: 760px) 100vw, 1200px' }));
}

/** Pictures set into a page's own content. */
export function inline(page, className) {
  return (PLAN.inline[page] || []).map((name) => picture(name, { className }));
}

/** The page's themed sections, each in its own layout. */
export function sections(page) {
  return (PLAN.pages[page] || []).map((section) => tint(el('section', { class: `pics pics--${section.layout}`, 'aria-label': section.title },
    el('div', { class: 'shell' },
      el('h2', { class: 'pics__title', lang: 'la' }, section.title),
      el('div', { class: 'pics__grid' },
        ...section.photos.map((name, i) => el('div', { class: `pics__item pics__item--${i + 1}` },
          picture(name, { sizes: section.layout === 'columns' ? '(max-width: 760px) 50vw, 25vw' : '(max-width: 760px) 100vw, 50vw' })))))),
  section.photos));
}

/**
 * Once the page has settled, the other pages' pictures load in the background too, small size first, so moving
 * between pages finds them ready. Once a visit; skipped on a connection that asks to save data.
 */
let warmed = false;
export function warmAll() {
  if (warmed) return;
  warmed = true;
  try { if (navigator.connection && navigator.connection.saveData) return; } catch { /* no hint: go ahead */ }
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
  idle(() => { for (const photo of PHOTOS) { const img = new Image(); img.decoding = 'async'; img.src = photoUrl(photo.name, true); } });
}

/** Every photograph with its credit, for the Credits page. */
export const credits = () => PHOTOS;
