/**
 * The list of players who asked to be hidden (hidden.ts): their portal ids, in scraper/hidden-players.json,
 * encrypted with the repository secret HIDDEN_KEY, so the repository can keep the list without saying who
 * is on it. The Hide workflow changes it (hide.ts) and the importers read it.
 *
 * Only Node's own modules here: the Hide workflow runs hide.ts without installing anything.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const HIDDEN_LIST_FILE = fileURLToPath(new URL('./hidden-players.json', import.meta.url));

/** The file: the ids as JSON, encrypted with AES-256-GCM; the authentication tag follows the ciphertext. */
export interface HiddenListFile {
  version: 1;
  iv: string;
  data: string;
}

const ID = /^\d{1,12}$/;
const TAG = 16;

/** Player ids from links to player pages, here (#/player/<pool>/<id>) or on the portal (VisSpiller/#<id>). */
export function playerLinks(text: string): string[] {
  const ids = new Set<string>();
  for (const match of text.matchAll(/#\/player\/\d+\/(\d{1,12})(?!\d)|VisSpiller\/#(\d{1,12})(?!\d)/gi)) {
    ids.add(match[1] ?? match[2]);
  }
  return [...ids].sort();
}

/**
 * Player ids typed by the owner: links to player pages and bare ids, any number a line. Anything after
 * " #" is a note, and other words (a name, say) are ignored.
 */
export function parseHiddenList(text: string): string[] {
  const ids = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    for (const word of line.replace(/(^|\s)#.*$/, '').split(/\s+/)) {
      // A link: a portal rating link (VisSpiller/#<id>,59,…) has commas that are not separators.
      if (/[/#]/.test(word)) for (const id of playerLinks(word)) ids.add(id);
      else for (const part of word.split(/[,;]+/)) if (ID.test(part)) ids.add(part);
    }
  }
  return [...ids].sort();
}

function listKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'BordtennisTeamHub', 'hidden players', 32));
}

export function sealList(ids: string[], secret: string): HiddenListFile {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', listKey(secret), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(ids), 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return { version: 1, iv: iv.toString('base64'), data: data.toString('base64') };
}

export function openList(file: HiddenListFile, secret: string): string[] {
  const data = Buffer.from(file.data, 'base64');
  let ids: unknown;
  try {
    const decipher = createDecipheriv('aes-256-gcm', listKey(secret), Buffer.from(file.iv, 'base64'));
    decipher.setAuthTag(data.subarray(data.length - TAG));
    ids = JSON.parse(Buffer.concat([decipher.update(data.subarray(0, data.length - TAG)), decipher.final()]).toString('utf8'));
  } catch {
    throw new Error('The list of hidden players cannot be read with this HIDDEN_KEY.');
  }
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && ID.test(id))) {
    throw new Error('The list of hidden players holds something other than player ids.');
  }
  return ids;
}

export function hiddenListExists(file = HIDDEN_LIST_FILE): boolean {
  return existsSync(file);
}

/** The hidden players' ids: none before the first is hidden. Throws without the key, or with the wrong one. */
export function readHiddenList(secret: string, file = HIDDEN_LIST_FILE): string[] {
  if (!existsSync(file)) return [];
  if (!secret) throw new Error('HIDDEN_KEY is not set, so the list of hidden players cannot be read.');
  return openList(JSON.parse(readFileSync(file, 'utf8')) as HiddenListFile, secret);
}

export function writeHiddenList(ids: string[], secret: string, file = HIDDEN_LIST_FILE): void {
  writeFileSync(file, `${JSON.stringify(sealList([...new Set(ids)].sort(), secret), null, 2)}\n`);
}
