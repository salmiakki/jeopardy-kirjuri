// Google documents of the club, given by a personal link: …/prototype/score-only/#sheet=<id>&doc=<id>. A whole address may stand
// in place of an id. The names are free: «sheet» is the table with the players, the others are kept for what comes later.
export function linksIn(hash) {
  const found = {};
  for (const [, name, id] of hash.matchAll(/[#&]([a-z]+)=(?:https:\/\/(?:docs|drive)\.google\.com\/[^\s&#?]*\/)?([\w-]{20,})/g)) found[name] = id;
  return found;
}
export const linkWith = (page, links) => `${page}#${Object.entries(links).map(([name, id]) => `${name}=${id}`).join('&')}`;
// The same from the settings of one's own computer: whole addresses or ids.
export const linksFrom = (settings) => linksIn(`#${Object.entries(settings).map(([name, value]) => `${name}=${value}`).join('&')}`);
