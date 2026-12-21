/**
 * Adds players to the list of hidden players (hiddenlist.ts), or takes them off it.
 *
 * - The Hide workflow (.github/workflows/hide.yml) runs it when the owner deletes an issue. A request made
 *   with the form .github/ISSUE_TEMPLATE/hide-player.yml hides the players its links point to; a request
 *   closed as not planned before it was deleted, or any other issue, changes nothing.
 * - Run by hand from the workflow's page, its `show` input takes players off the list again.
 * - Locally: `HIDDEN_KEY=… node scraper/hide.ts <link or id>…`, or `--show <link or id>…`.
 *
 * The workflow's logs are public, so it prints only how many players are hidden.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { parseHiddenList, playerLinks, readHiddenList, writeHiddenList } from './hiddenlist.ts';

/** The form's question, so in the text of every request. */
export const REQUEST_QUESTION = 'Link til din spillerside';

export type Change = { add: string[] } | { remove: string[] } | { skip: string } | { error: string };

/** The parts of a GitHub event that matter here. */
export interface HideEvent {
  issue?: { body?: string | null; state_reason?: string | null };
  inputs?: { show?: string };
}

/** What a GitHub event asks for: an issue deleted (`issues`) or a run by hand (`workflow_dispatch`). */
export function requestedChange(eventName: string, event: HideEvent): Change {
  if (eventName === 'workflow_dispatch') {
    const ids = parseHiddenList(event.inputs?.show ?? '');
    return ids.length > 0 ? { remove: ids } : { error: 'No player to show again: give the link to their page, or their id.' };
  }
  const body = event.issue?.body ?? '';
  if (eventName !== 'issues' || !body.includes(REQUEST_QUESTION)) return { skip: 'Not a request to be hidden: nothing to do.' };
  const reason = event.issue?.state_reason;
  if (reason === 'not_planned' || reason === 'duplicate') return { skip: 'The request was turned down: nothing to do.' };
  // Only links: a bare number in a request could be anything.
  const ids = playerLinks(body);
  return ids.length > 0 ? { add: ids } : { error: 'The request had no link to a player page, so nobody was hidden.' };
}

/** The list after a change. */
export function applyChange(list: string[], change: { add: string[] } | { remove: string[] }): string[] {
  if ('add' in change) return [...new Set([...list, ...change.add])].sort();
  return list.filter((id) => !change.remove.includes(id));
}

function fromCommandLine(args: string[]): Change {
  const show = args[0] === '--show';
  const ids = parseHiddenList((show ? args.slice(1) : args).join('\n'));
  if (ids.length === 0) return { error: 'Usage: node scraper/hide.ts <link or id>… | --show <link or id>…' };
  return show ? { remove: ids } : { add: ids };
}

function main(): void {
  const args = process.argv.slice(2);
  const { GITHUB_EVENT_NAME: eventName, GITHUB_EVENT_PATH: eventPath, GITHUB_OUTPUT: output } = process.env;
  const change =
    args.length > 0 || !eventName || !eventPath
      ? fromCommandLine(args)
      : requestedChange(eventName, JSON.parse(readFileSync(eventPath, 'utf8')) as HideEvent);
  if ('skip' in change) {
    console.log(change.skip);
    return;
  }
  if ('error' in change) {
    console.log(`::error::${change.error}`);
    process.exit(1);
  }
  const key = process.env.HIDDEN_KEY?.trim() ?? '';
  if (!key) {
    console.log(
      '::error::Add the repository secret HIDDEN_KEY first (Settings, Secrets and variables, Actions, ' +
        'New repository secret: any long random text), then re-run this job.',
    );
    process.exit(1);
  }
  let before: string[];
  try {
    before = readHiddenList(key);
  } catch (error) {
    console.log(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  const after = applyChange(before, change);
  const changed = after.join() !== before.join();
  if (changed) writeHiddenList(after, key);
  console.log(`Hidden players: ${after.length}${changed ? ` (before: ${before.length})` : ', unchanged'}.`);
  if (output) appendFileSync(output, `changed=${changed}\n`);
}

if (process.argv[1]?.endsWith('hide.ts')) main();
