import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export function VpnStatusHeading({
  working,
  limited = false,
}: {
  working: boolean;
  limited?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <h2
      className={cn(
        'rv-d rv-vpn-heading mt-5 first:mt-0',
        working ? 'sm:text-[88px]' : 'text-dark-100 sm:text-[80px]',
      )}
    >
      {t('rv.vpn')}{' '}
      <span
        className={cn(
          'rv-pill max-w-full px-[0.18em] [overflow-wrap:anywhere]',
          working ? 'rv-pill-ink' : limited ? 'bg-[var(--rv-warn)]' : 'bg-[var(--rv-bad)]',
        )}
      >
        {t(working ? 'rv.works' : 'rv.notWorking')}
      </span>
    </h2>
  );
}
