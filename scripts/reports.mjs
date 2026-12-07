#!/usr/bin/env node
/**
 * The translator's reports, opened: every report readers sent from /interpres (public/js/lib/report.js), oldest first,
 * with what they typed, the English they got and their note. The sealed reports are read from Departed's Realtime
 * Database (reports/canere, readable by anyone, legible only with the key) and opened with .secrets/canere-reports.jwk.
 *
 *   node scripts/reports.mjs            (every report)
 *   node scripts/reports.mjs --since 2026-12-06
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = path.join(ROOT, '.secrets', 'canere-reports.jwk');
const STORE = 'https://departed-rooms-6e8e1e-default-rtdb.firebaseio.com/reports/canere.json';
const since = process.argv.includes('--since') ? Date.parse(process.argv[process.argv.indexOf('--since') + 1]) : 0;

if (!fs.existsSync(KEY)) { console.error(`No key at ${KEY}: the reports cannot be opened here.`); process.exit(1); }
const { subtle } = globalThis.crypto;
const privateKey = await subtle.importKey('jwk', JSON.parse(fs.readFileSync(KEY, 'utf8')), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
const bytes = (s) => Uint8Array.from(Buffer.from(s, 'base64'));
const all = (await (await fetch(STORE, { headers: { 'User-Agent': 'canere-reports/1.0' } })).json()) ?? {};
const rows = Object.entries(all).filter(([, r]) => (r.t ?? 0) >= since).sort((a, b) => a[1].t - b[1].t);
for (const [id, r] of rows) {
  try {
    const theirs = await subtle.importKey('raw', bytes(r.k), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const key = await subtle.deriveKey({ name: 'ECDH', public: theirs }, privateKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const report = JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv: bytes(r.i) }, key, bytes(r.c))));
    console.log(`${new Date(r.t).toISOString().slice(0, 16).replace('T', ' ')}  ${report.site ?? ''}`);
    console.log(`  latin:   ${report.text}`);
    console.log(`  english: ${report.translation}`);
    if (report.note) console.log(`  note:    ${report.note}`);
  } catch {
    console.log(`${id}: could not be opened`);
  }
}
console.log(`${rows.length} report${rows.length === 1 ? '' : 's'}`);
