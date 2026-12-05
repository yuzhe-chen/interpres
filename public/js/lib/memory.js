/**
 * What was last typed on each page, kept for the visit: going from the conjugations to the dictionary and back finds
 * the verb still there, the dictionary its word, the declensions their noun. Only what a student typed is kept (a tab
 * or a clicked word is shown, never remembered or written into a box). sessionStorage: as long as the tab, no longer.
 */
const key = (name) => `canere:memory:${name}`;

export function remember(name, value) {
  try { sessionStorage.setItem(key(name), JSON.stringify(value)); } catch { /* blocked: not kept */ }
}

export function recall(name) {
  try { return JSON.parse(sessionStorage.getItem(key(name))); } catch { return null; }
}
