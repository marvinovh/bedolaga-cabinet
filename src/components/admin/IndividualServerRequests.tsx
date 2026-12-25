import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  adminIndividualServers, type IndividualServerApproval, type IndividualServerRequest,
} from '@/api/adminIndividualServers';
import { CheckIcon } from '@/components/icons';
import { BentoCard } from '@/components/ui/BentoCard';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { Skeleton } from '@/components/ui/skeleton';

const requestsKey = ['admin-individual-server-requests'];
const pageSize = 12;
const maxLocation = 120;
const maxMonthlyPrice = 1_000_000;
const maxDays = 366;
const maxTraffic = 1_000_000;
const maxDevices = 100;
const offerWords = {
  ru: { price: 'Цена за период', priceField: 'Цена за весь период, ₽', days: 'Срок, дней', traffic: 'Трафик, ГБ', unlimited: 'Безлимитный трафик', devices: 'Количество устройств', prepaid: 'Первый период уже оплачен', prepaidFor: 'Оплата покрывает весь выбранный период (дней):', prepaidNote: 'При активации деньги с баланса не спишутся. Дальше действует обычное автопродление, если клиент его включит.', standard: 'Локации Стандартного тарифа', standardNote: 'Локации Стандартного тарифа добавляются автоматически.' },
  en: { price: 'Price per period', priceField: 'Total price for the period, RUB', days: 'Duration, days', traffic: 'Traffic, GB', unlimited: 'Unlimited traffic', devices: 'Number of devices', prepaid: 'First period already paid', prepaidFor: 'Payment covers the full selected period (days):', prepaidNote: 'No balance charge at activation. Normal auto-renewal applies later if the customer enables it.', standard: 'Standard plan locations', standardNote: 'Standard plan locations are included automatically.' },
  zh: { price: '周期价格', priceField: '整个周期的总价（卢布）', days: '期限（天）', traffic: '流量（GB）', unlimited: '不限流量', devices: '设备数量', prepaid: '首个周期已支付', prepaidFor: '付款涵盖整个所选周期（天）：', prepaidNote: '激活时不扣除余额。若客户启用自动续订，后续将按常规续订。', standard: '标准套餐地区', standardNote: '标准套餐地区将自动加入。' },
  fa: { price: 'قیمت دوره', priceField: 'قیمت کل دوره، روبل', days: 'مدت، روز', traffic: 'ترافیک، گیگابایت', unlimited: 'ترافیک نامحدود', devices: 'تعداد دستگاه‌ها', prepaid: 'دورهٔ اول از قبل پرداخت شده است', prepaidFor: 'پرداخت کل دورهٔ انتخاب‌شده را پوشش می‌دهد (روز):', prepaidNote: 'هنگام فعال‌سازی مبلغی از موجودی کسر نمی‌شود. اگر مشتری تمدید خودکار را فعال کند، تمدیدهای بعدی طبق روال انجام می‌شوند.', standard: 'موقعیت‌های طرح استاندارد', standardNote: 'موقعیت‌های طرح استاندارد به‌طور خودکار اضافه می‌شوند.' },
};
const cancellationWords = {
  ru: { title: 'Отменить предложение', cancelled: 'Отменено', reason: 'Причина отмены (необязательно)', info: 'Клиент больше не сможет принять это предложение, но сможет подать новую заявку.', confirm: 'Подтвердить отмену', conflict: 'Предложение уже изменилось или клиент начал подключение. Его нельзя отменить.', failed: 'Не удалось отменить предложение. Попробуй ещё раз.' },
  en: { title: 'Cancel offer', cancelled: 'Cancelled', reason: 'Reason for cancellation (optional)', info: 'The customer can no longer accept this offer, but can submit a new request.', confirm: 'Confirm cancellation', conflict: 'This offer has changed or activation has started. It can no longer be cancelled.', failed: 'Could not cancel this offer. Try again.' },
  zh: { title: '取消报价', cancelled: '已取消', reason: '取消原因（可选）', info: '客户将无法接受此报价，但可以提交新申请。', confirm: '确认取消', conflict: '此报价已变更或已开始激活，无法取消。', failed: '无法取消报价。请重试。' },
  fa: { title: 'لغو پیشنهاد', cancelled: 'لغو شد', reason: 'دلیل لغو (اختیاری)', info: 'مشتری دیگر نمی‌تواند این پیشنهاد را بپذیرد، اما می‌تواند درخواست جدیدی ثبت کند.', confirm: 'تأیید لغو', conflict: 'پیشنهاد تغییر کرده یا فعال‌سازی شروع شده است. امکان لغو وجود ندارد.', failed: 'لغو پیشنهاد انجام نشد. دوباره تلاش کنید.' },
};
type CancellationWords = (typeof cancellationWords)['ru'];
type OfferWords = (typeof offerWords)['ru'];
type OfferInputs = { days: string; traffic: string; unlimited: boolean; devices: string; prepaid: boolean };
const defaultTerms: OfferInputs = { days: '30', traffic: '', unlimited: true, devices: '1', prepaid: false };

const words = {
  ru: {
    title: 'Персональные серверы', description: 'Заявки и согласованные условия',
    discussing: 'Обсуждается', approved: 'Согласовано', declined: 'Отклонено',
    empty: 'Заявок пока нет', loadError: 'Не удалось загрузить заявки.',
    retry: 'Повторить', user: 'Пользователь', requested: 'Запрошенная локация',
    budget: 'Бюджет в месяц', terms: 'Согласовать условия', agreed: 'Согласованная локация',
    price: 'Цена в месяц', priceField: 'Цена в месяц, ₽', servers: 'Серверы',
    serverHint: 'Выберите доступные группы серверов, которые войдут в предложение.',
    noServers: 'Нет доступных серверов.', serversError: 'Не удалось загрузить серверы.',
    invalid: 'Укажи локацию, цену в целых рублях и выбери хотя бы один сервер.',
    publish: 'Согласовать предложение', working: 'Сохраняю…',
    close: 'Отмена', failure: 'Не удалось согласовать заявку. Обнови список и попробуй снова.',
    offerNote: 'Согласование не списывает деньги и не подключает VPN.',
    tariff: 'Тариф', prev: 'Назад', next: 'Дальше', page: 'Страница',
  },
  en: {
    title: 'Individual servers', description: 'Requests and agreed terms',
    discussing: 'In discussion', approved: 'Agreed', declined: 'Declined',
    empty: 'No requests yet', loadError: 'Could not load requests.',
    retry: 'Try again', user: 'User', requested: 'Requested location',
    budget: 'Monthly budget', terms: 'Agree on terms', agreed: 'Agreed location',
    price: 'Monthly price', priceField: 'Monthly price, RUB', servers: 'Servers',
    serverHint: 'Choose the available server groups to include in this offer.',
    noServers: 'No servers available.', serversError: 'Could not load servers.',
    invalid: 'Enter a location and a whole-ruble price and select at least one server.',
    publish: 'Approve offer', working: 'Saving…',
    close: 'Cancel', failure: 'Could not approve this request. Refresh the list and try again.',
    offerNote: 'Approval does not charge the customer or connect VPN.',
    tariff: 'Tariff', prev: 'Previous', next: 'Next', page: 'Page',
  },
};
type Words = (typeof words)['ru'];

export function individualServerTerms(
  location: string, priceText: string, selected: readonly string[], available: readonly string[],
  settings = defaultTerms,
): IndividualServerApproval | null {
  const clean = location.trim();
  if (clean.length < 2 || clean.length > maxLocation || /[\u0000-\u001f]/.test(clean)) return null;
  if (!/^\d+$/.test(priceText.trim())) return null;
  const price = Number(priceText);
  if (!Number.isSafeInteger(price) || price < 1 || price > maxMonthlyPrice) return null;
  const squadIds = [...new Set(selected)];
  if (squadIds.length === 0 || !squadIds.every((id) => available.includes(id))) return null;
  function whole(value: string, max: number) {
    const n = Number(value);
    return /^\d+$/.test(value.trim()) && Number.isSafeInteger(n) && n >= 1 && n <= max ? n : null;
  }
  const days = whole(settings.days, maxDays);
  const traffic = settings.unlimited ? 0 : whole(settings.traffic, maxTraffic);
  const devices = whole(settings.devices, maxDevices);
  if (days === null || traffic === null || devices === null) return null;
  return { location: clean, monthly_price_rub: price, squad_ids: squadIds, period_days: days,
    traffic_limit_gb: traffic, device_limit: devices, first_period_prepaid: settings.prepaid };
}

export function IndividualServerRequests() {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language ?? 'ru';
  const w = locale.startsWith('ru') ? words.ru : words.en;
  const language = locale.split('-')[0] as keyof typeof offerWords;
  const o = offerWords[language] ?? offerWords.en;
  const c = cancellationWords[language] ?? cancellationWords.en;
  const [cancelling, setCancelling] = useState<IndividualServerRequest | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<IndividualServerRequest | null>(null);
  const query = useQuery({
    queryKey: [...requestsKey, offset],
    queryFn: () => adminIndividualServers.list(pageSize, offset),
    retry: false,
  });
  // A successful admin list response confirms that the feature is enabled.
  if (!query.isSuccess) return null;
  const result = query.data;
  const money = (value: number) => new Intl.NumberFormat(locale, {
    style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
  }).format(value);

  return (
    <BentoCard className="mb-5">
      <section aria-labelledby="individual-server-requests-heading" className="space-y-4">
        <header>
          <h2 id="individual-server-requests-heading" className="text-xl font-semibold text-dark-50">{w.title}</h2>
          <p className="mt-1 text-sm text-dark-400">{w.description}</p>
        </header>
        {result && result.requests.length === 0 && <p className="text-sm text-dark-400">{w.empty}</p>}
        {result && result.requests.length > 0 && (
          <ul className="grid grid-cols-1 items-start gap-2.5 xl:grid-cols-2">
            {result.requests.map((request) => (
              <li key={request.id} className="card !p-3 sm:!p-4">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <Link to={'/admin/users/' + request.user_id} className="break-all font-medium text-dark-100 hover:underline">
                      {w.user} #{request.user_id}
                    </Link>
                    <span className={request.status === 'discussing' ? 'badge-warning' : request.status === 'approved' ? 'badge-success' : 'badge-neutral'}>
                      {request.status === 'cancelled' ? c.cancelled : w[request.status]}
                    </span>
                    {request.tariff_id != null && <span className="text-xs text-dark-400">{w.tariff} #{request.tariff_id}</span>}
                  </div>
                  {(request.status === 'discussing' || (request.status === 'approved' && request.can_cancel === true)) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {request.status === 'discussing' && (
                        <button type="button" className="btn btn-secondary" onClick={() => setSelected(request)}>{w.terms}</button>
                      )}
                      {request.can_cancel === true && (
                        <button type="button" className="btn btn-secondary" onClick={() => setCancelling(request)}>{c.title}</button>
                      )}
                    </div>
                  )}
                </div>
                <div className="mt-2 space-y-1 text-sm leading-snug text-dark-300">
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <span className="min-w-0 break-words">{w.requested}: {request.requested_location}</span>
                    <span>{w.budget}: {money(request.monthly_budget_rub)}</span>
                  </div>
                  {request.approved_location && request.monthly_price_rub != null && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <span className="min-w-0 break-words">{w.agreed}: {request.approved_location}</span>
                      <span>{request.period_days == null ? w.price : o.price}: {money(request.monthly_price_rub)}</span>
                      {request.period_days != null && <span>{o.days}: {request.period_days}</span>}
                      {request.device_limit != null && <span>{o.devices}: {request.device_limit}</span>}
                      {request.traffic_limit_gb != null && <span>{request.traffic_limit_gb === 0 ? o.unlimited : o.traffic + ': ' + request.traffic_limit_gb}</span>}
                      {request.first_period_prepaid === true && <span>{o.prepaid}</span>}
                    </div>
                  )}
                </div>
                {(!!request.standard_locations?.length || (request.status === 'cancelled' && request.cancellation_reason)) && (
                  <details className="mt-2 text-sm text-dark-400">
                    <summary className="w-fit cursor-pointer rounded hover:text-dark-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500">
                      {({ ru: 'Подробнее', en: 'Details', zh: '详细信息', fa: 'جزئیات' } as const)[language] ?? 'Details'}
                    </summary>
                    <div className="mt-1 space-y-1 break-words">
                      {!!request.standard_locations?.length && <p>{o.standard}: {request.standard_locations.join(', ')}</p>}
                      {request.status === 'cancelled' && request.cancellation_reason && <p>{request.cancellation_reason}</p>}
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
        {result && (offset > 0 || result.total > pageSize) && (
          <nav aria-label={w.page} className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" className="btn btn-secondary" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - pageSize))}>{w.prev}</button>
            <span className="text-sm text-dark-400">{Math.floor(offset / pageSize) + 1} / {Math.max(1, Math.ceil(result.total / pageSize))}</span>
            <button type="button" className="btn btn-secondary" disabled={offset + pageSize >= result.total} onClick={() => setOffset(offset + pageSize)}>{w.next}</button>
          </nav>
        )}
      </section>
      {selected && <ApproveIndividualServer key={selected.id} request={selected} w={w} o={o} close={() => setSelected(null)} />}
      {cancelling && <CancelIndividualServer key={cancelling.id} request={cancelling}
        c={c} closeLabel={w.close} close={() => setCancelling(null)} />}
    </BentoCard>
  );
}

function ApproveIndividualServer({ request, w, o, close }: {
  request: IndividualServerRequest; w: Words; o: OfferWords; close: () => void;
}) {
  const queryClient = useQueryClient();
  const [location, setLocation] = useState(request.requested_location);
  const [price, setPrice] = useState('');
  const [settings, setSettings] = useState(defaultTerms);
  function update<K extends keyof OfferInputs>(key: K, value: OfferInputs[K]) {
    setSettings((state) => ({ ...state, [key]: value }));
  }
  const [selected, setSelected] = useState<string[]>([]);
  const [invalid, setInvalid] = useState(false);
  const servers = useQuery({ queryKey: ['admin-individual-server-options'], queryFn: adminIndividualServers.servers, retry: false });
  const available = servers.data ?? [];
  const mutation = useMutation({
    mutationFn: (terms: IndividualServerApproval) => adminIndividualServers.approve(request.id, terms),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: requestsKey });
      void queryClient.invalidateQueries({ queryKey: ['admin-tariffs'] });
      close();
    },
  });
  const dismiss = () => { if (!mutation.isPending) close(); };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending || !servers.data) return;
    const terms = individualServerTerms(location, price, selected, available.map((server) => server.squad_uuid), settings);
    setInvalid(!terms);
    if (terms) mutation.mutate(terms);
  }
  return (
    <ResponsiveSheet isOpen onClose={dismiss} title={w.terms} size="lg">
      <form className="space-y-4 p-5 pt-1" onSubmit={submit}>
        <p className="text-sm text-dark-400">{w.offerNote}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm text-dark-200">
            <span>{w.agreed}</span>
            <input className="input w-full" value={location} onChange={(e) => setLocation(e.target.value)}
              required minLength={2} maxLength={maxLocation} disabled={mutation.isPending} />
          </label>
          <label className="space-y-1.5 text-sm text-dark-200">
            <span>{o.priceField}</span>
            <input className="input w-full" type="number" step={1} min={1} max={maxMonthlyPrice}
              inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} required disabled={mutation.isPending} />
          </label>
          <label className="space-y-1.5 text-sm text-dark-200">
            <span>{o.days}</span>
            <input className="input w-full" type="number" step={1} min={1} max={maxDays} inputMode="numeric"
              value={settings.days} onChange={(e) => update('days', e.target.value)} required disabled={mutation.isPending} />
          </label>
          <label className="space-y-1.5 text-sm text-dark-200">
            <span>{o.devices}</span>
            <input className="input w-full" type="number" step={1} min={1} max={maxDevices} inputMode="numeric"
              value={settings.devices} onChange={(e) => update('devices', e.target.value)} required disabled={mutation.isPending} />
          </label>
          <label className="flex items-center gap-2 text-sm text-dark-200">
            <input type="checkbox" className="h-4 w-4 accent-accent-500" checked={settings.unlimited}
              onChange={(e) => update('unlimited', e.target.checked)} disabled={mutation.isPending} />
            <span>{o.unlimited}</span>
          </label>
          {!settings.unlimited && <label className="space-y-1.5 text-sm text-dark-200">
            <span>{o.traffic}</span>
            <input className="input w-full" type="number" step={1} min={1} max={maxTraffic} inputMode="numeric"
              value={settings.traffic} onChange={(e) => update('traffic', e.target.value)} required disabled={mutation.isPending} />
          </label>}
        </div>
        <div className="card space-y-1.5">
          <label className="flex items-center gap-2 text-sm text-dark-200">
            <input type="checkbox" className="h-4 w-4 accent-accent-500" checked={settings.prepaid}
              onChange={(e) => update('prepaid', e.target.checked)} disabled={mutation.isPending}
              aria-describedby={settings.prepaid ? 'individual-prepaid-note individual-prepaid-duration' : 'individual-prepaid-note'} />
            <span>{o.prepaid}</span>
          </label>
          <p id="individual-prepaid-note" className="text-sm text-dark-400">{o.prepaidNote}</p>
          {settings.prepaid && <p id="individual-prepaid-duration" className="text-sm text-dark-400">{o.prepaidFor} {settings.days || '—'}</p>}
        </div>
        <fieldset className="card space-y-3" disabled={mutation.isPending}>
          <div>
            <p className="font-medium text-dark-200">{w.servers}</p>
            <p className="mt-1 text-sm text-dark-400">{w.serverHint}</p>
            <p className="text-sm text-dark-400">{o.standardNote}</p>
          </div>
          {servers.isLoading && <Skeleton variant="card" className="h-12" />}
          {servers.isError && (
            <div className="flex flex-wrap items-center gap-2" role="alert">
              <p className="text-sm text-dark-400">{w.serversError}</p>
              <button type="button" className="btn btn-secondary" onClick={() => void servers.refetch()}>{w.retry}</button>
            </div>
          )}
          {servers.data && available.length === 0 && <p className="text-sm text-dark-400">{w.noServers}</p>}
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {available.map((server) => {
              const checked = selected.includes(server.squad_uuid);
              return (
                <button key={server.id} type="button" aria-pressed={checked}
                  className={`flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors ${checked ? 'bg-accent-500/20 text-accent-300' : 'bg-dark-800 text-dark-300 hover:bg-dark-700'}`}
                  onClick={() => setSelected((value) => checked ? value.filter((id) => id !== server.squad_uuid) : [...value, server.squad_uuid])}
                >
                  <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${checked ? 'bg-accent-500 text-on-accent' : 'bg-dark-600'}`}>
                    {checked && <CheckIcon />}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-sm font-medium">{server.display_name}</span>
                  {server.country_code && <span className="text-xs text-dark-500">{server.country_code}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
        {(invalid || mutation.isError) && (
          <p role="alert" className="text-sm text-error-400">{invalid ? w.invalid : w.failure}</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={dismiss} disabled={mutation.isPending}>{w.close}</button>
          <button type="submit" className="btn btn-primary" disabled={mutation.isPending || !available.length || !selected.length}>
            {mutation.isPending ? w.working : w.publish}
          </button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}

function CancelIndividualServer({ request, c, close, closeLabel }: {
  request: IndividualServerRequest; c: CancellationWords; close: () => void; closeLabel: string;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const mutation = useMutation({
    mutationFn: () => adminIndividualServers.cancel(request.id, reason.trim() || null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: requestsKey });
      close();
    },
    onError: (error) => {
      if ((error as { response?: { status?: number } })?.response?.status === 409) {
        void queryClient.invalidateQueries({ queryKey: requestsKey });
      }
    },
  });
  const conflict = (mutation.error as { response?: { status?: number } } | null)?.response?.status === 409;
  return (
    <ResponsiveSheet isOpen onClose={() => { if (!mutation.isPending) close(); }} title={c.title} size="md">
      <form className="space-y-4 p-5 pt-1" onSubmit={(event) => {
        event.preventDefault();
        if (!mutation.isPending && !conflict && reason.trim().length <= 500) mutation.mutate();
      }}>
        <p className="text-sm text-dark-400">{c.info}</p>
        <label className="block space-y-1.5 text-sm text-dark-200">
          <span>{c.reason}</span>
          <textarea className="input w-full" rows={3} maxLength={500} value={reason}
            onChange={(event) => setReason(event.target.value)} disabled={mutation.isPending || conflict} />
        </label>
        {mutation.isError && <p role="alert" className="text-sm text-error-400">{conflict ? c.conflict : c.failed}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={close} disabled={mutation.isPending}>{closeLabel}</button>
          <button type="submit" className="btn btn-danger" disabled={mutation.isPending || conflict}>{c.confirm}</button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}
