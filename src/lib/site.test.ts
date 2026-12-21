import { describe, expect, it } from 'vitest';
import { hideRequestUrl } from './site';

describe('hideRequestUrl', () => {
  it("fills in the link to the player's page", () => {
    const url = new URL(hideRequestUrl('15592', '900000225', 'https://example.org/app/'));
    expect(url.origin + url.pathname).toBe('https://github.com/fbbrbn/BordtennisTeamHub/issues/new');
    expect(url.searchParams.get('template')).toBe('hide-player.yml');
    expect(url.searchParams.get('link')).toBe('https://example.org/app/#/player/15592/900000225');
  });
});
