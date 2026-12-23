/** Sites that allow themselves to be shown inside another page. Most big sites refuse, for good security reasons. */
const EMBEDDABLE = [/(^|\.)wikipedia\.org$/, /(^|\.)wikibooks\.org$/, /(^|\.)wikivoyage\.org$/, /^www\.openstreetmap\.org$/];

export type Destination = { kind: 'home' } | { kind: 'page'; url: string } | { kind: 'external'; url: string };

/** Turn what was typed into a page: an address, or a search when it does not look like one. */
export function destination(typed: string): Destination {
  const text = typed.trim();
  if (!text || text === 'home') return { kind: 'home' };
  let url: URL | undefined;
  if (/^https?:\/\//i.test(text) || (/^[^\s/]+\.[a-z]{2,}(\/|$|\?|:)/i.test(text))) {
    try { url = new URL(/^https?:/i.test(text) ? text.replace(/^http:/i, 'https:') : `https://${text}`); } catch { /* Search for it instead. */ }
  }
  if (!url) return { kind: 'page', url: `https://en.m.wikipedia.org/w/index.php?search=${encodeURIComponent(text)}` };
  const host = url.hostname;
  return { kind: EMBEDDABLE.some(site => site.test(host)) ? 'page' : 'external', url: url.href };
}
