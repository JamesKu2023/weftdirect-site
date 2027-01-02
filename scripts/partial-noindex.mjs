/**
 * GitHub Pages also serves the raw files in partials/, so each HTML fragment
 * starts with a robots noindex line. The build must strip that line: if it
 * reached a published page, it would remove that page from search.
 */
export const PARTIAL_NOINDEX = '<meta name="robots" content="noindex, nofollow">\n';

export function stripPartialNoindex(html) {
  return html.startsWith(PARTIAL_NOINDEX) ? html.slice(PARTIAL_NOINDEX.length) : html;
}
