import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { WebBackButton } from '@/components/WebBackButton';

export function SubscriptionDetailFrame({ backTo, children }: { backTo: string; children: ReactNode }) {
  const { t } = useTranslation();
  return <div className="space-y-3 lg:space-y-5">
    <div className="flex items-center gap-3">
      <WebBackButton to={backTo} />
      <h1 className="rv-title !text-[30px] lg:!text-[44px]">{t('rv.subp.title')}</h1>
    </div>
    {children}
  </div>;
}

export function SubscriptionDetailGrid({ children }: { children: ReactNode }) {
  return <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-5 lg:space-y-0">{children}</div>;
}

export function SubscriptionPlanHero({ id, title, status, date, remaining, active, children }: {
  id: number; title: ReactNode; status: { cls: string; text: string };
  date?: string | null; remaining?: string | null; active: boolean; children?: ReactNode;
}) {
  const { t } = useTranslation();
  return <section className="bento-card !p-5 sm:!p-7 lg:col-span-2">
    <div className="flex items-center justify-between gap-3">
      <span className={status.cls}><i className="rv-tag-dot" />{status.text}</span>
      <span className="text-sm font-bold text-dark-400">№ {id}</span>
    </div>
    <h2 className="rv-d mt-4 break-words text-[52px] text-dark-100 sm:text-[64px]">{title}</h2>
    {date && <p className="mt-2 text-base text-dark-200">
      {active && remaining == null ? <>{t('subscription.expiresAt')} <b className="font-bold text-dark-100">{date}</b></> : (
        <Trans i18nKey={active ? 'rv.subp.untilDate' : 'rv.subp.ended'}
          values={{ date, left: remaining }}
          components={{ b: <b className="font-bold text-dark-100" /> }} />
      )}
    </p>}
    {children}
  </section>;
}

export function SubscriptionHeroActions({ children }: { children: ReactNode }) {
  return <div className="mt-5 grid grid-cols-2 gap-2.5 sm:flex sm:gap-3">{children}</div>;
}

export function SubscriptionSummaryGrid({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return <div className={'grid gap-2.5 lg:col-span-2 lg:gap-5 ' + (narrow ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-2')}>{children}</div>;
}

export function SubscriptionTrafficCard({ children }: { children: ReactNode }) {
  return <section className="bento-card flex flex-col !p-4 sm:!p-5">{children}</section>;
}

export function SubscriptionDevicesCard({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  if (!onClick) return <section className="bento-card flex flex-col !p-4 text-left sm:!p-5">{children}</section>;
  return <button type="button" onClick={onClick} className="bento-card bento-card-hover flex flex-col !p-4 text-left sm:!p-5">{children}</button>;
}

export function SubscriptionActionGroup({ children }: { children: ReactNode }) {
  return <section className="bento-card rv-actions !px-4 !py-1 lg:col-span-2">{children}</section>;
}

export function SubscriptionMetricValue({ value, unit, traffic = false }: {
  value: ReactNode; unit?: ReactNode; traffic?: boolean;
}) {
  return <div className={'flex flex-wrap items-baseline gap-x-1.5' + (traffic ? ' min-w-0' : '')}>
    <span className={'rv-num text-[44px] text-dark-100' + (traffic ? ' break-words' : '')}>{value}</span>
    {unit != null && <span className="text-sm text-dark-400">{unit}</span>}
  </div>;
}

export function SubscriptionInfoText({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-[12px] leading-snug text-dark-400">{children}</p>;
}
