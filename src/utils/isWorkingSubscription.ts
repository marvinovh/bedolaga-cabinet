import type { SubscriptionListItem } from '@/types';

export function isWorkingSubscription({
  status,
  end_date,
  is_daily_paused,
}: Pick<SubscriptionListItem, 'status' | 'end_date' | 'is_daily_paused'>): boolean {
  return (
    (status === 'active' || status === 'trial') &&
    !is_daily_paused &&
    (!end_date || new Date(end_date).getTime() > Date.now())
  );
}
