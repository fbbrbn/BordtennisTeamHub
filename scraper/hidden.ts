/**
 * Players who asked not to be shown on the site (see src/data/hidden.ts and the privacy page).
 *
 * - Their portal ids are in the repository secret HIDDEN_PLAYERS, never in the repository itself, so
 *   nothing published says who asked. One player a line: the id, or a link to the player's page here or
 *   on the portal; anything after " #" is a note.
 * - Every file the importers publish has them under a pseudonym and without a name (`conceal…`). The
 *   pseudonym is a keyed hash of the id (the secret HIDDEN_KEY), so it cannot be worked back from the ids
 *   on the portal.
 * - The importers read their own files back with the real ids (`reveal…`), so the records, form and
 *   rating forecasts of everyone who played against them stay as they were.
 * - Their season lines, head-to-head records and place in the player search are left out, and so are the
 *   others' head-to-head records against them (`without…`).
 */
import { createHmac } from 'node:crypto';
import { HIDDEN_PREFIX, isHiddenPlayer } from '../src/data/hidden.ts';
import type { CareerShard, HeadToHeadShard, PlayerIndex, PoolData } from '../src/data/model.ts';
import type { LastSeason } from '../src/data/prematch.ts';
import { byName } from './pool.ts';
import type { SeasonRatings } from './ratinglist.ts';
import type { SeasonFormFile } from './seasonform.ts';

export interface HiddenPlayers {
  /** How many players are hidden. */
  readonly size: number;
  /** A hidden player's id, or any pseudonym. */
  has(id: string): boolean;
  /** A hidden player's pseudonym; any other id as it is. */
  conceal(id: string): string;
  /** The id behind one of these pseudonyms; any other id as it is. */
  reveal(id: string): string;
}

type Ids = (id: string) => string;

/** The player ids in the secret's text. Other words (a name, say) are ignored, and never logged. */
export function parseHiddenList(text: string): string[] {
  const ids = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    for (const word of line.replace(/(^|\s)#.*$/, '').split(/\s+/)) {
      if (/[/#]/.test(word)) {
        // A player's page here (#/player/<pool>/<id>) or on the portal (VisSpiller/#<id>).
        const id = /#\/player\/\d+\/(\d{1,12})(?!\d)/.exec(word)?.[1] ?? /VisSpiller\/#(\d{1,12})(?!\d)/i.exec(word)?.[1];
        if (id) ids.add(id);
      } else {
        for (const part of word.split(/[,;]+/)) if (/^\d{1,12}$/.test(part)) ids.add(part);
      }
    }
  }
  return [...ids].sort();
}

/** `hidden-` and 12 hex digits of a keyed hash of the id. */
export function pseudonym(id: string, key: string): string {
  return HIDDEN_PREFIX + createHmac('sha256', key).update(id).digest('hex').slice(0, 12);
}

export function hiddenPlayers(list: string, key: string): HiddenPlayers {
  const ids = parseHiddenList(list);
  // Without a key the names are hidden all the same, but the pseudonyms of a short list could be worked back.
  const secret = key.trim() || ids.join(',');
  const alias = new Map(ids.map((id) => [id, pseudonym(id, secret)]));
  const real = new Map([...alias].map(([id, name]) => [name, id]));
  return {
    size: ids.length,
    has: (id) => alias.has(id) || isHiddenPlayer(id),
    conceal: (id) => alias.get(id) ?? id,
    reveal: (id) => real.get(id) ?? id,
  };
}

/** The hidden players of the repository secrets HIDDEN_PLAYERS and HIDDEN_KEY; none when they are not set. */
export function hiddenFromEnv(env: NodeJS.ProcessEnv = process.env): HiddenPlayers {
  const hidden = hiddenPlayers(env.HIDDEN_PLAYERS ?? '', env.HIDDEN_KEY ?? '');
  if (hidden.size > 0) {
    console.log(`Hidden players: ${hidden.size}.`);
    if (!env.HIDDEN_KEY?.trim()) console.log('::warning::HIDDEN_KEY is not set, so the pseudonyms of hidden players could be worked out from their ids.');
  }
  return hidden;
}

/** For the logs, which are public. */
export function logName(hidden: HiddenPlayers, id: string, name: string | undefined): string {
  return hidden.has(id) ? 'a hidden player' : (name ?? id);
}

/** A pool for publishing: hidden players under their pseudonyms, with no name and no rating forecast. */
export function concealPool(hidden: HiddenPlayers, data: PoolData): PoolData {
  return hidden.size === 0 ? data : mapPool(data, hidden.conceal);
}

/** A published pool as the importers use it: with the real ids (and still no names). */
export function revealPool(hidden: HiddenPlayers, data: PoolData): PoolData {
  return hidden.size === 0 ? data : mapPool(data, hidden.reveal);
}

function mapPool(data: PoolData, ids: Ids): PoolData {
  const out = structuredClone(data);
  for (const match of out.matches) {
    for (const game of match.games ?? []) {
      game.home = game.home.map(ids);
      game.away = game.away.map(ids);
    }
  }
  let anyHidden = false;
  for (const player of out.players) {
    player.id = ids(player.id);
    for (const game of player.forecast?.games ?? []) {
      game.opponentId = ids(game.opponentId);
      if (isHiddenPlayer(game.opponentId)) game.opponentName = '';
    }
    if (isHiddenPlayer(player.id)) {
      anyHidden = true;
      player.name = '';
      delete player.forecast;
    }
  }
  // Players are sorted by name (pool.ts): without theirs, hidden players come first, the same in every run.
  if (anyHidden) out.players.sort(byName);
  return out;
}

export function concealRatings(hidden: HiddenPlayers, ratings: SeasonRatings): SeasonRatings {
  return hidden.size === 0 ? ratings : mapRatings(ratings, hidden.conceal);
}

export function revealRatings(hidden: HiddenPlayers, ratings: SeasonRatings): SeasonRatings {
  return hidden.size === 0 ? ratings : mapRatings(ratings, hidden.reveal);
}

function mapRatings(ratings: SeasonRatings, ids: Ids): SeasonRatings {
  const players: SeasonRatings['players'] = {};
  for (const [id, values] of Object.entries(ratings.players)) {
    const key = ids(id);
    // Someone hidden, shown and hidden again has both: keep every rating.
    const known = players[key];
    players[key] = known ? known.map((v, i) => v ?? values[i] ?? null) : values;
  }
  return { ...ratings, players };
}

/** Ratings read from the portal (id to rating), for a file that keeps pseudonyms (history.ts). */
export function concealIds<T>(hidden: HiddenPlayers, values: Map<string, T>): Map<string, T> {
  return hidden.size === 0 ? values : new Map([...values].map(([id, value]) => [hidden.conceal(id), value]));
}

export function concealSeasonForm(hidden: HiddenPlayers, file: SeasonFormFile): SeasonFormFile {
  if (hidden.size === 0) return file;
  const players: SeasonFormFile['players'] = {};
  for (const [id, tally] of Object.entries(file.players)) players[hidden.conceal(id)] ??= tally;
  const teams = file.teams
    ? Object.fromEntries(
        Object.entries(file.teams).map(([key, lineups]) => [key, lineups.map(([ids, weight]): [string[], number] => [ids.map(hidden.conceal), weight])]),
      )
    : undefined;
  return { ...file, players, ...(teams ? { teams } : {}) };
}

export function revealLastSeason(hidden: HiddenPlayers, last: LastSeason): LastSeason {
  if (hidden.size === 0) return last;
  const players: LastSeason['players'] = new Map();
  for (const [id, tally] of last.players) if (!players.has(hidden.reveal(id))) players.set(hidden.reveal(id), tally);
  return {
    players,
    teams: new Map([...last.teams].map(([key, lineups]) => [key, lineups.map((l) => ({ ...l, ids: l.ids.map(hidden.reveal) }))])),
  };
}

/** Season lines (careers.ts) without hidden players. */
export function withoutHiddenCareers(hidden: HiddenPlayers, shard: CareerShard): CareerShard {
  return { ...shard, players: Object.fromEntries(Object.entries(shard.players).filter(([id]) => !hidden.has(id))) };
}

/** Head-to-head records without hidden players, and without anyone's records against them. */
export function withoutHiddenHeadToHead(hidden: HiddenPlayers, shard: HeadToHeadShard): HeadToHeadShard {
  const players: HeadToHeadShard['players'] = {};
  for (const [id, opponents] of Object.entries(shard.players)) {
    if (hidden.has(id)) continue;
    const kept = Object.entries(opponents).filter(([opponent]) => !hidden.has(opponent));
    if (kept.length > 0) players[id] = Object.fromEntries(kept);
  }
  return { ...shard, players };
}

/** The player search without hidden players. */
export function withoutHiddenPlayers(hidden: HiddenPlayers, index: PlayerIndex): PlayerIndex {
  return { ...index, players: index.players.filter((p) => !hidden.has(p.id)) };
}

/**
 * Whether a shard of player files (by the id's last three digits) is written: a shard that had only
 * pseudonyms in it is not, but a player's shard always is, even emptied, so no older file keeps them.
 */
export function writesShard(key: string, players: Record<string, unknown>): boolean {
  return /^\d+$/.test(key) || Object.keys(players).length > 0;
}
