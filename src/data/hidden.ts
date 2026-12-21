/**
 * Players who asked not to be shown on the site (the privacy page tells them how). The importers publish
 * them under a pseudonym that starts with `hidden-`, with no name (scraper/hidden.ts). Their games stay in
 * the team matches, so every score still adds up, but the site shows them only as "Hidden player": no
 * link, no page, no place in a list of players, and none of their own numbers.
 */
export const HIDDEN_PREFIX = 'hidden-';

export function isHiddenPlayer(id: string): boolean {
  return id.startsWith(HIDDEN_PREFIX);
}
