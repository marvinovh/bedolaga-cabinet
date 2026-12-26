import { describe, expect, it } from 'vitest';
import { richAuthKey } from './richAuthKey';
import { resolveTemplate } from './templateEngine';

describe('RICH VPN authorization key', () => {
  it('uses the path token without query parameters or fragment', () => {
    const url = 'https://sub.richvpn.fun/Test_token-123/?source=cabinet#device';
    expect(richAuthKey(url)).toBe('RICH-Test_token-123');
    expect(resolveTemplate('{{RICH_AUTH_KEY}}', { subscriptionUrl: url })).toBe(
      'RICH-Test_token-123',
    );
  });

  it.each([
    '',
    'happ://crypt4/secret',
    'https://other.example/token',
    'https://sub.richvpn.fun/',
    'https://sub.richvpn.fun/a/b',
  ])('does not copy a URL or invalid token: %s', (url) => {
    expect(richAuthKey(url)).toBe('');
  });
});
