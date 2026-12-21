import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyChange, REQUEST_QUESTION, requestedChange } from './hide.ts';

// Made-up ids, no player's. The body is what the issue form makes.
const body = `### ${REQUEST_QUESTION} · Link to your player page\n\nhttps://fbbrbn.github.io/BordtennisTeamHub/#/player/15592/900000225`;

describe('requestedChange', () => {
  it('hides the player of a request the owner deleted', () => {
    expect(requestedChange('issues', { issue: { body, state_reason: null } })).toEqual({ add: ['900000225'] });
    expect(requestedChange('issues', { issue: { body, state_reason: 'completed' } })).toEqual({ add: ['900000225'] });
  });

  it('leaves alone a request turned down, and any other issue', () => {
    expect(requestedChange('issues', { issue: { body, state_reason: 'not_planned' } })).toHaveProperty('skip');
    expect(requestedChange('issues', { issue: { body, state_reason: 'duplicate' } })).toHaveProperty('skip');
    expect(requestedChange('issues', { issue: { body: 'The chart is wrong on #/player/15592/900000225' } })).toHaveProperty('skip');
    expect(requestedChange('issues', { issue: { body: null } })).toHaveProperty('skip');
  });

  it('fails a request without a link, rather than guess from its numbers', () => {
    const change = requestedChange('issues', { issue: { body: `### ${REQUEST_QUESTION}\n\nSpiller 900000225, hold 3` } });
    expect(change).toHaveProperty('error');
  });

  it('shows players again from a run by hand', () => {
    expect(requestedChange('workflow_dispatch', { inputs: { show: '900000225' } })).toEqual({ remove: ['900000225'] });
    expect(requestedChange('workflow_dispatch', { inputs: { show: 'Hanne' } })).toHaveProperty('error');
  });
});

describe('applyChange', () => {
  it('adds once each, in order, and removes', () => {
    expect(applyChange(['900000226'], { add: ['900000225', '900000226'] })).toEqual(['900000225', '900000226']);
    expect(applyChange(['900000225', '900000226'], { remove: ['900000225', '900000227'] })).toEqual(['900000226']);
  });
});

describe('the request form and the workflow', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

  it('ask the same question', () => {
    expect(read('../.github/ISSUE_TEMPLATE/hide-player.yml')).toContain(`label: ${REQUEST_QUESTION}`);
  });

  it('keep the request out of the public logs', () => {
    // The script reads the request from the event file; an expression would print it in the log.
    expect(read('../.github/workflows/hide.yml')).not.toMatch(/github\.event\.issue/);
  });
});
