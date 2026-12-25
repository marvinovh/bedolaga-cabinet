import { describe, expect, it } from 'vitest';
import { getSalesPeriod } from './salesPeriod';

describe('sales periods in Moscow', () => {
  it('compares the current week with the same elapsed time last week', () => {
    const now = Date.parse('2026-12-19T13:45:25.123Z');
    const { params, prevParams } = getSalesPeriod('thisWeek', now);
    expect(params).toEqual({
      start_date: '2026-12-13T21:00:00.000Z',
      end_date: '2026-12-19T13:45:25.123Z',
    });
    expect(prevParams).toEqual({
      start_date: '2026-12-06T21:00:00.000Z',
      end_date: '2026-12-12T13:45:25.123Z',
    });
  });

  it('switches weeks at midnight on Monday in Moscow, even across New Year', () => {
    const midnight = Date.parse('2027-01-03T21:00:00Z');
    const { params, prevParams } = getSalesPeriod('lastWeek', midnight);
    expect(params).toEqual({
      start_date: '2026-12-27T21:00:00.000Z',
      end_date: '2027-01-03T20:59:59.999999Z',
    });
    expect(prevParams).toEqual(getSalesPeriod('lastWeek', midnight - 1).params);
    expect(getSalesPeriod('thisWeek', midnight - 1).params).toMatchObject({
      start_date: '2026-12-27T21:00:00.000Z',
    });
    expect(getSalesPeriod('thisWeek', midnight).params).toEqual({
      start_date: '2027-01-03T21:00:00.000Z',
      end_date: '2027-01-03T21:00:00.000Z',
    });
  });

  it.each([7, 30, 365] as const)('keeps the existing %i day preset', (days) => {
    expect(getSalesPeriod(days).params).toEqual({ days });
  });
});
