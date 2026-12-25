import { Link } from 'react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { LiteMeter } from '@/components/lite/LiteMeter';
import { LiteRow } from '@/components/lite/LiteRow';
import { formatLiteDate } from '@/utils/liteDate';
import { LiteSubscriptionDetailLayout, LITE_SUBSCRIPTION_CONNECT } from './LiteSubscriptionDetailLayout';
import { subscriptionApi } from '@/api/subscription';
import { RvCopyIcon } from '@/components/rv';
import { ChevronRightIcon } from '@/components/icons';
import { copyToClipboard } from '@/utils/clipboard';
import { formatTraffic } from '@/utils/formatTraffic';
import { uiLocale } from '@/utils/uiLocale';
import { SubscriptionAutopayPanel } from './AutopayToggle';
import {
  SubscriptionActionGroup, SubscriptionDetailFrame, SubscriptionDetailGrid,
  SubscriptionDevicesCard, SubscriptionHeroActions, SubscriptionInfoText, SubscriptionMetricValue,
  SubscriptionPlanHero, SubscriptionSummaryGrid, SubscriptionTrafficCard,
} from './SubscriptionDetailLayout';
import { individualServerApi, type IndividualServerSubscription } from '@/api/individualServer';
import { useIndividualServerRequest } from '@/components/subscription/purchase/IndividualServerCard';
import { getLocalizedApiErrorMessage } from '@/utils/api-error-display';

export function useOwnedIndividualSubscription() {
  const { userId, query: request, availability } = useIndividualServerRequest();
  const offer = availability === 'enabled' ? request.data?.request : null;
  const tariffId = offer?.status === 'approved' ? offer.tariff_id : null;
  const queryKey = ['individual-server-subscription', userId, tariffId] as const;
  const details = useQuery({
    queryKey,
    queryFn: ({ signal }) => individualServerApi.getSubscription(tariffId!, signal),
    enabled: userId != null && tariffId != null,
    retry: false,
  });
  const result = details.isSuccess ? details.data : null;
  const subscription = result && result.tariff_id === tariffId && Number.isSafeInteger(result.id) && result.id > 0
    ? result : null;
  return { userId, offer, tariffId, subscription, details,
    pending: availability === 'pending' || (tariffId != null && details.isPending) };
}

export function IndividualServerSubscriptionCard() {
  const { userId, offer, subscription, details } = useOwnedIndividualSubscription();
  if (!subscription) return null;
  return <ManagePrivateServer key={String(userId) + ':' + subscription.id} subscription={subscription} ownerId={userId}
    location={offer?.approved_location ?? offer?.requested_location}
    onChange={() => void details.refetch()} />;
}

export function ManagePrivateServer({ subscription, ownerId, location, onChange, lite = false }: {
  subscription: IndividualServerSubscription;
  ownerId?: number;
  location?: string;
  onChange: () => void;
  lite?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const { id, end_date, autopay_enabled } = subscription;
  const autopay = useMutation({
    mutationFn: (next: boolean) => individualServerApi.updateAutopay(id, next),
    onSuccess: () => {
      onChange();
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-list'] });
    },
    retry: false,
  });
  const error = autopay.error;
  const endTime = end_date == null ? Number.NaN : Date.parse(end_date);
  const remainingMs = Number.isFinite(endTime) ? Math.max(0, endTime - Date.now()) : null;
  const daysLeft = remainingMs == null ? null : Math.floor(remainingMs / 86_400_000);
  const leftLabel = remainingMs == null ? null : daysLeft && daysLeft > 0
    ? t('subscription.days', { count: daysLeft })
    : t('subscription.hours', { count: Math.floor(remainingMs / 3_600_000) });
  const date = Number.isFinite(endTime) ? new Date(endTime).toLocaleDateString(uiLocale(), {
    day: 'numeric', month: 'long', year: 'numeric',
  }) : null;
  const price = (kopeks: number) => new Intl.NumberFormat(i18n.language, {
    style: 'currency', currency: 'RUB',
  }).format(kopeks / 100);
  const link = subscription.subscription_url;
  const enabled = autopay.data?.autopay_enabled ?? autopay_enabled;
  const canOpenLink = !!link && /^https:\/\/[^@\s]+$/i.test(link);
  const provisioning = subscription.status === 'provisioning' || !canOpenLink && subscription.status === 'active';
  const active = subscription.status === 'active' || subscription.status === 'limited' || provisioning;
  const status = provisioning ? { cls: 'badge-neutral', text: t('rv.pick.individual.preparingStatus') }
    : subscription.status === 'active' ? { cls: 'badge-success', text: t('rv.subp.active') }
    : subscription.status === 'limited' ? { cls: 'badge-warning', text: t('subscription.trafficLimited') }
    : subscription.status === 'disabled' ? { cls: 'badge-warning', text: t('subscription.pause.suspended') }
    : { cls: 'badge-error', text: t('subscription.expired') };
  const usage = useQuery({
    queryKey: ['individual-server-list-usage', ownerId, id, subscription.tariff_id],
    queryFn: () => subscriptionApi.getSubscriptions(),
    enabled: ownerId != null,
    retry: false,
  });
  const row = usage.data?.subscriptions.find((item) => item.id === id && item.tariff_id === subscription.tariff_id);
  const metric = (value: number | null | undefined) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const trafficLimit = metric(row?.traffic_limit_gb ?? subscription.traffic_limit_gb);
  const deviceLimit = metric(row?.device_limit ?? subscription.device_limit);
  const trafficUsed = metric(row?.traffic_used_gb);
  const remainingTraffic = row?.traffic_accounting_mode === 'managed'
    ? metric(row.traffic_remaining_gb)
    : trafficUsed != null && trafficLimit != null ? Math.max(trafficLimit - trafficUsed, 0) : null;
  const unlimited = trafficLimit === 0;
  const trafficLabel = remainingTraffic == null ? null : formatTraffic(remainingTraffic);
  const trafficUnitIndex = trafficLabel?.lastIndexOf('\u00a0') ?? -1;
  const onCopy = async () => {
    if (!canOpenLink) return;
    try {
      await copyToClipboard(link);
      setCopied(true);
      setCopyError(false);
    } catch { setCopyError(true); }
  };
  const renewalAvailable = canOpenLink && !!end_date;
  const renewTo = '/subscriptions/' + id + '/renew?individualServer=1';
  if (lite) {
    const compactStatus = provisioning ? status.text : end_date && (active
      ? t('lite.status.active', { date: formatLiteDate(end_date) })
      : t('lite.status.expired', { date: formatLiteDate(end_date) })) || status.text;
    return (
      <LiteSubscriptionDetailLayout
        title={t('rv.pick.individual.title')}
        status={compactStatus}
        summary={<>
          {provisioning && <p role="status" className="mb-2 text-sm text-dark-300">{t('rv.pick.individual.provisioning')}</p>}
          {location && <p className="mb-2 text-sm text-dark-300">{location}</p>}
          {trafficLimit != null && (unlimited || (trafficUsed != null && row?.traffic_accounting_mode !== 'managed')) ? (
            <LiteMeter usedGb={trafficUsed ?? 0} limitGb={trafficLimit}
              usedPercent={!unlimited && trafficUsed != null ? 100 * trafficUsed / trafficLimit : 0} />
          ) : <SubscriptionInfoText>
            {remainingTraffic != null ? formatTraffic(remainingTraffic) : t('rv.pick.individual.usageUnavailable')}
            {trafficLimit != null && trafficLimit > 0 && ' · ' + t('rv.subp.leftOf', { total: formatTraffic(trafficLimit) })}
          </SubscriptionInfoText>}
          {deviceLimit != null && <SubscriptionInfoText>
            {t('rv.devices')}: — {deviceLimit > 0 && t('rv.of') + ' ' + deviceLimit}
          </SubscriptionInfoText>}
        </>}
        connect={canOpenLink ? <a className={LITE_SUBSCRIPTION_CONNECT} href={link}
          target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t('lite.action.connect')}</a> : undefined}
        rows={<>
          {renewalAvailable && <LiteRow label={t('lite.action.renew')} to={renewTo} />}
          {canOpenLink && <LiteRow label={t('lite.rows.copyLink')} value={copied ? t('lite.rows.copied') : undefined}
            onClick={() => void onCopy()} />}
          <SubscriptionAutopayPanel enabled={enabled} daysBefore={subscription.autopay_days_before}
            disabled={autopay.isPending || (!canOpenLink && !enabled)} onChange={(next) => autopay.mutate(next)} />
          <LiteRow to={'/subscriptions/' + id + '?individualServer=1&full=1'} label={t('lite.rows.allSettings')} />
        </>}>
        {(copyError || error) && <p role="alert" className="mt-4 text-sm text-error-400">{t('common.error')}</p>}
      </LiteSubscriptionDetailLayout>
    );
  }
  return (
    <SubscriptionDetailFrame backTo="/subscriptions">
      <SubscriptionDetailGrid>
        <SubscriptionPlanHero id={id} title={t('rv.pick.individual.title')} status={status}
          date={date} remaining={leftLabel} active={active}>
          {location && <p className="mt-2 break-words text-base text-dark-200">{location}</p>}
          {subscription.price_kopeks > 0 && <p className="mt-2 text-sm text-dark-400">
            {price(subscription.price_kopeks)} / {t('rv.pick.days', { count: subscription.period_days })}
          </p>}
          {provisioning && <p role="status" className="mt-3 text-sm text-dark-300">{t('rv.pick.individual.provisioning')}</p>}
          <SubscriptionHeroActions>
            {renewalAvailable && <Link to={renewTo} className="btn btn-primary sm:rv-btn-lg sm:min-w-[200px]">{t('rv.renew')}</Link>}
                {canOpenLink && <a className="btn btn-secondary sm:rv-btn-lg sm:min-w-[200px]" href={link}
              target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t('rv.subp.connect')}</a>}
          </SubscriptionHeroActions>
        </SubscriptionPlanHero>
        <SubscriptionSummaryGrid>
          <SubscriptionTrafficCard>
            <span className="text-[15px] font-bold text-dark-100">{t('rv.traffic')}</span>
            <div className="mt-3">
              <SubscriptionMetricValue traffic
                value={unlimited ? <span className="font-[family-name:system-ui,sans-serif]">∞</span>
                  : trafficLabel == null ? '—' : trafficUnitIndex < 0 ? trafficLabel : trafficLabel.slice(0, trafficUnitIndex)}
                unit={!unlimited && trafficLabel != null && trafficUnitIndex >= 0 ? trafficLabel.slice(trafficUnitIndex + 1) : null} />
              {trafficLimit != null && trafficLimit > 0 && remainingTraffic != null && (
                <div className="rv-meter mt-3"><i style={{ width: Math.min(100, 100 * remainingTraffic / trafficLimit) + '%' }} /></div>
              )}
              <SubscriptionInfoText>
                {unlimited && trafficUsed != null ? t('rv.usedGb', { amount: formatTraffic(trafficUsed) })
                  : trafficLimit != null && trafficLimit > 0 ? t('rv.subp.leftOf', { total: formatTraffic(trafficLimit) })
                  : null}
                {((!unlimited && remainingTraffic == null) || (unlimited && trafficUsed == null)) && (
                  <span className="block">{t('rv.pick.individual.usageUnavailable')}</span>
                )}
              </SubscriptionInfoText>
            </div>
          </SubscriptionTrafficCard>
          <SubscriptionDevicesCard>
            <span className="text-[15px] font-bold text-dark-100">{t('rv.devices')}</span>
            <div className="mt-3">
              <SubscriptionMetricValue value="—"
                unit={deviceLimit != null && deviceLimit > 0 ? t('rv.of') + ' ' + deviceLimit : null} />
              <SubscriptionInfoText>{t('rv.pick.individual.usageUnavailable')}</SubscriptionInfoText>
            </div>
          </SubscriptionDevicesCard>
        </SubscriptionSummaryGrid>
        <div className="lg:col-span-2">
          <SubscriptionAutopayPanel enabled={enabled} daysBefore={subscription.autopay_days_before}
            disabled={autopay.isPending || (!canOpenLink && !enabled)}
            onChange={(next) => autopay.mutate(next)} />
        </div>
        {canOpenLink && (
          <SubscriptionActionGroup>
            <button type="button" className="rv-action w-full" onClick={() => void onCopy()}>
              <div className="flex items-center gap-4 text-left">
                <span className="rv-ic"><RvCopyIcon /></span>
                <span className="min-w-0 flex-1">
                  <span className="rv-action-t block">{t(copied ? 'rv.subp.copied' : 'rv.subp.copyLink')}</span>
                  <span className="block truncate text-sm">{t('rv.subp.copyLinkHint')}</span>
                </span>
                <ChevronRightIcon className="text-dark-400" />
              </div>
            </button>
            {copyError && <p role="alert" className="text-sm text-error-400">{t('common.error')}</p>}
          </SubscriptionActionGroup>
        )}
        {error && <p role="alert" className="text-sm text-error-400 lg:col-span-2">
          {getLocalizedApiErrorMessage(error, t('common.error'), t)}
        </p>}
      </SubscriptionDetailGrid>
    </SubscriptionDetailFrame>
  );
}
