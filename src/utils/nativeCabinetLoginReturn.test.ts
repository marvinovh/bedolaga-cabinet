// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { redirectPendingNativeCabinetLogin } from './nativeCabinetLoginReturn';

const NOW = 1700000000000;
const valid = { state: 'a'.repeat(43), challenge: 'b'.repeat(43), expires: NOW + 600000, returning: true };
function setup(attempt: unknown = valid, path = '/app-sign-in.html') {
  sessionStorage.setItem('auth_return_url', path);
  sessionStorage.setItem('richvpn-native-login-v1', JSON.stringify(attempt));
}
afterEach(() => sessionStorage.clear());

describe('native cabinet sign-in return', () => {
  it('navigates to the actual static confirmation page and preserves the pending attempt', () => {
    setup();
    const replace = vi.fn();
    expect(redirectPendingNativeCabinetLogin(replace, NOW)).toBe(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith('/app-sign-in.html');
    expect(JSON.parse(sessionStorage.getItem('richvpn-native-login-v1')!)).toEqual(valid);
  });
  it.each([
    { ...valid, returning: false },
    { ...valid, expires: NOW },
    { ...valid, state: 'invalid' },
    { ...valid, challenge: 'invalid' },
    null,
  ])('does not redirect an invalid or expired app attempt', (attempt) => {
    setup(attempt);
    const replace = vi.fn();
    expect(redirectPendingNativeCabinetLogin(replace, NOW)).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
  it.each(['/', '/profile', 'https://other.example/app-sign-in.html', '//other.example'])(
    'does not redirect other routes: %s',
    (path) => {
      setup(valid, path);
      const replace = vi.fn();
      expect(redirectPendingNativeCabinetLogin(replace, NOW)).toBe(false);
      expect(replace).not.toHaveBeenCalled();
    },
  );
  it('leaves normal sign-in unchanged', () => {
    const replace = vi.fn();
    expect(redirectPendingNativeCabinetLogin(replace, NOW)).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
});
