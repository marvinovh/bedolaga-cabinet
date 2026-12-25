import type { SalesStatsParams } from '../api/adminSalesStats';

export const SALES_PERIODS = ['thisWeek', 'lastWeek', 7, 30, 365] as const;
export type SalesPeriod = (typeof SALES_PERIODS)[number];

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const MOSCOW_OFFSET = 3 * 3_600_000;

function range(start: number, end: number): SalesStatsParams {
  return { start_date: new Date(start).toISOString(), end_date: new Date(end).toISOString() };
}

// The API includes the end timestamp, down to PostgreSQL microseconds.
function fullWeek(monday: number): SalesStatsParams {
  return {
    start_date: new Date(monday).toISOString(),
    end_date: new Date(monday + WEEK - 1).toISOString().replace('.999Z', '.999999Z'),
  };
}

export function getSalesPeriod(period: SalesPeriod, now = Date.now()) {
  if (typeof period === 'number') {
    const duration = period * DAY;
    return {
      period,
      params: { days: period },
      prevParams: range(now - 2 * duration, now - duration),
    };
  }

  // Local calendar in Moscow (UTC+3), independent of the browser's time zone.
  const msk = new Date(now + MOSCOW_OFFSET);
  const daysSinceMonday = (msk.getUTCDay() + 6) % 7;
  const monday = msk.setUTCHours(0, 0, 0, 0) - daysSinceMonday * DAY - MOSCOW_OFFSET;
  if (period === 'lastWeek') {
    return { period, params: fullWeek(monday - WEEK), prevParams: fullWeek(monday - 2 * WEEK) };
  }
  return { period, params: range(monday, now), prevParams: range(monday - WEEK, now - WEEK) };
}
