import axios, { AxiosError, type AxiosAdapter } from 'axios';

type NativeReply = { status: number; data: unknown };
type Handler = { postMessage: (message: Record<string, unknown>) => Promise<NativeReply> };
declare global {
  interface Window { __RICH_NATIVE_VERSION__?: number; webkit?: { messageHandlers?: { richCabinet?: Handler } } }
}
export function isNativeCabinet(): boolean {
  return typeof window !== 'undefined' && !!window.webkit?.messageHandlers?.richCabinet;
}
export function hasInlineSettings() { return isNativeCabinet() && (window.__RICH_NATIVE_VERSION__ ?? 0) >= 2; }
export async function nativeAction(action: string, values: Record<string, unknown> = {}) {
  const handler = window.webkit?.messageHandlers?.richCabinet;
  if (!handler) throw new Error('Open this screen in RICH VPN App');
  const result = await handler.postMessage({ action, ...values });
  if (result.status >= 400) throw new Error(
    typeof result.data === 'object' && result.data && 'detail' in result.data ? String(result.data.detail) : 'RICH VPN request failed',
  );
  return result.data;
}
export const nativeAdapter: AxiosAdapter = async (config) => {
  const url = new URL(axios.getUri(config), location.origin);
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/cabinet/')) {
    throw new AxiosError('Invalid native cabinet path', 'ERR_BAD_REQUEST', config);
  }
  const handler = window.webkit?.messageHandlers?.richCabinet;
  if (!handler) throw new AxiosError('Native cabinet unavailable', 'ERR_NETWORK', config);
  const result = await handler.postMessage({ action: 'api', path: url.pathname.slice('/api/cabinet/'.length) + url.search,
    method: (config.method ?? 'GET').toUpperCase(), body: typeof config.data === 'string' ? config.data : null });
  const response = { status: result.status, statusText: '', data: result.data, headers: {}, config };
  if (result.status >= 400) throw new AxiosError('Cabinet request failed', 'ERR_BAD_RESPONSE', config, undefined, response);
  return response;
};

// Keep the site's share/copy actions, with the system sheets and pasteboard of the app.
export function installNativeCapabilities() {
  if (!isNativeCabinet()) return;
  window.addEventListener('themeChanged', (event) => { const theme=(event as CustomEvent<string>).detail; if ((window.__RICH_NATIVE_VERSION__ ?? 0) < 2 && (theme === 'dark' || theme === 'light')) void nativeAction('theme', { theme }); });
  window.open = (url) => { if (url) void nativeAction('open', { url: new URL(String(url), location.origin).href }); return null; };
  Object.defineProperty(navigator, 'share', { configurable: true, value: (data: ShareData) => nativeAction('share', {
    text: [data.title, data.text, data.url].filter(Boolean).join('\n'),
  }).then(() => undefined) });
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: (text: string) => nativeAction('copy', { text }).then(() => undefined),
  } });
}
