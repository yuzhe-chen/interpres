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
        el('li', {}, 'The translator picks among Whitaker’s English words with the word frequencies of ', link('https://github.com/hermitdave/FrequencyWords', 'FrequencyWords'), ' by Hermit Dave (MIT), counted from OpenSubtitles.'),
        el('li', {}, 'The translator reads each sentence with ', link('https://lindat.mff.cuni.cz/services/udpipe/', 'UDPipe 2'), ' by Milan Straka (LINDAT/CLARIAH-CZ, Charles University) and its Perseus, ITTB and UDante Latin models (CC BY-NC-SA), and takes its English verb and noun forms, its Latin set phrases and proverbs, the order of each Latin word’s senses and its Latin names from ', link('https://en.wiktionary.org/', 'Wiktionary'), ' through ', link('https://kaikki.org/', 'kaikki.org'), ' (CC BY-SA).'),
        el('li', {}, 'The translator’s English usage (articles and prepositions) is counted in the ', link('https://universaldependencies.org/', 'Universal Dependencies'), ' English treebanks EWT and PUD (CC BY-SA 4.0) and GUM (CC BY 4.0).'),
        el('li', {}, 'Which Latin verbs take no object is counted in the training sets of the ', link('https://universaldependencies.org/', 'Universal Dependencies'), ' Latin treebanks PROIEL, Perseus and ITTB (CC BY-NC-SA).'),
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
