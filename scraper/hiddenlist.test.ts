import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { openList, parseHiddenList, playerLinks, readHiddenList, sealList, writeHiddenList } from './hiddenlist.ts';

// Made-up ids, no player's.
const KEY = 'a long random key';

describe('playerLinks', () => {
  it('reads the players a request links to, here or on the portal', () => {
    const request = [
      '### Link til din spillerside · Link to your player page',
      '',
      'https://fbbrbn.github.io/BordtennisTeamHub/#/player/15592/900000225?tab=history',
      'og min søns: https://www.bordtennisportalen.dk/DBTU/Spiller/VisSpiller/#900000226,59,1234,42026',
    ].join('\n');
    expect(playerLinks(request)).toEqual(['900000225', '900000226']);
  });

  it('ignores bare numbers and links to anything else', () => {
    expect(playerLinks('Hold 3, pulje 4, spiller nr. 900000225')).toEqual([]);
    expect(playerLinks('#/vs/15592/900000225/15592/900000226 #/team/15592/123 #/player/15592/1234567890123')).toEqual([]);
  });
});

describe('parseHiddenList', () => {
  it('reads ids, links to player pages and notes', () => {
    const text = [
      '900000225  # asked on 21 Dec',
      '  900012345,900022345 ',
      'https://fbbrbn.github.io/BordtennisTeamHub/#/player/15592/900032345?tab=history',
      'https://www.bordtennisportalen.dk/DBTU/Spiller/VisSpiller/#900042345,59,1234,42026',
      'Hanne Skjult',
      '# 999999 is a note',
      '900000225',
    ].join('\r\n');
    expect(parseHiddenList(text)).toEqual(['900000225', '900012345', '900022345', '900032345', '900042345']);
    expect(parseHiddenList('')).toEqual([]);
  });
});

describe('the encrypted list', () => {
  it('opens with the key it was sealed with, and only with it', () => {
    const sealed = sealList(['900000225', '900000226'], KEY);
    expect(JSON.stringify(sealed)).not.toMatch(/9000002/);
    expect(openList(sealed, KEY)).toEqual(['900000225', '900000226']);
    expect(() => openList(sealed, 'another key')).toThrow('cannot be read with this HIDDEN_KEY');
    // Sealed twice, it looks different each time.
    expect(sealList(['900000225'], KEY).data).not.toBe(sealList(['900000225'], KEY).data);
  });

  it('refuses a changed file', () => {
    const sealed = sealList(['900000225'], KEY);
    const data = Buffer.from(sealed.data, 'base64');
    data[0] ^= 1;
    expect(() => openList({ ...sealed, data: data.toString('base64') }, KEY)).toThrow();
  });

  describe('in its file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hiddenlist-'));
    const file = join(dir, 'hidden-players.json');
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    it('is empty before the first player is hidden', () => {
      expect(readHiddenList('', file)).toEqual([]);
    });

    it('keeps the ids sorted and once each, and needs the key', () => {
      writeHiddenList(['900000226', '900000225', '900000226'], KEY, file);
      expect(readFileSync(file, 'utf8')).not.toMatch(/9000002/);
      expect(readHiddenList(KEY, file)).toEqual(['900000225', '900000226']);
      expect(() => readHiddenList('', file)).toThrow('HIDDEN_KEY is not set');
    });
  });
});
