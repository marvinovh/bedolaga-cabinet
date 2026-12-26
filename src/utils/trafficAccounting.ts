import type { TrafficAccountingSummary } from '@/types';

export function getTrafficAccounting(
  subscription: TrafficAccountingSummary,
  refreshed?: TrafficAccountingSummary | null,
) {
  const latest = <K extends keyof TrafficAccountingSummary>(key: K) =>
    refreshed?.[key] !== undefined ? refreshed[key] : subscription[key];

  const balance = (value: number | null | undefined) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const date = latest('next_traffic_refresh_at');
  const nextRefresh = date ? new Date(date) : null;

  return {
    isManaged: latest('traffic_accounting_mode') === 'managed',
    remaining: balance(latest('traffic_remaining_gb')),
    base: balance(latest('base_traffic_remaining_gb')),
    nextRefresh: nextRefresh && Number.isFinite(nextRefresh.getTime()) ? nextRefresh : null,
  };
}

export function hasUnknownManagedTraffic(
  subscription: TrafficAccountingSummary,
  refreshed?: TrafficAccountingSummary | null,
): boolean {
  const { isManaged, remaining } = getTrafficAccounting(subscription, refreshed);
  return isManaged && remaining === null;
}
