/** Authorization uses only the subscription path token, never the full URL. */
export function richAuthKey(subscriptionUrl: string): string {
  try {
    const url = new URL(subscriptionUrl);
    const token = /^\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname)?.[1];
    return url.protocol === 'https:' && url.hostname === 'sub.richvpn.fun' && token
      ? `RICH-${token}`
      : '';
  } catch {
    return '';
  }
}
