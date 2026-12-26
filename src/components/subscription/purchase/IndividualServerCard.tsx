import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { individualServerApi, type IndividualServerPayload, type IndividualServerRequest, type IndividualServerResponse } from '@/api/individualServer';
import { BestValueBadge } from '@/components/subscription/BestValueBadge';
import { ChevronRightIcon } from '@/components/icons';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/primitives/Dialog';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';
import type { Tariff } from '@/types';
import { tariffTrafficLabel } from '@/utils/tariffTrafficLabel';

const MANAGER_LINK = 'https://t.me/eande_manager';
const NS = 'rv.pick.individual';

function requestErrorLabels(error: unknown): string[] {
  const response = (error as { response?: { status?: number; data?: { detail?: unknown } } } | null)?.response;
  if (response?.status === 429) return ['submitRateLimited'];
  if (response?.status !== 422 || !Array.isArray(response.data?.detail)) return ['submitError'];
  const labels = new Set<string>();
  for (const issue of response.data.detail) {
    if (!issue || !Array.isArray(issue.loc) || issue.loc[0] !== 'body') continue;
    if (issue.loc[1] === 'requested_location') labels.add('invalidLocation');
    if (issue.loc[1] === 'monthly_budget_rub') labels.add('invalidBudget');
  }
  return labels.size ? [...labels] : ['submitError'];
}

export function individualServerPayload(
  location: string,
  budget: string,
): IndividualServerPayload | null {
  const cleanLocation = location.trim();
  const amount = budget.trim();
  if (cleanLocation.length < 2 || cleanLocation.length > 80 || !/^\d{1,7}$/.test(amount)) {
    return null;
  }
  const monthly_budget_rub = Number(amount);
  if (monthly_budget_rub < 1 || monthly_budget_rub > 1_000_000) return null;
  return { requested_location: cleanLocation, monthly_budget_rub };
}

function featureNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'response' in error
    && typeof error.response === 'object' && error.response !== null
    && 'status' in error.response && error.response.status === 404;
}

export function useIndividualServerRequest(enabled = true) {
  const userId = useAuthStore((state) => state.user?.id);
  const queryKey = ['individual-server', userId] as const;
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => individualServerApi.get(signal),
    enabled: enabled && userId != null,
    staleTime: 15_000,
    retry: (count, error) => !featureNotFound(error) && count < 1,
    refetchOnWindowFocus: 'always',
  });
  const availability = !enabled || userId == null ? 'unavailable'
    : query.isSuccess && typeof query.data === 'object' && query.data !== null && 'request' in query.data ? 'enabled'
    : query.isError ? (featureNotFound(query.error) ? 'disabled' : 'error') : 'pending';
  return { userId, queryKey, query, availability };
}

export function isPublicTariffOption(tariff: Tariff, privateTariffId: number | null | undefined) {
  return !tariff.is_individual_server && tariff.id !== privateTariffId;
}

export function findIndividualOffer(request: IndividualServerRequest | null | undefined, tariffs: Tariff[]) {
  if (request?.status !== 'approved' || request.tariff_id == null) return undefined;
  const tariff = tariffs.find((candidate) =>
    candidate.id === request.tariff_id && candidate.is_individual_server === true && candidate.is_available === true
    && !candidate.is_purchased && !candidate.is_current,
  );
  const days = request.period_days ?? 30; // Old offers were fixed at 30 days.
  const period = tariff?.periods.find((candidate) => candidate.days === days && candidate.price_kopeks > 0);
  return tariff && period && Boolean(request.first_period_prepaid) === Boolean(tariff.first_period_prepaid)
    ? { tariff, period } : undefined;
}

interface IndividualServerCardProps {
  lite?: boolean;
  /** For checkout use only a tariff already present in the authenticated catalogue. */
  tariffs?: Tariff[];
  onCheckout?: (tariff: Tariff, periodDays: number) => void;
}

/** A request and quote are not purchases; payment stays in the catalogue flow. */
export function IndividualServerCard({
  lite = false,
  tariffs = [],
  onCheckout,
}: IndividualServerCardProps) {
  const { t, i18n } = useTranslation();
  const label = (name: string) => t(`${NS}.${name}`);
  const queryClient = useQueryClient();
  const { userId, queryKey, query, availability } = useIndividualServerRequest();
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [newRequest, setNewRequest] = useState(false);
  const dialogTitle = useRef<HTMLHeadingElement>(null);
  const locationId = useId();
  const budgetId = useId();
  const create = useMutation({
    mutationFn: individualServerApi.create,
    retry: false,
    onSuccess: async (created) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<IndividualServerResponse>(queryKey, (previous) => ({ ...previous, ...created }));
      setLocation('');
      setBudget('');
      setNewRequest(false);
    },
  });
  const request = query.data?.request;
  const mayRestart = (request?.status === 'cancelled' || request?.status === 'declined')
    && query.data?.can_request_new !== false;
  const requestStatus = request ? label(request.status) : null;
  const checkout = findIndividualOffer(request, tariffs);
  const approvedTariffId = request?.status === 'approved' ? request.tariff_id : null;
  useEffect(() => {
    if (availability === 'enabled' && approvedTariffId != null) {
      void queryClient.invalidateQueries({ queryKey: ['purchase-options'] });
    }
  }, [approvedTariffId, availability, queryClient]);
  const payload = individualServerPayload(location, budget);
  const formatPrice = (value: number) => t('rv.pick.individual.rubAmount', {
    value: value.toLocaleString(i18n.language),
  });
  const approvedRubles = request?.status === 'approved' && request.monthly_price_rub != null
    && Number.isFinite(request.monthly_price_rub) && request.monthly_price_rub > 0
    ? request.monthly_price_rub : null;
  const amount = approvedRubles?.toLocaleString(i18n.language);
  const approvedDays = request?.status === 'approved' ? request.period_days ?? 30 : null;
  const periodLabel = approvedDays == null ? null : t('rv.pick.days', { count: approvedDays });
  const prepaid = request?.status === 'approved' && request.first_period_prepaid === true;
  const price = amount ? amount + ' ₽' : label('catalogPrice');
  const projected = approvedTariffId != null
    ? tariffs.find((tariff) => tariff.id === approvedTariffId && tariff.is_individual_server) : undefined;
  const trafficLimit = request?.status === 'approved' ? request.traffic_limit_gb ?? projected?.traffic_limit_gb ?? 0 : null;
  const deviceLimit = request?.status === 'approved' ? request.device_limit ?? projected?.device_limit ?? 1 : null;
  const conditions = [
    trafficLimit !== null ? tariffTrafficLabel(trafficLimit, t) : label('limitsAgreed'),
    deviceLimit !== null ? deviceLimit === 0 ? '∞' : t('subscription.devices', { count: deviceLimit }) : null,
  ].filter(Boolean).join(' · ');
  const serverLocations = request?.status === 'approved'
    ? request.standard_locations : query.data?.standard_preview_locations;
  const standardLocations = Array.isArray(serverLocations)
    ? serverLocations.filter((item) => typeof item === 'string' && item.trim()).join(', ') : '';
  const description = label('description');
  const locationsLine = standardLocations && (
    <span className="mt-1 block break-words text-[14px] font-medium leading-snug text-dark-300">
      {label('locationsLabel')}{' '}{standardLocations}
    </span>
  );
  const statusClass = request?.status === 'declined' || request?.status === 'cancelled'
    ? 'badge-error' : 'badge-neutral';
  const statusBadge = request?.status === 'approved' ? (
    <BestValueBadge label={label('badgeReady')} />
  ) : requestStatus && (
    <span className={cn(statusClass, 'w-fit shrink-0 whitespace-normal normal-case')}>
      {requestStatus}
    </span>
  );
  const title = <><span aria-hidden="true">🖥️</span>{' '}{label('title')}</>;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (payload && userId != null && availability === 'enabled' && (!request || (mayRestart && newRequest))
      && !create.isPending) create.mutate(payload);
  };

  if (availability !== 'enabled') return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (create.isPending) return;
        create.reset();
        if (!next) setNewRequest(false);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        {lite ? (
          <button type="button" className="flex w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-dark-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-semibold text-dark-50">{title}</span>
                {statusBadge}
              </span>
              <span className="mt-1 block whitespace-pre-line text-[14px] text-dark-400">{description}</span>
              {locationsLine}
              <span className="mt-1 block text-[14px] text-dark-400">{conditions}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="max-w-28 text-right">
                <span className="block text-[15px] font-medium tabular-nums text-accent-400">{price}</span>
                {periodLabel && <span className="block text-[13px] text-dark-400">/ {periodLabel}</span>}
                {prepaid && <span className="block text-[13px] text-dark-300">{label('firstPrepaid')}</span>}
              </span>
              <ChevronRightIcon className="h-4 w-4 shrink-0 text-dark-500" aria-hidden="true" />
            </span>
          </button>
        ) : (
          <button type="button" className="bento-card relative flex flex-col !overflow-visible !p-5 text-left transition-transform hover:border-dark-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
            {statusBadge && <span className="absolute -top-3 left-4 flex gap-1.5">{statusBadge}</span>}
            <span className="flex items-start justify-between gap-3">
              <span className="rv-d min-w-0 text-[30px] text-dark-100">{title}</span>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-dark-400 text-dark-400" aria-hidden="true">
                <ChevronRightIcon className="h-4 w-4" />
              </span>
            </span>
            <span className="mt-1.5 whitespace-pre-line text-[15px] leading-snug text-dark-300">{description}</span>
            {locationsLine}
            <span className="mt-auto flex flex-col pt-4">
              <span className="flex flex-wrap items-baseline gap-2">
                {amount ? (
                  <span className="rv-num text-[52px] text-dark-100">{amount}<span className="rv-rub">₽</span></span>
                ) : (
                  <span className="text-[20px] font-bold leading-tight text-dark-100">{price}</span>
                )}
                {periodLabel && <span className="text-[15px] text-dark-300">/ {periodLabel}</span>}
              </span>
              {prepaid && <span className="mt-1 text-[13px] text-dark-300">{label('firstPrepaid')}</span>}
              <span className="mt-4 border-t-2 border-dark-700 pt-3 text-[15px] font-bold text-dark-100">{conditions}</span>
            </span>
          </button>
        )}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[85dvh] max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          dialogTitle.current?.focus();
        }}
      >
        <DialogTitle ref={dialogTitle} tabIndex={-1}>{label('title')}</DialogTitle>
        <DialogDescription>{request && !newRequest && request.status !== 'cancelled' ? label('managerRequired') : label('formHint')}</DialogDescription>
        {query.isPending ? (
          <p role="status" className="text-sm text-dark-400">{t('common.loading')}</p>
        ) : query.isError && !request ? (
          <>
            <p role="alert" className="text-sm text-error-400">{label('loadError')}</p>
            <DialogFooter>
              <DialogClose asChild><button type="button" className="btn-secondary">{t('common.close')}</button></DialogClose>
              <button type="button" className="btn btn-primary" onClick={() => void query.refetch()}>
                {t('common.retry')}
              </button>
            </DialogFooter>
          </>
        ) : request && !(mayRestart && newRequest) ? (
          <>
            <dl aria-live="polite" className="space-y-2 rounded-xl border border-dark-700 bg-dark-900/40 p-3 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <dt className="text-dark-400">{label('status')}</dt>
                <dd className="font-medium text-dark-100">{requestStatus}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <dt className="text-dark-400">{label('location')}</dt>
                <dd className="break-all font-medium text-dark-100">
                  {request.approved_location || request.requested_location}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <dt className="text-dark-400">
                  {request.status === 'approved' && request.monthly_price_rub != null ? label('offer') : label('budget')}
                </dt>
                <dd className="font-medium tabular-nums text-dark-100">
                  {formatPrice(request.status === 'approved' && request.monthly_price_rub != null
                    ? request.monthly_price_rub
                    : request.monthly_budget_rub)}
                  {periodLabel && ' / ' + periodLabel}
                </dd>
              </div>
            </dl>
            {request.status === 'cancelled' && request.cancellation_reason && (
              <p className="whitespace-pre-line break-words text-sm text-dark-300">{request.cancellation_reason}</p>
            )}
            {prepaid && <p className="text-sm text-dark-300">{label('firstPrepaid')}</p>}
            {checkout && onCheckout && (
              <button
                type="button"
                className="btn btn-primary w-full"
                onClick={() => {
                  setOpen(false);
                  onCheckout(checkout.tariff, checkout.period.days);
                }}
              >
                {label(prepaid ? 'activate' : 'checkout')}
              </button>
            )}
            <DialogFooter className="gap-2 sm:space-x-0">
              <DialogClose asChild><button type="button" className="btn-secondary">{t('common.close')}</button></DialogClose>
              {mayRestart ? (
                <button type="button" className="btn btn-primary" onClick={() => setNewRequest(true)}>{label('newRequest')}</button>
              ) : request.status !== 'cancelled' && (
                <a className="btn btn-primary" href={MANAGER_LINK} target="_blank" rel="noopener noreferrer">{label('manager')}</a>
              )}
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="grid gap-3">
            <label htmlFor={locationId} className="grid gap-1.5 text-sm font-medium text-dark-200">
              {label('location')}
              <input id={locationId} autoComplete="off" className="input" required minLength={2}
                maxLength={80} placeholder={label('locationExample')} value={location}
                onChange={(event) => setLocation(event.target.value)} />
            </label>
            <label htmlFor={budgetId} className="grid gap-1.5 text-sm font-medium text-dark-200">
              {label('budget')}
              <input id={budgetId} autoComplete="off" className="input" inputMode="numeric"
                pattern="[0-9]{1,7}" required maxLength={7} placeholder={label('budgetExample')}
                value={budget} onChange={(event) => setBudget(event.target.value)} />
            </label>
            {create.isError && (
              <div role="alert" className="space-y-1 text-sm text-error-400">
                {requestErrorLabels(create.error).map((key) => <p key={key}>{label(key)}</p>)}
              </div>
            )}
            <DialogFooter className="mt-1 gap-2 sm:space-x-0">
              <DialogClose asChild>
                <button type="button" className="btn-secondary" disabled={create.isPending}>
                  {t('common.cancel')}
                </button>
              </DialogClose>
              <button type="submit" className="btn btn-primary" disabled={!payload || create.isPending}
                aria-busy={create.isPending}>
                {create.isPending ? t('common.loading') : label('submit')}
              </button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
