import { isNativeCabinet } from '../native/bridge';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { referralApi, type ReferralEarning } from '../api/referral';
import type { ReferralDaysTargetOption, ReferralTerms } from '../types';
import { usePlatform } from '../platform';
import { copyToClipboard } from '../utils/clipboard';
import { brandingApi } from '../api/branding';
import { partnerApi } from '../api/partners';
import { withdrawalApi } from '../api/withdrawals';
import { getLocalizedApiErrorMessage } from '../utils/api-error-display';
import { refreshAfterWithdrawalChange } from '../utils/withdrawalRefresh';
import { CampaignCard } from '../components/partner/CampaignCard';
import { useCurrency } from '../hooks/useCurrency';
import { StatCard } from '@/components/stats';
import { PageSkeleton, Skeleton } from '@/components/ui/skeleton';
import {
  BanknotesIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  ExclamationIcon,
  GiftIcon,
  LinkIcon,
  PartnerIcon,
  PercentIcon,
  ShareIcon,
  TelegramIcon,
  UserPlusIcon,
  UsersIcon,
  LockIcon,
} from '@/components/icons';

function getWithdrawalStatusBadge(status: string): string {
  switch (status) {
    case 'completed':
      return 'badge-success';
    case 'approved':
      return 'badge-info';
    case 'pending':
      return 'badge-warning';
    case 'rejected':
    case 'cancelled':
      return 'badge-error';
    default:
      return 'badge-neutral';
  }
}

/**
 * The rank line under the programme terms, or null when there is nothing to say.
 *
 * Three states, and only two of them produce text: no rank reached yet, and a
 * rank with a next step ahead. A partner standing on the TOP rank has no next
 * step — rendering an empty paragraph for them left a stray margin on the one
 * screen that should read as "you are done climbing".
 *
 * Under `chain` there are no ranks at all, so nothing is shown: the server sends
 * tier_current_level = null there, and a naive check would tell every single user
 * "no rank reached yet" about a concept that does not exist in their programme.
 *
 * Exported for tests: the decision is worth checking on its own, without
 * mounting the whole page.
 */
/**
 * Programme terms under the `levels` scheme.
 *
 * Exported so the card can be tested on its own: mounting the whole Referral page
 * needs a dozen mocks, and the part worth checking is this one — whether the card
 * states which mode is in force and marks the level the viewer is actually on.
 */
/**
 * What the user chose: the form of the reward and where the days land.
 *
 * Rendered only for the parts an administrator allowed — a control that changes
 * nothing promises an influence it does not have. Each option shows whether it is
 * the one in force, because a settings screen that does not say what is selected
 * makes people guess.
 *
 * Exported for tests: mounting the whole page needs a dozen mocks, and the part
 * worth checking is this one.
 */
export function RewardSettings({
  terms,
  onChange,
  pending = false,
}: {
  terms: ReferralTerms;
  onChange: (payload: {
    reward_preference?: string | null;
    days_target_subscription_id?: number | null;
    set_reward_preference?: boolean;
    set_days_target?: boolean;
  }) => void;
  pending?: boolean;
}) {
  const { t } = useTranslation();
  const kindChoice = terms.allow_reward_kind_choice === true;
  const targetChoice = terms.allow_days_target_choice === true;
  if (!kindChoice && !targetChoice) return null;

  const options = terms.days_target_options ?? [];
  // Выбор двоичный: деньги ИЛИ дни. Не выбиравший получает деньги — так же, как
  // их выдаст расчёт, поэтому и отмечены они, а не «ничего не выбрано».
  const kinds = [
    {
      value: 'money',
      label: t('referral.rewardSettings.kindMoney'),
      // Сумма важнее общей фразы: без неё выбор делается вслепую — непонятно,
      // от чего отказываешься. Общая фраза остаётся, когда суммы нет.
      hint: terms.reward_choice_money || t('referral.rewardSettings.kindMoneyHint'),
      amount: Boolean(terms.reward_choice_money),
      icon: <BanknotesIcon className="h-5 w-5" />,
    },
    {
      value: 'days',
      label: t('referral.rewardSettings.kindDays'),
      hint: terms.reward_choice_days || t('referral.rewardSettings.kindDaysHint'),
      amount: Boolean(terms.reward_choice_days),
      icon: <CalendarIcon className="h-5 w-5" />,
    },
  ];
  const currentKind = terms.reward_preference === 'days' ? 'days' : 'money';

  const optionLabel = (option: ReferralDaysTargetOption) => {
    const name = option.tariff_name || t('referral.rewardSettings.subscription');
    if (!option.end_date) return name;
    const until = t('referral.rewardSettings.until', {
      date: new Date(option.end_date).toLocaleDateString(),
    });
    return `${name} — ${until}`;
  };

  const choice = (key: string, selected: boolean, label: string, onSelect: () => void) => (
    <button
      key={key}
      type="button"
      disabled={pending}
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition-colors disabled:opacity-60 ${
        selected
          ? 'border-accent-500/40 bg-accent-500/10 text-dark-100'
          : 'border-dark-700/40 bg-dark-800/30 text-dark-200 hover:border-dark-600'
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
          selected ? 'border-accent-400' : 'border-dark-600'
        }`}
      >
        {selected && <span className="h-2 w-2 rounded-full bg-accent-400" />}
      </span>
      <span>{label}</span>
    </button>
  );

  return (
    <div className="bento-card">
      <h2 className="rv-d text-[30px] text-dark-100">{t('referral.rewardSettings.title')}</h2>
      <p className="mt-1 text-sm text-dark-400">{t('referral.rewardSettings.intro')}</p>

      {kindChoice && (
        <section className="mt-4">
          <h3 className="text-sm font-medium text-dark-200">
            {t('referral.rewardSettings.kindHeader')}
          </h3>
          <p className="mt-1 text-xs text-dark-500">{t('referral.rewardSettings.kindHint')}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {kinds.map((kind) => {
              const selected = currentKind === kind.value;
              return (
                <button
                  key={kind.value}
                  type="button"
                  disabled={pending}
                  aria-pressed={selected}
                  onClick={() =>
                    onChange({ reward_preference: kind.value, set_reward_preference: true })
                  }
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
                    selected
                      ? 'border-accent-500/50 bg-accent-500/10'
                      : 'border-dark-700/40 bg-dark-800/30 hover:border-dark-600'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      selected ? 'bg-accent-500/20 text-accent-300' : 'bg-dark-700/60 text-dark-400'
                    }`}
                  >
                    {kind.icon}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block text-sm font-medium ${selected ? 'text-dark-100' : 'text-dark-200'}`}
                    >
                      {kind.label}
                    </span>
                    <span
                      className={`mt-0.5 block text-xs ${
                        kind.amount
                          ? selected
                            ? 'font-medium text-accent-300'
                            : 'font-medium text-dark-300'
                          : 'text-dark-500'
                      }`}
                    >
                      {kind.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Куда класть дни спрашиваем, только когда человек выбрал дни: выбравшему
          деньги эта настройка ни на что не влияет, и раздел обещал бы влияние,
          которого нет. Если выбор вида админ не разрешил, спрашиваем всегда —
          дни тогда приходят по правилу, и цель у них есть. */}
      {targetChoice && (!kindChoice || currentKind === 'days') && (
        <section className="mt-5">
          <h3 className="text-sm font-medium text-dark-200">
            {t('referral.rewardSettings.targetHeader')}
          </h3>
          <p className="mt-1 text-xs text-dark-500">{t('referral.rewardSettings.targetHint')}</p>
          {options.length === 0 ? (
            <p className="mt-2 text-sm text-dark-400">{t('referral.rewardSettings.targetNone')}</p>
          ) : (
            <div className="mt-2 space-y-2">
              {/* Автоподбор — тоже вариант, и он обязан быть виден как выбранный:
                  иначе непонятно, что происходит сейчас. */}
              {choice(
                'auto',
                (terms.days_target_subscription_id ?? null) === null,
                t('referral.rewardSettings.targetAuto'),
                () => onChange({ days_target_subscription_id: null, set_days_target: true }),
              )}
              {options.map((option) =>
                choice(
                  String(option.id),
                  terms.days_target_subscription_id === option.id,
                  optionLabel(option),
                  () => onChange({ days_target_subscription_id: option.id, set_days_target: true }),
                ),
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function ProgrammeTerms({ terms }: { terms: ReferralTerms }) {
  const { t } = useTranslation();
  const isTiers = terms.levels_mode === 'tiers';
  const levels = terms.levels ?? [];
  // Строки-описания остаются запасным путём: они приходят из того же источника
  // и покрывают старый сервер, который ещё не отдаёт разбор по частям.
  const fallbackLines = terms.level_descriptions ?? [];
  const progress = tierProgressText(terms, t);

  const nextIdx = levels.findIndex((l) => l.is_current) + 1;
  const condition = (lvl: (typeof levels)[number]) =>
    lvl.required_referrals > 0
      ? lvl.required_referrals_active_only
        ? t('referral.terms.fromActive', { count: lvl.required_referrals })
        : t('referral.terms.fromAny', { count: lvl.required_referrals })
      : t('referral.terms.startingLevel');
  const bigReward = (lvl: (typeof levels)[number]) => {
    const first = lvl.rewards[0] ?? '';
    const m = first.match(/^(\S+)\s*(.*)$/);
    return { big: m ? m[1] : first, rest: m ? m[2] : '' };
  };
  const any = terms.tier_referrals_any ?? 0;
  const nextLvl = levels[nextIdx];

  return (
    <section className="lg:pt-5">
      {/* Лестница уровней (макет «18 · Друзья на компьютере») */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-[720px]">
          <h2 className="rv-d text-[40px] text-dark-100 lg:text-[52px]">
            {levels.length > 0 ? `${t('rv.ref.levelsN', { count: levels.length })} ` : ''}
            {t('rv.ref.moreFriends')}{' '}
            <span className="rv-pill inline-block">{t('rv.ref.higherPercent')}</span>
          </h2>
          {/* Правило режима — одной фразой над лестницей. */}
          <p className="mt-2 text-[15px] leading-snug text-dark-300">
            {isTiers ? t('referral.terms.modeTiers') : t('referral.terms.modeChain')}
          </p>
        </div>
        {isTiers && progress && (
          <div className="bento-card hidden w-[360px] !p-4 lg:block">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-bold text-dark-100">{progress}</p>
              {nextLvl && nextLvl.required_referrals > 0 && (
                <span className="shrink-0 text-xs text-dark-400">
                  {Math.min(any, nextLvl.required_referrals)} {t('rv.of')}{' '}
                  {nextLvl.required_referrals}
                </span>
              )}
            </div>
            {nextLvl && nextLvl.required_referrals > 0 && (
              <div className="rv-meter mt-2 !h-2">
                <i
                  style={{ width: `${Math.min(100, (any / nextLvl.required_referrals) * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {levels.length > 0 ? (
        <>
          <div className="mt-4 space-y-2.5 lg:hidden">
            {levels.map((lvl, i) => {
              const isNext = i === nextIdx && !lvl.is_current;
              const { big } = bigReward(lvl);
              return (
                <div key={lvl.level}>
                  <div
                    className={cn(
                      'flex items-center gap-4 rounded-2xl border-2 px-4 py-3.5',
                      lvl.is_current
                        ? 'border-accent-500 bg-[var(--rv-acc-bg)]'
                        : 'border-transparent bg-dark-900',
                    )}
                  >
                    <span className="rv-num w-[64px] shrink-0 text-[34px] text-dark-100">
                      {lvl.pays_referrer ? big : '—'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold leading-tight text-dark-100">
                        {condition(lvl)}
                      </span>
                      {lvl.is_current && (
                        <span className="block text-xs text-dark-400">
                          {t('rv.ref.youAreHere')}
                        </span>
                      )}
                      {!lvl.pays_referrer && (
                        <span className="block text-xs text-dark-400">
                          {t('referral.terms.paysNothing')}
                        </span>
                      )}
                    </span>
                    {lvl.is_current && (
                      <span className="badge-success shrink-0">{t('rv.ref.now')}</span>
                    )}
                  </div>
                  {lvl.is_current && isTiers && nextLvl && nextLvl.required_referrals > 0 && (
                    <div className="px-1 pt-2.5">
                      <div className="rv-meter !h-2">
                        <i
                          style={{
                            width: `${Math.min(100, (any / nextLvl.required_referrals) * 100)}%`,
                          }}
                        />
                      </div>
                      {progress && <p className="mt-1.5 text-xs text-dark-400">{progress}</p>}
                    </div>
                  )}
                  {isNext && null}
                </div>
              );
            })}
          </div>
          <ol
            className={cn(
              'mt-5 hidden gap-4 lg:grid lg:items-end',
              levels.length >= 4 ? 'lg:grid-cols-4' : levels.length === 3 ? 'lg:grid-cols-3' : '',
            )}
          >
            {levels.map((lvl, i) => {
              const isNext = i === nextIdx && !lvl.is_current;
              const locked = !lvl.is_current && !isNext;
              const { big, rest } = bigReward(lvl);
              return (
                <li
                  key={lvl.level}
                  className={cn(
                    'relative flex flex-col rounded-[22px] border-2 p-5',
                    lvl.is_current
                      ? 'rv-card-acc border-accent-500'
                      : isNext
                        ? 'border-dashed border-accent-500 bg-dark-900'
                        : 'border-dark-700 bg-dark-900',
                  )}
                  style={{ minHeight: 220 + i * 40 }}
                  data-level={lvl.level}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-dark-400">
                      {t('referral.terms.levelLabel', { level: lvl.level })}
                    </span>
                    {lvl.is_current ? (
                      <span className="rv-badge">{t('referral.terms.currentBadge')}</span>
                    ) : isNext ? (
                      <span className="badge-success">{t('rv.ref.next')}</span>
                    ) : locked ? (
                      <LockIcon className="h-4 w-4 text-dark-400" />
                    ) : null}
                  </div>
                  {lvl.pays_referrer ? (
                    <p
                      className={cn(
                        'rv-num mt-4 text-[72px]',
                        locked ? 'text-dark-300' : 'text-dark-100',
                      )}
                    >
                      {big}
                    </p>
                  ) : (
                    <p className="mt-4 text-sm text-dark-400">{t('referral.terms.paysNothing')}</p>
                  )}
                  {lvl.pays_referrer && (rest || lvl.rewards.length > 1) && (
                    <p className="mt-1 text-sm text-dark-300">
                      {[rest, ...lvl.rewards.slice(1)].filter(Boolean).join(' · ')}
                      {lvl.trigger_label ? ` · ${lvl.trigger_label}` : ''}
                    </p>
                  )}
                  <div className="mt-auto pt-6">
                    <p className="text-[15px] font-bold leading-snug text-dark-100">
                      {condition(lvl)}
                    </p>
                    {lvl.referee_reward && (
                      <p className="mt-1 text-sm text-dark-400">
                        {t('referral.terms.refereeGets', { reward: lvl.referee_reward })}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      ) : fallbackLines.length > 0 ? (
        <ul className="bento-card mt-5 space-y-2 !p-5">
          {fallbackLines.map((line) => (
            <li key={line} className="flex items-start gap-2 text-sm text-dark-200">
              <span aria-hidden="true" className="mt-1 text-accent-400">
                •
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-dark-400">{t('referral.terms.noLevels')}</p>
      )}

      {terms.personal_percent != null && (
        <p className="mt-4 rounded-xl bg-[var(--rv-warn-bg)] p-3 text-sm font-medium text-[var(--rv-warn)]">
          {t('referral.terms.personalRate', { percent: terms.personal_percent })}
        </p>
      )}

      {!isTiers && progress && <p className="mt-4 text-sm text-dark-300">{progress}</p>}
    </section>
  );
}

export function tierProgressText(
  terms: Pick<
    ReferralTerms,
    'levels_mode' | 'tier_current_level' | 'tier_next_level' | 'tier_next_remaining'
  >,
  t: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  if (terms.levels_mode !== 'tiers') return null;
  if (terms.tier_current_level == null) return t('referral.terms.tierNone');
  if (terms.tier_next_level == null) return null;
  return t('referral.terms.tierNext', {
    level: terms.tier_next_level,
    count: terms.tier_next_remaining ?? 0,
  });
}

export default function Referral() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { formatAmount, currencySymbol, formatPositive, formatWithCurrency } = useCurrency();
  const queryClient = useQueryClient();
  const [copiedLink, setCopiedLink] = useState<'cabinet' | 'bot' | null>(null);
  const [rewardChoiceError, setRewardChoiceError] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const { data: info, isLoading } = useQuery({
    queryKey: ['referral-info'],
    queryFn: referralApi.getReferralInfo,
  });

  // Build referral link for cabinet registration
  const referralLink = info?.referral_code
    ? `${window.location.origin}/login?ref=${info.referral_code}`
    : '';
  const botReferralLink = info?.bot_referral_link || '';

  const rewardChoiceMutation = useMutation({
    mutationFn: referralApi.updateRewardChoice,
    // Ответ эндпоинта — те же условия целиком, поэтому кладём их в кэш сразу:
    // повторный запрос показал бы прежний выбор на долю секунды.
    onSuccess: (updated) => queryClient.setQueryData(['referral-terms'], updated),
    onError: () => setRewardChoiceError(t('referral.rewardSettings.saveError')),
  });

  const { data: terms } = useQuery({
    queryKey: ['referral-terms'],
    queryFn: referralApi.getReferralTerms,
  });

  const { data: referralList } = useQuery({
    queryKey: ['referral-list'],
    queryFn: () => referralApi.getReferralList({ per_page: 10 }),
  });

  const { data: earnings } = useQuery({
    queryKey: ['referral-earnings'],
    queryFn: () => referralApi.getReferralEarnings({ per_page: 10 }),
  });

  const { data: branding } = useQuery({
    queryKey: ['branding'],
    queryFn: brandingApi.getBranding,
    staleTime: 60000,
  });

  // Partner status query
  const { data: partnerStatus } = useQuery({
    queryKey: ['partner-status'],
    queryFn: partnerApi.getStatus,
  });

  const isPartner = partnerStatus?.partner_status === 'approved';

  // Withdrawal is available to any referrer: the backend endpoints
  // (/cabinet/referral/withdrawal/*) do not require partner_status, so the
  // section is gated only by the admin visibility flag.
  const withdrawalVisible = !isNativeCabinet() && terms?.partner_section_visible !== false;

  const {
    data: withdrawalBalance,
    isPending: withdrawalBalancePending,
    isError: withdrawalBalanceFailed,
  } = useQuery({
    queryKey: ['withdrawal-balance'],
    queryFn: withdrawalApi.getBalance,
    enabled: withdrawalVisible,
  });

  const { data: withdrawalHistory } = useQuery({
    queryKey: ['withdrawal-history'],
    queryFn: withdrawalApi.getHistory,
    enabled: withdrawalVisible,
  });

  /*
   * Выключенный вывод показывать нечем: сервер обнуляет всю статистику, кнопка
   * навсегда серая, а под ней стоит служебная фраза «Функция вывода
   * реферального баланса отключена». Бот в этом случае просто не рисует кнопку —
   * кабинет теперь тоже убирает весь раздел.
   *
   * Кроме одного случая: заявки, поданные до выключения, никуда не деваются и
   * остаются видны — иначе человек потеряет из виду деньги, которые ещё в
   * обработке. Пока ответ не пришёл, раздела нет вовсе: иначе «История выводов»
   * успевает мигнуть у того, кому вывод вообще не положен. Если ответ не пришёл
   * совсем, показываем как раньше — молча прятать чужие деньги хуже.
   */
  const withdrawalEnabled = withdrawalBalance?.is_withdrawal_enabled ?? withdrawalBalanceFailed;
  /* Строго «знаем, что выключен»: пока ответа нет, текст не должен дёргаться. */
  const withdrawalTurnedOff = withdrawalBalance?.is_withdrawal_enabled === false;
  const hasWithdrawalHistory = (withdrawalHistory?.items?.length ?? 0) > 0;
  const withdrawalSectionVisible =
    withdrawalVisible && !withdrawalBalancePending && (withdrawalEnabled || hasWithdrawalHistory);

  // Withdrawal cancel mutation
  const cancelWithdrawalMutation = useMutation({
    mutationFn: withdrawalApi.cancel,
    // The held amount returns to the balance.
    onSuccess: () => refreshAfterWithdrawalChange(queryClient),
  });

  const isLevelsScheme = terms?.scheme === 'levels';
  const isTiersScheme = isLevelsScheme && terms?.levels_mode === 'tiers';

  /**
   * A reward can be money, subscription days, or both. Days carry
   * amount_kopeks = 0 by design, so formatting by the money amount alone renders
   * a real "+7 days" reward as "+0.00 ₽". Zero money is omitted next to days for
   * the same reason it is on the bot side: it reports the absence of something
   * this programme never promised.
   */
  const formatEarning = useCallback(
    (earning: ReferralEarning) => {
      const days = earning.days_granted ?? 0;
      const money = earning.amount_rubles ?? 0;
      const daysLabel = days
        ? earning.tariff_name
          ? t('referral.daysWithTariff', { count: days, tariff: earning.tariff_name })
          : t('referral.days', { count: days })
        : '';

      if (days && !money) return `+${daysLabel}`;
      if (days) return `${formatPositive(money)} + ${daysLabel}`;
      return formatPositive(money);
    },
    [formatPositive, t],
  );

  const programTerms = useMemo(() => {
    if (!terms) return null;

    // Под схемой `levels` плоские поля ниже не управляют ни одним начислением:
    // выплаты идут по таблице уровней. Показывать их как «условия программы»
    // значило бы обещать пользователю то, чего бот не платит.
    if (terms.scheme === 'levels') {
      return <ProgrammeTerms terms={terms} />;
    }

    const showNewUserBonus = terms.first_topup_bonus_kopeks > 0;
    const showInviterBonus = terms.inviter_bonus_kopeks > 0;
    const cardCount = 2 + (showNewUserBonus ? 1 : 0) + (showInviterBonus ? 1 : 0);
    const gridColsMap: Record<number, string> = {
      2: 'md:grid-cols-2',
      3: 'md:grid-cols-3',
      4: 'md:grid-cols-4',
    };
    const gridCols = gridColsMap[cardCount] ?? 'md:grid-cols-4';

    return (
      <div className="bento-card">
        <h2 className="rv-d mb-4 text-[30px] text-dark-100">{t('referral.terms.title')}</h2>
        <div className={`grid grid-cols-2 gap-4 ${gridCols}`}>
          <StatCard
            label={t('referral.terms.commission')}
            value={`${terms.commission_percent}%`}
            icon={<PercentIcon className="h-5 w-5" />}
            tone="neutral"
          />
          <StatCard
            label={t('referral.terms.minTopup')}
            value={`${formatAmount(terms.minimum_topup_rubles)}\u00A0${currencySymbol}`}
            icon={<BanknotesIcon className="h-5 w-5" />}
            tone="neutral"
          />
          {showNewUserBonus && (
            <StatCard
              label={t('referral.terms.newUserBonus')}
              value={formatPositive(terms.first_topup_bonus_rubles)}
              icon={<GiftIcon className="h-5 w-5" />}
              tone="success"
            />
          )}
          {showInviterBonus && (
            <StatCard
              label={t('referral.terms.inviterBonus')}
              value={formatPositive(terms.inviter_bonus_rubles)}
              icon={<UserPlusIcon className="h-5 w-5" />}
              tone="success"
            />
          )}
        </div>
      </div>
    );
  }, [terms, t, formatAmount, formatPositive, currencySymbol]);

  const copyLink = async (link: string, type: 'cabinet' | 'bot') => {
    if (!link) return;
    try {
      await copyToClipboard(link);
      setCopiedLink(type);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedLink(null), 2000);
    } catch {
      // clipboard write failed silently
    }
  };

  const { openTelegramLink } = usePlatform();

  const shareLink = () => {
    if (!referralLink) return;
    // Under the levels scheme commission_percent governs nothing — payouts come
    // from the level table — so the invite must not name a rate. This text is what
    // the user forwards to a friend; a wrong number here is a promise made in their
    // name. The bot's own invite was fixed the same way.
    const botName = branding?.name || import.meta.env.VITE_APP_NAME || 'Cabinet';
    const shareText = isLevelsScheme
      ? terms?.referee_bonus_description
        ? t('referral.shareMessageBonus', { bonus: terms.referee_bonus_description, botName })
        : t('referral.shareMessagePlain', { botName })
      : t('referral.shareMessage', { percent: info?.commission_percent || 0, botName });

    if (navigator.share) {
      navigator
        .share({
          title: t('referral.title'),
          text: shareText,
          url: referralLink,
        })
        .catch(() => {});
      return;
    }

    const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(
      referralLink,
    )}&text=${encodeURIComponent(shareText)}`;
    openTelegramLink(telegramUrl);
  };

  if (isLoading) {
    return (
      <PageSkeleton titleWidth="w-40">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          <div className="col-span-2 md:col-span-1">
            <StatCard loading />
          </div>
          <StatCard loading />
          <StatCard loading />
        </div>
        <Skeleton variant="card" className="h-48" />
      </PageSkeleton>
    );
  }

  // Show disabled state if referral program is disabled
  if (terms && !terms.is_enabled) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-dark-800">
          <UsersIcon className="h-12 w-12 text-dark-500" />
        </div>
        <div className="text-center">
          <h1 className="mb-2 text-2xl font-bold text-dark-100">{t('referral.title')}</h1>
          <p className="text-dark-400">{t('referral.disabled')}</p>
        </div>
      </div>
    );
  }

  const partnerStatusValue = partnerStatus?.partner_status ?? 'none';
  const showApplySection = partnerStatusValue === 'none';
  const showPendingSection = partnerStatusValue === 'pending';
  const showApprovedSection = partnerStatusValue === 'approved';
  const showRejectedSection = partnerStatusValue === 'rejected';

  return (
    <div className="flex flex-col gap-3 lg:gap-5">
      <div className="order-1 space-y-3 lg:order-none lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-stretch lg:gap-5 lg:space-y-0">
        {/* Лаймовая шапка партнёрки (макет «09 · Друзья») */}
        <section className="rv-card-acc rv-topo -mx-4 -mt-4 px-4 pb-0 pt-5 lg:mx-0 lg:mt-0 lg:h-full lg:rounded-[26px] lg:px-9 lg:pb-8 lg:pt-9">
          <h1 className="rv-d text-[52px] !text-[#111] lg:text-[80px]">
            <span className="rv-pill rv-pill-ink inline-block">{t('rv.ref.title1')}</span>
            <br />
            {t('rv.ref.title2')}
          </h1>
          <p className="mt-3 max-w-xl text-base leading-snug lg:mt-6 lg:text-[18px]">
            {isLevelsScheme ? t('rv.ref.heroLevels') : t('rv.ref.heroText')}
            {terms && terms.first_topup_bonus_kopeks > 0
              ? ` ${t('rv.ref.heroBonus', { amount: `${formatAmount(terms.first_topup_bonus_rubles, 0)}\u00A0${currencySymbol}` })}`
              : ''}
          </p>
          {/* Цифры: телефон — процент · друзья · заработано (09); компьютер —
              приглашено · заработано всего · уровень (18). */}
          <div className="mt-5 grid grid-cols-3 border-t-2 border-[#111] lg:mt-7">
            <div className="border-r-2 border-[#111] py-3 pr-3 lg:order-3 lg:border-r-0 lg:py-4 lg:pl-5">
              <div className="rv-num text-[34px] lg:text-[48px]">
                {isTiersScheme
                  ? `${terms?.levels?.find((l) => l.is_current)?.rewards[0]?.split(' ')[0] ?? terms?.tier_current_level ?? '—'}`
                  : isLevelsScheme
                    ? terms?.max_level_depth || 1
                    : `${info?.commission_percent || 0}%`}
              </div>
              <div className="mt-1 text-xs lg:text-[13px]">
                <span className="lg:hidden">
                  {isTiersScheme
                    ? t('referral.stats.yourLevel')
                    : isLevelsScheme
                      ? t('referral.stats.chainDepth')
                      : t('rv.ref.yourPercent')}
                </span>
                <span className="hidden lg:inline">
                  {isTiersScheme
                    ? t('rv.ref.yourLevelN', { level: terms?.tier_current_level ?? '—' })
                    : isLevelsScheme
                      ? t('referral.stats.chainDepth')
                      : t('rv.ref.yourPercent')}
                </span>
              </div>
            </div>
            <div className="border-r-2 border-[#111] px-3 py-3 lg:order-1 lg:py-4 lg:pl-0 lg:pr-5">
              <div className="rv-num text-[34px] lg:text-[48px]">{info?.total_referrals || 0}</div>
              <div className="mt-1 text-xs lg:text-[13px]">
                <span className="lg:hidden">{t('rv.ref.friends')}</span>
                <span className="hidden lg:inline">
                  {t('rv.ref.invitedPaid', {
                    invited: info?.total_referrals || 0,
                    paid: info?.active_referrals || 0,
                  })}
                </span>
              </div>
            </div>
            <div className="py-3 pl-3 lg:order-2 lg:border-r-2 lg:border-[#111] lg:px-5 lg:py-4">
              <div className="rv-num text-[34px] lg:text-[48px]">
                {formatAmount(info?.total_earnings_rubles || 0, 0)}
                <span className="rv-rub">{currencySymbol}</span>
              </div>
              <div className="mt-1 text-xs lg:text-[13px]">
                <span className="lg:hidden">{t('rv.ref.earned')}</span>
                <span className="hidden lg:inline">{t('rv.ref.earnedTotal')}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Пригласи друга */}
        <section className="bento-card !p-5 lg:hidden">
          <h2 className="rv-d text-[30px] text-dark-100">{t('rv.ref.inviteTitle')}</h2>
          <p className="mt-1.5 text-[15px] leading-snug text-dark-300">
            {t('rv.ref.inviteText', { percent: info?.commission_percent || 0 })}
          </p>
          <button
            type="button"
            onClick={() =>
              copyLink(botReferralLink || referralLink, botReferralLink ? 'bot' : 'cabinet')
            }
            disabled={!(botReferralLink || referralLink)}
            className="mt-4 flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-accent-500 bg-[var(--rv-acc-bg)] p-3 pl-4 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-dark-400">
                {copiedLink ? t('referral.copied') : t('rv.ref.tapToCopy')}
              </span>
              <span className="block truncate text-lg font-bold text-dark-100">
                {(botReferralLink || referralLink || '').replace(/^https?:\/\//, '')}
              </span>
            </span>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent-500 text-[#111]">
              {copiedLink ? <CheckIcon /> : <CopyIcon />}
            </span>
          </button>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[
              {
                key: 'tg',
                label: 'Telegram',
                bg: '#2AABEE',
                href: `https://t.me/share/url?url=${encodeURIComponent(botReferralLink || referralLink || '')}`,
              },
              {
                key: 'wa',
                label: 'WhatsApp',
                bg: '#25D366',
                href: `https://wa.me/?text=${encodeURIComponent(botReferralLink || referralLink || '')}`,
              },
              {
                key: 'vk',
                label: 'VK',
                bg: '#0077FF',
                href: `https://vk.com/share.php?url=${encodeURIComponent(botReferralLink || referralLink || '')}`,
              },
            ].map((x) => (
              <a
                key={x.key}
                href={x.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 text-xs font-bold text-dark-200"
              >
                <span
                  className="grid h-[52px] w-[52px] place-items-center rounded-full text-white"
                  style={{ background: x.bg }}
                >
                  {x.key === 'tg' ? (
                    <TelegramIcon className="h-6 w-6" />
                  ) : x.key === 'vk' ? (
                    'VK'
                  ) : (
                    'WA'
                  )}
                </span>
                {x.label}
              </a>
            ))}
            <button
              type="button"
              onClick={shareLink}
              disabled={!(botReferralLink || referralLink)}
              className="flex flex-col items-center gap-1.5 text-xs font-bold text-dark-200"
            >
              <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-dark-700 text-dark-100">
                <ShareIcon className="h-5 w-5" />
              </span>
              {t('rv.ref.more')}
            </button>
          </div>
          {botReferralLink && referralLink && (
            <button
              type="button"
              onClick={() => copyLink(referralLink, 'cabinet')}
              className="mt-4 w-full text-center text-sm text-dark-400 underline decoration-dotted"
            >
              {copiedLink === 'cabinet' ? t('referral.copied') : t('rv.ref.copyCabinet')}
            </button>
          )}
        </section>
        {/* Твои ссылки (макет «18 · Друзья на компьютере») */}
        <section className="bento-card hidden !p-6 lg:block">
          <h2 className="rv-d text-[36px] text-dark-100">{t('rv.ref.yourLinks')}</h2>
          {[
            botReferralLink
              ? { key: 'bot' as const, label: t('referral.botLink'), url: botReferralLink }
              : null,
            referralLink
              ? { key: 'cabinet' as const, label: t('referral.cabinetLink'), url: referralLink }
              : null,
          ]
            .filter((x): x is { key: 'bot' | 'cabinet'; label: string; url: string } => !!x)
            .map((link) => (
              <div key={link.key} className="mt-4">
                <p className="mb-2 text-sm font-bold text-dark-200">{link.label}</p>
                <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-accent-500 bg-[var(--rv-acc-bg)] py-2 pl-4 pr-2">
                  <span className="min-w-0 flex-1 truncate font-bold text-dark-100">
                    {link.url.replace(/^https?:\/\//, '')}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyLink(link.url, link.key)}
                    className="btn btn-primary !min-h-10 !px-4 !py-2 !text-[17px] !shadow-none"
                  >
                    {copiedLink === link.key ? t('referral.copied') : t('rv.help.copy')}
                  </button>
                </div>
              </div>
            ))}
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              {
                key: 'tg',
                label: 'Telegram',
                bg: '#2AABEE',
                href: `https://t.me/share/url?url=${encodeURIComponent(botReferralLink || referralLink || '')}`,
              },
              {
                key: 'wa',
                label: 'WhatsApp',
                bg: '#25D366',
                href: `https://wa.me/?text=${encodeURIComponent(botReferralLink || referralLink || '')}`,
              },
              {
                key: 'vk',
                label: 'ВКонтакте',
                bg: '#0077FF',
                href: `https://vk.com/share.php?url=${encodeURIComponent(botReferralLink || referralLink || '')}`,
              },
            ].map((x) => (
              <a
                key={x.key}
                href={x.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-full border-2 border-dark-600 py-1.5 pl-1.5 pr-4 text-sm font-bold text-dark-100 hover:border-dark-400"
              >
                <span
                  className="grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold text-white"
                  style={{ background: x.bg }}
                >
                  {x.key === 'tg' ? (
                    <TelegramIcon className="h-4 w-4" />
                  ) : x.key === 'vk' ? (
                    'VK'
                  ) : (
                    'WA'
                  )}
                </span>
                {x.label}
              </a>
            ))}
          </div>
          <p className="mt-4 text-xs leading-snug text-dark-400">{t('rv.ref.linksNote')}</p>
        </section>
      </div>

      {/* Program Terms */}
      <div className="order-3 lg:order-none">{programTerms}</div>

      <div className="order-2 space-y-3 lg:order-none lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0">
        <div className="space-y-3 lg:space-y-5">
          {/* ==================== Withdrawal Section ==================== */}

          {withdrawalSectionVisible && (
            <div id="withdrawal-section" className="space-y-6">
              {/* Withdrawal Balance Card */}
              {withdrawalEnabled && withdrawalBalance && (
                <section className="bento-card rv-card-ink !p-5 lg:!border-dark-700 lg:!bg-dark-900 lg:!p-6">
                  <p className="rv-kicker lg:hidden">{t('rv.ref.canTake')}</p>
                  <div className="hidden items-center justify-between gap-3 lg:flex">
                    <h2 className="rv-d text-[36px] text-[#F2F0E8]">{t('rv.ref.withdrawTitle')}</h2>
                    {withdrawalBalance.min_amount_kopeks > 0 && (
                      <span className="text-sm text-[#9C9B93]">
                        {t('rv.ref.minSum', {
                          amount: formatWithCurrency(withdrawalBalance.min_amount_kopeks / 100),
                        })}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 hidden text-sm font-bold text-[#C9C8C0] lg:block">
                    {t('rv.ref.available')}
                  </p>
                  <div className="lg:flex lg:items-end lg:justify-between lg:gap-4">
                    <div className="rv-num mt-3 text-[72px] text-[#F2F0E8] lg:text-[80px]">
                      {formatAmount(withdrawalBalance.available_total / 100, 0)}
                      <span className="rv-rub">{currencySymbol}</span>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2.5 lg:mt-0 lg:flex lg:pb-2">
                      <button
                        type="button"
                        onClick={() => navigate('/subscriptions')}
                        className="btn btn-primary !shadow-none lg:!border-[#4A4A46] lg:!bg-transparent lg:!text-[#F2F0E8]"
                      >
                        <span className="lg:hidden">{t('rv.ref.toVpn')}</span>
                        <span className="hidden lg:inline">{t('rv.ref.spendOnVpn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/referral/withdrawal/request')}
                        disabled={!withdrawalBalance.can_request}
                        className="btn btn-secondary !border-[#4A4A46] !text-[#F2F0E8] lg:!border-accent-500 lg:!bg-accent-500 lg:!text-[#111]"
                      >
                        <span className="lg:hidden">{t('rv.ref.withdraw')}</span>
                        <span className="hidden lg:inline">{t('rv.ref.requestWithdraw')}</span>
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-[#B9B8B0] lg:hidden">
                    {!withdrawalBalance.can_request && withdrawalBalance.cannot_request_reason
                      ? withdrawalBalance.cannot_request_reason
                      : withdrawalBalance.min_amount_kopeks > 0
                        ? t('referral.withdrawal.minAmount', {
                            amount: formatWithCurrency(withdrawalBalance.min_amount_kopeks / 100),
                          })
                        : null}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-[#3D3D3A] pt-3 text-[13px] lg:gap-3 lg:border-0 lg:pt-0">
                    {[
                      [t('referral.withdrawal.totalEarned'), withdrawalBalance.total_earned],
                      [t('referral.withdrawal.spent'), withdrawalBalance.referral_spent],
                      [t('referral.withdrawal.withdrawn'), withdrawalBalance.withdrawn],
                      [t('referral.withdrawal.pending'), withdrawalBalance.pending],
                    ].map(([label, kopeks]) => (
                      <div
                        key={String(label)}
                        className="flex justify-between gap-2 lg:block lg:rounded-xl lg:bg-dark-800 lg:px-4 lg:py-3"
                      >
                        <span className="text-[#9C9B93] lg:block lg:text-xs">{label}</span>
                        <b className="text-[#F2F0E8] lg:mt-1 lg:block lg:text-lg">
                          {formatWithCurrency(Number(kopeks) / 100)}
                        </b>
                      </div>
                    ))}
                  </div>
                  {((withdrawalBalance.pending_held ?? 0) > 0 || (withdrawalBalance.maturing_kopeks ?? 0) > 0) && (
                    <div className="mt-3 space-y-1 text-sm text-dark-400">
                      {(withdrawalBalance.pending_held ?? 0) > 0 && <p>{t('referral.withdrawal.pendingHeld',{amount:formatWithCurrency((withdrawalBalance.pending_held ?? 0)/100)})}</p>}
                      {(withdrawalBalance.maturing_kopeks ?? 0) > 0 && <p>{t('referral.withdrawal.maturing',{amount:formatWithCurrency((withdrawalBalance.maturing_kopeks ?? 0)/100),days:withdrawalBalance.earning_hold_days ?? 0})}</p>}
                    </div>
                  )}
                  {!withdrawalBalance.can_request && withdrawalBalance.cannot_request_reason && (
                    <p className="mt-3 hidden text-sm text-dark-400 lg:block">
                      {withdrawalBalance.cannot_request_reason}
                    </p>
                  )}
                </section>
              )}

              {/* Withdrawal History */}
              <div className={withdrawalHistory?.items?.length ? 'bento-card' : 'hidden'}>
                <h2 className="rv-d mb-4 text-[30px] text-dark-100">
                  {t('referral.withdrawal.history')}
                </h2>
                {cancelWithdrawalMutation.isError && <p role="alert" className="mb-3 text-sm text-error-400">{getLocalizedApiErrorMessage(cancelWithdrawalMutation.error,t('referral.withdrawal.cancelError'),t)}</p>}
                {withdrawalHistory?.items && withdrawalHistory.items.length > 0 ? (
                  <div className="space-y-3">
                    {withdrawalHistory.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-dark-700/30 bg-dark-800/30 p-3"
                      >
                        <div className="min-w-0 flex-1">
                          {/* Сумма и статус не рвутся внутри себя: не влезли рядом —
                          статус уходит строкой ниже, а не «₽» и полбейджа. */}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="whitespace-nowrap font-medium text-dark-100">
                              {formatWithCurrency(item.amount_rubles)}
                            </span>
                            <span
                              className={`whitespace-nowrap ${getWithdrawalStatusBadge(item.status)}`}
                            >
                              {t(`referral.withdrawal.status.${item.status}`, item.status)}
                            </span>
                            {item.status === 'pending' && item.is_amount_held && <span className="whitespace-nowrap text-xs text-dark-400">{t('referral.withdrawal.amountHeld')}</span>}
                            {(item.status === 'rejected' || item.status === 'cancelled') && item.is_hold_released && <span className="whitespace-nowrap text-xs text-dark-400">{t('referral.withdrawal.holdReleased')}</span>}
                          </div>
                          <div className="mt-0.5 text-xs text-dark-500">
                            {new Date(item.created_at).toLocaleDateString(i18n.language)}
                            {item.payment_details && (
                              <span className="ml-1">
                                &bull;{' '}
                                {item.payment_details.length > 40
                                  ? `${item.payment_details.slice(0, 40)}...`
                                  : item.payment_details}
                              </span>
                            )}
                          </div>
                          {item.admin_comment && (
                            <div className="mt-1 text-xs text-dark-400 [overflow-wrap:anywhere]">
                              {item.admin_comment}
                            </div>
                          )}
                        </div>
                        {item.status === 'pending' && (
                          <button
                            onClick={() => cancelWithdrawalMutation.mutate(item.id)}
                            disabled={cancelWithdrawalMutation.isPending}
                            className="btn-secondary shrink-0 px-3 py-1.5 text-sm text-error-400 hover:text-error-300"
                          >
                            {t('common.cancel')}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center">
                    <div className="text-dark-400">{t('referral.withdrawal.noHistory')}</div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        {/* Reward Settings */}
        {terms && (
          <div>
            <RewardSettings
              terms={terms}
              pending={rewardChoiceMutation.isPending}
              onChange={(payload) => {
                setRewardChoiceError(null);
                rewardChoiceMutation.mutate(payload);
              }}
            />
            {/* Ошибка сохранения обязана быть видна: без неё нажатие выглядит
              принятым, а выбор остаётся прежним. */}
            {rewardChoiceError && (
              <p className="mt-2 rounded-xl border border-error-500/30 bg-error-500/10 p-3 text-sm text-error-400">
                {rewardChoiceError}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="order-4 space-y-3 lg:order-none lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        {/* Referrals List */}
        <div>
          <h2 className="rv-d mb-3 text-[36px] text-dark-100">{t('referral.yourReferrals')}</h2>
          {referralList?.items && referralList.items.length > 0 && (
            <div className="rv-tbox hidden lg:block">
              <table className="rv-tbl">
                <thead>
                  <tr>
                    <th>{t('rv.ref.friend')}</th>
                    <th>{t('rv.ref.since')}</th>
                    <th>{t('rv.ref.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {referralList.items.map((ref) => {
                    const name =
                      ref.first_name || ref.username || t('referral.anonymousUser', { id: ref.id });
                    return (
                      <tr key={ref.id}>
                        <td>
                          <span className="flex items-center gap-2.5 font-bold text-dark-100">
                            <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-dark-700 text-[13px]">
                              {name.charAt(0).toUpperCase()}
                            </span>
                            <span className="truncate">{name}</span>
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-dark-300">
                          {new Date(ref.created_at).toLocaleDateString(i18n.language, {
                            day: 'numeric',
                            month: 'long',
                          })}
                        </td>
                        <td>
                          {ref.has_paid ? (
                            <span className="badge-success">
                              <i className="rv-tag-dot" />
                              {t('referral.status.paid')}
                            </span>
                          ) : (
                            <span className="badge-neutral">
                              <i className="rv-tag-dot" />
                              {t('referral.status.pending')}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div
            className={`bento-card !px-4 !py-1 ${referralList?.items?.length ? 'lg:hidden' : ''}`}
          >
            {referralList?.items && referralList.items.length > 0 ? (
              <div>
                {referralList.items.map((ref) => (
                  <div
                    key={ref.id}
                    // Ник без пробелов выталкивал бейдж статуса за карточку.
                    className="rv-row !min-h-[56px] !px-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-dark-100 [overflow-wrap:anywhere]">
                        {ref.first_name ||
                          ref.username ||
                          t('referral.anonymousUser', { id: ref.id })}
                      </div>
                      <div className="mt-0.5 text-xs text-dark-500">
                        {new Date(ref.created_at).toLocaleDateString(i18n.language)}
                      </div>
                    </div>
                    {ref.has_paid ? (
                      <span className="badge-success shrink-0">{t('referral.status.paid')}</span>
                    ) : (
                      <span className="badge-neutral shrink-0">{t('referral.status.pending')}</span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-dark-800">
                  <UsersIcon className="h-8 w-8 text-dark-500" />
                </div>
                <div className="text-dark-400">{t('referral.noReferrals')}</div>
              </div>
            )}
          </div>
        </div>

        {/* Earnings History */}
        {earnings?.items && earnings.items.length > 0 && (
          <div>
            <h2 className="rv-d mb-3 text-[36px] text-dark-100">{t('referral.earningsHistory')}</h2>
            <div className="rv-tbox hidden lg:block">
              <table className="rv-tbl">
                <thead>
                  <tr>
                    <th>{t('rv.ref.whenCol')}</th>
                    <th>{t('rv.ref.forWhat')}</th>
                    <th className="!text-right">{t('rv.ref.toYou')}</th>
                  </tr>
                </thead>
                <tbody>
                  {earnings.items.map((earning) => (
                    <tr key={earning.id}>
                      <td className="whitespace-nowrap text-dark-300">
                        {new Date(earning.created_at).toLocaleDateString(i18n.language, {
                          day: 'numeric',
                          month: 'long',
                        })}
                      </td>
                      <td className="text-dark-100">
                        {t(`referral.reasons.${earning.reason}`, earning.reason)} ·{' '}
                        {earning.referral_first_name ||
                          earning.referral_username ||
                          t('referral.anonymousReferral')}
                      </td>
                      <td className="whitespace-nowrap text-right font-bold text-accent-400">
                        {formatEarning(earning)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bento-card !px-4 !py-1 lg:hidden">
              {earnings.items.map((earning) => (
                <div
                  key={earning.id}
                  // Начисление бывает длинным («+1 234,56 ₽ + 90 дн. «Тариф»»): оно
                  // занимает не больше половины строки и переносится, имя — остаток.
                  className="rv-row !min-h-[56px] !items-start !px-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-dark-100 [overflow-wrap:anywhere]">
                      {earning.referral_first_name ||
                        earning.referral_username ||
                        t('referral.anonymousReferral')}
                    </div>
                    <div className="mt-0.5 text-xs text-dark-500">
                      {t(`referral.reasons.${earning.reason}`, earning.reason)}
                      {(earning.level ?? 1) > 1 &&
                        ` • ${t('referral.levelBadge', { count: earning.level ?? 1 })}`}{' '}
                      • {new Date(earning.created_at).toLocaleDateString(i18n.language)}
                    </div>
                  </div>
                  <div className="min-w-0 max-w-[55%] text-right font-bold text-accent-400">
                    {formatEarning(earning)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="order-5 flex flex-col gap-3 lg:order-none lg:gap-5">
        {/* ==================== Partner Campaigns Section ==================== */}

        {terms?.partner_section_visible !== false &&
          isPartner &&
          partnerStatus?.campaigns &&
          partnerStatus.campaigns.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-500/10 text-accent-400">
                  <LinkIcon />
                </div>
                <h2 className="rv-d text-[30px] text-dark-100">
                  {t('referral.partner.yourCampaigns')}
                </h2>
              </div>

              {partnerStatus.campaigns.map((campaign) => (
                <CampaignCard key={campaign.id} campaign={campaign} />
              ))}
            </div>
          )}

        {/* ==================== Partner Application Section ==================== */}

        {/* Status: none — Become a Partner CTA */}
        {!isNativeCabinet() && terms?.partner_section_visible !== false && showApplySection && (
          <section className="bento-card rv-card-ink rv-topo !p-6 lg:flex lg:items-center lg:gap-8 lg:!px-8">
            <div className="min-w-0 flex-1">
              <h2 className="rv-d text-[44px] text-[#F2F0E8]">
                {t('rv.ref.becomeA')}{' '}
                <span className="rv-pill inline-block">{t('rv.ref.becomeB')}</span>
              </h2>
              <p className="mt-3 max-w-2xl text-[15px] leading-snug text-[#B9B8B0]">
                {/* Обещать вывод заработка, когда вывод выключен, нельзя. */}
                {t(
                  withdrawalTurnedOff
                    ? 'referral.partner.becomePartnerDescNoWithdrawal'
                    : 'referral.partner.becomePartnerDesc',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/referral/partner/apply')}
              className="btn btn-primary rv-btn-lg mt-5 w-full shrink-0 lg:mt-0 lg:w-auto"
            >
              {t('referral.partner.applyButton')}
            </button>
          </section>
        )}

        {/* Status: pending — Application Under Review */}
        {terms?.partner_section_visible !== false && showPendingSection && (
          <div className="bento-card border-warning-500/20">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-warning-500/10 text-warning-400">
                <ClockIcon />
              </div>
              <div className="flex-1">
                <h2 className="rv-d text-[30px] text-dark-100">
                  {t('referral.partner.underReview')}
                </h2>
                <p className="mt-1 text-sm text-dark-400">
                  {t('referral.partner.underReviewDesc')}
                </p>
                {partnerStatus?.latest_application?.created_at && (
                  <p className="mt-2 text-xs text-dark-500">
                    {t('referral.partner.submittedAt', {
                      date: new Date(
                        partnerStatus.latest_application.created_at,
                      ).toLocaleDateString(i18n.language),
                    })}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Status: approved — Partner Badge */}
        {terms?.partner_section_visible !== false && showApprovedSection && (
          <div className="bento-card border-success-500/20">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-success-500/10 text-success-400">
                <PartnerIcon className="h-8 w-8" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="rv-d text-[30px] text-dark-100">
                    {t('referral.partner.partnerStatus')}
                  </h2>
                  <span className="badge-success">{t('referral.partner.active')}</span>
                </div>
                <p className="mt-1 text-sm text-dark-400">
                  {t('referral.partner.commissionInfo', {
                    percent: partnerStatus?.commission_percent ?? 0,
                  })}
                </p>
              </div>
              {withdrawalSectionVisible && (
                <a href="#withdrawal-section" className="btn-secondary hidden px-4 sm:flex">
                  {t('referral.withdrawal.goToWithdrawal')}
                </a>
              )}
            </div>
          </div>
        )}

        {/* Status: rejected — Rejection Notice */}
        {terms?.partner_section_visible !== false && showRejectedSection && (
          <div className="bento-card border-error-500/20">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-error-500/10 text-error-400">
                <ExclamationIcon className="h-8 w-8" />
              </div>
              {/* Ссылка в комментарии администратора распирала колонку — обрезался заголовок. */}
              <div className="min-w-0 flex-1">
                <h2 className="rv-d text-[30px] text-dark-100">{t('referral.partner.rejected')}</h2>
                {partnerStatus?.latest_application?.admin_comment && (
                  <p className="mt-1 text-sm text-dark-300 [overflow-wrap:anywhere]">
                    {partnerStatus.latest_application.admin_comment}
                  </p>
                )}
                <button
                  onClick={() => navigate('/referral/partner/apply')}
                  className="btn-primary mt-4 px-6"
                >
                  {t('referral.partner.reapplyButton')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
