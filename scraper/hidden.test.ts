import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { headToHeadOf, headToHeadShards } from '../src/data/headtohead.ts';
import { isHiddenPlayer } from '../src/data/hidden.ts';
import type { Game, PoolData } from '../src/data/model.ts';
import type { LastSeason } from '../src/data/prematch.ts';
import { careerShards } from './careers.ts';
import { writeHiddenList } from './hiddenlist.ts';
import {
  concealIds,
  concealPool,
  concealRatings,
  concealSeasonForm,
  hiddenPlayers,
  hiddenFromEnv,
  logName,
  pseudonym,
  revealLastSeason,
  revealPool,
  revealRatings,
  withoutHiddenCareers,
  withoutHiddenHeadToHead,
  withoutHiddenPlayers,
  writesShard,
} from './hidden.ts';
import { playersOf } from './pool.ts';
import type { SeasonRatings } from './ratinglist.ts';
import type { SeasonFormFile } from './seasonform.ts';

// A made-up pool, with ids no player has: 900000225 ("Hanne Skjult") asked not to be shown.
const single = (label: string, home: string, away: string, homeWins: boolean): Game => ({
  label, kind: 'single', home: [home], away: [away], sets: homeWins ? [3, 1] : [1, 3], winner: homeWins ? 'home' : 'away', walkover: false,
});
const pool = (): PoolData => ({
  version: 1,
  pool: { id: '15592', seasonId: '42026', season: '2026/2027', regionId: '4004', ageGroupId: '4006', league: 'Serie 4', name: 'Pulje 4', updatedAt: '' },
  teams: [{ id: 'H', name: 'Alpha 3', club: 'Alpha' }, { id: 'A', name: 'Beta 1', club: 'Beta' }],
  standings: [],
  matches: [
    {
      id: 'm1', date: '2026-10-01T19:00', homeTeamId: 'H', awayTeamId: 'A', venue: '', score: [2, 1], points: [2, 0], walkover: false,
      games: [
        single('A1/B1', '900000225', '900000001', true),
        single('A2/B1', '900000002', '900000001', false),
        { label: 'Dbl.1', kind: 'double', home: ['900000225', '900000002'], away: ['900000001', '900000003'], sets: [3, 0], winner: 'home', walkover: false },
      ],
    },
  ],
  players: [
    { id: '900000001', name: 'Bent Andersen', teamId: 'A', rating: 1200, forecast: { rating: 1190, games: [
      { poolId: '15592', matchId: 'm1', date: '2026-10-01', opponentId: '900000225', opponentName: 'Hanne Skjult', own: 1200, opp: 1010, won: false, points: -10 },
    ] } },
    { id: '900000002', name: 'Carl Berg', teamId: 'H', rating: 1100 },
    { id: '900000225', name: 'Hanne Skjult', teamId: 'H', rating: 1010, form: { games: 1, above: 0.6 }, forecast: { rating: 1020, games: [] } },
    { id: '900000003', name: 'Dorte Dahl', teamId: 'A', rating: null },
  ],
});

const hidden = hiddenPlayers(['900000225'], 'a long random key');
const alias = pseudonym('900000225', 'a long random key');

describe('the list of hidden players', () => {
  it('gives each a pseudonym that needs the key', () => {
    expect(alias).toMatch(/^hidden-[0-9a-f]{12}$/);
    expect(isHiddenPlayer(alias)).toBe(true);
    expect(alias).not.toContain('900000225');
    expect(pseudonym('900000225', 'a long random key')).toBe(alias);
    expect(pseudonym('900000225', 'another key')).not.toBe(alias);
    expect(hidden.size).toBe(1);
    expect(hidden.conceal('900000225')).toBe(alias);
    expect(hidden.reveal(alias)).toBe('900000225');
    expect(hidden.conceal('900000001')).toBe('900000001');
    expect(hidden.has('900000225') && hidden.has(alias) && hidden.has('hidden-000000000000')).toBe(true);
    expect(hidden.has('900000001')).toBe(false);
  });

  it('never logs a hidden name', () => {
    expect(logName(hidden, '900000225', 'Hanne Skjult')).toBe('a hidden player');
    expect(logName(hidden, '900000001', 'Bent Andersen')).toBe('Bent Andersen');
  });
});

describe('hiddenFromEnv', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hidden-'));
  const file = join(dir, 'hidden-players.json');
  const none = join(dir, 'none.json');
  writeHiddenList(['900000225'], 'a long random key', file);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('reads the list with the key', () => {
    const read = hiddenFromEnv({ HIDDEN_KEY: 'a long random key' }, file);
    expect(read.size).toBe(1);
    expect(read.conceal('900000225')).toBe(alias);
  });

  it('hides nobody before the first request, key or not', () => {
    expect(hiddenFromEnv({}, none).size).toBe(0);
    expect(hiddenFromEnv({ HIDDEN_KEY: 'a long random key' }, none).size).toBe(0);
  });

  it('stops a run on GitHub without the key, or with the wrong one, so nothing is published', () => {
    expect(() => hiddenFromEnv({ GITHUB_ACTIONS: 'true' }, file)).toThrow(/HIDDEN_KEY is not set/);
    expect(() => hiddenFromEnv({ GITHUB_ACTIONS: 'true', HIDDEN_KEY: 'another key' }, file)).toThrow(/cannot be read/);
  });

  it('hides nobody in a local run without the key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(hiddenFromEnv({}, file).size).toBe(0);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe('concealPool', () => {
  it('leaves no trace of the id or the name, and keeps the games', () => {
    const out = concealPool(hidden, pool());
    const text = JSON.stringify(out);
    expect(text).not.toContain('900000225');
    expect(text).not.toContain('Hanne');
    expect(out.matches[0].games!.map((g) => [g.home, g.away])).toEqual([
      [[alias], ['900000001']],
      [['900000002'], ['900000001']],
      [[alias, '900000002'], ['900000001', '900000003']],
    ]);
    // Without a name, the hidden player sorts first; their rating and form stay for the chances, not their forecast.
    expect(out.players[0]).toEqual({ id: alias, name: '', teamId: 'H', rating: 1010, form: { games: 1, above: 0.6 } });
    expect(out.players.find((p) => p.id === '900000001')!.forecast!.games[0]).toMatchObject({ opponentId: alias, opponentName: '', opp: 1010, points: -10 });
    expect(out.players.find((p) => p.id === '900000002')).toEqual({ id: '900000002', name: 'Carl Berg', teamId: 'H', rating: 1100 });
  });

  it('reads back with the real ids, and conceals the same way again', () => {
    const out = concealPool(hidden, pool());
    const back = revealPool(hidden, out);
    expect(back.matches[0].games![0].home).toEqual(['900000225']);
    expect(back.players.find((p) => p.id === '900000225')!.name).toBe('');
    expect(back.players.find((p) => p.id === '900000001')!.forecast!.games[0].opponentId).toBe('900000225');
    expect(JSON.stringify(concealPool(hidden, back))).toBe(JSON.stringify(out));
    // A pseudonym of no one on the list (a player shown again) stays as it is.
    expect(revealPool(hiddenPlayers([], ''), out)).toBe(out);
  });

  it('changes nothing without hidden players', () => {
    const data = pool();
    const none = hiddenPlayers([], '');
    expect(concealPool(none, data)).toBe(data);
    expect(revealPool(none, data)).toBe(data);
  });
});

describe('the other files', () => {
  it('conceals and reveals the season rating lists', () => {
    const ratings: SeasonRatings = { version: 1, listId: '59', available: [], versions: ['2026-09-11', '2026-09-25'], players: { '900000225': [1000, 1010], '900000001': [1210, 1200] } };
    const out = concealRatings(hidden, ratings);
    expect(out.players).toEqual({ '900000001': [1210, 1200], [alias]: [1000, 1010] });
    expect(revealRatings(hidden, out).players).toEqual(ratings.players);
    // Shown and hidden again: both sets of ratings are kept.
    expect(revealRatings(hidden, { ...out, players: { ...out.players, '900000225': [null, 1012] } }).players['900000225']).toEqual([1000, 1012]);
    expect(concealIds(hidden, new Map([['900000225', 1017], ['900000001', 1190]]))).toEqual(new Map([[alias, 1017], ['900000001', 1190]]));
  });

  it("conceals a season's form, and reveals it for next season", () => {
    const file: SeasonFormFile = { version: 2, seasonId: '42025', players: { '900000225': [12, 1.5, 0], '900000001': [10, -1, 1] }, teams: { '4006|alpha 3': [[['900000225', '900000002'], 3]] } };
    const out = concealSeasonForm(hidden, file);
    expect(JSON.stringify(out)).not.toContain('900000225');
    expect(out.teams!['4006|alpha 3'][0][0]).toEqual([alias, '900000002']);
    const last: LastSeason = {
      players: new Map(Object.entries(out.players).map(([id, [games, above, youth]]) => [id, { games, above, youth: youth === 1 }])),
      teams: new Map([['4006|alpha 3', [{ ids: [alias, '900000002'], weight: 3 }]]]),
    };
    const back = revealLastSeason(hidden, last);
    expect(back.players.get('900000225')).toEqual({ games: 12, above: 1.5, youth: false });
    expect(back.teams.get('4006|alpha 3')![0].ids).toEqual(['900000225', '900000002']);
  });

  it('leaves hidden players out of season lines, head-to-head records and the player search', () => {
    const data = pool();
    const careers = careerShards([data]);
    expect(Object.keys(careers.get('225')!.players)).toEqual(['900000225']);
    expect(withoutHiddenCareers(hidden, careers.get('225')!).players).toEqual({});
    expect(writesShard('225', {})).toBe(true);
    expect(Object.keys(withoutHiddenCareers(hidden, careers.get('001')!).players)).toEqual(['900000001']);

    const h2h = headToHeadShards(headToHeadOf([data]), '2026/2027');
    const bent = withoutHiddenHeadToHead(hidden, h2h.get('001')!);
    // Bent met Hanne and Carl: only Carl is left.
    expect(Object.keys(bent.players['900000001'])).toEqual(['900000002']);
    expect(withoutHiddenHeadToHead(hidden, h2h.get('225')!).players).toEqual({});

    // A shard of pseudonyms only (from concealed past pools) is not written at all.
    const concealed = careerShards([concealPool(hidden, data)]);
    const key = alias.slice(-3);
    expect(withoutHiddenCareers(hidden, concealed.get(key)!).players).toEqual({});
    expect(writesShard(key, {})).toBe(/^\d+$/.test(key));
    expect(writesShard('abc', {})).toBe(false);

    const index = withoutHiddenPlayers(hidden, playersOf([data]));
    expect(index.players.map((p) => p.id)).toEqual(['900000001', '900000002', '900000003']);
  });
});
