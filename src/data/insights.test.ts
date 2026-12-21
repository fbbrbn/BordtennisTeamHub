import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLang } from '../i18n';
import { playerInsights, teamInsights } from './insights';
import type { Game, PoolData } from './model';

const g = (label: string, kind: Game['kind'], home: string[], away: string[], sets: [number, number]): Game => ({
  label, kind, home, away, sets, winner: sets[0] > sets[1] ? 'home' : 'away', walkover: false,
});

// Made-up pool: Alpha beat Beta 3-1 at home; Gamma has not played. Ann (1200) beat Bo (1300) in five sets.
const pool: PoolData = {
  version: 1,
  pool: { id: 'p', seasonId: '42026', season: '2026/2027', regionId: 'r', ageGroupId: 'g', league: 'Test', name: 'Pool', updatedAt: '' },
  teams: [{ id: 'A', name: 'Alpha' }, { id: 'B', name: 'Beta' }, { id: 'C', name: 'Gamma' }],
  standings: [
    { position: 1, teamId: 'A', played: 1, won: 1, drawn: 0, lost: 0, gamesFor: 3, gamesAgainst: 1, points: 2 },
    { position: 2, teamId: 'B', played: 1, won: 0, drawn: 0, lost: 1, gamesFor: 1, gamesAgainst: 3, points: 0 },
    { position: 2, teamId: 'C', played: 0, won: 0, drawn: 0, lost: 0, gamesFor: 0, gamesAgainst: 0, points: 0 },
  ],
  players: [
    { id: 'ann', name: 'Ann', teamId: 'A', rating: 1200 },
    { id: 'al', name: 'Al', teamId: 'A', rating: 1150 },
    { id: 'bo', name: 'Bo', teamId: 'B', rating: 1300 },
    { id: 'bea', name: 'Bea', teamId: 'B', rating: 1100 },
  ],
  matches: [
    {
      id: '1', date: '2026-10-01T19:00', homeTeamId: 'A', awayTeamId: 'B', venue: 'Hall', score: [3, 1], points: [2, 0], walkover: false,
      games: [
        g('1. HD', 'double', ['ann', 'al'], ['bo', 'bea'], [3, 1]),
        g('A1/B1', 'single', ['ann'], ['bo'], [3, 2]),
        g('A2/B2', 'single', ['al'], ['bea'], [1, 3]),
        g('A1/B2', 'single', ['ann'], ['bea'], [3, 0]),
      ],
    },
    { id: '2', date: '2026-11-01T19:00', homeTeamId: 'C', awayTeamId: 'A', venue: 'Hall', score: null, points: null, walkover: false, games: null },
  ],
};

describe('insights', () => {
  beforeEach(() => setLang('en', false));
  afterEach(() => setLang('da', false));

  it('describes a team: table, form, close games, doubles and outlook', () => {
    const insights = teamInsights(pool, 'A', 265);
    const byTopic = Object.fromEntries(insights.map((i) => [i.topic, i.text]));
    expect(byTopic.Table).toBe('Top of the table. 2 points ahead of Beta.');
    expect(byTopic.Form).toMatch(/^Won 3 games in 1 match; the ratings predicted \d/);
    expect(byTopic['Close games']).toBe('Fifth sets in singles: won 1, lost 0.');
    expect(byTopic.Doubles).toBe('Won 1 of 1. Best pair: Al and Ann (1–0).');
    expect(byTopic.Outlook).toMatch(/favourite in the last match\. Projected finish: \d+(st|nd|rd|th) with about \d+ points?\./);
  });

  it('describes a player: form, fifth sets, best win and doubles partner', () => {
    const byTopic = Object.fromEntries(playerInsights(pool, 'ann', 265).map((i) => [i.topic, i.text]));
    // Opponents rated 100 above and 100 below: exactly one win expected.
    expect(byTopic.Form).toBe('Won 2 of 2 singles; the rating predicted 1. That is 1 more than expected.');
    expect(byTopic['Close games']).toBe('Fifth sets: won 1 of 1.');
    expect(byTopic['Best win']).toBe('Bo (1300), 3–2. Rated 100 higher.');
    expect(byTopic.Doubles).toBe('1–0 with Al.');
  });

  it('points out an upset loss', () => {
    const byTopic = Object.fromEntries(playerInsights(pool, 'al', 265).map((i) => [i.topic, i.text]));
    expect(byTopic['Upset loss']).toBe('Bea (1100), 1–3. Rated 50 lower.');
  });
});

describe('insights in Danish', () => {
  it('builds the same insights, with Danish words and numbers', () => {
    const team = Object.fromEntries(teamInsights(pool, 'A', 265).map((i) => [i.id, i]));
    expect(team.table.topic).toBe('Stilling');
    expect(team.table.text).toBe('Fører puljen. 2 point foran Beta.');
    expect(team.form.text).toMatch(/^3 vundne kampe i 1 holdkamp; ratingerne forudsagde \d/);
    expect(team.outlook.text).toMatch(/favorit i den sidste kamp\. Forventet slutplacering: nr\. \d med omkring \d+ point/);
    expect(team.doubles.text).toBe('1 af 1 vundet. Bedste par: Al og Ann (1–0).');
    const player = Object.fromEntries(playerInsights(pool, 'ann', 265).map((i) => [i.id, i.text]));
    expect(player.form).toBe('Vandt 2 af 2 singler; ratingen forudsagde 1. Det er 1 mere end ventet.');
    expect(player.bestWin).toBe('Bo (1300), 3–2. Ratet 100 point højere.');
  });
});

describe('insights with unrated players', () => {
  it('never shows the stand-in rating of an unrated player', () => {
    const withUnrated: PoolData = structuredClone(pool);
    withUnrated.players.push({ id: 'cal', name: 'Cal', teamId: 'A', rating: null });
    withUnrated.matches[0].games![2] = g('A2/B2', 'single', ['cal'], ['bea'], [1, 3]);
    const text = teamInsights(withUnrated, 'A', 265).map((i) => i.text).join(' ');
    expect(text).not.toMatch(/Cal \d/);
  });
});

describe('insights with a hidden player', () => {
  beforeEach(() => setLang('en', false));
  afterEach(() => setLang('da', false));

  // Bo asked not to be shown (src/data/hidden.ts): the data has a pseudonym and no name.
  const hidden = structuredClone(pool);
  const alias = 'hidden-0123456789ab';
  for (const p of hidden.players) if (p.id === 'bo') Object.assign(p, { id: alias, name: 'Hidden player' });
  for (const game of hidden.matches[0].games!) game.away = game.away.map((id) => (id === 'bo' ? alias : id));

  it("never names a hidden opponent's rating", () => {
    const byTopic = Object.fromEntries(playerInsights(hidden, 'ann', 265).map((i) => [i.topic, i.text]));
    // Ann's best win was against Bo: now it is the one against Bea.
    expect(byTopic['Best win']).toBe('Bea (1100), 3–0.');
    expect(Object.values(byTopic).join(' ')).not.toMatch(/1300/);
  });

  it("never names a hidden player's own numbers", () => {
    const text = teamInsights(hidden, 'B', 265).map((i) => i.text).join(' ');
    expect(text).not.toMatch(/Hidden player (has won|\d)/);
  });
});
