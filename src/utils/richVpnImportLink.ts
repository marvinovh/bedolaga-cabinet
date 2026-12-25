/** A cabinet subscription URL becomes a short import link for both native apps. */
export function richVpnImportLink(...candidates: Array<string | null | undefined>): string | null {
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if (
        url.protocol !== 'https:' ||
        url.hostname !== 'sub.richvpn.fun' ||
        url.username || url.password || url.port || url.search || url.hash
      ) continue;
      const match = /^\/([A-Za-z0-9_-]{12,256})(?:\/json)?\/?$/.exec(url.pathname);
      if (match) return `richvpn://import/RICH-${match[1]}`;
    } catch { /* Ignore malformed subscription URLs. */ }
  }
  return null;
}
