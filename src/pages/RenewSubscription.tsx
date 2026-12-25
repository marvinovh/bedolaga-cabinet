import { renewalOperationId } from '@/utils/renewalOperation';
import { balanceApi } from '@/api/balance';
import { individualServerApi, type IndividualServerSubscription } from '@/api/individualServer';
import { ScopedSubscriptionView } from '@/components/subscription/manage/ScopedSubscriptionView';
import { getLocalizedApiErrorMessage } from '../utils/api-error-display';
import { isUncertainPurchaseOutcome } from '@/utils/api-error';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { subscriptionApi } from '../api/subscription';
import { useTheme } from '../hooks/useTheme';
import { getGlassColors } from '../utils/glassTheme';
import { getMonthlyPriceKopeks } from '../utils/pricing';
import { pickBestValue } from '../utils/bestValue';
import { useCurrency } from '../hooks/useCurrency';
import { useHaptic } from '../platform';
import InsufficientBalancePrompt from '../components/InsufficientBalancePrompt';
import { WebBackButton } from '../components/WebBackButton';
import { BEST_VALUE_BORDER, BestValueBadge } from '../components/subscription/BestValueBadge';
import { PageSkeleton, Skeleton } from '../components/ui/skeleton';
import { DailyPausePanel } from '../components/subscription/manage/DailyPausePanel';
import { canOpenTariffSwitch, needsTariff, tariffSelectionPath } from '../utils/legacySubscription';

export default function RenewSubscription() {
  return <ScopedSubscriptionView privateRenewal={(subscription) => <OrdinaryRenewSubscription privateSubscription={subscription} />}><OrdinaryRenewSubscription /></ScopedSubscriptionView>;
}

function OrdinaryRenewSubscription({ privateSubscription }: { privateSubscription?: IndividualServerSubscription }) {
  const { subscriptionId } = useParams<{ subscriptionId: string }>();
  const subId = privateSubscription?.id ?? (subscriptionId ? Number(subscriptionId) : undefined);
  const ownPrivate = Boolean(privateSubscription);
  const detailPath = '/subscriptions/' + subId + (ownPrivate ? '?individualServer=1' : '');
  const renewalPath = '/subscriptions/' + subId + '/renew' + (ownPrivate ? '?individualServer=1' : '');

  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isDark } = useTheme();
  const g = getGlassColors(isDark);
  const { formatAmount, currencySymbol } = useCurrency();
  const { impact } = useHaptic();

  const [selectedPeriod, setSelectedPeriod] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load subscription detail for tariff name
  const { data: subscriptionResponse, isLoading: isSubscriptionLoading } = useQuery({
    queryKey: ['subscription', subId],
    queryFn: () => subscriptionApi.getSubscription(subId),
    enabled: !ownPrivate && !!subId,
    staleTime: 30_000,
  });
  const subscription = subscriptionResponse?.subscription ?? null;

  // Load renewal options
  const { data: rawOptions, isLoading } = useQuery({
    queryKey: [ownPrivate ? 'individual-server-renewal-options' : 'renewal-options', subId],
    queryFn: () => privateSubscription ? individualServerApi.getRenewalOptions(privateSubscription.id) : subscriptionApi.getRenewalOptions(subId),
    enabled: !!subId && (privateSubscription ? !!privateSubscription.subscription_url : !!subscription && !(subscription.is_daily && !subscription.is_trial)),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const options = privateSubscription
    ? rawOptions?.filter((item) => item.period_days === privateSubscription.period_days)
    : rawOptions;
  // Отмеченный оператором вариант выбираем сразу, как только приехал список.
  // Без отметки выбор остаётся за человеком: сами выгоду не выдумываем.
  useEffect(() => {
    if (selectedPeriod !== null) return;
    const best = ownPrivate ? options?.[0] : pickBestValue(options);
    if (best) setSelectedPeriod(best.period_days);
  }, [options, selectedPeriod, ownPrivate]);

  // Load balance
  const { data: purchaseOptions } = useQuery({
    queryKey: ['purchase-options', subId],
    queryFn: () => subscriptionApi.getPurchaseOptions(subId),
    enabled: !ownPrivate,
    staleTime: 0,
  });
  const wallet = useQuery({ queryKey: ['private-renewal-wallet', subId], queryFn: balanceApi.getBalance,
    enabled: ownPrivate, staleTime: 0, refetchOnMount: 'always' });
  const balanceKopeks = (ownPrivate ? wallet.data?.balance_kopeks : purchaseOptions?.balance_kopeks) ?? 0;
  const selectedPrice = options?.find((item) => item.period_days === selectedPeriod)?.price_kopeks;
  const localShortfall = ownPrivate && wallet.isSuccess && selectedPrice != null
    ? Math.max(0, selectedPrice - balanceKopeks) : 0;

  const renewalAttempt = useRef<{ signature: string; id: string; endDate: string } | null>(null);
  const renewMutation = useMutation({
    retry: false,
    mutationFn: (periodDays: number) => {
      const endDate = privateSubscription?.end_date ?? subscription?.end_date;
      if (!subId || !endDate) throw new Error(t('common.error'));
      if (privateSubscription && (periodDays !== privateSubscription.period_days || !wallet.isSuccess || localShortfall > 0)) throw new Error(t('common.error'));
      const signature = JSON.stringify([subId, periodDays, endDate]);
      if (renewalAttempt.current?.signature !== signature) {
        renewalAttempt.current = {
          signature,
          id: renewalOperationId(subId, periodDays, endDate),
          endDate,
        };
      }
      if (privateSubscription) return individualServerApi.renewSubscription(
        privateSubscription.id, renewalAttempt.current.id, renewalAttempt.current.endDate, periodDays,
      );
      return subscriptionApi.renewSubscription(
        periodDays,
        subId,
        renewalAttempt.current.id,
        renewalAttempt.current.endDate,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscription', subId] });
      queryClient.invalidateQueries({ queryKey: ['subscriptions-list'] });
      queryClient.invalidateQueries({ queryKey: ['renewal-options', subId] });
      queryClient.invalidateQueries({ queryKey: ['balance'] });
      void queryClient.invalidateQueries({ queryKey: ['individual-server-subscription'] });
      navigate(detailPath, { replace: true });
    },
    onError: (err: unknown) => {
      if (isUncertainPurchaseOutcome(err)) {
        setError(t('subscription.purchaseOutcomeUnknown'));
        return;
      }
      if ((err as { response?: { status?: number } }).response?.status === 409) {
        renewalAttempt.current = null;
        if (ownPrivate) void queryClient.invalidateQueries({ queryKey: ['individual-server-subscription'] });
        queryClient.invalidateQueries({ queryKey: ['subscription', subId] });
        queryClient.invalidateQueries({ queryKey: ['renewal-options', subId] });
      }
      const detail =
        err && typeof err === 'object' && 'response' in err
          ? ((err as { response?: { data?: { detail?: unknown } } }).response?.data?.detail ?? null)
          : null;

      if (detail && typeof detail === 'object' && 'code' in (detail as Record<string, unknown>)) {
        const typed = detail as { code: string; missing_amount?: number; missing_kopeks?: number };
        if (ownPrivate && (typed.code === 'insufficient_balance' || typed.code === 'insufficient_funds')) {
          const missing = typed.missing_kopeks ?? typed.missing_amount;
          setError(typeof missing === 'number' && Number.isSafeInteger(missing) && missing > 0
            ? 'insufficient:' + missing : t('balance.insufficientFunds'));
          void wallet.refetch();
          return;
        }
        if (typed.code === 'insufficient_funds' && typed.missing_amount) {
          setError(`insufficient:${typed.missing_amount}`);
          return;
        }
      }
      setError(getLocalizedApiErrorMessage(err, t('common.error'), t));
    },
  });

  const handleRenew = (periodDays: number) => {
    impact('medium');
    setError(null);
    renewMutation.mutate(periodDays);
  };

  if (!subId) {
    return <Navigate to="/subscriptions" replace />;
  }

  // Старая подписка (куплена в классике, тарифа нет): продлевать нечего, бот
  // отдаёт пустой список — уводим на витрину тарифов с этой подпиской.
  if (!ownPrivate && needsTariff(subscription)) {
    return <Navigate to={tariffSelectionPath(subId)} replace />;
  }

  if (isLoading || (!ownPrivate && isSubscriptionLoading) || (ownPrivate && wallet.isLoading)) {
    return (
      <PageSkeleton leading={1} titleWidth="w-56" className="space-y-5">
        <Skeleton variant="card" className="h-16" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Skeleton variant="card" count={4} className="h-20" />
        </div>
      </PageSkeleton>
    );
  }

  const insufficientMatch = error?.match(/^insufficient:(\d+)$/);
  const missingAmount = insufficientMatch ? Number(insufficientMatch[1]) : localShortfall || null;

  return (
    <div className="space-y-5">
      {/* Title */}
      <div className="flex items-center gap-3">
        <WebBackButton to={detailPath} />
        <div>
          <h1 className="text-2xl font-bold" style={{ color: g.text }}>
            {t('subscription.extend', 'Продлить подписку')}
          </h1>
          {(ownPrivate || subscription?.tariff_name) && (
            <p className="mt-1 text-sm" style={{ color: g.textSecondary }}>
              {ownPrivate ? t('rv.pick.individual.title') : subscription?.tariff_name}
            </p>
          )}
        </div>
      </div>

      {/* Balance */}
      <div
        className="flex items-center justify-between rounded-2xl p-4"
        style={{ background: g.cardBg, border: `1px solid ${g.cardBorder}` }}
      >
        <span className="text-sm" style={{ color: g.textSecondary }}>
          {t('common.balance', 'Баланс')}
        </span>
        <span className="text-base font-semibold" style={{ color: g.text }}>
          {formatAmount(balanceKopeks / 100)}
          {'\u00A0'}
          {currencySymbol}
        </span>
      </div>

      {/* Daily subscriptions use daily billing, not period renewal. */}
      {subscription?.is_daily && !subscription.is_trial ? (
        <section
          className="space-y-4 rounded-2xl p-6"
          style={{ background: g.cardBg, border: `1px solid ${g.cardBorder}` }}
        >
          <p className="text-sm text-dark-300">{t('subscription.dailyRenewalExplanation')}</p>
          <p className="text-base font-semibold text-dark-50">
            {t('subscription.dailyRenewalPrice', {
              price: `${formatAmount((subscription.daily_price_kopeks ?? 0) / 100)}\u00A0${currencySymbol}`,
            })}
          </p>
          <DailyPausePanel subscription={subscription} subscriptionId={subId} />
          {canOpenTariffSwitch(subscription) && (
            <Link className="btn-secondary w-full" to={tariffSelectionPath(subId)}>
              {t('subscription.switchTariff.title')}
            </Link>
          )}
        </section>
      ) : !options || options.length === 0 ? (
        <div
          className="rounded-2xl p-6 text-center"
          style={{ background: g.cardBg, border: `1px solid ${g.cardBorder}` }}
        >
          <p style={{ color: g.textSecondary }}>
            {t('subscription.noRenewalOptions', 'Нет доступных вариантов продления')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {options.map((option) => {
            const isSelected = selectedPeriod === option.period_days;
            const canAfford = balanceKopeks >= option.price_kopeks;
            const perMonth = getMonthlyPriceKopeks(option.price_kopeks, option.period_days);
            // Выбранный вариант важнее подсказки: рамка выделения уступает
            // рамке выбора, чтобы не было двух «активных» карточек сразу.
            const isBestValue = Boolean(option.is_highlighted);

            return (
              <button
                key={option.period_days}
                onClick={() => {
                  impact('light');
                  setSelectedPeriod(option.period_days);
                  setError(null);
                }}
                className={`w-full rounded-2xl p-4 text-left transition-all duration-200 ${
                  isBestValue ? 'border-2' : 'border'
                }`}
                style={{
                  background: isSelected
                    ? isDark
                      ? 'rgba(var(--color-accent-400), 0.08)'
                      : 'rgba(var(--color-accent-400), 0.05)'
                    : g.cardBg,
                  borderColor: isBestValue
                    ? BEST_VALUE_BORDER
                    : isSelected
                      ? 'rgb(var(--color-accent-400))'
                      : g.cardBorder,
                  // Выбранный выгодный вариант несёт обе метки: жёлтый контур
                  // снаружи и контур выбора внутри — иначе подсказка пропадала
                  // ровно тогда, когда человек ей последовал.
                  boxShadow:
                    isSelected && isBestValue
                      ? 'inset 0 0 0 2px rgb(var(--color-accent-400))'
                      : undefined,
                }}
              >
                {isBestValue && <BestValueBadge className="mb-2" />}
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-base font-semibold" style={{ color: g.text }}>
                      {option.period_days} {t('subscription.days', 'дней')}
                    </span>
                    {option.discount_percent > 0 && (
                      <span className="ml-2 rounded-full bg-success-400/15 px-2 py-0.5 text-[10px] font-semibold text-success-400">
                        -{option.discount_percent}%
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-base font-semibold" style={{ color: g.text }}>
                      {option.price_kopeks === 0
                        ? t('subscription.free', 'Бесплатно')
                        : `${formatAmount(option.price_kopeks / 100)}\u00A0${currencySymbol}`}
                    </div>
                    {perMonth !== null && (
                      <div className="text-[11px]" style={{ color: g.textSecondary }}>
                        {formatAmount(perMonth / 100)}
                        {'\u00A0'}
                        {currencySymbol}/{t('subscription.month', 'мес')}
                      </div>
                    )}
                    {option.original_price_kopeks && (
                      <div className="text-[11px] line-through" style={{ color: g.textSecondary }}>
                        {formatAmount(option.original_price_kopeks / 100)}
                        {'\u00A0'}
                        {currencySymbol}
                      </div>
                    )}
                  </div>
                </div>
                {!canAfford && (
                  <div className="mt-1 text-[11px] text-error-400">
                    {t(
                      'subscription.insufficientBalanceAmount',
                      'Недостаточно средств. Не хватает {{missing}}',
                      {
                        missing: `${formatAmount((option.price_kopeks - balanceKopeks) / 100)}\u00A0${currencySymbol}`,
                      },
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Insufficient balance prompt */}
      {missingAmount && <InsufficientBalancePrompt missingAmountKopeks={missingAmount} returnTo={ownPrivate ? renewalPath : undefined} compact />}

      {/* Error */}
      {error && !missingAmount && (
        <div className="rounded-xl bg-error-400/10 p-3 text-center text-sm text-error-400">
          {error}
        </div>
      )}

      {/* Renew button */}
      {!(subscription?.is_daily && !subscription.is_trial) && selectedPeriod && (
        <button
          onClick={() => handleRenew(selectedPeriod)}
          disabled={renewMutation.isPending || (ownPrivate && (!wallet.isSuccess || !!missingAmount || !selectedPrice))}
          className="w-full rounded-2xl bg-accent-500 py-3.5 text-base font-semibold text-on-accent transition-colors hover:bg-accent-600 disabled:opacity-50"
        >
          {renewMutation.isPending
            ? t('common.processing', 'Обработка...')
            : t('subscription.extend', 'Продлить подписку')}
        </button>
      )}
    </div>
  );
}
