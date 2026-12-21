/** The project's repository on GitHub (GitHub forwards the address after a rename). */
export const REPOSITORY_URL = 'https://github.com/fbbrbn/BordtennisTeamHub';

/** The form a player sends to be hidden (.github/ISSUE_TEMPLATE/hide-player.yml, src/data/hidden.ts). */
const HIDE_REQUEST_URL = `${REPOSITORY_URL}/issues/new?template=hide-player.yml`;

/** The form with the link to a player's page filled in (the form's field `link`), so they only send it. */
export function hideRequestUrl(poolId: string, playerId: string, site = `${location.origin}${location.pathname}`): string {
  return `${HIDE_REQUEST_URL}&link=${encodeURIComponent(`${site}#/player/${poolId}/${playerId}`)}`;
}
