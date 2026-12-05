import { el } from '../lib/dom.js';
import { credits } from '../lib/gallery.js';

/**
 * Credits (/creditos): who took each photograph and under what licence, and where the words come from. The pages
 * themselves name no sources; they are all here.
 */
export function renderCredits(main) {
  document.title = 'Credits | Canere';
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  main.append(el('div', { class: 'page shell credits' },
    el('div', { class: 'page__head' }, el('h1', {}, 'credits')),
    el('section', { class: 'credits__part' },
      el('h2', { class: 'credits__title' }, 'words'),
      el('ul', { class: 'credits__list' },
        el('li', {}, 'Definitions from ', link('https://mk270.github.io/whitakers-words/', 'Whitaker’s Words'), ' by William Whitaker, public domain, looked up through the ', link('https://alpheios.net/', 'Alpheios'), ' morphology service.'),
        el('li', {}, 'Example sentences from ', link('https://tatoeba.org/', 'Tatoeba'), ', CC BY 2.0 FR.'),
        el('li', {}, 'The stage word lists follow the Cambridge Latin Course; every word in them is checked against Whitaker’s Words.'))),
    el('section', { class: 'credits__part' },
      el('h2', { class: 'credits__title' }, 'photographs'),
      el('ul', { class: 'credits__list' },
        ...credits().map((photo) => el('li', {},
          link(photo.source, photo.caption), `, ${photo.author}, `,
          photo.licenceUrl ? link(photo.licenceUrl, photo.licence) : photo.licence, '.')))),
    el('section', { class: 'credits__part' },
      el('h2', { class: 'credits__title' }, 'type'),
      el('ul', { class: 'credits__list' },
        el('li', {}, 'Young Serif by Bastien Sozeau and Figtree by Erik Kennedy, both under the SIL Open Font License.')))));
}
