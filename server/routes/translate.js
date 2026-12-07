import { Router } from 'express';
import { translateLatin } from '../translate-la.js';
import { analyseQuietly } from '../latin.js';
import { parseLatin } from '../udpipe.js';
import { verbForms, pluralOf, adjectiveForms, uncountable, transitiveOnly, intransitiveMostly, transitiveMostly, intransitiveSense, personNoun, goesInto, adjectiveDomain, nounKind, placePreposition, adjectivePreposition, takesRecipient, predicativeOnly, goalPreposition } from '../english-forms.js';

export const router = Router();

/**
 * Latin to English (server/translate-la.js): the parser's reading of each sentence, Whitaker's Words' meaning of each
 * word, and Wiktionary's English forms. A text is capped at 400 characters: every new word is a lookup, and the services
 * are shared by a whole class.
 */
const MAX_CHARS = 400;
const MESSAGES = {
  missing: 'Nothing to translate.',
  notLatin: 'Type Latin to translate: letters, with or without macrons.',
  tooLong: `Up to ${MAX_CHARS} characters at a time.`,
  failed: 'The translator could not be reached. Try again in a moment.',
};

const SERVICES = { analyses: analyseQuietly, parse: parseLatin, verbForms, pluralOf, adjectiveForms, uncountable, transitiveOnly, intransitiveMostly, transitiveMostly, intransitiveSense, personNoun, goesInto, adjectiveDomain, nounKind, placePreposition, adjectivePreposition, takesRecipient, predicativeOnly, goalPreposition };

const cache = new Map();
// which translator made an answer: the Apps Script build stamps a fingerprint of the translator's code here, so a new
// deployment never serves what an older engine said (its cache outlives a deployment by hours)
const ENGINE = 'dev';
const keyOf = (text) => `${ENGINE}\n${text}`;

router.get('/', async (req, res) => {
  const text = String(req.query.text ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return res.status(400).json({ error: MESSAGES.missing });
  if (text.length > MAX_CHARS) return res.status(400).json({ error: MESSAGES.tooLong });
  if (!/\p{L}/u.test(text)) return res.status(400).json({ error: MESSAGES.notLatin });
  if (cache.has(keyOf(text))) return res.json(cache.get(keyOf(text)));
  try {
    const result = await translateLatin(text, SERVICES);
    cache.set(keyOf(text), result);
    return res.json(result);
  } catch (error) {
    console.warn('translate failed:', error?.message ?? error);
    return res.status(502).json({ error: MESSAGES.failed });
  }
});
