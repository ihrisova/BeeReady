/** Opens Pinterest's own search results — no scraping or account access. */
export function pinterestUrl(query: string): string {
  return `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`;
}
