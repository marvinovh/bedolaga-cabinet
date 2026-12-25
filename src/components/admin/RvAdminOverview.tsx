import { useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { usePermissionStore } from '@/store/permissions';
import { MassPushHistory } from './MassPushHistory';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { statsApi } from '@/api/admin';
import { useCurrency } from '@/hooks/useCurrency';
import { uiLocale } from '@/utils/uiLocale';
import { getFlagEmoji } from '@/utils/subscriptionHelpers';
import { RefreshIcon } from '@/components/icons';
import type {
  DashboardStats,
  RecentPaymentsResponse,
  SystemInfo,
  TopCampaignsResponse,
} from '@/api/admin';

type Period = 1 | 7 | 'month';

const CABINET_VERSION = __APP_VERSION__;

function relTime(iso: string, t: (k: string, o?: Record<string, unknown>) => string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return t('rv.adm.minAgo', { count: min });
  const h = Math.round(min / 60);
  if (h < 24) return t('rv.adm.hAgo', { count: h });
  return new Date(iso).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short' });
}

/**
 * Админка → «Статистика» (макет «A1 · Статистика»): KPI, выручка по дням,
 * ноды, последние платежи, топ кампаний, автопродление с карты.
 */
export function RvAdminOverview({
  stats,
  payments,
  campaigns,
  systemInfo,
  richAppStats,
  richAppPushStatus,
  onRefresh,
  refreshing,
}: {
  stats: DashboardStats;
  payments: RecentPaymentsResponse | null;
  campaigns: TopCampaignsResponse | null;
  systemInfo: SystemInfo | null;
  richAppStats: { total: number; platforms: Record<'ios' | 'android' | 'macos' | 'windows' | 'linux', number> } | null;
  richAppPushStatus: { apns_configured: boolean; fcm_configured: boolean; push_recipients: number; push_recipients_by_platform: Record<string, number>; environments: Record<string, number>; android_environments: Record<string, number> } | null;
  onRefresh: () => void;
  refreshing?: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const canSendPush = usePermissionStore((state) => state.hasPermission('broadcasts:send'));
  const { formatAmount, currencySymbol } = useCurrency();
  const [period, setPeriod] = useState<Period>(1);
  const [hover, setHover] = useState<number | null>(null);
  const [pushOpen, setPushOpen] = useState(false);
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushSending, setPushSending] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [pushResult, setPushResult] = useState<{ total: number; sent: number; failed: number; failure_reasons: Record<string, number> } | null>(null);

  const chart = stats.revenue_chart ?? [];
  // «Этот месяц» — дни с 1-го числа; сравнение — с тем же числом дней до них.
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const span =
    period === 'month'
      ? Math.max(1, chart.filter((r) => new Date(r.date) >= monthStart).length)
      : period;
  const cur = chart.slice(-span);
  const prev = chart.slice(-span * 2, -span);
  const sum = (rows: typeof chart) => rows.reduce((a, r) => a + r.amount_rubles, 0);
  const revenue =
    period === 1
      ? stats.financial.income_today_rubles
      : period === 'month'
        ? stats.financial.income_month_rubles
        : sum(cur);
  const prevRevenue = sum(prev);
  const revDelta =
    prevRevenue > 0 ? Math.round(((sum(cur) - prevRevenue) / prevRevenue) * 100) : null;
  const { registrations } = stats;
  const newRegistrations =
    period === 1
      ? registrations?.today
      : period === 7
        ? registrations?.last_7_days
        : registrations?.this_month;
  const rub = (v: number) => `${formatAmount(v, 0)} ${currencySymbol}`;

  const bars = chart.slice(-Math.max(14, span * 2));
  const maxBar = Math.max(1, ...bars.map((b) => b.amount_rubles));
  const nodes = [...(stats.nodes.nodes ?? [])].sort(
    (a, b) => Number(a.is_connected) - Number(b.is_connected),
  );
  const maxOnline = Math.max(1, ...nodes.map((n) => n.users_online));
  const topCampaigns = (campaigns?.campaigns ?? []).slice(0, 3);
  const maxReg = Math.max(1, ...topCampaigns.map((c) => c.registrations));
  const tariffs = stats.tariff_stats?.tariffs ?? [];
  const tariffCountFormat = new Intl.NumberFormat(uiLocale());
  const uptime = systemInfo ? Math.floor(systemInfo.uptime_seconds / 86400) : null;

  const kpis = [
    {
      k: t('rv.adm.revenue', { period: t(`rv.adm.p${period}`) }),
      n: rub(revenue),
      d: revDelta !== null ? `${revDelta >= 0 ? '+' : ''}${revDelta}% ${t('rv.adm.vsPrev')}` : '',
      up: (revDelta ?? 0) >= 0,
      acc: true,
    },
    {
      // Только активные платные; пробные — отдельной строкой ниже.
      k: t('rv.adm.paidSubs'),
      n: Math.max(
        0,
        stats.subscriptions.paid ?? stats.subscriptions.active - stats.subscriptions.trial,
      ).toLocaleString(uiLocale()),
      d: t('rv.adm.plusTrials', { count: stats.subscriptions.trial }),
      neutral: true,
    },
    {
      k: t('rv.adm.online'),
      n: stats.nodes.total_users_online.toLocaleString(uiLocale()),
      d: t('rv.adm.onNodes', { count: stats.nodes.online }),
      neutral: true,
    },
    {
      k: t('rv.adm.registrationsFor', { period: t(`rv.adm.p${period}`) }),
      n: newRegistrations?.toLocaleString(uiLocale()) ?? '—',
      d:
        period === 1 && registrations
          ? t('rv.adm.registrationsYesterday', {
              value: registrations.yesterday.toLocaleString(uiLocale()),
            })
          : '',
      neutral: true,
    },
    {
      k: t('rv.adm.revenue', { period: t('rv.adm.pmonth') }),
      n: new Intl.NumberFormat(uiLocale(), {
        style: 'currency',
        currency: 'RUB',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(stats.financial.income_month_rubles),
      d: '',
      up: true,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[13px] font-medium text-dark-400">{t('rv.adm.overview')}</p>
          <h1 className="rv-title !text-[44px] lg:!text-[56px]">{t('rv.adm.stats')}</h1>
        </div>
        <div className="flex w-full items-center gap-2.5 sm:w-auto">
          <div
            className="rv-seg min-w-0 flex-1 sm:min-w-[340px] [&>*]:whitespace-nowrap [&>*]:!px-3"
            role="tablist"
          >
            {([1, 7, 'month'] as Period[]).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={p === period}
                className={p === period ? 'on' : undefined}
                onClick={() => setPeriod(p)}
              >
                {t(`rv.adm.seg${p}`)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="rv-ibtn !h-[52px] !w-[52px]"
            aria-label={t('adminDashboard.refresh')}
          >
            <RefreshIcon className={cn('h-5 w-5', refreshing && 'animate-spin')} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {kpis.map((x, i) => (
          <div
            key={i}
            className={cn('rv-kpi', x.acc && 'acc', i === 0 && 'col-span-2 md:col-span-1')}
          >
            <p className="k">{x.k}</p>
            <p className="n">{x.n}</p>
            {x.d && (
              <p
                className={cn(
                  'mt-2 text-xs font-bold',
                  x.acc
                    ? 'text-[#111]'
                    : x.neutral
                      ? 'text-dark-400'
                      : x.up
                        ? 'text-accent-400'
                        : 'text-[var(--rv-bad)]',
                )}
              >
                {x.d}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className="bento-card !p-5 lg:!p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="rv-d text-[32px] text-dark-100">{t('rv.adm.revenueByDay')}</h2>
              <div className="flex items-center gap-4 text-[13px] text-dark-300">
                <span className="flex items-center gap-1.5">
                  <i className="rv-dot" />
                  {t('rv.adm.thisPeriod')}
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="h-2 w-2 rounded-full bg-dark-700" />
                  {t('rv.adm.prevPeriod')}
                </span>
              </div>
            </div>
            <div
              className="mt-3 flex h-[230px] items-end gap-[5px] pt-12"
              onMouseLeave={() => setHover(null)}
            >
              {bars.map((b, i) => (
                <i
                  key={b.date}
                  onMouseEnter={() => setHover(i)}
                  onClick={() => setHover(i)}
                  className={cn(
                    'relative flex-1 cursor-pointer rounded-t-[5px] transition-opacity',
                    i >= bars.length - Math.min(span, bars.length)
                      ? 'bg-accent-500'
                      : 'bg-dark-700',
                    hover !== null && hover !== i && 'opacity-60',
                  )}
                  style={{ height: `${Math.max(3, (b.amount_rubles / maxBar) * 100)}%` }}
                >
                  {hover === i && (
                    <span
                      className={cn(
                        'pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-xl border-2 border-dark-600 bg-dark-950 px-3 py-2 text-left not-italic shadow-[4px_4px_0_rgba(0,0,0,.5)]',
                        i < 3
                          ? 'left-0'
                          : i > bars.length - 4
                            ? 'right-0'
                            : 'left-1/2 -translate-x-1/2',
                      )}
                    >
                      <span className="block text-xs text-dark-400">
                        {new Date(b.date).toLocaleDateString(uiLocale(), {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'long',
                        })}
                      </span>
                      <span className="rv-num block text-[24px] text-dark-100">
                        {rub(b.amount_rubles)}
                      </span>
                    </span>
                  )}
                </i>
              ))}
            </div>
            {bars.length > 0 && (
              <div className="mt-3 flex justify-between text-xs text-dark-400">
                {[bars[0], bars[Math.floor(bars.length / 2)], bars[bars.length - 1]].map((b, i) => (
                  <span key={i}>
                    {new Date(b.date).toLocaleDateString(uiLocale(), {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                ))}
              </div>
            )}
          </section>

          {payments && payments.payments.length > 0 && (
            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <h2 className="rv-d text-[40px] text-dark-100">{t('rv.adm.lastPayments')}</h2>
                <Link to="/admin/payments" className="link pb-1.5 text-sm">
                  {t('rv.adm.allPayments')}
                </Link>
              </div>
              <div className="rv-tbox">
                <table className="rv-tbl min-w-[640px]">
                  <thead>
                    <tr>
                      <th>{t('rv.adm.user')}</th>
                      <th>{t('rv.adm.what')}</th>
                      <th>{t('rv.adm.method')}</th>
                      <th>{t('rv.adm.when')}</th>
                      <th className="!text-right">{t('rv.ops.sum')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.payments.slice(0, 6).map((p) => (
                      <tr key={p.id}>
                        <td>
                          <Link
                            to={`/admin/users/${p.user_id}`}
                            className="flex items-center gap-2.5 font-bold text-dark-100"
                          >
                            <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-dark-700 text-[13px]">
                              {(p.display_name || '?').charAt(0).toUpperCase()}
                            </span>
                            <span className="truncate">
                              {p.username ? `@${p.username}` : p.display_name}
                            </span>
                          </Link>
                        </td>
                        <td className="text-dark-200">{p.description || p.type_display}</td>
                        <td className="text-dark-200">{p.payment_method || '—'}</td>
                        <td className="whitespace-nowrap text-dark-400">
                          {relTime(p.created_at, t)}
                        </td>
                        <td className="whitespace-nowrap text-right font-bold text-dark-100">
                          {rub(p.amount_rubles)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <section aria-labelledby="tariff-stats-title">
            <h2 id="tariff-stats-title" className="rv-d text-[40px] text-dark-100">
              {t('adminDashboard.tariffs.title')}
            </h2>
            {tariffs.length > 0 ? (
              <div
                role="group"
                aria-labelledby="tariff-stats-title"
                tabIndex={0}
                className="rv-tbox mt-3 w-fit max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400"
              >
                <table aria-labelledby="tariff-stats-title" className="rv-tbl !w-auto">
                  <thead>
                    <tr>
                      <th scope="col" className="!text-start">
                        {t('adminDashboard.tariffs.tariffName')}
                      </th>
                      <th scope="col" className="!text-start">
                        {t('adminDashboard.tariffs.activePaidSubscriptions')}
                      </th>
                      <th scope="col" className="!text-start">
                        {t('adminDashboard.tariffs.purchasedToday')}
                      </th>
                      <th scope="col" className="!text-start">
                        {t('adminDashboard.tariffs.purchasedYesterday')}
                      </th>
                      <th scope="col" className="!text-start">
                        {t('adminDashboard.tariffs.purchasedThisWeek')}
                      </th>
                      <th scope="col" className="!text-start">
                        {t('adminDashboard.tariffs.purchasedThisMonth')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {tariffs.map((tariff) => (
                      <tr key={tariff.tariff_id}>
                        <td className="min-w-24 max-w-48 font-bold text-dark-100 [overflow-wrap:anywhere]">
                          {tariff.tariff_name}
                        </td>
                        <td className="text-start font-bold tabular-nums text-dark-100">
                          {tariffCountFormat.format(
                            Math.max(0, tariff.active_subscriptions - tariff.trial_subscriptions),
                          )}
                        </td>
                        {(
                          [
                            ['today', tariff.purchased_today],
                            ['yesterday', tariff.purchased_yesterday],
                            ['week', tariff.purchased_this_week],
                            ['month', tariff.purchased_this_month],
                          ] as const
                        ).map(([period, count]) => (
                          <td key={period} className="text-start tabular-nums text-dark-100">
                            {count == null ? '—' : tariffCountFormat.format(count)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-sm text-dark-400">
                {t(stats.tariff_stats ? 'adminDashboard.tariffs.noTariffs' : 'common.noData')}
              </p>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-5">
          <section className="bento-card !p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="rv-d text-[30px] text-dark-100">{t('rv.adm.nodes')}</h2>
              <Link to="/admin/remnawave" className="link text-sm">
                {t('rv.adm.allN', { count: stats.nodes.total })}
              </Link>
            </div>
            <div className="mt-2">
              {nodes.slice(0, 5).map((n) => (
                <div
                  key={n.uuid}
                  className="flex items-center gap-3 border-b border-dark-700 py-3 last:border-0"
                >
                  <span className="text-xl leading-none">
                    {n.country_code ? getFlagEmoji(n.country_code) : '🌐'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-dark-100">{n.name}</p>
                    <p
                      className={cn(
                        'text-xs',
                        n.is_connected ? 'text-dark-400' : 'text-[var(--rv-bad)]',
                      )}
                    >
                      {n.is_connected
                        ? t('rv.adm.onlineN', { count: n.users_online })
                        : t('rv.adm.notResponding')}
                    </p>
                  </div>
                  {n.is_connected && !n.is_disabled ? (
                    <div className="rv-meter !h-1.5 w-[90px] shrink-0">
                      <i style={{ width: `${(n.users_online / maxOnline) * 100}%` }} />
                    </div>
                  ) : (
                    <span className="badge-error shrink-0">
                      <i className="rv-tag-dot" />
                      offline
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="bento-card !p-5" aria-labelledby="rich-app-title">
            <h2 id="rich-app-title" className="rv-d text-[30px] text-dark-100">RICH VPN App</h2>
            <p className="mt-1 text-sm text-dark-400">Пользователи, импортировавшие подписку через приложение</p>
            <p className="rv-d mt-4 text-[48px] leading-none tabular-nums text-accent-400">
              {richAppStats?.total.toLocaleString(uiLocale()) ?? '—'}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-2 text-sm text-dark-300">
              {(['ios', 'android', 'macos', 'windows', 'linux'] as const).map((platform) => (
                <div key={platform}>
                  <span className="block text-xs uppercase text-dark-400">{platform === 'macos' ? 'macOS' : platform === 'ios' ? 'iOS' : platform}</span>
                  <b className="tabular-nums text-dark-100">{richAppStats?.platforms[platform].toLocaleString(uiLocale()) ?? '—'}</b>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-dark-400">
              <span>{richAppPushStatus ? "iOS · " + (richAppPushStatus.push_recipients_by_platform.ios ?? 0).toLocaleString(uiLocale()) + " · Android · " + (richAppPushStatus.push_recipients_by_platform.android ?? 0).toLocaleString(uiLocale()) : "Проверяем push…"}</span>
              <span>{!richAppPushStatus ? "Статус загружается" : (richAppPushStatus.apns_configured ? "APNs готов" : "APNs не настроен") + " · " + (richAppPushStatus.fcm_configured ? "Firebase готов" : "Firebase не настроен")}</span>
            </div>
            {canSendPush && (
              <>
                <button type="button" className="btn-primary mt-3 w-full" onClick={() => { setPushError(null); setPushResult(null); setPushOpen(true); }}>
              Сделать пуш-уведомление
            </button>
                <MassPushHistory />
              </>
            )}
          </section>

          {canSendPush && pushOpen && (
            <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="presentation" onMouseDown={() => setPushOpen(false)}>
              <section role="dialog" aria-modal="true" aria-labelledby="rich-push-title" className="bento-card w-full max-w-md !p-6" onMouseDown={(event) => event.stopPropagation()}>
                <h2 id="rich-push-title" className="rv-d text-[30px] text-dark-100">Пуш-уведомление</h2>
                <label className="mt-5 block text-sm text-dark-300" htmlFor="rich-push-heading">Заголовок</label>
                <input id="rich-push-heading" className="mt-1 w-full rounded-xl border border-dark-600 bg-dark-800 p-3 text-dark-100" maxLength={100} value={pushTitle} onChange={(event) => setPushTitle(event.target.value)} />
                <label className="mt-4 block text-sm text-dark-300" htmlFor="rich-push-body">Текст</label>
                <textarea id="rich-push-body" className="mt-1 min-h-28 w-full rounded-xl border border-dark-600 bg-dark-800 p-3 text-dark-100" maxLength={500} value={pushBody} onChange={(event) => setPushBody(event.target.value)} />
                <p className="mt-3 text-sm text-dark-400">
                  {!richAppPushStatus
                    ? "Проверяем настройки push…"
                    : !richAppPushStatus.apns_configured && !richAppPushStatus.fcm_configured
                      ? "На сервере не настроены APNs и Firebase Cloud Messaging."
                      : "Получатели: iOS " + (richAppPushStatus.push_recipients_by_platform.ios ?? 0) +
                        " (Sandbox: " + (richAppPushStatus.environments.development ?? 0) +
                        ", Production: " + (richAppPushStatus.environments.production ?? 0) +
                        "); Android " + (richAppPushStatus.push_recipients_by_platform.android ?? 0) + ". " +
                        (richAppPushStatus.fcm_configured ? "FCM подключён." : "Firebase Cloud Messaging не настроен.")}
                </p>
                <div className="mt-5 flex justify-end gap-3">
                  {pushError && <p role="alert" className="mr-auto text-sm text-[var(--rv-bad)]">{pushError}</p>}
                  {pushResult && <p role="status" className="mr-auto text-sm text-dark-300">Приняли APNs/FCM: {pushResult.sent} из {pushResult.total}; ошибок: {pushResult.failed}</p>}
                  <button type="button" className="btn-secondary" onClick={() => setPushOpen(false)} disabled={pushSending}>Закрыть</button>
                  <button type="button" className="btn-primary" disabled={pushSending || !pushTitle.trim() || !pushBody.trim()} onClick={async () => {
                    setPushSending(true); setPushError(null); setPushResult(null);
                    try {
                      const result = await statsApi.sendRichAppPush(pushTitle.trim(), pushBody.trim());
                      setPushResult(result);
                      const reasons = result.failure_reasons ?? {};
                      if (reasons.BadEnvironmentKeyInToken) {
                        setPushError('APNs отклонил токен: окружение ключа и устройства не совпадает. Создайте новый Team Scoped ключ Sandbox & Production и обновите ключ на сервере; окружение существующего ключа изменить нельзя.');
                      } else if (reasons.InvalidProviderToken) {
                        setPushError('APNs не принял ключ. Проверьте Key ID, Team ID и соответствующий .p8 на сервере.');
                      } else if (reasons.TopicDisallowed || reasons.BadTopic) {
                        setPushError('APNs не разрешил тему приложения. Проверьте Bundle ID com.richvpn.ios в настройке ключа.');
                      } else if (reasons.BadDeviceToken || reasons.Unregistered) {
                        setPushError('APNs отклонил токен устройства. Переустановите приложение и включите уведомления, чтобы зарегистрировать токен заново.');
                      } else if (reasons.APNsNetworkError) {
                        setPushError('Сервер не смог соединиться с APNs. Повторите отправку позже.');
                      } else if (result.failed) {
                        const reason = Object.keys(reasons)[0];
                        setPushError(reason ? `APNs отказал: ${reason}` : 'APNs отклонил часть уведомлений.');
                      }
                      onRefresh();
                    } catch (error) {
                      const response = (error as { response?: { status?: number; data?: { detail?: string } } })?.response;
                      const detail = response?.data?.detail;
                      const message = typeof detail === 'string' ? detail.toLowerCase() : '';
                      if (response?.status === 403) setPushError('У вашей учётной записи нет права отправлять push-уведомления.');
                      else if (response?.status === 429) setPushError('Подождите минуту перед следующей отправкой.');
                      else if (response?.status === 409 || message.includes('no registered ios devices')) setPushError('Нет зарегистрированных iPhone с включёнными уведомлениями.');
                      else if (response?.status === 503 || message.includes('apns is not configured')) setPushError('На сервере не настроен ключ APNs.');
                      else if (response?.status === 502) setPushError('APNs не принял уведомление. Проверьте окружение ключа и токенов устройства.');
                      else setPushError('Не удалось отправить уведомление. Проверьте соединение с кабинетом.');
                    } finally {
                      setPushSending(false);
                      void queryClient.invalidateQueries({ queryKey: ['rich-app-push-history'] });
                    }
                  }}>{pushSending ? 'Отправка…' : 'Отправить'}</button>
                </div>
              </section>
            </div>
          )}

          <section className="bento-card !p-5">
            <h2 className="rv-d text-[30px] text-dark-100">{t('rv.adm.topCampaigns')}</h2>
            <div className="mt-3 space-y-3">
              {topCampaigns.length === 0 && <p className="text-sm text-dark-400">—</p>}
              {topCampaigns.map((c) => (
                <div key={c.id}>
                  <div className="flex justify-between gap-3 text-sm">
                    <b className="truncate text-dark-100">{c.name}</b>
                    <span className="shrink-0 text-dark-300">
                      {t('rv.adm.regs', { count: c.registrations })}
                    </span>
                  </div>
                  <div className="rv-meter mt-1.5 !h-1.5">
                    <i style={{ width: `${(c.registrations / maxReg) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 text-xs">
              <div>
                <p className="text-dark-400">{t('rv.adm.uptime')}</p>
                <b className="text-sm text-dark-100">
                  {uptime !== null ? t('rv.adm.days', { count: uptime }) : '—'}
                </b>
              </div>
              <div>
                <p className="text-dark-400">{t('rv.adm.bot')}</p>
                <b className="text-sm text-dark-100">
                  {systemInfo ? `v${systemInfo.bot_version}` : '—'}
                </b>
              </div>
              <div>
                <p className="text-dark-400">{t('rv.adm.cabinet')}</p>
                <b className="text-sm text-dark-100">v{CABINET_VERSION}</b>
              </div>
            </div>
          </section>

          <section aria-labelledby="card-recurring-title" className="bento-card !p-5">
            <h2 id="card-recurring-title" className="rv-d text-[30px] text-dark-100">
              {t('rv.adm.cardRecurring')}
            </h2>
            {stats.card_recurring_users == null ? (
              <p className="mt-2 text-sm text-dark-400">{t('common.noData')}</p>
            ) : (
              <>
                <p className="rv-d mt-2 text-[40px] leading-none tabular-nums text-accent-400">
                  {stats.card_recurring_users.toLocaleString(uiLocale())}
                </p>
                <p className="mt-2 text-sm text-dark-400">{t('rv.adm.cardRecurringUsers')}</p>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
