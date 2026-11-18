import { describe, expect, it } from 'vitest';
import { isWorkingSubscription } from './isWorkingSubscription';

describe('isWorkingSubscription', () => {
  const active = { status: 'active', end_date: '2099-01-01T00:00:00Z' };

  it.each(['active', 'trial'])('counts %s subscriptions with time remaining', (status) => {
    expect(isWorkingSubscription({ ...active, status })).toBe(true);
  });

  it.each(['disabled', 'expired', 'limited', 'pending'])('excludes %s subscriptions', (status) => {
    expect(isWorkingSubscription({ ...active, status })).toBe(false);
  });

  it('excludes paused daily subscriptions and expired cached entries', () => {
    expect(isWorkingSubscription({ ...active, is_daily_paused: true })).toBe(false);
    expect(isWorkingSubscription({ ...active, end_date: '2000-01-01T00:00:00Z' })).toBe(false);
  });
});
