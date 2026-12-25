import { useTranslation } from 'react-i18next';
import type { UserListItem } from '@/api/adminUsers';
import { cn } from '@/lib/utils';

export function formatAppHours(seconds: number, locale: string) {
  if (seconds > 0 && seconds < 36) return `< ${(0.01).toLocaleString(locale)}`;
  return (seconds / 3600).toLocaleString(locale, { maximumFractionDigits: 2 });
}

/** Server aggregates by user; no local estimate from activity or subscriptions. */
export function UserAppUsage({ user, card }: {
  user: Pick<UserListItem, 'rich_app_usage_seconds' | 'rich_app_favorite_location'>; card?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const seconds = user.rich_app_usage_seconds;
  const location = user.rich_app_favorite_location;
  const hours = seconds == null
    ? t('admin.users.appUsage.noData')
    : t('admin.users.appUsage.value', { value: formatAppHours(seconds, i18n.language) });
  return (
    <div className={cn('min-w-0 text-xs', card && 'flex flex-wrap items-baseline gap-x-3 gap-y-1')}>
      {card && <span className="text-dark-500">{t('admin.users.appUsage.heading')}</span>}
      <div className="shrink-0 tabular-nums text-dark-300">{hours}</div>
      {location && (
        <div className="min-w-0 truncate text-dark-400" title={location}>
          <span className="sr-only">{t('admin.users.appUsage.favorite')}: </span>{location}
        </div>
      )}
    </div>
  );
}
