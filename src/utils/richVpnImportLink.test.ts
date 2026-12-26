import { describe, expect, it } from 'vitest';
import { richVpnImportLink } from './richVpnImportLink';

describe('richVpnImportLink', () => {
  it('uses the subscription token for the native import link', () => {
    expect(richVpnImportLink('https://sub.richvpn.fun/AbCdEf123456_-'))
      .toBe('richvpn://import/RICH-AbCdEf123456_-');
    expect(richVpnImportLink('https://sub.richvpn.fun/AbCdEf123456_-/json'))
      .toBe('richvpn://import/RICH-AbCdEf123456_-');
  });

  it('rejects credentials, unrelated hosts, and query parameters', () => {
    expect(richVpnImportLink('https://sub.richvpn.fun.evil.test/AbCdEf123456_-')).toBeNull();
    expect(richVpnImportLink('https://user@sub.richvpn.fun/AbCdEf123456_-')).toBeNull();
    expect(richVpnImportLink('https://sub.richvpn.fun/AbCdEf123456_-?x=1')).toBeNull();
  });
});
