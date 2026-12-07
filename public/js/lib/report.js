import { el, icon, ICONS } from './dom.js';
import { t } from './i18n.js';

/**
 * Reports: a reader flags a translation that looks wrong. Read with `node scripts/reports.mjs`, which holds the key that
 * opens them (.secrets/, never committed); each report is a translation to fix.
 *
 * What a report holds is what the reader typed, so it is sealed here, in the browser, before it leaves: an ECDH key made
 * for this one report and the key's public half below agree an AES-GCM key, and only the sealed text is stored (in
 * Departed's Realtime Database, block "reports/canere", whose rules accept a new report and never a change), as Profe's
 * reports are.
 *
 * Written without a double slash, which Apps Script cuts served script text at.
 */
const STORE = 'https:' + '/' + '/departed-rooms-6e8e1e-default-rtdb.firebaseio.com/reports/canere.json';
const OWNER = { kty: 'EC', crv: 'P-256', x: 'EYe-t_ykkIvihdIQrX5wBhBgd0S30e5cBeCO5siwmjA', y: 'b8SDRgBh83oA2phdjh4-VT_jWtnUkFsO-LcmXnOfBfk' };

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

async function seal(report) {
  const { subtle } = crypto;
  const owner = await subtle.importKey('jwk', OWNER, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const mine = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const key = await subtle.deriveKey({ name: 'ECDH', public: owner }, mine.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(report)));
  return { k: b64(await subtle.exportKey('raw', mine.publicKey)), i: b64(iv), c: b64(sealed) };
}

/** Send a report. Resolves when it is stored; throws when it could not be. */
export async function sendReport(report) {
  const body = { ...(await seal({ ...report, at: new Date().toISOString(), site: window.location.hostname })), t: { '.sv': 'timestamp' } };
  if (body.c.length > 16000) throw new Error('too long');
  const response = await fetch(STORE, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'text/plain' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error(String(response.status));
}

/**
 * The popup a report is checked in before it goes: what will be sent, as rows, an optional note, and send or cancel.
 * `rows` is [label, text, lang?][]. Resolves true once sent, false when cancelled. It opens with the popup itself
 * focused, never a button in it, and the note box is not focused either: writing a note is optional.
 */
export function confirmReport({ title, rows, report }) {
  return new Promise((resolve) => {
    const close = el('button', { class: 'report__close', type: 'button', 'aria-label': t('report.cancel') }, icon(ICONS.close, { size: 24 }));
    const noteBox = el('textarea', { class: 'report__note', rows: 3, maxLength: 500, placeholder: t('report.notePlaceholder'), 'aria-label': t('report.note') });
    const status = el('p', { class: 'report__status', 'aria-live': 'polite' });
    const send = el('button', { class: 'btn btn--primary', type: 'button' }, t('report.send'));
    const cancel = el('button', { class: 'btn', type: 'button' }, t('report.cancel'));
    const popup = el('dialog', { class: 'report', tabindex: '-1', 'aria-labelledby': 'report-title' },
      close,
      el('h2', { class: 'report__title', id: 'report-title' }, title),
      el('dl', { class: 'report__rows' },
        ...rows.filter(([, text]) => text).map(([label, text, lang]) => el('div', { class: 'report__row' },
          el('dt', {}, label),
          el('dd', lang ? { lang } : {}, text)))),
      el('label', { class: 'report__notelabel' }, el('span', {}, t('report.note')), noteBox),
      status,
      el('div', { class: 'report__actions' }, send, cancel));

    let done = false;
    const finish = (sent) => {
      if (done) return;
      done = true;
      popup.close();
      popup.remove();
      resolve(sent);
    };
    close.addEventListener('click', () => finish(false));
    cancel.addEventListener('click', () => finish(false));
    popup.addEventListener('cancel', (event) => { event.preventDefault(); finish(false); });
    popup.addEventListener('click', (event) => { if (event.target === popup) finish(false); });
    send.addEventListener('click', async () => {
      send.disabled = true;
      cancel.disabled = true;
      status.textContent = '';
      try {
        await sendReport({ ...report, note: noteBox.value.trim() });
        finish(true);
      } catch {
        status.textContent = t('report.failed');
        send.disabled = false;
        cancel.disabled = false;
      }
    });
    document.body.append(popup);
    popup.showModal();
    popup.focus({ preventScroll: true });
  });
}
