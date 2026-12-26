import { useTranslation } from 'react-i18next';
import type { Subscription, TrafficAccountingSummary } from '@/types';
import { formatTraffic } from '@/utils/formatTraffic';
import { getTrafficAccounting } from '@/utils/trafficAccounting';
import { uiLocale } from '@/utils/uiLocale';

interface Props {
  subscription: TrafficAccountingSummary & Pick<Subscription, 'traffic_purchases'>;
  refreshed?: TrafficAccountingSummary | null;
  variant?: 'full' | 'breakdown';
}

export default function ManagedTrafficSummary({
  subscription,
  refreshed,
  variant = 'full',
}: Props) {
  const { t } = useTranslation();
  const { isManaged, remaining, base, nextRefresh } = getTrafficAccounting(subscription, refreshed);
  if (!isManaged) return null;

  const hasExtraTraffic = subscription.traffic_purchases?.some(
    ({ remaining_gb }) => remaining_gb == null || remaining_gb > 0,
  );
  const showBase = base !== null && (base !== remaining || hasExtraTraffic);
  const rows = [
    ...(variant === 'full'
      ? [{ key: 'available', value: remaining === null ? '—' : formatTraffic(remaining) }]
      : []),
    ...(showBase ? [{ key: 'baseRemaining', value: formatTraffic(base) }] : []),
    ...(variant === 'full' && nextRefresh
      ? [
          {
            key: 'nextRefresh',
            value: nextRefresh.toLocaleDateString(uiLocale(), {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }),
          },
        ]
      : []),
  ];

  if (!rows.length) return null;

  return (
    <dl className="mt-3 space-y-2 text-sm" aria-label={t('subscription.accounting.label')}>
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
        >
          <dt className="min-w-0 text-dark-300">{t(`subscription.accounting.${row.key}`)}</dt>
          <dd
            className={`min-w-0 break-words text-end tabular-nums text-dark-50 ${row.key === 'available' ? 'font-semibold' : ''}`}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
